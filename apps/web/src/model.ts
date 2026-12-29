import i18next from "i18next";
import englishDatePatterns from "./english-date-patterns.json";
import { deleteField } from "firebase/firestore";

export type Theme = "system" | "light" | "dark";

export type Language =
  | "ja"
  | "en"
  | "es"
  | "de"
  | "fr"
  | "ko"
  | "zh-CN"
  | "hi"
  | "ar"
  | "pt-BR"
  | "id";

export type TaskInsertPosition = "bottom" | "top";

export type StartupView = "taskList" | "calendar" | "taskLists";

export type TaskListOrderEntry = {
  order: number;
};

export type TaskListOrderStore = Record<string, TaskListOrderEntry | number> & {
  createdAt: number;
  updatedAt: number;
};

export type TaskListStoreTask = {
  id: string;
  text: string;
  completed: boolean;
  date: string;
  order: number;
  pinned: boolean;
};

export type TaskListStore = {
  id: string;
  name: string;
  tasks: {
    [taskId: string]: TaskListStoreTask;
  };
  history: string[];
  shareCode: string | null;
  background: string | null;
  memberCount: number;
  memberKeys: string[];
  createdAt: number;
  updatedAt: number;
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const RESERVED_ID_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const isSafeId = (id: string): boolean =>
  /^[A-Za-z0-9_-]{1,128}$/.test(id) && !RESERVED_ID_KEYS.has(id);

export type Settings = {
  theme: Theme;
  language: Language;
  taskInsertPosition: TaskInsertPosition;
  autoSort: boolean;
  notifySharedListUpdates: boolean;
  notifyReminders: boolean;
  hapticsEnabled: boolean;
  startupView: StartupView;
  // settings 文書の notificationDevices からこの端末の token を取り出したもの
  notificationToken?: string;
};

export type SettingsStore = Omit<Settings, "notificationToken"> & {
  createdAt: number;
  updatedAt: number;
};

export type Task = {
  id: string;
  text: string;
  completed: boolean;
  date: string;
  pinned: boolean;
};

export type TaskList = {
  id: string;
  name: string;
  tasks: Task[];
  history: string[];
  shareCode: string | null;
  background: string | null;
  memberCount: number;
  createdAt: number;
  updatedAt: number;
};

const isSameTask = (left: Task, right: Task) =>
  left.id === right.id &&
  left.text === right.text &&
  left.completed === right.completed &&
  left.date === right.date &&
  left.pinned === right.pinned;

export const isShallowEqual = <T extends object>(left: T, right: T) => {
  const leftKeys = Object.keys(left) as Array<keyof T>;
  return (
    leftKeys.length === Object.keys(right).length &&
    leftKeys.every((key) => left[key] === right[key])
  );
};

export const areItemsIdentical = <T>(left: readonly T[], right: readonly T[]) =>
  left.length === right.length &&
  left.every((item, index) => item === right[index]);

export const reuseTaskList = (
  previous: TaskList | undefined,
  next: TaskList,
): TaskList => {
  if (!previous) return next;
  const previousTasks = new Map(previous.tasks.map((task) => [task.id, task]));
  const tasks = next.tasks.map((task) => {
    const previousTask = previousTasks.get(task.id);
    return previousTask && isSameTask(previousTask, task) ? previousTask : task;
  });
  const reused = {
    ...next,
    tasks: areItemsIdentical(tasks, previous.tasks) ? previous.tasks : tasks,
    history: areItemsIdentical(next.history, previous.history)
      ? previous.history
      : next.history,
  };
  return isShallowEqual(reused, previous) ? previous : reused;
};

export const DEFAULT_LANGUAGE = "ja" satisfies Language;

export const SUPPORTED_LANGUAGES = [
  "ja",
  "en",
  "es",
  "de",
  "fr",
  "ko",
  "zh-CN",
  "hi",
  "ar",
  "pt-BR",
  "id",
] as const satisfies readonly Language[];

export const isLanguage = (value: string): value is Language =>
  (SUPPORTED_LANGUAGES as readonly string[]).includes(value);

const LANGUAGE_ALIASES = new Map<string, Language>([
  ["zh", "zh-CN"],
  ["pt", "pt-BR"],
  ["in", "id"],
]);

export function normalizeLanguage(value: string | null | undefined): Language {
  if (!value) return DEFAULT_LANGUAGE;
  if (isLanguage(value)) return value;
  const primary = value.toLowerCase().split(/[-_]/)[0];
  if (isLanguage(primary)) return primary;
  return LANGUAGE_ALIASES.get(primary) ?? DEFAULT_LANGUAGE;
}

export function getLanguageDirection(
  value: string | null | undefined,
): "ltr" | "rtl" {
  return normalizeLanguage(value) === "ar" ? "rtl" : "ltr";
}

export const TASK_LIST_ORDER_METADATA_KEYS = new Set([
  "createdAt",
  "updatedAt",
]);

export function readTaskStoreTask(
  taskId: string,
  task: unknown,
): TaskListStoreTask | null {
  if (
    !isRecord(task) ||
    !isSafeId(taskId) ||
    task.id !== taskId ||
    typeof task.text !== "string" ||
    typeof task.completed !== "boolean" ||
    typeof task.date !== "string" ||
    typeof task.order !== "number" ||
    !Number.isFinite(task.order) ||
    (task.pinned != null && typeof task.pinned !== "boolean")
  ) {
    return null;
  }
  return {
    id: taskId,
    text: task.text,
    completed: task.completed,
    date: task.date && parseTaskDateValue(task.date) ? task.date : "",
    order: task.order,
    pinned: task.pinned === true,
  };
}

const readTaskStoreTasks = (
  tasks: Record<string, unknown>,
): TaskListStore["tasks"] =>
  Object.fromEntries(
    Object.entries(tasks).flatMap(([taskId, value]) => {
      const task = readTaskStoreTask(taskId, value);
      return task ? [[taskId, task]] : [];
    }),
  );

type RelativeDatePatternConfig = {
  pattern: string;
  options?: string;
  offset?: number;
  offsetGroup?: number;
  weekdayGroup?: number;
};

type TranslationBundle = {
  app: { initialTaskListName: string };
  datePatterns?: {
    relative?: RelativeDatePatternConfig[];
    weekdays?: Record<string, number | undefined>;
  };
  pinPrefixes?: string[];
};

export const getTranslationBundle = (language: Language): TranslationBundle =>
  (i18next.getResourceBundle(language, "translation") ??
    i18next.getResourceBundle(
      DEFAULT_LANGUAGE,
      "translation",
    )) as TranslationBundle;

export type ResolvedTaskSettings = {
  autoSort: boolean;
  language: ReturnType<typeof normalizeLanguage>;
  taskInsertPosition: "bottom" | "top";
};

const SPACE_OR_END = String.raw`(?:[\s\u3000]|$)`;

const DIGIT_MAP: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

type DatePattern = {
  regex: RegExp;
  getOffset?: (match: RegExpMatchArray) => number | null;
  getDate?: (match: RegExpMatchArray) => Date | null;
};

const normalizeDigits = (value: string): string =>
  value.replace(/[٠-٩۰-۹०-९]/g, (char) => DIGIT_MAP[char] ?? char);

export const formatDate = (date: Date): string => {
  const y = String(date.getFullYear()).padStart(4, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getNextWeekdayOffset = (
  targetDay: number,
  currentDay: number,
): number => {
  const diff = targetDay - currentDay;
  return diff >= 0 ? diff : diff + 7;
};

const NUMERIC_PATTERNS: DatePattern[] = [
  {
    regex: new RegExp(
      String.raw`^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})${SPACE_OR_END}`,
    ),
    getDate: (match) =>
      parseTaskDateValue(
        `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`,
      ) ?? null,
  },
  {
    regex: new RegExp(String.raw`^(\d{1,2})[-/.](\d{1,2})${SPACE_OR_END}`),
    getDate: (match) => {
      const now = new Date();
      const currentYear = now.getFullYear();
      const monthDay = `${match[1].padStart(2, "0")}-${match[2].padStart(2, "0")}`;
      const date = parseTaskDateValue(`${currentYear}-${monthDay}`);
      if (!date) return null;
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return date < today
        ? (parseTaskDateValue(`${currentYear + 1}-${monthDay}`) ?? null)
        : date;
    },
  },
];

const relativePatternsCache = new Map<Language, DatePattern[]>();

const getRelativePatterns = (language: Language): DatePattern[] => {
  const cached = relativePatternsCache.get(language);
  if (cached) return cached;
  const datePatterns =
    language === "en"
      ? englishDatePatterns
      : getTranslationBundle(language).datePatterns;
  const patterns: RelativeDatePatternConfig[] = datePatterns?.relative ?? [];
  const weekdays: Record<string, number | undefined> =
    datePatterns?.weekdays ?? {};
  const lowerWeekdays: Record<string, number | undefined> = Object.fromEntries(
    Object.entries(weekdays).map(([k, v]): [string, number | undefined] => [
      k.toLowerCase(),
      v,
    ]),
  );

  const result = patterns.map((p) => ({
    regex: new RegExp(p.pattern, p.options || ""),
    getOffset: (match: RegExpMatchArray) => {
      if (p.offset !== undefined) return p.offset;
      if (p.offsetGroup !== undefined)
        return Number.parseInt(match[p.offsetGroup], 10);
      if (p.weekdayGroup !== undefined) {
        const target =
          weekdays[match[p.weekdayGroup]] ??
          lowerWeekdays[match[p.weekdayGroup].toLowerCase()];
        if (target === undefined) return null;
        return getNextWeekdayOffset(target, new Date().getDay());
      }
      return null;
    },
  }));
  if (language === "en" || i18next.hasResourceBundle(language, "translation")) {
    relativePatternsCache.set(language, result);
  }
  return result;
};

const GLOBAL_PIN_PREFIXES = ["pin", "pinned"] as const;

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

const pinPrefixRegexCache = new Map<Language, RegExp>();

const getPinPrefixRegex = (language: Language): RegExp => {
  const cached = pinPrefixRegexCache.get(language);
  if (cached) return cached;
  const bundle = getTranslationBundle(language);
  const tokens = Array.from(
    new Set([...GLOBAL_PIN_PREFIXES, ...(bundle.pinPrefixes ?? [])]),
  ).sort((left, right) => right.length - left.length);
  const result = new RegExp(
    String.raw`^(?:${tokens.map(escapeRegex).join("|")})(?=\s|$)`,
    "iu",
  );
  if (i18next.hasResourceBundle(language, "translation")) {
    pinPrefixRegexCache.set(language, result);
  }
  return result;
};

const parsePinPrefix = (
  text: string,
  language: Language,
): { text: string; pinnedFromInput: boolean } => {
  const source = text.trimStart();
  if (!source) return { text: source, pinnedFromInput: false };
  const match = source.match(getPinPrefixRegex(language));
  if (!match) return { text: source, pinnedFromInput: false };
  return {
    text: source.substring(match[0].length).trimStart(),
    pinnedFromInput: true,
  };
};

const resolveDateFromPattern = (
  source: string,
  patterns: DatePattern[],
): { targetDate: Date; matchedLength: number } | null => {
  for (const pattern of patterns) {
    const match = source.match(pattern.regex);
    if (!match) continue;
    if (pattern.getDate) {
      const date = pattern.getDate(match);
      if (date) {
        return { targetDate: date, matchedLength: match[0].length };
      }
      continue;
    }
    if (pattern.getOffset) {
      const offset = pattern.getOffset(match);
      if (offset === null || !Number.isSafeInteger(offset)) continue;
      const date = new Date();
      date.setDate(date.getDate() + offset);
      const year = date.getFullYear();
      if (Number.isNaN(date.getTime()) || year < 1 || year > 9999) continue;
      return { targetDate: date, matchedLength: match[0].length };
    }
  }
  return null;
};

function parseDateFromText(
  text: string,
  language: Language = "ja",
): { date: string | null; text: string } {
  const source = text.trimStart();
  if (!source) {
    return { date: null, text: source };
  }
  const normalized = normalizeDigits(source);
  const resolvedLanguage = normalizeLanguage(language);
  const numericParsed = resolveDateFromPattern(normalized, NUMERIC_PATTERNS);
  if (numericParsed) {
    return {
      date: formatDate(numericParsed.targetDate),
      text: source.substring(numericParsed.matchedLength).trimStart(),
    };
  }
  const relativePatternSets: DatePattern[][] = [
    getRelativePatterns(resolvedLanguage),
  ];
  if (resolvedLanguage !== "en") {
    relativePatternSets.push(getRelativePatterns("en"));
  }
  for (const patterns of relativePatternSets) {
    const languageParsed = resolveDateFromPattern(normalized, patterns);
    if (!languageParsed) {
      continue;
    }
    return {
      date: formatDate(languageParsed.targetDate),
      text: source.substring(languageParsed.matchedLength).trimStart(),
    };
  }
  return { date: null, text };
}

export function resolveTaskSheetInput(
  values: { text: string; date: string; pinned: boolean },
  language: Language,
  currentTask?: Pick<Task, "text" | "date" | "pinned">,
): { text: string; textChanged: boolean; date: string; pinned: boolean } {
  if (currentTask && values.text.trim() === currentTask.text.trim()) {
    return {
      text: currentTask.text,
      textChanged: false,
      date: values.date,
      pinned: values.pinned,
    };
  }
  const parsed = resolveTaskInput(values.text, language, currentTask);
  return {
    text: parsed.text,
    textChanged: true,
    date: parsed.dateFromInput ?? values.date,
    pinned: values.pinned || parsed.pinnedFromInput,
  };
}

export const REMINDER_TEXT_MAX_LENGTH = 200;

const DEFAULT_REMINDER_TIME = "09:00";

// 今日の既定時刻を過ぎていたら次の正時、23 時台は翌日の既定時刻から始める
export const getInitialReminderDateTime = (
  draftDate: string | undefined,
  now: Date,
): { date: Date; time: string } => {
  const date = parseTaskDateValue(draftDate) ?? now;
  if (formatDate(date) !== formatDate(now) || now.getHours() < 9) {
    return { date, time: DEFAULT_REMINDER_TIME };
  }
  if (now.getHours() === 23) {
    return {
      date: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
      time: DEFAULT_REMINDER_TIME,
    };
  }
  return {
    date,
    time: `${String(now.getHours() + 1).padStart(2, "0")}:00`,
  };
};

export const truncateReminderText = (text: string) =>
  text.slice(0, REMINDER_TEXT_MAX_LENGTH).replace(/[\uD800-\uDBFF]$/, "");

export const getChangedTaskFields = (
  previous: Pick<Task, "text" | "date" | "pinned">,
  next: Pick<Task, "text" | "date" | "pinned">,
): string[] =>
  (["text", "date", "pinned"] as const).filter(
    (field) => previous[field] !== next[field],
  );

export function resolveTaskInput(
  text: string,
  language: Language,
  currentTask?: Pick<Task, "text" | "date" | "pinned">,
): {
  text: string;
  date: string;
  dateFromInput: string | null;
  pinned: boolean;
  pinnedChanged: boolean;
  pinnedFromInput: boolean;
} {
  let remaining = text.trimStart();
  let date: string | null = null;
  let pinnedFromInput = false;
  let parsedPin = false;
  let parsedDate = false;

  for (let index = 0; index < 2; index += 1) {
    if (!parsedPin) {
      const pinParsed = parsePinPrefix(remaining, language);
      if (pinParsed.pinnedFromInput) {
        remaining = pinParsed.text;
        pinnedFromInput = true;
        parsedPin = true;
        continue;
      }
    }

    if (!parsedDate) {
      const dateParsed = parseDateFromText(remaining, language);
      if (dateParsed.date !== null) {
        remaining = dateParsed.text;
        date = dateParsed.date;
        parsedDate = true;
        continue;
      }
    }

    break;
  }

  const parsedText = remaining.trim();
  if (currentTask) {
    const pinned = pinnedFromInput ? true : currentTask.pinned;
    return {
      text:
        parsedText ||
        (date === null && !pinnedFromInput ? "" : currentTask.text),
      date: date ?? currentTask.date,
      dateFromInput: date,
      pinned,
      pinnedChanged: pinned !== currentTask.pinned,
      pinnedFromInput,
    };
  }
  return {
    text: parsedText,
    date: date ?? "",
    dateFromInput: date,
    pinned: pinnedFromInput,
    pinnedChanged: pinnedFromInput,
    pinnedFromInput,
  };
}

export function assertTaskListStore(data: unknown, id: string): TaskListStore {
  if (!isRecord(data)) throw new Error("TaskList not found");
  const tasks = isRecord(data.tasks) ? data.tasks : null;
  if (
    !isSafeId(id) ||
    data.id !== id ||
    typeof data.name !== "string" ||
    tasks === null ||
    !Array.isArray(data.history) ||
    (data.shareCode != null && typeof data.shareCode !== "string") ||
    (data.background != null && typeof data.background !== "string") ||
    typeof data.memberCount !== "number" ||
    !Number.isInteger(data.memberCount) ||
    data.memberCount < 1 ||
    !Array.isArray(data.memberKeys) ||
    !data.memberKeys.every((value) => typeof value === "string") ||
    typeof data.createdAt !== "number" ||
    !Number.isFinite(data.createdAt) ||
    typeof data.updatedAt !== "number" ||
    !Number.isFinite(data.updatedAt)
  ) {
    throw new Error("TaskList data is malformed");
  }
  return {
    id,
    name: data.name,
    tasks: readTaskStoreTasks(tasks),
    // 共有メンバーが書いた文字列以外の要素でリスト全体を捨てないよう、要素単位で除外する
    history: data.history.filter(
      (value): value is string => typeof value === "string",
    ),
    shareCode: typeof data.shareCode === "string" ? data.shareCode : null,
    background: typeof data.background === "string" ? data.background : null,
    memberCount: data.memberCount,
    memberKeys: data.memberKeys,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export function assertTaskListOrderStore(data: unknown): TaskListOrderStore {
  if (!isRecord(data)) throw new Error("TaskListOrder not found");
  if (
    typeof data.createdAt !== "number" ||
    !Number.isFinite(data.createdAt) ||
    typeof data.updatedAt !== "number" ||
    !Number.isFinite(data.updatedAt)
  ) {
    throw new Error("TaskListOrder data is malformed");
  }
  const result: TaskListOrderStore = {
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
  for (const [taskListId, value] of Object.entries(data)) {
    if (
      TASK_LIST_ORDER_METADATA_KEYS.has(taskListId) ||
      !isSafeId(taskListId)
    ) {
      continue;
    }
    if (
      !isRecord(value) ||
      typeof value.order !== "number" ||
      !Number.isFinite(value.order)
    ) {
      continue;
    }
    result[taskListId] = { order: value.order };
  }
  return result;
}

export function assertShareCodeStore(
  data: unknown,
  shareCode: string,
): { taskListId: string; createdAt: number; preview: TaskListStore | null } {
  if (
    !isRecord(data) ||
    typeof data.taskListId !== "string" ||
    !isSafeId(data.taskListId) ||
    typeof data.createdAt !== "number" ||
    !Number.isFinite(data.createdAt)
  ) {
    throw new Error("ShareCode data is malformed");
  }
  const preview = data.preview;
  if (preview === undefined) {
    return {
      taskListId: data.taskListId,
      createdAt: data.createdAt,
      preview: null,
    };
  }
  if (
    !isRecord(preview) ||
    typeof preview.name !== "string" ||
    !isRecord(preview.tasks) ||
    (preview.background !== null && typeof preview.background !== "string") ||
    typeof preview.syncedAt !== "number"
  ) {
    throw new Error("ShareCode preview is malformed");
  }
  return {
    taskListId: data.taskListId,
    createdAt: data.createdAt,
    preview: {
      id: data.taskListId,
      name: preview.name,
      tasks: readTaskStoreTasks(preview.tasks),
      history: [],
      shareCode,
      background: preview.background,
      memberCount: 1,
      memberKeys: [],
      createdAt: data.createdAt,
      updatedAt: preview.syncedAt,
    },
  };
}

const shareCodePattern = /^[A-Z0-9]{8}$/;

export const normalizeShareCode = (shareCode: string): string | null => {
  const normalized = shareCode.trim().toUpperCase();
  return shareCodePattern.test(normalized) ? normalized : null;
};

export const normalizeShareCodeInput = (input: string): string | null => {
  const value = input.trim();
  return normalizeShareCode(
    URL.canParse(value)
      ? (new URL(value).searchParams.get("code") ?? "")
      : value,
  );
};

export function compareStringIds(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export function getAutoSortedTasks(
  tasks: TaskListStoreTask[],
): TaskListStoreTask[] {
  return assignTaskOrders(
    [...tasks].sort(
      (a, b) =>
        getTaskDisplayGroup(a) - getTaskDisplayGroup(b) ||
        compareStringIds(a.date || "9999-12-31", b.date || "9999-12-31") ||
        a.order - b.order ||
        compareStringIds(a.id, b.id),
    ),
  );
}

// 並びを保ったまま、書き換える task が最少になるように order を割り当てる。
// 最長増加部分列の order は変えず、残りへ前後の中間値を入れる。小数の精度が足りないときだけ全件を連番に戻す
function assignTaskOrders(tasks: TaskListStoreTask[]): TaskListStoreTask[] {
  const tails: number[] = [];
  const previous: number[] = [];
  tasks.forEach((task, index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (tasks[tails[middle]].order < task.order) low = middle + 1;
      else high = middle;
    }
    previous.push(low > 0 ? tails[low - 1] : -1);
    tails[low] = index;
  });
  const kept = new Set<number>();
  for (
    let index = tails[tails.length - 1] ?? -1;
    index >= 0;
    index = previous[index]
  ) {
    kept.add(index);
  }

  const orders = tasks.map((task) => task.order);
  let start = 0;
  while (start < orders.length) {
    if (kept.has(start)) {
      start += 1;
      continue;
    }
    let end = start;
    while (end < orders.length && !kept.has(end)) end += 1;
    const count = end - start;
    const lower = start > 0 ? orders[start - 1] : null;
    const upper = end < orders.length ? orders[end] : null;
    for (let offset = 1; offset <= count; offset += 1) {
      orders[start + offset - 1] =
        lower === null
          ? (upper ?? count + 1) - (count + 1 - offset)
          : upper === null
            ? lower + offset
            : lower + ((upper - lower) * offset) / (count + 1);
    }
    start = end;
  }
  const isIncreasing = orders.every(
    (order, index) =>
      Number.isFinite(order) && (index === 0 || orders[index - 1] < order),
  );
  return tasks.map((task, index) => ({
    ...task,
    order: isIncreasing ? orders[index] : index + 1,
  }));
}

function getTaskDisplayGroup(
  task: Pick<TaskListStoreTask, "completed" | "pinned">,
) {
  if (task.completed) return 2;
  return task.pinned ? 0 : 1;
}

export function hasTaskContent(
  task: Pick<TaskListStoreTask, "date" | "pinned" | "text">,
) {
  return task.text.trim().length > 0 || Boolean(task.date) || task.pinned;
}

export function getOrderedTasks(
  taskList: Pick<TaskListStore, "tasks">,
  displayOrder = false,
): TaskListStoreTask[] {
  return Object.values(taskList.tasks)
    .filter(hasTaskContent)
    .sort((a, b) => {
      const groupDifference = displayOrder
        ? getTaskDisplayGroup(a) - getTaskDisplayGroup(b)
        : 0;
      return (
        groupDifference || a.order - b.order || compareStringIds(a.id, b.id)
      );
    });
}

export const toTask = ({ id, text, completed, date, pinned }: Task): Task => ({
  id,
  text,
  completed,
  date,
  pinned,
});

export const withSequentialOrder = (tasks: Task[]): TaskListStoreTask[] =>
  tasks.map((task, index) => ({ ...task, order: index + 1 }));

export function getDisplayOrderedTaskArray(
  tasks: Task[],
  autoSort: boolean,
): Task[] {
  if (!autoSort) return tasks;
  return getOrderedTasks(
    {
      tasks: Object.fromEntries(
        withSequentialOrder(tasks).map((task) => [task.id, task]),
      ),
    },
    true,
  ).map(toTask);
}

export function canReorderTasks(
  first: Pick<TaskListStoreTask, "completed" | "date" | "pinned">,
  second: Pick<TaskListStoreTask, "completed" | "date" | "pinned">,
  autoSort: boolean,
) {
  return (
    !autoSort ||
    (getTaskDisplayGroup(first) === getTaskDisplayGroup(second) &&
      first.date === second.date)
  );
}

export function reorderTasksByIds(
  tasks: TaskListStoreTask[],
  orderedTaskIds: string[],
  autoSort: boolean,
): TaskListStoreTask[] | null {
  if (
    tasks.length !== orderedTaskIds.length ||
    new Set(orderedTaskIds).size !== tasks.length
  ) {
    return null;
  }
  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const nextTasks = orderedTaskIds.flatMap(
    (taskId) => tasksById.get(taskId) ?? [],
  );
  if (
    nextTasks.length !== tasks.length ||
    nextTasks.some(
      (task, index) => !canReorderTasks(task, tasks[index], autoSort),
    )
  ) {
    return null;
  }
  return assignTaskOrders(nextTasks);
}

export function getSortedTasks(
  tasks: TaskListStoreTask[],
  settings: ResolvedTaskSettings,
): TaskListStoreTask[] {
  return settings.autoSort
    ? getAutoSortedTasks(tasks)
    : assignTaskOrders(tasks);
}

export function holdTaskPositions<T extends { id: string }>(
  tasks: T[],
  heldIndexes: ReadonlyMap<string, number> | null,
): T[] {
  if (!heldIndexes || heldIndexes.size === 0) return tasks;
  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const heldTasks = [...heldIndexes]
    .flatMap(([taskId, index]) => {
      const task = tasksById.get(taskId);
      return task ? [{ task, index }] : [];
    })
    .sort((left, right) => left.index - right.index);
  if (heldTasks.length === 0) return tasks;
  const result = tasks.filter((task) => !heldIndexes.has(task.id));
  for (const { task, index } of heldTasks) {
    result.splice(Math.min(index, result.length), 0, task);
  }
  return result;
}

const MAX_TASK_HISTORY_ENTRIES = 300;

export function buildHistory(
  taskList: TaskListStore,
  newText: string,
  oldText?: string,
): string[] {
  const candidate = newText.trim();
  if (!candidate) return taskList.history;
  const trimmedOldText = oldText?.trim();
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of [candidate, ...taskList.history]) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    if (trimmedOldText && trimmed === trimmedOldText) continue;
    const normalized = trimmed.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(trimmed);
    if (result.length >= MAX_TASK_HISTORY_ENTRIES) break;
  }
  return result;
}

const TASK_STORE_FIELDS = [
  "text",
  "completed",
  "date",
  "order",
  "pinned",
] as const;

// tasks の差分を field path で書く。previousTasks にあって tasks にない task は削除する
export function buildTaskUpdateData(
  previousTasks: TaskListStoreTask[],
  tasks: TaskListStoreTask[],
): Record<string, unknown> {
  const updates: Record<string, unknown> = {};
  const previousById = new Map(previousTasks.map((task) => [task.id, task]));
  const nextTaskIds = new Set(tasks.map((task) => task.id));
  for (const task of previousTasks) {
    if (!nextTaskIds.has(task.id)) updates[`tasks.${task.id}`] = deleteField();
  }
  for (const task of tasks) {
    const previous = previousById.get(task.id);
    if (!previous) {
      updates[`tasks.${task.id}`] = task;
      continue;
    }
    for (const field of TASK_STORE_FIELDS) {
      if (previous[field] !== task[field]) {
        updates[`tasks.${task.id}.${field}`] = task[field];
      }
    }
  }
  return updates;
}

export const parseTaskDateValue = (
  value: string | undefined,
): Date | undefined => {
  if (!value) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1) return undefined;

  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return undefined;
  }
  return date;
};

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const SHA256_INIT = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
  0x1f83d9ab, 0x5be0cd19,
]);

const rotr = (value: number, shift: number): number =>
  (value >>> shift) | (value << (32 - shift));

const sha256HexFallback = (bytes: Uint8Array): string => {
  const bitLength = bytes.length * 8;
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false);
  view.setUint32(paddedLength - 4, bitLength >>> 0, false);

  const hash = new Uint32Array(SHA256_INIT);
  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    hash[0] = (hash[0] + a) >>> 0;
    hash[1] = (hash[1] + b) >>> 0;
    hash[2] = (hash[2] + c) >>> 0;
    hash[3] = (hash[3] + d) >>> 0;
    hash[4] = (hash[4] + e) >>> 0;
    hash[5] = (hash[5] + f) >>> 0;
    hash[6] = (hash[6] + g) >>> 0;
    hash[7] = (hash[7] + h) >>> 0;
  }
  return Array.from(hash, (word) => word.toString(16).padStart(8, "0")).join(
    "",
  );
};

export const sha256Hex = async (
  value: string,
  subtle: SubtleCrypto | undefined = globalThis.crypto?.subtle,
): Promise<string> => {
  const bytes = new TextEncoder().encode(value);
  if (subtle) {
    const digest = await subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  }
  return sha256HexFallback(bytes);
};

export const generateUuid = (): string => {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
};
