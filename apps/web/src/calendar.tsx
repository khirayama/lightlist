import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  useMemo,
} from "react";
import type { FocusEvent } from "react";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import {
  type ResolvedTaskSettings,
  type Task,
  type TaskList,
  compareStringIds,
  formatDate,
  generateUuid,
  getDisplayOrderedTaskArray,
  holdTaskPositions,
  getChangedTaskFields,
  hasTaskContent,
  normalizeLanguage,
  parseTaskDateValue,
  resolveTaskSheetInput,
} from "./model";
import { resolveErrorMessage } from "./i18n";
import { logAppEvent } from "./firebase";
import {
  COMPLETION_SETTLE_MS,
  TASK_EXIT_MS,
  addTask,
  moveTask,
  updateTask,
  waitForTaskListMutations,
} from "./sync";
import { triggerHaptic, useUser } from "./state";
import {
  Alert,
  AppIcon,
  BUTTON_TONAL_CLASS,
  CALENDAR_DOT_COMPONENTS,
  Calendar,
  CompletionCircle,
  CalendarDotColorsContext,
  type CalendarDotColors,
  Dialog,
  NO_CALENDAR_DOT_COLORS,
  formatMonthKey,
  getAdjacentRowControl,
  getTaskDateFormatter,
  useRetainedWhileClosing,
  TaskListDot,
  TaskStateNotice,
} from "./ui";
import {
  ReminderSheetContent,
  ReminderBell,
  useTaskReminder,
  type ReminderDraft,
  useReminderNotifications,
} from "./reminders";
import { TaskSheetContent, type TaskSheetSubmitValues } from "./task-list";

type DatedTask = {
  taskListId: string;
  taskListName: string;
  taskListBackground: string | null;
  task: Task;
  dateValue: Date | null;
  dateKey: string;
  taskListIndex: number;
  taskIndex: number;
};

const getDatedTaskId = (task: DatedTask): string =>
  `${task.taskListId}:${task.task.id}`;

function toDatedTask(
  taskList: TaskList,
  task: Task,
  taskListIndex: number,
  taskIndex: number,
): DatedTask {
  const dateValue = parseTaskDateValue(task.date) ?? null;
  return {
    taskListId: taskList.id,
    taskListName: taskList.name,
    taskListBackground: taskList.background,
    task,
    dateValue,
    dateKey: dateValue ? formatDate(dateValue) : "",
    taskListIndex,
    taskIndex,
  };
}

type OptimisticDatedTaskOverride = {
  revision: number;
  task: DatedTask | null;
};

type CalendarTaskItemProps = {
  task: DatedTask;
  showDate: boolean;
  onOpenTaskList: (taskListId: string) => void;
  onSelectDate: (date: Date) => void;
  onToggleComplete: (task: DatedTask) => void;
  onOpenActions: (task: DatedTask) => void;
  onRegisterRef: (taskId: string, element: HTMLDivElement | null) => void;
  isHighlighted: boolean;
  isExiting: boolean;
};

const CalendarTaskItem = memo(function CalendarTaskItem({
  task,
  showDate,
  onOpenTaskList,
  onSelectDate,
  onToggleComplete,
  onOpenActions,
  onRegisterRef,
  isHighlighted,
  isExiting,
}: CalendarTaskItemProps) {
  const { t, i18n } = useTranslation();
  const language = normalizeLanguage(i18n.language);
  const dateDisplayValue = useMemo(() => {
    if (!task.dateValue) return null;
    return getTaskDateFormatter(language).format(task.dateValue);
  }, [language, task.dateValue]);
  const taskLabel =
    task.task.text.trim() || dateDisplayValue || t("pages.tasklist.noDate");
  const textClassName = clsx(
    "ll-calendar-task-text ll-task-text-wrap ll-flex ll-rounded-md ll-text-start ll-font-medium",
    task.task.completed
      ? "ll-muted-text"
      : "ll-text-gray-900 ll-dark-text-gray-50",
  );
  const textContent = (
    <span className="ll-min-w-0">
      <span className="ll-task-strike">{task.task.text}</span>
    </span>
  );

  const datedTaskId = `${task.taskListId}:${task.task.id}`;
  const handleRef = useCallback(
    (element: HTMLDivElement | null) => onRegisterRef(datedTaskId, element),
    [datedTaskId, onRegisterRef],
  );
  const handleToggle = useCallback(
    () => onToggleComplete(task),
    [onToggleComplete, task],
  );
  const handleOpenActions = useCallback(
    () => onOpenActions(task),
    [onOpenActions, task],
  );

  return (
    <div
      ref={handleRef}
      data-highlighted={isHighlighted ? "true" : undefined}
      className={clsx("ll-calendar-task-row", isExiting && "ll-anim-task-exit")}
    >
      <div className="ll-calendar-task-content">
        <div className="ll-calendar-task-check ll-relative ll-flex ll-h-12 ll-w-12 ll-justify-center">
          <input
            type="checkbox"
            checked={task.task.completed}
            onChange={handleToggle}
            aria-label={taskLabel}
            className="ll-peer ll-absolute ll-inset-0 ll-z-10 ll-h-full ll-w-full ll-cursor-pointer ll-opacity-0"
          />
          <CompletionCircle completed={task.task.completed} />
        </div>
        <div className="ll-calendar-task-body">
          {task.dateValue ? (
            <button
              type="button"
              data-completed={task.task.completed ? "true" : undefined}
              aria-label={task.task.text.trim() ? undefined : taskLabel}
              onClick={() => {
                const dateValue = task.dateValue;
                if (dateValue) onSelectDate(dateValue);
              }}
              className={clsx(
                textClassName,
                "ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-ring",
              )}
            >
              {textContent}
            </button>
          ) : (
            <div
              data-completed={task.task.completed ? "true" : undefined}
              className={textClassName}
            >
              {textContent}
            </div>
          )}
          <div className="ll-calendar-task-subline">
            {showDate && task.dateValue && dateDisplayValue ? (
              <button
                type="button"
                onClick={() => {
                  if (task.dateValue) onSelectDate(task.dateValue);
                }}
                className="ll-flex ll-items-center ll-gap-1 ll-rounded-md ll-text-xs ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-ring"
              >
                {dateDisplayValue}
                <ReminderBell taskKey={getDatedTaskId(task)} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onOpenTaskList(task.taskListId)}
              className="ll-calendar-task-list-button ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-ring"
            >
              <TaskListDot color={task.taskListBackground} />
              <span className="ll-min-w-0 ll-truncate ll-text-xs ll-font-medium">
                {task.taskListName}
              </span>
            </button>
          </div>
        </div>
        <button
          type="button"
          aria-label={`${t("a11y.editTask")}, ${taskLabel}`}
          title={t("a11y.editTask")}
          onClick={handleOpenActions}
          className="ll-calendar-task-edit ll-pressable ll-muted-icon ll-flex ll-h-12 ll-w-12 ll-justify-center ll-rounded-lg ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-ring"
        >
          <AppIcon name="edit" size={20} aria-hidden="true" focusable="false" />
        </button>
      </div>
    </div>
  );
});

type CalendarScreenProps = {
  showCompactHeaderOffset?: boolean;
  isLoading: boolean;
  hasLoadError: boolean;
  taskLists: TaskList[];
  taskSettings: ResolvedTaskSettings;
  defaultTaskListId: string | null;
  onSelectTaskList: (taskListId: string) => void;
};

export function CalendarScreen({
  showCompactHeaderOffset = false,
  isLoading,
  hasLoadError,
  taskLists,
  taskSettings,
  defaultTaskListId,
  onSelectTaskList,
}: CalendarScreenProps) {
  const { t, i18n } = useTranslation();
  const uid = useUser()?.uid ?? null;
  const {
    notificationsEnabled,
    error: reminderNotificationError,
    enableNotifications,
  } = useReminderNotifications(uid);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<
    Date | undefined
  >(undefined);
  const [displayedMonth, setDisplayedMonth] = useState<Date>(() => new Date());
  const [taskSheet, setTaskSheet] = useState<
    { mode: "add"; date: Date } | { mode: "edit"; task: DatedTask } | null
  >(null);
  const { shown: shownTaskSheet, openKey: taskSheetKey } =
    useRetainedWhileClosing(taskSheet);
  const sourceTaskKey =
    shownTaskSheet?.mode === "edit" ? getDatedTaskId(shownTaskSheet.task) : "";
  const reminder = useTaskReminder(sourceTaskKey);
  const [reminderDraft, setReminderDraft] = useState<ReminderDraft | null>(
    null,
  );
  const { shown: shownReminderDraft, openKey: reminderDraftKey } =
    useRetainedWhileClosing(reminderDraft);
  const [taskSheetSaving, setTaskSheetSaving] = useState(false);
  const [taskSheetError, setTaskSheetError] = useState<string | null>(null);
  const [optimisticDatedTasks, setOptimisticDatedTasks] = useState<DatedTask[]>(
    [],
  );
  const [optimisticDatedTaskOverrides, setOptimisticDatedTaskOverrides] =
    useState<Record<string, OptimisticDatedTaskOverride>>({});
  const [exitingCalendarTaskIds, setExitingCalendarTaskIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [updateError, setUpdateError] = useState<string | null>(null);
  const taskScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const calendarAsideRef = useRef<HTMLDivElement | null>(null);
  const calendarAddButtonRef = useRef<HTMLButtonElement | null>(null);
  const datedTaskRefs = useRef<Record<string, HTMLDivElement>>({});
  const optimisticDatedTaskRevisionRef = useRef(0);

  const toInsertedDatedTask = (taskList: TaskList, task: Task) =>
    toDatedTask(
      taskList,
      task,
      taskLists.findIndex((entry) => entry.id === taskList.id),
      taskSettings.taskInsertPosition === "top" ? -1 : taskList.tasks.length,
    );

  const nextOptimisticDatedTaskRevision = () => {
    optimisticDatedTaskRevisionRef.current += 1;
    return optimisticDatedTaskRevisionRef.current;
  };

  const clearOptimisticDatedTaskOverrides = (
    taskIds: string[],
    revision: number,
  ) => {
    setOptimisticDatedTaskOverrides((current) => {
      const next = { ...current };
      taskIds.forEach((taskId) => {
        if (next[taskId]?.revision === revision) {
          delete next[taskId];
        }
      });
      return next;
    });
  };

  const completeTask = (task: DatedTask) => {
    if (task.task.completed) return;
    triggerHaptic("light");
    const taskId = getDatedTaskId(task);
    const revision = nextOptimisticDatedTaskRevision();
    logAppEvent("task_update", { fields: "completed" });
    setUpdateError(null);
    setOptimisticDatedTaskOverrides((current) => ({
      ...current,
      [taskId]: {
        revision,
        task: { ...task, task: { ...task.task, completed: true } },
      },
    }));
    const hideCompletedTask = async () => {
      await new Promise((resolve) => setTimeout(resolve, COMPLETION_SETTLE_MS));
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setExitingCalendarTaskIds((current) => new Set(current).add(taskId));
        await new Promise((resolve) => setTimeout(resolve, TASK_EXIT_MS));
      }
      const row = datedTaskRefs.current[taskId];
      if (row?.contains(document.activeElement)) {
        (getAdjacentRowControl(row) ?? calendarAddButtonRef.current)?.focus();
      }
      setOptimisticDatedTaskOverrides((current) =>
        current[taskId]?.revision === revision
          ? { ...current, [taskId]: { revision, task: null } }
          : current,
      );
      setExitingCalendarTaskIds((current) => {
        const next = new Set(current);
        next.delete(taskId);
        return next;
      });
    };
    void Promise.all([
      updateTask(
        task.taskListId,
        task.task.id,
        { completed: true },
        taskSettings,
      )
        .then(() => waitForTaskListMutations([task.taskListId]))
        .catch((error) =>
          setUpdateError(resolveErrorMessage(error, t, "common.error")),
        ),
      hideCompletedTask(),
    ]).then(() => {
      clearOptimisticDatedTaskOverrides([taskId], revision);
    });
  };

  const handleTaskSheetSubmit = (values: TaskSheetSubmitValues) => {
    if (!taskSheet || taskSheetSaving) return;
    setTaskSheetSaving(true);
    setTaskSheetError(null);
    if (taskSheet.mode === "add") {
      const targetTaskList = taskLists.find(
        (taskList) => taskList.id === values.taskListId,
      );
      if (!targetTaskList) {
        setTaskSheetSaving(false);
        return;
      }
      const input = resolveTaskSheetInput(values, taskSettings.language);
      if (!input.text.trim() && !input.date && !input.pinned) {
        setTaskSheetSaving(false);
        return;
      }
      triggerHaptic("light");
      const taskId = generateUuid();
      const optimisticTask = toInsertedDatedTask(targetTaskList, {
        id: taskId,
        text: input.text,
        completed: false,
        date: parseTaskDateValue(input.date) ? input.date : "",
        pinned: input.pinned,
      });
      setOptimisticDatedTasks((current) => [...current, optimisticTask]);
      const clearOptimisticTask = () => {
        setOptimisticDatedTasks((current) =>
          current.includes(optimisticTask)
            ? current.filter((task) => task !== optimisticTask)
            : current,
        );
      };
      void addTask(targetTaskList.id, values.text, taskSettings, {
        taskId,
        date: input.date,
        pinned: input.pinned,
        onCommitFailure: clearOptimisticTask,
      })
        .then(() => {
          logAppEvent("task_add", { has_date: Boolean(input.date) });
          setTaskSheet(null);
        })
        .catch((error) => {
          clearOptimisticTask();
          setTaskSheetError(resolveErrorMessage(error, t, "common.error"));
        })
        .finally(() => setTaskSheetSaving(false));
      return;
    }
    const editedTask = taskSheet.task;
    const isMove = values.taskListId !== editedTask.taskListId;
    const targetTaskList = taskLists.find(
      (taskList) => taskList.id === values.taskListId,
    );
    const input = resolveTaskSheetInput(
      values,
      taskSettings.language,
      editedTask.task,
    );
    const nextDateValue = parseTaskDateValue(input.date) ?? null;
    const nextTask: Task = {
      ...editedTask.task,
      text: input.text,
      date: nextDateValue ? input.date : "",
      pinned: input.pinned,
    };
    const taskUpdates = {
      ...(input.textChanged ? { text: values.text } : {}),
      date: nextTask.date,
      pinned: nextTask.pinned,
    };
    const shouldKeepTask = hasTaskContent(nextTask);
    const changedFields = getChangedTaskFields(editedTask.task, nextTask);
    if (isMove && shouldKeepTask) changedFields.push("taskList");
    triggerHaptic("light");
    if (changedFields.length === 0) {
      setTaskSheetSaving(false);
      setTaskSheet(null);
      return;
    }
    const sourceTaskId = getDatedTaskId(editedTask);
    const revision = nextOptimisticDatedTaskRevision();
    const optimisticOverrides: Record<string, OptimisticDatedTaskOverride> = {
      [sourceTaskId]: {
        revision,
        task:
          isMove || !shouldKeepTask
            ? null
            : {
                ...editedTask,
                task: nextTask,
                dateValue: nextDateValue,
                dateKey: nextTask.date,
              },
      },
    };
    if (targetTaskList && isMove && shouldKeepTask) {
      const movedTask = toInsertedDatedTask(targetTaskList, nextTask);
      optimisticOverrides[getDatedTaskId(movedTask)] = {
        revision,
        task: movedTask,
      };
    }
    const optimisticOverrideIds = Object.keys(optimisticOverrides);
    setOptimisticDatedTaskOverrides((current) => ({
      ...current,
      ...optimisticOverrides,
    }));
    logAppEvent("task_update", { fields: changedFields.join(",") });
    const taskWrite = isMove
      ? moveTask(
          editedTask.taskListId,
          values.taskListId,
          editedTask.task.id,
          taskUpdates,
          taskSettings,
        )
      : updateTask(
          editedTask.taskListId,
          editedTask.task.id,
          taskUpdates,
          taskSettings,
        );
    void taskWrite
      .then(() => {
        setTaskSheet(null);
        void waitForTaskListMutations([
          editedTask.taskListId,
          values.taskListId,
        ]).then(() =>
          clearOptimisticDatedTaskOverrides(optimisticOverrideIds, revision),
        );
      })
      .catch((error) => {
        clearOptimisticDatedTaskOverrides(optimisticOverrideIds, revision);
        setTaskSheetError(resolveErrorMessage(error, t, "common.error"));
      })
      .finally(() => setTaskSheetSaving(false));
  };

  useEffect(() => {
    setOptimisticDatedTasks((current) => {
      if (current.length === 0) return current;
      const next = current.filter(
        (optimisticTask) =>
          !taskLists.some(
            (taskList) =>
              taskList.id === optimisticTask.taskListId &&
              taskList.tasks.some((task) => task.id === optimisticTask.task.id),
          ),
      );
      return next.length === current.length ? current : next;
    });
  }, [taskLists]);

  const datedTasks = useMemo<DatedTask[]>(() => {
    const flattened: DatedTask[] = [];
    const overrides = Object.values(optimisticDatedTaskOverrides);
    for (const [taskListIndex, taskList] of taskLists.entries()) {
      // 完了した行は、消えるまで元の位置に保つ
      const heldIndexes = new Map(
        overrides.flatMap(({ task }) =>
          task?.task.completed && task.taskListId === taskList.id
            ? [[task.task.id, task.taskIndex] as const]
            : [],
        ),
      );
      const orderedTasks = holdTaskPositions(
        getDisplayOrderedTaskArray(taskList.tasks, taskSettings.autoSort),
        heldIndexes,
      );
      for (const [taskIndex, task] of orderedTasks.entries()) {
        if (task.completed) continue;
        flattened.push(toDatedTask(taskList, task, taskListIndex, taskIndex));
      }
    }
    if (optimisticDatedTasks.length > 0) {
      const loadedTaskIds = new Set(flattened.map(getDatedTaskId));
      for (const task of optimisticDatedTasks) {
        if (!loadedTaskIds.has(getDatedTaskId(task))) flattened.push(task);
      }
    }
    const visible = overrides.length
      ? flattened.filter(
          (task) =>
            !Object.hasOwn(optimisticDatedTaskOverrides, getDatedTaskId(task)),
        )
      : flattened;
    for (const { task } of overrides) {
      if (task) visible.push(task);
    }
    visible.sort(
      (left, right) =>
        Number(right.task.pinned) - Number(left.task.pinned) ||
        compareStringIds(
          left.dateKey || "9999-12-31",
          right.dateKey || "9999-12-31",
        ) ||
        left.taskListIndex - right.taskListIndex ||
        left.taskIndex - right.taskIndex,
    );
    return visible;
  }, [
    optimisticDatedTaskOverrides,
    optimisticDatedTasks,
    taskLists,
    taskSettings.autoSort,
  ]);

  // 月ごとに、タスクのある日付と日付ごとのリスト色（最大 3 色）を集計する
  const calendarDotColorsByMonth = useMemo(() => {
    const byMonth: Record<string, CalendarDotColors> = {};
    for (const task of datedTasks) {
      if (!task.dateValue) continue;
      const dotColors = (byMonth[formatMonthKey(task.dateValue)] ??= {});
      const colors = dotColors[task.dateKey];
      if (!colors) {
        dotColors[task.dateKey] = [task.taskListBackground];
      } else if (
        colors.length < 3 &&
        !colors.includes(task.taskListBackground)
      ) {
        colors.push(task.taskListBackground);
      }
    }
    return byMonth;
  }, [datedTasks]);

  const [pendingScrollDateKey, setPendingScrollDateKey] = useState<
    string | null
  >(null);
  const selectedCalendarDateKey = useMemo(
    () => (selectedCalendarDate ? formatDate(selectedCalendarDate) : null),
    [selectedCalendarDate],
  );

  const displayedMonthKey = formatMonthKey(displayedMonth);
  const visibleDatedTasks = useMemo(
    () =>
      datedTasks.filter(
        (task) =>
          task.dateKey === "" || task.dateKey.startsWith(displayedMonthKey),
      ),
    [datedTasks, displayedMonthKey],
  );

  const { pinnedTasks, dateGroups, undatedTasks } = useMemo(() => {
    const pinned: DatedTask[] = [];
    const groupsByDate = new Map<
      string,
      { dateKey: string; label: string; tasks: DatedTask[] }
    >();
    const undated: DatedTask[] = [];
    const formatter = getTaskDateFormatter(i18n.language);
    for (const task of visibleDatedTasks) {
      if (task.task.pinned) {
        pinned.push(task);
      } else if (task.dateValue) {
        let group = groupsByDate.get(task.dateKey);
        if (!group) {
          group = {
            dateKey: task.dateKey,
            label: formatter.format(task.dateValue),
            tasks: [],
          };
          groupsByDate.set(task.dateKey, group);
        }
        group.tasks.push(task);
      } else {
        undated.push(task);
      }
    }
    return {
      pinnedTasks: pinned,
      dateGroups: Array.from(groupsByDate.values()),
      undatedTasks: undated,
    };
  }, [i18n.language, visibleDatedTasks]);

  const scrollToTaskForDateKey = useCallback(
    (dateKey: string, tasksInMonth: DatedTask[]) => {
      const targetTask =
        tasksInMonth.find(
          (task) => !task.task.pinned && task.dateKey === dateKey,
        ) ?? tasksInMonth.find((task) => task.dateKey === dateKey);
      if (!targetTask) return false;
      const targetElement = datedTaskRefs.current[getDatedTaskId(targetTask)];
      if (!targetElement) return false;

      requestAnimationFrame(() => {
        const container = taskScrollContainerRef.current;
        if (!container) return;
        const containerRect = container.getBoundingClientRect();
        const targetRect = targetElement.getBoundingClientRect();
        const asideRect = calendarAsideRef.current?.getBoundingClientRect();
        const visibleTop =
          asideRect &&
          asideRect.left < targetRect.right &&
          asideRect.right > targetRect.left
            ? Math.max(containerRect.top, asideRect.bottom)
            : containerRect.top;
        const top =
          targetRect.top +
          targetRect.height / 2 -
          (visibleTop + containerRect.bottom) / 2;

        container.scrollTo({
          top: container.scrollTop + top,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "auto"
            : "smooth",
        });
      });
      return true;
    },
    [],
  );

  useEffect(() => {
    if (!pendingScrollDateKey) return;
    setPendingScrollDateKey(null);
    scrollToTaskForDateKey(pendingScrollDateKey, visibleDatedTasks);
  }, [pendingScrollDateKey, scrollToTaskForDateKey, visibleDatedTasks]);

  // sticky の月カレンダーに隠れない位置まで、ブラウザがフォーカス先をスクロールするようにする
  const keepFocusBelowCalendar = (event: FocusEvent<HTMLElement>) => {
    const container = taskScrollContainerRef.current;
    const aside = calendarAsideRef.current?.getBoundingClientRect();
    if (!container || !aside) return;
    const isBesideList =
      aside.right <= event.currentTarget.getBoundingClientRect().left ||
      aside.left >= event.currentTarget.getBoundingClientRect().right;
    container.style.scrollPaddingTop = isBesideList ? "" : `${aside.height}px`;
  };

  const handleSelectCalendarDate = (
    next: Date | undefined,
    tasksInMonth: DatedTask[],
  ) => {
    const previousKey = selectedCalendarDate
      ? formatDate(selectedCalendarDate)
      : null;
    const nextKey = next ? formatDate(next) : null;
    if (previousKey !== nextKey) triggerHaptic("selection");
    setSelectedCalendarDate(next);
    if (!next) return;
    const dateKey = formatDate(next);
    const nextMonthKey = formatMonthKey(next);
    if (nextMonthKey !== displayedMonthKey) {
      setDisplayedMonth(new Date(next.getFullYear(), next.getMonth(), 1));
      setPendingScrollDateKey(dateKey);
      return;
    }
    scrollToTaskForDateKey(dateKey, tasksInMonth);
  };
  const calendarDotColors =
    calendarDotColorsByMonth[displayedMonthKey] ?? NO_CALENDAR_DOT_COLORS;

  const handleOpenCalendarTaskActions = useCallback((task: DatedTask) => {
    setTaskSheet({ mode: "edit", task });
    setTaskSheetError(null);
  }, []);

  const registerDatedTaskRef = useCallback(
    (taskId: string, element: HTMLDivElement | null) => {
      if (element) {
        datedTaskRefs.current[taskId] = element;
      } else {
        delete datedTaskRefs.current[taskId];
      }
    },
    [],
  );

  const renderCalendarTask = (task: DatedTask, showDate: boolean) => {
    const taskId = getDatedTaskId(task);
    return (
      <CalendarTaskItem
        key={taskId}
        task={task}
        showDate={showDate}
        onOpenTaskList={onSelectTaskList}
        onSelectDate={(date) =>
          handleSelectCalendarDate(date, visibleDatedTasks)
        }
        onToggleComplete={completeTask}
        onOpenActions={handleOpenCalendarTaskActions}
        isHighlighted={selectedCalendarDateKey === task.dateKey}
        isExiting={exitingCalendarTaskIds.has(taskId)}
        onRegisterRef={registerDatedTaskRef}
      />
    );
  };

  return (
    <section className="ll-flex ll-h-full ll-min-h-0 ll-flex-col ll-bg-gray-50 ll-dark-bg-gray-950">
      <div className="ll-flex ll-h-full ll-min-h-0 ll-flex-col">
        {showCompactHeaderOffset ? (
          <div className="ll-h-14 ll-shrink-0" />
        ) : null}
        <div
          ref={taskScrollContainerRef}
          className={clsx(
            "ll-min-h-0 ll-flex-1 ll-overflow-y-auto",
            showCompactHeaderOffset
              ? "ll-px-4 ll-safe-pb-6"
              : "ll-calendar-page",
          )}
        >
          {showCompactHeaderOffset ? null : (
            <header className="ll-page-header ll-calendar-header">
              <h1 className="ll-page-title">{t("app.calendar")}</h1>
            </header>
          )}
          <div className="ll-calendar-layout">
            <div
              ref={calendarAsideRef}
              className="ll-calendar-layout-aside ll-w-full"
            >
              <CalendarDotColorsContext.Provider value={calendarDotColors}>
                <Calendar
                  className="ll-w-full"
                  mode="single"
                  selected={selectedCalendarDate}
                  onSelect={(next) =>
                    handleSelectCalendarDate(next, visibleDatedTasks)
                  }
                  month={displayedMonth}
                  onMonthChange={(newMonth) => {
                    setDisplayedMonth(newMonth);
                    setSelectedCalendarDate(undefined);
                  }}
                  components={CALENDAR_DOT_COMPONENTS}
                  dotLabel={t("a11y.hasTasks")}
                />
              </CalendarDotColorsContext.Provider>
              <button
                ref={calendarAddButtonRef}
                type="button"
                onClick={() => {
                  setTaskSheet({
                    mode: "add",
                    date: selectedCalendarDate ?? new Date(),
                  });
                  setTaskSheetError(null);
                }}
                className={clsx(BUTTON_TONAL_CLASS, "ll-mt-2 ll-w-full")}
              >
                <AppIcon
                  name="add"
                  size={20}
                  aria-hidden="true"
                  focusable="false"
                />
                {selectedCalendarDate
                  ? `${getTaskDateFormatter(i18n.language).format(
                      selectedCalendarDate,
                    )} · ${t("a11y.addTask")}`
                  : t("a11y.addTask")}
              </button>
            </div>
            <div
              className="ll-calendar-task-list"
              onFocusCapture={keepFocusBelowCalendar}
            >
              {reminderNotificationError ? (
                <div className="ll-p-4">
                  <Alert variant="error">{reminderNotificationError}</Alert>
                </div>
              ) : null}
              {updateError ? (
                <div className="ll-p-4">
                  <Alert variant="error">{updateError}</Alert>
                </div>
              ) : null}
              {visibleDatedTasks.length > 0 ? (
                <>
                  {pinnedTasks.length > 0 ? (
                    <>
                      <h2 className="ll-calendar-group-label">
                        {t("pages.tasklist.pinned")}
                      </h2>
                      {pinnedTasks.map((task) =>
                        renderCalendarTask(task, true),
                      )}
                    </>
                  ) : null}
                  {dateGroups.map((group) => (
                    <Fragment key={group.dateKey}>
                      <h2 className="ll-calendar-group-label">{group.label}</h2>
                      {group.tasks.map((task) =>
                        renderCalendarTask(task, false),
                      )}
                    </Fragment>
                  ))}
                  {undatedTasks.length > 0 ? (
                    <>
                      <h2 className="ll-calendar-group-label">
                        {t("pages.tasklist.noDate")}
                      </h2>
                      {undatedTasks.map((task) =>
                        renderCalendarTask(task, false),
                      )}
                    </>
                  ) : null}
                </>
              ) : isLoading ? (
                <div
                  className="ll-task-state ll-muted-text"
                  role="status"
                  aria-busy="true"
                >
                  <div
                    className="ll-w-full ll-flex ll-flex-col ll-gap-2"
                    aria-hidden="true"
                  >
                    {[0, 1, 2].map((index) => (
                      <div
                        key={index}
                        className="ll-flex ll-h-10 ll-items-center ll-gap-3"
                      >
                        <div className="ll-h-5 ll-w-5 ll-animate-pulse ll-rounded-full ll-bg-gray-300 ll-dark-bg-gray-700" />
                        <div className="ll-loading-task-text ll-w-40 ll-animate-pulse ll-rounded ll-bg-gray-300 ll-dark-bg-gray-700" />
                      </div>
                    ))}
                  </div>
                  <p className="ll-loading-label">{t("common.loading")}</p>
                </div>
              ) : hasLoadError ? (
                <Alert variant="error">{t("app.loadError")}</Alert>
              ) : (
                <TaskStateNotice
                  icon="calendar-today"
                  titleKey={
                    taskLists.length
                      ? "app.calendarNoDatedTasks"
                      : "app.emptyState"
                  }
                  hintKey={
                    taskLists.length
                      ? "app.calendarEmptyHint"
                      : "app.emptyStateHint"
                  }
                />
              )}
            </div>
          </div>
        </div>
      </div>
      <Dialog
        open={taskSheet !== null}
        onOpenChange={(open: boolean) => {
          if (!open && !taskSheetSaving) {
            setTaskSheet(null);
            setTaskSheetError(null);
          }
        }}
      >
        {shownTaskSheet ? (
          <TaskSheetContent
            key={taskSheetKey}
            mode={shownTaskSheet.mode}
            taskLists={taskLists}
            initialTaskListId={
              shownTaskSheet.mode === "add"
                ? ((
                    taskLists.find(
                      (taskList) => taskList.id === defaultTaskListId,
                    ) ?? taskLists[0]
                  )?.id ?? "")
                : shownTaskSheet.task.taskListId
            }
            initialText={
              shownTaskSheet.mode === "add" ? "" : shownTaskSheet.task.task.text
            }
            initialPinned={
              shownTaskSheet.mode === "add"
                ? false
                : shownTaskSheet.task.task.pinned
            }
            initialDate={
              shownTaskSheet.mode === "add"
                ? shownTaskSheet.date
                : (parseTaskDateValue(shownTaskSheet.task.task.date) ?? null)
            }
            submitting={taskSheetSaving}
            error={taskSheetError}
            onSubmit={handleTaskSheetSubmit}
            reminder={reminder}
            onAddReminder={
              uid
                ? (draft) => {
                    setTaskSheet(null);
                    setTaskSheetError(null);
                    setReminderDraft({ ...draft, sourceTaskKey, reminder });
                  }
                : undefined
            }
          />
        ) : null}
      </Dialog>
      <Dialog
        open={reminderDraft !== null}
        onOpenChange={(open: boolean) => {
          if (!open) setReminderDraft(null);
        }}
      >
        {shownReminderDraft && uid ? (
          <ReminderSheetContent
            key={reminderDraftKey}
            reminder={shownReminderDraft.reminder}
            draft={shownReminderDraft}
            language={taskSettings.language}
            uid={uid}
            onClose={() => setReminderDraft(null)}
            requestNotifications={
              notificationsEnabled ? undefined : enableNotifications
            }
          />
        ) : null}
      </Dialog>
    </section>
  );
}
