import {
  createContext,
  useContext,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useMemo,
} from "react";
import type { TFunction } from "i18next";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  type Language,
  REMINDER_TEXT_MAX_LENGTH,
  formatDate,
  isRecord,
  isSafeId,
  normalizeLanguage,
  parseTaskDateValue,
  getInitialReminderDateTime,
  truncateReminderText,
} from "./model";
import {
  getDbInstance,
  isServerSnapshot,
  listenWithRetry,
  logAppEvent,
  resolveNotificationError,
  setNotificationSetting,
} from "./firebase";
import { trackCommit } from "./sync";
import {
  type DataLoadStatus,
  useSessionState,
  useSettingsState,
  useTaskListIndexState,
} from "./state";
import {
  ActionSheetContent,
  Alert,
  AppIcon,
  BUTTON_GHOST_CLASS,
  BUTTON_PRIMARY_CLASS,
  BUTTON_TONAL_CLASS,
  CALENDAR_DOT_COMPONENTS,
  Calendar,
  CalendarDotColorsContext,
  ConfirmDialog,
  ConnectionRequiredNote,
  Dialog,
  Spinner,
  WEEK_STARTS_ON,
  getTaskDateFormatter,
  rememberFocus,
  useIsOnline,
  useRetainedWhileClosing,
  AppHeader,
  SwitchTrack,
  TaskListDot,
  TaskSheetHeader,
  TaskStateNotice,
} from "./ui";

type RepeatFreq = "none" | "daily" | "weekly" | "monthly" | "yearly";

type CustomRepeatFreq = Exclude<RepeatFreq, "none">;

type ReminderRepeat = {
  freq: RepeatFreq;
  interval: number;
  weekdays: number[];
  monthlyBy: "day" | "weekday";
};

type Reminder = {
  id: string;
  text: string;
  date: string;
  time: string;
  repeat: ReminderRepeat;
  timeZone: string;
  taskListId: string | null;
  sourceTaskKey?: string;
  enabled: boolean;
  createdAt: number;
};

export type ReminderValues = Pick<
  Reminder,
  "text" | "date" | "time" | "repeat" | "taskListId"
>;

type RepeatPreset =
  | "none"
  | "daily"
  | "weekdays"
  | "weekly"
  | "monthly"
  | "monthlyWeekday"
  | "yearly"
  | "custom";

const REMINDER_TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

const REMINDER_INTERVALS = Array.from({ length: 99 }, (_, index) => index + 1);

const REPEAT_PRESETS: RepeatPreset[] = [
  "none",
  "daily",
  "weekdays",
  "weekly",
  "monthly",
  "monthlyWeekday",
  "yearly",
  "custom",
];

const CUSTOM_REPEAT_FREQS: CustomRepeatFreq[] = [
  "daily",
  "weekly",
  "monthly",
  "yearly",
];

const REPEAT_FREQS: RepeatFreq[] = ["none", ...CUSTOM_REPEAT_FREQS];

const isRepeatFreq = (value: unknown): value is RepeatFreq =>
  REPEAT_FREQS.some((freq) => freq === value);

const WEEKDAYS_MON_TO_FRI = [1, 2, 3, 4, 5];

const REPEAT_UNIT_KEYS = {
  daily: "reminders.repeat.unitDay",
  weekly: "reminders.repeat.unitWeek",
  monthly: "reminders.repeat.unitMonth",
  yearly: "reminders.repeat.unitYear",
} as const;

const REPEAT_SUMMARY_KEYS = {
  daily: ["reminders.repeat.daily", "reminders.repeat.everyNDays"],
  weekly: ["reminders.repeat.weekly", "reminders.repeat.everyNWeeks"],
  monthly: ["reminders.repeat.monthly", "reminders.repeat.everyNMonths"],
  yearly: ["reminders.repeat.yearly", "reminders.repeat.everyNYears"],
} as const;

const NTH_WEEKDAY_KEYS = [
  "reminders.repeat.nth1",
  "reminders.repeat.nth2",
  "reminders.repeat.nth3",
  "reminders.repeat.nth4",
  "reminders.repeat.last",
] as const;

function assertReminderRepeat(value: unknown): ReminderRepeat | null {
  if (!isRecord(value)) return null;
  const { freq, interval, weekdays, monthlyBy } = value;
  if (
    !isRepeatFreq(freq) ||
    typeof interval !== "number" ||
    !Number.isInteger(interval) ||
    interval < 1 ||
    interval > 99 ||
    !Array.isArray(weekdays) ||
    (monthlyBy !== "day" && monthlyBy !== "weekday")
  ) {
    return null;
  }
  const days = weekdays.filter(
    (day): day is number =>
      typeof day === "number" && Number.isInteger(day) && day >= 1 && day <= 7,
  );
  if ((freq === "weekly") !== days.length > 0) return null;
  return { freq, interval, weekdays: days, monthlyBy };
}

function assertReminderStore(id: string, data: unknown): Reminder | null {
  if (!isRecord(data) || !isSafeId(id)) return null;
  const { text, date, time, timeZone, enabled, createdAt } = data;
  const repeat = assertReminderRepeat(data.repeat);
  if (
    typeof text !== "string" ||
    typeof date !== "string" ||
    !parseTaskDateValue(date) ||
    typeof time !== "string" ||
    !REMINDER_TIME_PATTERN.test(time) ||
    typeof timeZone !== "string" ||
    typeof enabled !== "boolean" ||
    typeof createdAt !== "number" ||
    !Number.isFinite(createdAt) ||
    !repeat
  ) {
    return null;
  }
  const taskListId =
    typeof data.taskListId === "string" && isSafeId(data.taskListId)
      ? data.taskListId
      : null;
  return {
    id,
    text,
    date,
    time,
    repeat,
    timeZone,
    taskListId,
    sourceTaskKey:
      typeof data.sourceTaskKey === "string" ? data.sourceTaskKey : undefined,
    enabled,
    createdAt,
  };
}

const getIsoWeekday = (date: Date): number => ((date.getDay() + 6) % 7) + 1;

const isPastReminder = (values: Pick<Reminder, "date" | "time" | "repeat">) => {
  if (values.repeat.freq !== "none") return false;
  const day = parseTaskDateValue(values.date);
  if (!day) return true;
  const [hour, minute] = values.time.split(":").map(Number);
  day.setHours(hour, minute, 0, 0);
  return day.getTime() <= Date.now();
};

const getReminderWeekdayOrder = (language: Language): number[] => {
  const start =
    WEEK_STARTS_ON[language] === 0 ? 7 : WEEK_STARTS_ON[language] || 1;
  return Array.from({ length: 7 }, (_, index) => ((start - 1 + index) % 7) + 1);
};

const weekdayFormatterCache = new Map<string, Intl.DateTimeFormat>();
const getWeekdayFormatter = (language: Language, width: "short" | "long") => {
  const key = `${language}:${width}`;
  let formatter = weekdayFormatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language, { weekday: width });
    weekdayFormatterCache.set(key, formatter);
  }
  return formatter;
};

const monthDayFormatterCache = new Map<string, Intl.DateTimeFormat>();
const getMonthDayFormatter = (language: Language) => {
  let formatter = monthDayFormatterCache.get(language);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language, {
      month: "long",
      day: "numeric",
    });
    monthDayFormatterCache.set(language, formatter);
  }
  return formatter;
};

const getReminderWeekdayLabel = (
  language: Language,
  weekday: number,
  width: "short" | "long",
): string =>
  getWeekdayFormatter(language, width).format(new Date(2024, 0, weekday));

const getPresetRepeat = (
  preset: Exclude<RepeatPreset, "custom">,
  date: Date,
): ReminderRepeat => {
  const base: ReminderRepeat = {
    freq: "none",
    interval: 1,
    weekdays: [],
    monthlyBy: "day",
  };
  switch (preset) {
    case "none":
      return base;
    case "daily":
    case "yearly":
      return { ...base, freq: preset };
    case "weekdays":
      return { ...base, freq: "weekly", weekdays: WEEKDAYS_MON_TO_FRI };
    case "weekly":
      return { ...base, freq: "weekly", weekdays: [getIsoWeekday(date)] };
    case "monthly":
      return { ...base, freq: "monthly" };
    case "monthlyWeekday":
      return { ...base, freq: "monthly", monthlyBy: "weekday" };
  }
};

const isSameRepeat = (left: ReminderRepeat, right: ReminderRepeat) =>
  left.freq === right.freq &&
  left.interval === right.interval &&
  left.monthlyBy === right.monthlyBy &&
  left.weekdays.join(",") === right.weekdays.join(",");

const detectRepeatPreset = (repeat: ReminderRepeat, date: Date): RepeatPreset =>
  REPEAT_PRESETS.find(
    (preset) =>
      preset !== "custom" &&
      isSameRepeat(getPresetRepeat(preset, date), repeat),
  ) ?? "custom";

const describeRepeat = (
  repeat: ReminderRepeat,
  date: Date,
  language: Language,
  t: TFunction<"translation">,
): string => {
  if (repeat.freq === "none") return t("reminders.repeat.none");
  if (
    repeat.interval === 1 &&
    isSameRepeat(repeat, getPresetRepeat("weekdays", date))
  ) {
    return t("reminders.repeat.weekdays");
  }
  const weekdayName = getReminderWeekdayLabel(
    language,
    getIsoWeekday(date),
    "long",
  );
  const [singleKey, everyKey] = REPEAT_SUMMARY_KEYS[repeat.freq];
  return t(repeat.interval === 1 ? singleKey : everyKey, {
    n: repeat.interval,
    days:
      repeat.weekdays.length === 1 && repeat.interval === 1
        ? getReminderWeekdayLabel(language, repeat.weekdays[0], "long")
        : getReminderWeekdayOrder(language)
            .filter((weekday) => repeat.weekdays.includes(weekday))
            .map((weekday) =>
              getReminderWeekdayLabel(language, weekday, "short"),
            )
            .join(", "),
    day:
      repeat.monthlyBy === "day"
        ? t("reminders.repeat.dayOfMonth", { day: date.getDate() })
        : t(NTH_WEEKDAY_KEYS[Math.min(Math.ceil(date.getDate() / 7), 5) - 1], {
            weekday: weekdayName,
          }),
    date: getMonthDayFormatter(language).format(date),
  });
};

const toDayNumber = (date: Date): number => {
  const utc = new Date(0);
  utc.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  utc.setUTCHours(0, 0, 0, 0);
  return Math.round(utc.getTime() / 86400000);
};

export const isReminderOccurrence = (
  anchor: Date,
  repeat: ReminderRepeat,
  day: Date,
): boolean => {
  const anchorDay = toDayNumber(anchor);
  const targetDay = toDayNumber(day);
  if (targetDay < anchorDay) return false;
  const { freq, interval } = repeat;
  if (freq === "none") return targetDay === anchorDay;
  if (freq === "daily") return (targetDay - anchorDay) % interval === 0;
  if (freq === "weekly") {
    const anchorWeek = anchorDay - (getIsoWeekday(anchor) - 1);
    return (
      repeat.weekdays.includes(getIsoWeekday(day)) &&
      Math.floor((targetDay - anchorWeek) / 7) % interval === 0
    );
  }
  if (freq === "yearly") {
    return (
      (day.getFullYear() - anchor.getFullYear()) % interval === 0 &&
      day.getMonth() === anchor.getMonth() &&
      day.getDate() === anchor.getDate()
    );
  }
  const monthDiff =
    (day.getFullYear() - anchor.getFullYear()) * 12 +
    day.getMonth() -
    anchor.getMonth();
  if (monthDiff % interval !== 0) return false;
  if (repeat.monthlyBy === "day") return day.getDate() === anchor.getDate();
  if (getIsoWeekday(day) !== getIsoWeekday(anchor)) return false;
  const nth = Math.ceil(anchor.getDate() / 7);
  const daysInMonth = new Date(
    day.getFullYear(),
    day.getMonth() + 1,
    0,
  ).getDate();
  return nth >= 5
    ? day.getDate() + 7 > daysInMonth
    : Math.ceil(day.getDate() / 7) === nth;
};

const getReminderOccurrenceDots = (
  anchor: Date,
  repeat: ReminderRepeat,
  month: Date,
): Record<string, (string | null)[]> => {
  if (repeat.freq === "none") return {};
  const dots: Record<string, (string | null)[]> = {};
  for (let offset = -7; offset < 42; offset += 1) {
    const day = new Date(month.getFullYear(), month.getMonth(), 1 + offset);
    if (isReminderOccurrence(anchor, repeat, day))
      dots[formatDate(day)] = [null];
  }
  return dots;
};

function writeReminder(
  uid: string,
  reminder: Reminder | null,
  values: ReminderValues,
  sourceTaskKey?: string,
) {
  const db = getDbInstance();
  const now = Date.now();
  const fields = {
    ...values,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    updatedAt: now,
  };
  if (reminder) {
    trackCommit(
      updateDoc(doc(db, "reminders", reminder.id), {
        ...fields,
        ...(isPastReminder(reminder) ? { enabled: true } : {}),
      }),
    );
    return;
  }
  trackCommit(
    setDoc(doc(collection(db, "reminders")), {
      ownerUid: uid,
      ...(sourceTaskKey ? { sourceTaskKey } : {}),
      ...fields,
      enabled: true,
      nextFireAt: null,
      createdAt: now,
    }),
  );
}

function useReminders(uid: string | null): {
  status: DataLoadStatus;
  reminders: Reminder[];
} {
  const [state, setState] = useState<{
    status: DataLoadStatus;
    reminders: Reminder[];
  }>({ status: "idle", reminders: [] });

  useEffect(() => {
    if (!uid) {
      setState({ status: "idle", reminders: [] });
      return;
    }
    setState({ status: "loading", reminders: [] });
    const listener = listenWithRetry({
      source: "reminders",
      onFailure: () => setState((current) => ({ ...current, status: "error" })),
      subscribe: (onError) => {
        let hasSnapshot = false;
        return onSnapshot(
          query(
            collection(getDbInstance(), "reminders"),
            where("ownerUid", "==", uid),
          ),
          { includeMetadataChanges: true },
          (snapshot) => {
            if (isServerSnapshot(snapshot)) {
              listener.markHealthy();
            }
            if (hasSnapshot && snapshot.docChanges().length === 0) return;
            hasSnapshot = true;
            const reminders = snapshot.docs
              .flatMap(
                (reminderDoc) =>
                  assertReminderStore(reminderDoc.id, reminderDoc.data()) ?? [],
              )
              .sort(
                (left, right) =>
                  left.time.localeCompare(right.time) ||
                  left.createdAt - right.createdAt,
              );
            setState({ status: "ready", reminders });
          },
          onError,
        );
      },
    });
    return listener.dispose;
  }, [uid]);

  return state;
}

function ReminderSelect<Value extends string | number>({
  label,
  value,
  options,
  onChange,
  dotColor,
}: {
  label: string;
  value: Value;
  options: { value: Value; label: string }[];
  onChange: (value: Value) => void;
  dotColor?: string | null;
}) {
  return (
    <label
      className={clsx(
        "ll-select-wrap ll-min-w-0 ll-flex-1",
        dotColor !== undefined && "ll-select-with-dot",
      )}
    >
      <span className="ll-sr-only">{label}</span>
      {dotColor !== undefined ? (
        <TaskListDot color={dotColor} className="ll-select-dot" />
      ) : null}
      <select
        value={value}
        onChange={(event) => {
          const next = options.find(
            (option) => String(option.value) === event.target.value,
          );
          if (next) onChange(next.value);
        }}
        className="ll-field"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export type ReminderDraft = Pick<ReminderValues, "text" | "date"> & {
  sourceTaskKey: string;
  reminder: Reminder | null;
};

const RemindersContext = createContext<ReturnType<typeof useReminders>>({
  status: "idle",
  reminders: [],
});
const TaskRemindersContext = createContext(new Map<string, Reminder>());

export function RemindersProvider({ children }: { children: ReactNode }) {
  const { user } = useSessionState();
  const state = useReminders(user?.uid ?? null);
  const byTask = useMemo(() => {
    const map = new Map<string, Reminder>();
    for (const reminder of state.reminders) {
      if (reminder.sourceTaskKey) map.set(reminder.sourceTaskKey, reminder);
    }
    return map;
  }, [state.reminders]);
  return (
    <RemindersContext.Provider value={state}>
      <TaskRemindersContext.Provider value={byTask}>
        {children}
      </TaskRemindersContext.Provider>
    </RemindersContext.Provider>
  );
}

export function useTaskReminder(key: string) {
  return useContext(TaskRemindersContext).get(key) ?? null;
}

export function ReminderBell({ taskKey }: { taskKey: string }) {
  const reminder = useTaskReminder(taskKey);
  const { t } = useTranslation();
  return reminder?.enabled && !isPastReminder(reminder) ? (
    <span className="ll-inline-flex">
      <AppIcon name="notifications" size={14} aria-hidden="true" />
      <span className="ll-sr-only">{t("reminders.title")}</span>
    </span>
  ) : null;
}

function deleteReminder(reminder: Reminder) {
  trackCommit(deleteDoc(doc(getDbInstance(), "reminders", reminder.id)));
  logAppEvent("reminder_delete");
}

export function ReminderSheetContent({
  reminder,
  draft,
  language,
  uid,
  onClose,
  requestNotifications,
}: {
  reminder: Reminder | null;
  draft?: ReminderDraft;
  language: Language;
  uid: string;
  onClose: () => void;
  requestNotifications?: () => void;
}) {
  const { t } = useTranslation();
  const { taskLists, taskListOrderStatus, taskListDocsStatus } =
    useTaskListIndexState();
  const [initialDateTime] = useState(() =>
    reminder
      ? {
          date: parseTaskDateValue(reminder.date) ?? new Date(),
          time: reminder.time,
        }
      : getInitialReminderDateTime(draft?.date, new Date()),
  );
  const initialDate = initialDateTime.date;
  const initialPreset = reminder
    ? detectRepeatPreset(reminder.repeat, initialDate)
    : "none";
  const initialCustom =
    reminder && initialPreset === "custom"
      ? reminder.repeat
      : {
          freq: "weekly" as const,
          interval: 1,
          weekdays: [getIsoWeekday(initialDate)],
          monthlyBy: "day" as const,
        };
  const [text, setText] = useState(
    reminder?.text ?? truncateReminderText(draft?.text ?? ""),
  );
  const [time, setTime] = useState(initialDateTime.time);
  const [date, setDate] = useState<Date>(initialDate);
  const [showsCalendar, setShowsCalendar] = useState(false);
  const dateFieldRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!showsCalendar) return;
    dateFieldRef.current?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [showsCalendar]);
  const [displayedMonth, setDisplayedMonth] = useState<Date>(initialDate);
  const [preset, setPreset] = useState<RepeatPreset>(initialPreset);
  const [customFreq, setCustomFreq] = useState<CustomRepeatFreq>(
    initialCustom.freq === "none" ? "weekly" : initialCustom.freq,
  );
  const [interval, setRepeatInterval] = useState(initialCustom.interval);
  const [weekdays, setWeekdays] = useState(initialCustom.weekdays);
  const [monthlyBy, setMonthlyBy] = useState(initialCustom.monthlyBy);
  const [selectedTaskListId, setTaskListId] = useState(
    reminder?.taskListId ?? "",
  );
  const taskListId =
    taskListOrderStatus !== "ready" ||
    taskListDocsStatus !== "ready" ||
    taskLists.some((taskList) => taskList.id === selectedTaskListId)
      ? selectedTaskListId
      : "";
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const title = reminder ? t("reminders.edit") : t("reminders.add");
  const repeat = useMemo<ReminderRepeat>(
    () =>
      preset === "custom"
        ? {
            freq: customFreq,
            interval,
            weekdays:
              customFreq === "weekly"
                ? [...weekdays].sort((left, right) => left - right)
                : [],
            monthlyBy: customFreq === "monthly" ? monthlyBy : "day",
          }
        : getPresetRepeat(preset, date),
    [customFreq, date, interval, monthlyBy, preset, weekdays],
  );
  const reminderOccurrenceDots = useMemo(
    () => getReminderOccurrenceDots(date, repeat, displayedMonth),
    [date, displayedMonth, repeat],
  );
  const values: ReminderValues = {
    text: text.trim(),
    date: formatDate(date),
    time,
    repeat,
    taskListId: taskListId || null,
  };
  const isPast = isPastReminder(values);
  const canSubmit =
    values.text.length > 0 &&
    REMINDER_TIME_PATTERN.test(time) &&
    !isPast &&
    (repeat.freq !== "weekly" || repeat.weekdays.length > 0);
  const weekdayName = getReminderWeekdayLabel(
    language,
    getIsoWeekday(date),
    "long",
  );
  const dateLabel =
    repeat.freq === "none" ? t("reminders.date") : t("reminders.startDate");

  return (
    <ActionSheetContent title={title}>
      <form
        className="ll-flex ll-min-h-0 ll-flex-1 ll-flex-col ll-gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSubmit) return;
          writeReminder(uid, reminder, values, draft?.sourceTaskKey);
          logAppEvent(reminder ? "reminder_update" : "reminder_create", {
            repeat: values.repeat.freq,
          });
          onClose();
          requestNotifications?.();
        }}
      >
        <TaskSheetHeader title={title} />
        <div className="ll-min-h-0 ll-flex-1 ll-overflow-y-auto">
          <div className="ll-flex ll-flex-col ll-gap-4">
            <div className="ll-sheet-section">
              <label className="ll-flex ll-flex-col">
                <span className="ll-sr-only">
                  {t("reminders.textPlaceholder")}
                </span>
                <input
                  autoFocus={!reminder && !draft?.text.trim()}
                  type="text"
                  value={text}
                  maxLength={REMINDER_TEXT_MAX_LENGTH}
                  onChange={(event) => setText(event.target.value)}
                  placeholder={t("reminders.textPlaceholder")}
                  className="ll-field"
                />
              </label>
            </div>
            <div className="ll-sheet-section">
              <div className="ll-flex ll-items-center ll-gap-2">
                <label className="ll-reminder-time">
                  <span className="ll-sr-only">{t("reminders.time")}</span>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(event) => setTime(event.target.value)}
                    className="ll-field"
                  />
                </label>
                <ReminderSelect
                  label={t("reminders.repeat.title")}
                  value={preset}
                  options={REPEAT_PRESETS.map((value) => ({
                    value,
                    label:
                      value === "custom"
                        ? t("reminders.repeat.custom")
                        : describeRepeat(
                            getPresetRepeat(value, date),
                            date,
                            language,
                            t,
                          ),
                  }))}
                  onChange={setPreset}
                />
              </div>
              {preset === "custom" ? (
                <div className="ll-flex ll-flex-col ll-gap-3">
                  <div className="ll-flex ll-flex-col ll-gap-1">
                    <span className="ll-field-label" aria-hidden="true">
                      {t("reminders.repeat.interval")}
                    </span>
                    <div className="ll-flex ll-items-center ll-gap-2">
                      <ReminderSelect
                        label={t("reminders.repeat.interval")}
                        value={interval}
                        options={REMINDER_INTERVALS.map((value) => ({
                          value,
                          label: String(value),
                        }))}
                        onChange={setRepeatInterval}
                      />
                      <ReminderSelect
                        label={t("reminders.repeat.title")}
                        value={customFreq}
                        options={CUSTOM_REPEAT_FREQS.map((value) => ({
                          value,
                          label: t(REPEAT_UNIT_KEYS[value]),
                        }))}
                        onChange={setCustomFreq}
                      />
                    </div>
                  </div>
                  {customFreq === "weekly" ? (
                    <div
                      role="group"
                      aria-label={t("reminders.repeat.title")}
                      className="ll-reminder-weekdays"
                    >
                      {getReminderWeekdayOrder(language).map((weekday) => (
                        <button
                          key={weekday}
                          type="button"
                          aria-pressed={weekdays.includes(weekday)}
                          data-selected={weekdays.includes(weekday)}
                          aria-label={getReminderWeekdayLabel(
                            language,
                            weekday,
                            "long",
                          )}
                          onClick={() =>
                            setWeekdays((current) =>
                              current.includes(weekday)
                                ? current.filter((day) => day !== weekday)
                                : [...current, weekday],
                            )
                          }
                          className="ll-pressable ll-btn ll-pin-toggle ll-reminder-weekday"
                        >
                          {getReminderWeekdayLabel(language, weekday, "short")}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {customFreq === "monthly" ? (
                    <ReminderSelect
                      label={t("reminders.repeat.title")}
                      value={monthlyBy}
                      options={[
                        {
                          value: "day" as const,
                          label: t("reminders.repeat.dayOfMonth", {
                            day: date.getDate(),
                          }),
                        },
                        {
                          value: "weekday" as const,
                          label: t(
                            NTH_WEEKDAY_KEYS[
                              Math.min(Math.ceil(date.getDate() / 7), 5) - 1
                            ],
                            { weekday: weekdayName },
                          ),
                        },
                      ]}
                      onChange={setMonthlyBy}
                    />
                  ) : null}
                </div>
              ) : null}
              <button
                ref={dateFieldRef}
                type="button"
                aria-expanded={showsCalendar}
                aria-label={`${dateLabel}, ${getTaskDateFormatter(language).format(date)}`}
                onClick={(event) => {
                  // iOS Safari はボタンのタップで入力欄のフォーカスを外さず、キーボードが残る
                  event.currentTarget.focus();
                  setDisplayedMonth(date);
                  setShowsCalendar((current) => !current);
                }}
                className="ll-field ll-reminder-field-button"
              >
                <AppIcon
                  name="calendar-today"
                  size={18}
                  aria-hidden="true"
                  focusable="false"
                />
                {repeat.freq === "none"
                  ? getTaskDateFormatter(language).format(date)
                  : `${dateLabel} ${getTaskDateFormatter(language).format(date)}`}
              </button>
              {showsCalendar ? (
                <div className="ll-sheet-calendar">
                  <CalendarDotColorsContext.Provider
                    value={reminderOccurrenceDots}
                  >
                    <Calendar
                      mode="single"
                      selected={date}
                      month={displayedMonth}
                      onMonthChange={setDisplayedMonth}
                      components={CALENDAR_DOT_COMPONENTS}
                      dotLabel={t("reminders.title")}
                      onSelect={(next) => {
                        if (!next) return;
                        setDate(next);
                        setShowsCalendar(false);
                        dateFieldRef.current?.focus();
                      }}
                    />
                  </CalendarDotColorsContext.Provider>
                </div>
              ) : null}
            </div>
            <div className="ll-sheet-section">
              <div className="ll-flex ll-flex-col ll-gap-1">
                <span className="ll-field-label" aria-hidden="true">
                  {t("reminders.addToTaskList")}
                </span>
                <ReminderSelect
                  label={t("reminders.addToTaskList")}
                  value={taskListId}
                  dotColor={
                    taskListId
                      ? (taskLists.find(
                          (taskList) => taskList.id === taskListId,
                        )?.background ?? null)
                      : undefined
                  }
                  options={[
                    { value: "", label: t("reminders.addToTaskListNone") },
                    ...taskLists.map((taskList) => ({
                      value: taskList.id,
                      label: taskList.name,
                    })),
                  ]}
                  onChange={setTaskListId}
                />
              </div>
              {isPast ? (
                <p className="ll-m-0 ll-text-sm ll-muted-text" role="status">
                  {t("reminders.pastDateTime")}
                </p>
              ) : null}
              {reminder ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className={clsx(
                      BUTTON_GHOST_CLASS,
                      "ll-sheet-start-action",
                    )}
                  >
                    <AppIcon
                      name="delete"
                      size={18}
                      aria-hidden="true"
                      focusable="false"
                    />
                    {t("reminders.delete")}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        <button
          type="submit"
          disabled={!canSubmit}
          className={clsx(BUTTON_PRIMARY_CLASS, "ll-w-full ll-shrink-0")}
        >
          {reminder ? t("taskList.save") : t("common.add")}
        </button>
      </form>
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={() => {
          setShowDeleteConfirm(false);
          if (reminder) deleteReminder(reminder);
          onClose();
        }}
        title={t("reminders.deleteConfirm.title")}
        message={t("reminders.deleteConfirm.message")}
        confirmText={t("reminders.delete")}
        cancelText={t("common.cancel")}
        isDestructive
      />
    </ActionSheetContent>
  );
}

export function useReminderNotifications(uid: string | null) {
  const { t } = useTranslation();
  const { settings } = useSettingsState();
  const [error, setError] = useState<string | null>(null);
  const [isEnablingNotifications, setIsEnablingNotifications] = useState(false);
  const notificationsEnabled = settings?.notifyReminders ?? false;

  const enableNotifications = async () => {
    if (!uid || isEnablingNotifications) return;
    const restoreFocus = rememberFocus();
    setIsEnablingNotifications(true);
    setError(null);
    try {
      await setNotificationSetting(uid, "notifyReminders", true, settings);
      logAppEvent("settings_reminder_notifications_change", { enabled: true });
    } catch (err) {
      setError(resolveNotificationError(err, t));
    } finally {
      setIsEnablingNotifications(false);
      restoreFocus();
    }
  };

  return {
    settings,
    error,
    isEnablingNotifications,
    notificationsEnabled,
    enableNotifications,
  };
}

export function RemindersView({ onBack }: { onBack?: () => void }) {
  const { t, i18n } = useTranslation();
  const { user } = useSessionState();
  const { taskLists } = useTaskListIndexState();
  const isOnline = useIsOnline();
  const uid = user?.uid ?? null;
  const { status, reminders } = useContext(RemindersContext);
  const language = normalizeLanguage(i18n.language);
  const [sheet, setSheet] = useState<{ reminder: Reminder | null } | null>(
    null,
  );
  const { shown: shownSheet, openKey: sheetKey } =
    useRetainedWhileClosing(sheet);
  const {
    settings,
    error,
    isEnablingNotifications,
    notificationsEnabled,
    enableNotifications,
  } = useReminderNotifications(uid);

  const getReminderParts = (reminder: Reminder) => {
    const date = parseTaskDateValue(reminder.date) ?? new Date();
    const schedule =
      reminder.repeat.freq === "none"
        ? getTaskDateFormatter(language).format(date)
        : describeRepeat(reminder.repeat, date, language, t);
    const taskList = taskLists.find((item) => item.id === reminder.taskListId);
    const isPast = isPastReminder(reminder);
    const pausedLabel =
      !isPast && !reminder.enabled ? t("reminders.paused") : null;
    const endedLabel = isPast ? t("reminders.ended") : null;
    const accessibleLabel = [
      reminder.time,
      reminder.text,
      schedule,
      taskList?.name,
      endedLabel ?? pausedLabel,
    ]
      .filter(Boolean)
      .join(", ");
    return { schedule, taskList, isPast, pausedLabel, accessibleLabel };
  };

  const endedReminders: Reminder[] = [];
  const activeReminders: Reminder[] = [];
  for (const reminder of reminders) {
    if (isPastReminder(reminder)) endedReminders.push(reminder);
    else activeReminders.push(reminder);
  }

  const renderReminderList = (items: Reminder[]) => (
    <ul className="ll-reminder-list">
      {items.map((reminder) => {
        const { schedule, taskList, isPast, pausedLabel, accessibleLabel } =
          getReminderParts(reminder);
        const isOn = reminder.enabled && !isPast;
        return (
          <li key={reminder.id} className="ll-reminder-row">
            <button
              type="button"
              onClick={() => setSheet({ reminder })}
              aria-label={accessibleLabel}
              className="ll-reminder-row-main"
            >
              <span className="ll-reminder-row-time">{reminder.time}</span>
              <span className="ll-reminder-row-body">
                <span className="ll-task-text-wrap ll-text-sm ll-font-medium">
                  {reminder.text}
                </span>
                <span className="ll-reminder-row-meta" aria-hidden="true">
                  <span className="ll-reminder-row-schedule">{schedule}</span>
                  {taskList ? (
                    <span className="ll-reminder-row-list">
                      <TaskListDot color={taskList.background} />
                      <span className="ll-truncate">{taskList.name}</span>
                    </span>
                  ) : null}
                  {pausedLabel ? <span>{pausedLabel}</span> : null}
                </span>
              </span>
            </button>
            <label
              className={clsx(
                "ll-flex ll-shrink-0 ll-cursor-pointer ll-items-center ll-rounded-full ll-focus-within-outline-2 ll-focus-within-outline-offset-2 ll-focus-within-outline-ring",
                isPast && "ll-opacity-50",
              )}
            >
              <input
                type="checkbox"
                role="switch"
                aria-label={`${reminder.text}, ${t("reminders.enabled")}`}
                aria-checked={isOn}
                checked={isOn}
                disabled={isPast}
                onChange={(event) => {
                  trackCommit(
                    updateDoc(doc(getDbInstance(), "reminders", reminder.id), {
                      enabled: event.target.checked,
                      updatedAt: Date.now(),
                    }),
                  );
                  logAppEvent("reminder_toggle", {
                    enabled: event.target.checked,
                  });
                }}
                className="ll-peer ll-sr-only"
              />
              <SwitchTrack checked={isOn} />
            </label>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="ll-min-h-full ll-w-full ll-bg-gray-50 ll-text-gray-900 ll-dark-bg-gray-950 ll-dark-text-gray-50">
      {onBack ? (
        <AppHeader
          backLabel={t("common.back")}
          onBack={onBack}
          title={t("reminders.title")}
        />
      ) : null}
      <div
        className={clsx(
          "ll-page-container ll-flex ll-flex-col ll-gap-4",
          onBack && "ll-page-container-compact",
        )}
      >
        {onBack ? null : (
          <header className="ll-page-header">
            <h1 className="ll-page-title">{t("reminders.title")}</h1>
          </header>
        )}
        {error ? <Alert variant="error">{error}</Alert> : null}
        {settings && !notificationsEnabled && reminders.length > 0 ? (
          <div className="ll-flex ll-flex-col ll-gap-2 ll-rounded-xl ll-bg-white-b ll-px-4 ll-py-3 ll-dark-bg-gray-900b">
            <div className="ll-flex ll-flex-wrap ll-items-center ll-justify-between ll-gap-2">
              <p className="ll-m-0 ll-text-sm">
                {t("reminders.notificationsOff")}
              </p>
              <button
                type="button"
                disabled={isEnablingNotifications || !isOnline}
                onClick={() => void enableNotifications()}
                className={BUTTON_TONAL_CLASS}
              >
                {t("reminders.enableNotifications")}
              </button>
            </div>
            {isOnline ? null : <ConnectionRequiredNote className="" />}
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => setSheet({ reminder: null })}
          className={clsx(BUTTON_TONAL_CLASS, "ll-w-full")}
        >
          <AppIcon name="add" size={20} aria-hidden="true" focusable="false" />
          {t("reminders.add")}
        </button>
        {status === "error" && reminders.length === 0 ? (
          <Alert variant="error">{t("auth.error.general")}</Alert>
        ) : status === "loading" || status === "idle" ? (
          <Spinner />
        ) : reminders.length === 0 ? (
          <TaskStateNotice
            icon="notifications"
            titleKey="reminders.empty"
            hintKey="reminders.emptyHint"
          />
        ) : (
          <div className="ll-flex ll-flex-col ll-gap-4">
            {activeReminders.length > 0
              ? renderReminderList(activeReminders)
              : null}
            {endedReminders.length > 0 ? (
              <section className="ll-reminder-section">
                <h2 className="ll-reminder-section-heading">
                  {t("reminders.ended")}
                </h2>
                {renderReminderList(endedReminders)}
              </section>
            ) : null}
          </div>
        )}
      </div>
      <Dialog
        open={sheet !== null}
        onOpenChange={(open: boolean) => {
          if (!open) setSheet(null);
        }}
      >
        {shownSheet && uid ? (
          <ReminderSheetContent
            key={sheetKey}
            reminder={shownSheet.reminder}
            language={language}
            uid={uid}
            onClose={() => setSheet(null)}
            requestNotifications={
              notificationsEnabled ? undefined : enableNotifications
            }
          />
        ) : null}
      </Dialog>
    </div>
  );
}
