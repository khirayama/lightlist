import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useMemo,
  useDeferredValue,
  memo,
  useLayoutEffect,
  lazy,
  Suspense,
} from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { DragDropProvider } from "@dnd-kit/react";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import {
  type ResolvedTaskSettings,
  type Task,
  type TaskInsertPosition,
  type TaskList,
  generateUuid,
  canReorderTasks,
  formatDate,
  getAutoSortedTasks,
  getDisplayOrderedTaskArray,
  getChangedTaskFields,
  hasTaskContent,
  holdTaskPositions,
  normalizeLanguage,
  normalizeShareCode,
  parseTaskDateValue,
  resolveTaskInput,
  toTask,
  withSequentialOrder,
} from "./model";
import { resolveErrorMessage } from "./i18n";
import { logAppEvent } from "./firebase";
import {
  COMPLETION_SETTLE_MS,
  TASK_EXIT_MS,
  addTask,
  deleteCompletedTasks,
  deleteTaskList,
  generateShareCode,
  removeShareCode,
  sortTasks,
  taskListMutationQueues,
  updateTask,
  updateTaskList,
  updateTasksOrder,
  waitForTaskListMutations,
} from "./sync";
import { triggerHaptic, useUser } from "./state";
import {
  ActionSheetContent,
  Alert,
  AppIcon,
  BUTTON_DANGER_CLASS,
  BUTTON_GHOST_CLASS,
  BUTTON_PRIMARY_CLASS,
  BUTTON_SECONDARY_CLASS,
  Calendar,
  ConfirmDialog,
  ConnectionRequiredNote,
  CompletionCircle,
  CopiedStatus,
  CopyLabel,
  Dialog,
  DialogTrigger,
  ICON_BUTTON_CLASS,
  SORTABLE_MODIFIERS,
  TASK_SORTABLE_SENSORS,
  TaskListFields,
  buildDndAccessibility,
  focusMainContent,
  getAdjacentRowControl,
  getTaskDateFormatter,
  rememberFocus,
  resolveTaskListBackground,
  useIsOnline,
  useRetainedWhileClosing,
  useToday,
  TaskListDot,
  TaskSheetHeader,
  TaskStateNotice,
} from "./ui";
import {
  ReminderSheetContent,
  ReminderBell,
  useTaskReminder,
  type ReminderDraft,
  type ReminderValues,
  useReminderNotifications,
} from "./reminders";

function TaskItemComponent({
  reminderKey,
  task,
  todayKey,
  index,
  canEdit,
  isEditing,
  editingText,
  animateEnter,
  isExiting,
  onEditingTextChange,
  onEditStart,
  onEditEnd,
  onEditCancel,
  onToggle,
  onOpenTaskActions,
  onDragInteractionChange,
}: {
  reminderKey: string | null;
  task: Task;
  todayKey: string;
  index: number;
  canEdit: boolean;
  isEditing: boolean;
  editingText: string;
  animateEnter: boolean;
  isExiting: boolean;
  onEditingTextChange: (text: string) => void;
  onEditStart: (task: Task) => void;
  onEditEnd: (task: Task, text?: string) => void;
  onEditCancel: (task: Task) => void;
  onToggle: (task: Task) => void;
  onOpenTaskActions?: (task: Task, trigger: HTMLButtonElement | null) => void;
  onDragInteractionChange?: (active: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const { ref, handleRef, isDragging } = useSortable({
    id: task.id,
    index,
    disabled: !canEdit,
    transition: {
      duration: 220,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      idle: true,
    },
  });
  const style = {
    scale: isDragging ? "1.03" : undefined,
    opacity: isDragging ? 0.8 : 1,
  };
  const [isHandlePointerDown, setIsHandlePointerDown] = useState(false);
  const animateEnterRef = useRef(animateEnter);
  const actionButtonRef = useRef<HTMLButtonElement | null>(null);
  const editInputRef = useRef<HTMLTextAreaElement | null>(null);
  const textButtonRef = useRef<HTMLButtonElement | null>(null);
  const returnsFocusRef = useRef(false);
  const selectedDate = parseTaskDateValue(task.date);
  const setDateLabel = t("pages.tasklist.setDate");
  const dateDisplayValue = selectedDate
    ? getTaskDateFormatter(i18n.language).format(selectedDate)
    : null;
  const isDue = !task.completed && task.date <= todayKey;
  const dateTitle = dateDisplayValue
    ? `${setDateLabel}: ${dateDisplayValue}`
    : setDateLabel;
  const taskActionLabel = task.pinned
    ? t("pages.tasklist.unpinTask")
    : dateTitle;
  const taskName =
    task.text.trim() || (dateDisplayValue ?? t("pages.tasklist.noDate"));
  const textToneClassName = task.completed
    ? "ll-font-medium ll-muted-text"
    : clsx(
        "ll-text-gray-900 ll-dark-text-gray-50",
        task.pinned ? "ll-font-bold" : "ll-font-medium",
      );
  const textClassName = clsx(
    "ll-task-row-text ll-task-text-wrap ll-flex ll-min-w-0 ll-w-full ll-text-start ll-leading-7",
    textToneClassName,
  );
  const textContent = (
    <span className="ll-min-w-0">
      <span className="ll-task-strike">{task.text}</span>
    </span>
  );

  useEffect(() => {
    if (!isHandlePointerDown) return;
    const release = () => setIsHandlePointerDown(false);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    return () => {
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
    };
  }, [isHandlePointerDown]);

  useEffect(() => {
    onDragInteractionChange?.(isHandlePointerDown || isDragging);
  }, [isDragging, isHandlePointerDown, onDragInteractionChange]);

  useEffect(
    () => () => {
      onDragInteractionChange?.(false);
    },
    [onDragInteractionChange],
  );

  useEffect(() => {
    if (!isEditing) {
      if (returnsFocusRef.current) textButtonRef.current?.focus();
      returnsFocusRef.current = false;
      return;
    }
    const input = editInputRef.current;
    if (!input) return;
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }, [isEditing]);

  useLayoutEffect(() => {
    if (!isEditing) return;
    const input = editInputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight}px`;
  }, [isEditing, editingText]);

  return (
    <div
      ref={ref}
      style={style}
      className={clsx(
        "ll-task-row ll-flex ll-gap-0",
        dateDisplayValue ? "ll-task-row-with-date" : null,
        animateEnterRef.current && "ll-anim-task-enter",
        isExiting && "ll-anim-task-exit",
      )}
    >
      {canEdit ? (
        <button
          ref={handleRef}
          title={t("app.dragHint")}
          aria-label={`${t("app.dragHint")}, ${taskName}`}
          type="button"
          onPointerDown={(event) => {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            setIsHandlePointerDown(true);
          }}
          className="ll-task-row-handle ll-muted-icon ll-flex ll-h-12 ll-w-12 ll-shrink-0 ll-touch-none ll-items-center ll-justify-center ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2"
        >
          <AppIcon
            name="drag-indicator"
            size={20}
            aria-hidden="true"
            focusable="false"
          />
        </button>
      ) : null}
      <div className="ll-relative ll-flex ll-h-12 ll-w-12 ll-shrink-0 ll-items-center ll-justify-center">
        <input
          type="checkbox"
          checked={task.completed}
          disabled={!canEdit}
          onChange={() => onToggle(task)}
          aria-label={taskName}
          className={clsx(
            "ll-peer ll-absolute ll-inset-0 ll-z-10 ll-h-full ll-w-full ll-opacity-0",
            canEdit && "ll-cursor-pointer",
          )}
        />
        <CompletionCircle completed={task.completed} />
      </div>
      <div
        className={clsx(
          "ll-task-row-content ll-flex ll-min-w-0 ll-flex-1 ll-flex-col",
          !dateDisplayValue && "ll-justify-center",
          dateDisplayValue && "ll-task-row-content-with-date",
        )}
      >
        {dateDisplayValue ? (
          <div
            className={clsx(
              "ll-task-row-date ll-gap-1 ll-flex ll-h-5 ll-items-center ll-text-start ll-text-xs ll-leading-none",
              isDue
                ? "ll-font-semibold ll-text-gray-900 ll-dark-text-gray-50"
                : "ll-muted-text",
            )}
          >
            {dateDisplayValue}
            {reminderKey && <ReminderBell taskKey={reminderKey} />}
          </div>
        ) : null}
        {isEditing && canEdit ? (
          <textarea
            ref={editInputRef}
            aria-label={t("a11y.editTask")}
            rows={1}
            enterKeyHint="done"
            value={editingText}
            onChange={(event) =>
              onEditingTextChange(event.target.value.replace(/\r?\n/g, " "))
            }
            onBlur={() => {
              returnsFocusRef.current = false;
              onEditEnd(task);
            }}
            onKeyDown={(event) => {
              if (isImeKeyEvent(event)) return;
              if (event.key === "Enter") {
                event.preventDefault();
                returnsFocusRef.current = true;
                onEditEnd(task);
              }
              if (event.key === "Escape") {
                event.preventDefault();
                returnsFocusRef.current = true;
                onEditCancel(task);
              }
            }}
            autoFocus
            className={clsx(
              "ll-task-row-edit ll-task-text-wrap ll-min-w-0 ll-w-full ll-bg-transparent ll-leading-7 ll-focus-outline-none",
              textToneClassName,
              task.completed && "ll-line-through",
            )}
          />
        ) : canEdit ? (
          <button
            ref={textButtonRef}
            type="button"
            data-completed={task.completed ? "true" : undefined}
            data-task-text=""
            aria-label={task.text.trim() ? undefined : taskName}
            onClick={() => onEditStart(task)}
            className={clsx(
              textClassName,
              "ll-cursor-pointer ll-border-0 ll-bg-transparent ll-p-0 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-ring",
              !task.completed && "ll-underline-offset-4 ll-hover-underline",
            )}
          >
            {textContent}
          </button>
        ) : (
          <div
            data-completed={task.completed ? "true" : undefined}
            data-task-text=""
            className={textClassName}
          >
            {textContent}
          </div>
        )}
      </div>
      {canEdit ? (
        <button
          ref={actionButtonRef}
          type="button"
          aria-label={[taskActionLabel, task.text.trim()]
            .filter(Boolean)
            .join(", ")}
          title={taskActionLabel}
          onClick={() => onOpenTaskActions?.(task, actionButtonRef.current)}
          className="ll-pressable ll-icon-btn ll-muted-icon ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-ring"
        >
          <AppIcon
            name={task.pinned ? "push-pin" : "calendar-today"}
            size={20}
            aria-hidden="true"
            focusable="false"
          />
        </button>
      ) : null}
    </div>
  );
}

// 共有 QR は共有 sheet を開くまで使わないため別 chunk にする
const QRCodeSVG = lazy(() =>
  import("qrcode.react").then((module) => ({ default: module.QRCodeSVG })),
);
const TaskItem = memo(TaskItemComponent);

function AllTasksCompletedNotice({ animate }: { animate: boolean }) {
  const animateRef = useRef(animate);
  return (
    <div className={animateRef.current ? "ll-anim-pop" : undefined}>
      <TaskStateNotice
        icon="check"
        titleKey="pages.tasklist.allCompleted"
        hintKey="pages.tasklist.allCompletedHint"
      />
    </div>
  );
}

// Safari は変換確定の Enter を compositionend の後に keyCode 229 で送る
const isImeKeyEvent = (event: KeyboardEvent): boolean =>
  event.nativeEvent.isComposing || event.keyCode === 229;

function EditTaskListDialog({
  taskList,
  isActive,
  onActivate,
  onDeleted,
  canDelete = true,
}: {
  taskList: TaskList;
  isActive: boolean;
  onActivate?: (taskListId: string) => void;
  onDeleted?: () => void;
  canDelete?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(taskList.name);
  const [background, setBackground] = useState<string | null>(
    taskList.background,
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = () => {
    setShowDeleteConfirm(false);
    setDeleting(true);
    setError(null);
    void deleteTaskList(taskList.id)
      .then(() => {
        logAppEvent("task_list_delete");
        setOpen(false);
        onDeleted?.();
      })
      .catch((deleteError) =>
        setError(resolveErrorMessage(deleteError, t, "common.error")),
      )
      .finally(() => setDeleting(false));
  };

  return (
    <Dialog
      open={isActive && open}
      onOpenChange={(nextOpen: boolean) => {
        setOpen(nextOpen);
        if (nextOpen) {
          onActivate?.(taskList.id);
          setName(taskList.name);
          setBackground(taskList.background);
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          onClick={() => onActivate?.(taskList.id)}
          className={ICON_BUTTON_CLASS}
          aria-label={t("taskList.editDetails")}
          title={t("taskList.editDetails")}
        >
          <AppIcon name="edit" size={22} aria-hidden="true" focusable="false" />
          <span className="ll-sr-only">{t("taskList.editDetails")}</span>
        </button>
      </DialogTrigger>
      <ActionSheetContent title={t("taskList.editTitle")}>
        <form
          className="ll-flex ll-min-h-0 ll-flex-1 ll-flex-col ll-gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim() || saving || deleting) return;
            const updates = {
              ...(name.trim() !== taskList.name ? { name: name.trim() } : {}),
              ...(background !== taskList.background ? { background } : {}),
            };
            if (Object.keys(updates).length === 0) {
              setOpen(false);
              return;
            }
            setSaving(true);
            void updateTaskList(taskList.id, updates)
              .then(() => setOpen(false))
              .catch((updateError) =>
                setError(resolveErrorMessage(updateError, t, "common.error")),
              )
              .finally(() => setSaving(false));
          }}
        >
          <TaskSheetHeader
            title={t("taskList.editTitle")}
            closeDisabled={saving || deleting}
          />
          <div className="ll-min-h-0 ll-flex-1 ll-overflow-y-auto">
            <div className="ll-flex ll-flex-col ll-gap-4">
              {error ? <Alert variant="error">{error}</Alert> : null}
              <TaskListFields
                name={name}
                onNameChange={setName}
                background={background}
                onBackgroundChange={setBackground}
              />
              {canDelete ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={deleting}
                    className={clsx(
                      BUTTON_DANGER_CLASS,
                      "ll-sheet-start-action",
                    )}
                  >
                    {deleting ? t("common.deleting") : t("taskList.deleteList")}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
          <button
            type="submit"
            disabled={!name.trim() || saving || deleting}
            className={clsx(BUTTON_PRIMARY_CLASS, "ll-w-full ll-shrink-0")}
          >
            {t("taskList.save")}
          </button>
        </form>
        <ConfirmDialog
          isOpen={showDeleteConfirm}
          onClose={() => setShowDeleteConfirm(false)}
          onConfirm={handleDelete}
          title={t("taskList.deleteListConfirm.title")}
          message={t("taskList.deleteListConfirm.message")}
          confirmText={t("auth.button.delete")}
          cancelText={t("common.cancel")}
          isDestructive
          disabled={deleting}
        />
      </ActionSheetContent>
    </Dialog>
  );
}

function ShareTaskListDialog({
  taskList,
  isActive,
  onActivate,
}: {
  taskList: TaskList;
  isActive: boolean;
  onActivate?: (taskListId: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [shareCode, setShareCode] = useState<string | null>(
    taskList.shareCode ? normalizeShareCode(taskList.shareCode) : null,
  );
  const [copiedRequest, setCopiedRequest] = useState(0);
  const copyRequestRef = useRef(0);
  const shareCodeInputId = useId();
  const copySuccess = copiedRequest > 0;
  const [generating, setGenerating] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOnline = useIsOnline();
  const shareUrl = shareCode
    ? `${window.location.origin}/sharecodes/?code=${shareCode}`
    : null;

  useEffect(() => {
    if (!open) return;
    setShareCode(
      taskList.shareCode ? normalizeShareCode(taskList.shareCode) : null,
    );
  }, [taskList.shareCode, open]);

  useEffect(() => {
    setCopiedRequest(0);
    return () => {
      copyRequestRef.current += 1;
    };
  }, [isActive, open, shareCode]);

  useEffect(() => {
    if (copiedRequest === 0) return;
    const timeout = window.setTimeout(() => setCopiedRequest(0), 2000);
    return () => window.clearTimeout(timeout);
  }, [copiedRequest]);

  return (
    <Dialog
      open={isActive && open}
      onOpenChange={(nextOpen: boolean) => {
        setOpen(nextOpen);
        if (nextOpen) {
          onActivate?.(taskList.id);
          setShareCode(
            taskList.shareCode ? normalizeShareCode(taskList.shareCode) : null,
          );
          setCopiedRequest(0);
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          onClick={() => onActivate?.(taskList.id)}
          className={ICON_BUTTON_CLASS}
          aria-label={t("taskList.share")}
          title={t("taskList.share")}
        >
          <AppIcon
            name="share"
            size={22}
            aria-hidden="true"
            focusable="false"
          />
          <span className="ll-sr-only">{t("taskList.share")}</span>
        </button>
      </DialogTrigger>
      <ActionSheetContent
        title={t("taskList.shareTitle")}
        description={t("taskList.shareDescription")}
      >
        <div className="ll-flex ll-min-h-0 ll-flex-1 ll-flex-col ll-gap-3">
          <TaskSheetHeader
            title={t("taskList.shareTitle")}
            closeDisabled={generating || removing}
          />
          <div className="ll-min-h-0 ll-flex-1 ll-overflow-y-auto">
            <div className="ll-flex ll-flex-col ll-gap-4">
              <p className="ll-m-0 ll-text-sm ll-muted-text">
                {t("taskList.shareDescription")}
              </p>
              {error ? <Alert variant="error">{error}</Alert> : null}
              {shareCode && shareUrl ? (
                <div className="ll-flex ll-flex-col ll-items-center ll-gap-2">
                  <span className="ll-field-label">
                    {t("taskList.shareQrCode")}
                  </span>
                  <Suspense
                    fallback={<div className="ll-share-qr-placeholder" />}
                  >
                    <QRCodeSVG
                      value={shareUrl}
                      size={192}
                      marginSize={4}
                      bgColor="#FFFFFF"
                      fgColor="#111827"
                      title={t("taskList.shareQrCode")}
                      className="ll-block ll-rounded-lg ll-bg-white ll-p-3"
                    />
                  </Suspense>
                </div>
              ) : null}
              {shareCode && shareUrl ? (
                <div className="ll-flex ll-flex-col ll-gap-2">
                  <label htmlFor={shareCodeInputId} className="ll-field-label">
                    {t("taskList.shareCode")}
                  </label>
                  <div className="ll-flex ll-gap-2">
                    <input
                      id={shareCodeInputId}
                      type="text"
                      value={shareCode}
                      readOnly
                      className="ll-field ll-font-mono ll-min-w-0"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const request = ++copyRequestRef.current;
                        try {
                          await navigator.clipboard.writeText(shareUrl);
                          if (request === copyRequestRef.current) {
                            setCopiedRequest(request);
                          }
                        } catch {
                          if (request === copyRequestRef.current) {
                            setError(t("common.error"));
                          }
                        }
                      }}
                      className={BUTTON_SECONDARY_CLASS}
                    >
                      <CopyLabel copied={copySuccess} />
                    </button>
                    <CopiedStatus copied={copySuccess} />
                  </div>
                </div>
              ) : null}
              {isOnline ? null : <ConnectionRequiredNote className="" />}
              {shareCode ? (
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      const restoreFocus = rememberFocus();
                      setRemoving(true);
                      setError(null);
                      void removeShareCode(taskList.id)
                        .then(() => {
                          setShareCode(null);
                          logAppEvent("share_code_remove");
                        })
                        .catch((removeError) =>
                          setError(
                            resolveErrorMessage(removeError, t, "common.error"),
                          ),
                        )
                        .finally(() => {
                          setRemoving(false);
                          restoreFocus();
                        });
                    }}
                    disabled={removing || !isOnline}
                    className={clsx(
                      BUTTON_DANGER_CLASS,
                      "ll-sheet-start-action",
                    )}
                  >
                    {removing
                      ? t("common.deleting")
                      : t("taskList.removeShare")}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
          {shareCode ? null : (
            <button
              type="button"
              onClick={() => {
                const restoreFocus = rememberFocus();
                setGenerating(true);
                setError(null);
                void generateShareCode(taskList.id)
                  .then((code) => {
                    setShareCode(code);
                    logAppEvent("share_code_generate");
                  })
                  .catch((generateError) =>
                    setError(
                      resolveErrorMessage(generateError, t, "common.error"),
                    ),
                  )
                  .finally(() => {
                    setGenerating(false);
                    restoreFocus();
                  });
              }}
              disabled={generating || !isOnline}
              className={clsx(BUTTON_PRIMARY_CLASS, "ll-w-full ll-shrink-0")}
            >
              {generating ? t("common.loading") : t("taskList.generateShare")}
            </button>
          )}
        </div>
      </ActionSheetContent>
    </Dialog>
  );
}

function TaskListCardComponent({
  taskList,
  autoSort,
  taskInsertPosition,
  isActive,
  shouldFocusNewTaskInput,
  onNewTaskInputFocusChange,
  onActivate,
  onSortingChange,
  onDragInteractionChange,
  onDeleted,
  canDeleteTaskList = true,
  canManageShareCode = true,
  canEditTasks = true,
  canAddReminders = true,
  activeTaskActionTaskId,
  onOpenTaskAction,
  onCloseTaskAction,
}: {
  taskList: TaskList;
  autoSort: boolean;
  taskInsertPosition: TaskInsertPosition;
  isActive: boolean;
  shouldFocusNewTaskInput: boolean;
  onNewTaskInputFocusChange: (taskListId: string, isFocused: boolean) => void;
  onActivate?: (taskListId: string) => void;
  onSortingChange?: (sorting: boolean) => void;
  onDragInteractionChange?: (active: boolean) => void;
  onDeleted?: () => void;
  canDeleteTaskList?: boolean;
  canManageShareCode?: boolean;
  canEditTasks?: boolean;
  canAddReminders?: boolean;
  activeTaskActionTaskId?: string | null;
  onOpenTaskAction?: (taskListId: string, taskId: string) => void;
  onCloseTaskAction?: (onClosed?: () => void) => void;
}) {
  const { t, i18n } = useTranslation();
  const reactId = useId();
  const resolvedTaskSettings = useMemo<ResolvedTaskSettings>(
    () => ({
      autoSort,
      language: normalizeLanguage(i18n.language),
      taskInsertPosition,
    }),
    [autoSort, i18n.language, taskInsertPosition],
  );
  const todayKey = formatDate(useToday());
  const [taskError, setTaskError] = useState<string | null>(null);
  const showTaskError = (error: unknown) =>
    setTaskError(resolveErrorMessage(error, t, "common.error"));
  const uid = useUser()?.uid ?? null;
  const {
    error: reminderNotificationError,
    notificationsEnabled,
    enableNotifications,
  } = useReminderNotifications(uid);
  const [reminderDraft, setReminderDraft] = useState<ReminderDraft | null>(
    null,
  );
  const { shown: shownReminderDraft, openKey: reminderDraftKey } =
    useRetainedWhileClosing(reminderDraft);
  const [pendingTasks, setPendingTasks] = useState<Task[] | null>(null);
  const pendingTasksRef = useRef<Task[] | null>(null);
  const pendingRevisionRef = useRef(0);
  const orderedTasks = useMemo(
    () => pendingTasks ?? getDisplayOrderedTaskArray(taskList.tasks, autoSort),
    [autoSort, pendingTasks, taskList.tasks],
  );
  const taskListTasksRef = useRef(taskList.tasks);
  taskListTasksRef.current = taskList.tasks;
  const [heldTaskIndexes, setHeldTaskIndexes] = useState<ReadonlyMap<
    string,
    number
  > | null>(null);
  const releaseHeldTasksTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const tasks = useMemo(
    () => holdTaskPositions(orderedTasks, heldTaskIndexes),
    [heldTaskIndexes, orderedTasks],
  );
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskText, setEditingTaskText] = useState("");
  const editingTaskIdRef = useRef<string | null>(null);
  editingTaskIdRef.current = editingTaskId;
  const [newTaskText, setNewTaskText] = useState("");
  const deferredNewTaskText = useDeferredValue(newTaskText);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [addTaskError, setAddTaskError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyHighlightIndex, setHistoryHighlightIndex] = useState(-1);
  const highlightedHistoryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    highlightedHistoryRef.current?.scrollIntoView({ block: "nearest" });
  }, [historyHighlightIndex]);
  const [deleteCompletedPending, setDeleteCompletedPending] = useState(false);
  const [showDeleteCompletedConfirm, setShowDeleteCompletedConfirm] =
    useState(false);
  const [exitingTaskIds, setExitingTaskIds] =
    useState<ReadonlySet<string> | null>(null);
  const knownTaskIdsRef = useRef<ReadonlySet<string> | null>(null);
  const newTaskInputRef = useRef<HTMLInputElement | null>(null);
  const newTaskFormRef = useRef<HTMLFormElement | null>(null);
  const taskActionTriggerRef = useRef<HTMLButtonElement | null>(null);
  const previousTaskActionTaskIdRef = useRef<string | null>(null);

  const handleTaskListClickCapture = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      if (!isInputFocused) return;
      const target = event.target;
      if (target instanceof Node && newTaskFormRef.current?.contains(target)) {
        return;
      }
      newTaskInputRef.current?.blur();
    },
    [isInputFocused],
  );

  useEffect(() => {
    if (isActive && shouldFocusNewTaskInput) {
      newTaskInputRef.current?.focus();
    }
  }, [isActive, shouldFocusNewTaskInput]);

  const normalizePendingTasks = useCallback(
    (nextTasks: Task[], sort = true): Task[] => {
      const tasksWithContent = nextTasks.filter(hasTaskContent);
      return sort && autoSort
        ? getAutoSortedTasks(withSequentialOrder(tasksWithContent)).map(toTask)
        : tasksWithContent.map(toTask);
    },
    [autoSort],
  );

  useEffect(() => {
    if (isActive) return;
    onDragInteractionChange?.(false);
  }, [isActive, onDragInteractionChange]);

  const knownTaskIds = knownTaskIdsRef.current;
  useEffect(() => {
    knownTaskIdsRef.current = new Set(tasks.map((task) => task.id));
  }, [tasks]);

  const releaseHeldTasks = useCallback(() => {
    if (releaseHeldTasksTimerRef.current) {
      clearTimeout(releaseHeldTasksTimerRef.current);
      releaseHeldTasksTimerRef.current = null;
    }
    setHeldTaskIndexes(null);
  }, []);

  useEffect(
    () => () => {
      if (releaseHeldTasksTimerRef.current) {
        clearTimeout(releaseHeldTasksTimerRef.current);
      }
    },
    [],
  );

  const holdTaskPosition = (taskId: string) => {
    const index = tasks.findIndex((task) => task.id === taskId);
    if (index === -1) return;
    setHeldTaskIndexes((current) =>
      current?.has(taskId)
        ? current
        : new Map(current ?? []).set(taskId, index),
    );
    if (releaseHeldTasksTimerRef.current) {
      clearTimeout(releaseHeldTasksTimerRef.current);
    }
    releaseHeldTasksTimerRef.current = setTimeout(() => {
      releaseHeldTasksTimerRef.current = null;
      setHeldTaskIndexes(null);
    }, COMPLETION_SETTLE_MS);
  };

  const applyPendingTasks = useCallback(
    (buildNextTasks: (currentTasks: Task[]) => Task[], sort = true) => {
      const current =
        pendingTasksRef.current ??
        getDisplayOrderedTaskArray(taskListTasksRef.current, autoSort);
      const nextTasks = normalizePendingTasks(buildNextTasks(current), sort);
      pendingTasksRef.current = nextTasks;
      setPendingTasks(nextTasks);
      return nextTasks;
    },
    [autoSort, normalizePendingTasks],
  );

  const runTaskMutation = useCallback(
    async ({
      buildNextTasks,
      sort = true,
      commit,
      onSuccess,
      onError,
    }: {
      buildNextTasks: (currentTasks: Task[]) => Task[];
      sort?: boolean;
      commit: (nextTasks: Task[]) => Promise<void>;
      onSuccess?: () => void;
      onError?: (error: unknown) => void;
    }) => {
      setTaskError(null);
      const revision = pendingRevisionRef.current + 1;
      pendingRevisionRef.current = revision;
      const nextTasks = applyPendingTasks(buildNextTasks, sort);
      try {
        await commit(nextTasks);
        onSuccess?.();
      } catch (error) {
        if (
          pendingRevisionRef.current === revision &&
          !taskListMutationQueues.has(taskList.id)
        ) {
          pendingTasksRef.current = null;
          setPendingTasks(null);
        }
        onError?.(error);
      } finally {
        // 待つ間に同じリストの別の書き込み（リスト名・共有コードなど）が積まれることがあるため、空になるまで待つ
        const releasePending = async () => {
          do {
            await waitForTaskListMutations([taskList.id]);
            await new Promise((resolve) => setTimeout(resolve, 0));
            if (pendingRevisionRef.current !== revision) return;
          } while (taskListMutationQueues.has(taskList.id));
          pendingTasksRef.current = null;
          setPendingTasks(null);
        };
        void releasePending();
      }
    },
    [applyPendingTasks, taskList.id],
  );

  const runTaskMutationRef = useRef(runTaskMutation);
  runTaskMutationRef.current = runTaskMutation;

  const historyOptions = useMemo(() => {
    const input = deferredNewTaskText.trim();
    if (taskList.history.length === 0 || input.length < 2) return [];
    const inputLower = input.toLowerCase();
    const seen = new Set<string>();
    const options: string[] = [];
    for (const candidate of taskList.history) {
      const option = candidate.trim();
      if (option === "") continue;
      const optionLower = option.toLowerCase();
      if (optionLower === inputLower || !optionLower.includes(inputLower)) {
        continue;
      }
      if (seen.has(optionLower)) continue;
      seen.add(optionLower);
      options.push(option);
      if (options.length >= 20) break;
    }
    return options;
  }, [deferredNewTaskText, taskList.history]);

  useEffect(() => {
    if (historyOptions.length === 0) {
      setHistoryOpen(false);
      setHistoryHighlightIndex(-1);
      return;
    }
    setHistoryHighlightIndex((current) =>
      Math.min(current, historyOptions.length - 1),
    );
  }, [historyOptions.length]);

  const completedTaskCount = tasks.filter((task) => task.completed).length;
  const allTasksCompleted =
    tasks.length > 0 && completedTaskCount === tasks.length;
  const allTasksCompletedRef = useRef<boolean | null>(null);
  const animateAllTasksCompleted = allTasksCompletedRef.current === false;
  useEffect(() => {
    allTasksCompletedRef.current = allTasksCompleted;
  }, [allTasksCompleted]);
  const historyListId = `task-history-${reactId.replace(/:/g, "")}`;
  const activeTaskActionTask = useMemo(
    () =>
      activeTaskActionTaskId == null
        ? null
        : (tasks.find((task) => task.id === activeTaskActionTaskId) ?? null),
    [activeTaskActionTaskId, tasks],
  );
  const { shown: shownTaskActionTask } =
    useRetainedWhileClosing(activeTaskActionTask);
  const sourceTaskKey = `${taskList.id}:${shownTaskActionTask?.id}`;
  const reminder = useTaskReminder(sourceTaskKey);
  useEffect(() => {
    const previousTaskActionTaskId = previousTaskActionTaskIdRef.current;
    previousTaskActionTaskIdRef.current = activeTaskActionTaskId ?? null;
    if (previousTaskActionTaskId !== null && activeTaskActionTaskId == null) {
      window.requestAnimationFrame(() => {
        taskActionTriggerRef.current?.focus();
        taskActionTriggerRef.current = null;
      });
    }
  }, [activeTaskActionTaskId]);

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const taskDndAccessibility = useMemo(
    () =>
      buildDndAccessibility(
        t,
        (id) => tasksRef.current.find((task) => task.id === id)?.text ?? "",
      ),
    [t],
  );
  const taskDndPlugins = useCallback(
    <T,>(defaults: T[]) => [...defaults, taskDndAccessibility],
    [taskDndAccessibility],
  );

  const addNewTask = (textToAdd: string, textOnError: string) => {
    const parsed = resolveTaskInput(
      textToAdd,
      normalizeLanguage(i18n.language),
    );
    const optimisticTask = {
      id: generateUuid(),
      text: parsed.text,
      completed: false,
      date: parsed.date,
      pinned: parsed.pinned,
    } satisfies Task;
    if (!hasTaskContent(optimisticTask)) return;
    triggerHaptic("light");
    setHistoryOpen(false);
    setHistoryHighlightIndex(-1);
    setNewTaskText("");
    setAddTaskError(null);
    newTaskInputRef.current?.focus();
    void runTaskMutation({
      buildNextTasks: (currentTasks) =>
        taskInsertPosition === "top"
          ? [optimisticTask, ...currentTasks]
          : [...currentTasks, optimisticTask],
      commit: () =>
        addTask(taskList.id, textToAdd, resolvedTaskSettings, {
          taskId: optimisticTask.id,
        }),
      onSuccess: () => {
        logAppEvent("task_add", { has_date: Boolean(parsed.date) });
      },
      onError: (error) => {
        setNewTaskText((current) => (current === "" ? textOnError : current));
        setAddTaskError(resolveErrorMessage(error, t, "common.error"));
      },
    });
  };

  const updateTaskFromAction = (
    task: Task,
    updates: Partial<Pick<Task, "date" | "pinned">>,
    field: "date" | "pinned",
  ) => {
    if (field === "pinned") triggerHaptic("light");
    void runTaskMutation({
      buildNextTasks: (currentTasks) =>
        currentTasks.map((current) =>
          current.id === task.id ? { ...current, ...updates } : current,
        ),
      commit: () =>
        updateTask(taskList.id, task.id, updates, resolvedTaskSettings),
      onSuccess: () => {
        logAppEvent("task_update", { fields: field });
        onCloseTaskAction?.();
      },
      onError: showTaskError,
    });
  };

  const handleDeleteCompleted = async () => {
    setShowDeleteCompletedConfirm(false);
    if (completedTaskCount === 0) return;
    triggerHaptic("warning");
    setDeleteCompletedPending(true);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setExitingTaskIds(
        new Set(tasks.filter((task) => task.completed).map((task) => task.id)),
      );
      await new Promise((resolve) => setTimeout(resolve, TASK_EXIT_MS));
    }
    await runTaskMutationRef
      .current({
        buildNextTasks: (currentTasks) =>
          currentTasks.filter((task) => !task.completed),
        commit: () => deleteCompletedTasks(taskList.id, resolvedTaskSettings),
        onSuccess: () =>
          logAppEvent("task_delete_completed", {
            count: completedTaskCount,
          }),
        onError: showTaskError,
      })
      .finally(() => {
        setDeleteCompletedPending(false);
        setExitingTaskIds(null);
        // 完了タスクがなくなると削除ボタンが無効になるため、フォーカスの行き先を残す
        requestAnimationFrame(() => {
          if (document.activeElement === document.body) focusMainContent();
        });
      });
  };

  const taskItemHandlers = {
    editEnd: (task: Task, text?: string) => {
      if (editingTaskIdRef.current !== task.id) return;
      const currentText = text ?? editingTaskText;
      if (currentText.trim() === task.text) {
        setEditingTaskId(null);
        return;
      }
      const resolved = resolveTaskInput(
        currentText,
        normalizeLanguage(i18n.language),
        task,
      );
      const changedFields = getChangedTaskFields(task, resolved);
      if (changedFields.length === 0) {
        setEditingTaskId(null);
        return;
      }
      if (!hasTaskContent(resolved)) {
        const row = document.activeElement?.closest(".ll-task-row");
        const nextFocus = row
          ? (getAdjacentRowControl(row) ?? newTaskInputRef.current)
          : null;
        requestAnimationFrame(() => nextFocus?.focus());
      }
      void runTaskMutation({
        buildNextTasks: (currentTasks) =>
          currentTasks.map((currentTask) =>
            currentTask.id === task.id
              ? {
                  ...currentTask,
                  text: resolved.text,
                  date: resolved.date,
                  pinned: resolved.pinnedChanged
                    ? resolved.pinned
                    : currentTask.pinned,
                }
              : currentTask,
          ),
        commit: () =>
          updateTask(
            taskList.id,
            task.id,
            { text: currentText },
            resolvedTaskSettings,
          ),
        onSuccess: () => {
          setEditingTaskId((current) => (current === task.id ? null : current));
          logAppEvent("task_update", { fields: changedFields.join(",") });
        },
        onError: showTaskError,
      });
    },
    editCancel: (task: Task) => {
      setEditingTaskId((current) => (current === task.id ? null : current));
    },
    dragInteractionChange: (active: boolean) => {
      onDragInteractionChange?.(isActive && active);
    },
    toggle: (task: Task) => {
      const currentTask =
        pendingTasksRef.current?.find((current) => current.id === task.id) ??
        task;
      const nextCompleted = !currentTask.completed;
      const sourceTasks = pendingTasksRef.current ?? tasks;
      const completesAll =
        nextCompleted &&
        sourceTasks.every(
          (current) => current.id === task.id || current.completed,
        );
      triggerHaptic(completesAll ? "success" : "light");
      if (autoSort) holdTaskPosition(task.id);
      void runTaskMutation({
        buildNextTasks: (currentTasks) =>
          currentTasks.map((currentTask) =>
            currentTask.id === task.id
              ? { ...currentTask, completed: nextCompleted }
              : currentTask,
          ),
        commit: () =>
          updateTask(
            taskList.id,
            task.id,
            { completed: nextCompleted },
            resolvedTaskSettings,
          ),
        onSuccess: () => logAppEvent("task_update", { fields: "completed" }),
        onError: showTaskError,
      });
    },
    openTaskActions: (task: Task, trigger: HTMLButtonElement | null) => {
      onActivate?.(taskList.id);
      taskActionTriggerRef.current = trigger;
      onOpenTaskAction?.(taskList.id, task.id);
    },
  };
  const taskItemHandlersRef = useRef(taskItemHandlers);
  taskItemHandlersRef.current = taskItemHandlers;
  const handleTaskEditStart = useCallback((task: Task) => {
    setEditingTaskId(task.id);
    setEditingTaskText(task.text);
  }, []);
  const handleTaskEditEnd = useCallback(
    (task: Task, text?: string) =>
      taskItemHandlersRef.current.editEnd(task, text),
    [],
  );
  const handleTaskEditCancel = useCallback(
    (task: Task) => taskItemHandlersRef.current.editCancel(task),
    [],
  );
  const handleTaskDragInteractionChange = useCallback(
    (active: boolean) =>
      taskItemHandlersRef.current.dragInteractionChange(active),
    [],
  );
  const handleTaskToggle = useCallback(
    (task: Task) => taskItemHandlersRef.current.toggle(task),
    [],
  );
  const handleOpenTaskActions = useCallback(
    (task: Task, trigger: HTMLButtonElement | null) =>
      taskItemHandlersRef.current.openTaskActions(task, trigger),
    [],
  );

  return (
    <section
      className={clsx(
        "ll-list-surface ll-min-h-full",
        isActive ? "ll-pointer-events-auto" : "ll-pointer-events-none",
      )}
      onClickCapture={handleTaskListClickCapture}
      data-colored-background={taskList.background ? "true" : undefined}
      style={{
        backgroundColor: taskList.background
          ? resolveTaskListBackground(taskList.background)
          : undefined,
      }}
    >
      <div className="ll-min-h-full ll-px-4">
        <div className="ll-flex ll-flex-col ll-gap-4">
          <div className="ll-flex ll-flex-col ll-gap-4">
            <div className="ll-flex ll-flex-col ll-gap-4">
              <div className="ll-flex ll-min-h-12 ll-items-center ll-justify-between ll-gap-3">
                <h1 className="ll-font-display ll-task-text-wrap ll-m-0 ll-min-w-0 ll-flex-1 ll-text-xl ll-font-semibold">
                  {taskList.name}
                </h1>
                <div className="ll-task-card-actions">
                  {canEditTasks ? (
                    <EditTaskListDialog
                      taskList={taskList}
                      isActive={isActive}
                      onActivate={onActivate}
                      onDeleted={onDeleted}
                      canDelete={canDeleteTaskList}
                    />
                  ) : null}
                  {canManageShareCode ? (
                    <ShareTaskListDialog
                      taskList={taskList}
                      isActive={isActive}
                      onActivate={onActivate}
                    />
                  ) : null}
                </div>
              </div>
              {taskError ? <Alert variant="error">{taskError}</Alert> : null}
              {reminderNotificationError ? (
                <Alert variant="error">{reminderNotificationError}</Alert>
              ) : null}
            </div>
            {canEditTasks ? (
              <>
                <form
                  ref={newTaskFormRef}
                  className="ll-flex ll-items-center"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const textToAdd = newTaskText.trim();
                    if (textToAdd === "") return;
                    addNewTask(textToAdd, textToAdd);
                  }}
                >
                  <div className="ll-relative ll-min-w-0 ll-flex-1">
                    <input
                      ref={newTaskInputRef}
                      type="text"
                      aria-label={t("pages.tasklist.addTaskPlaceholder")}
                      role="combobox"
                      aria-autocomplete="list"
                      aria-haspopup="listbox"
                      aria-controls={
                        historyOpen && historyOptions.length > 0
                          ? historyListId
                          : undefined
                      }
                      aria-activedescendant={
                        historyOpen && historyOptions[historyHighlightIndex]
                          ? `${historyListId}-${historyHighlightIndex}`
                          : undefined
                      }
                      aria-expanded={historyOpen && historyOptions.length > 0}
                      value={newTaskText}
                      onChange={(event) => {
                        setNewTaskText(event.target.value);
                        setAddTaskError(null);
                        setHistoryHighlightIndex(-1);
                        setHistoryOpen(true);
                      }}
                      onFocus={() => {
                        setHistoryHighlightIndex(-1);
                        setHistoryOpen(true);
                        setIsInputFocused(true);
                        onNewTaskInputFocusChange(taskList.id, true);
                      }}
                      onBlur={() => {
                        setHistoryOpen(false);
                        setIsInputFocused(false);
                        onNewTaskInputFocusChange(taskList.id, false);
                      }}
                      onKeyDown={(event) => {
                        if (isImeKeyEvent(event)) return;
                        if (
                          event.key === "ArrowDown" &&
                          historyOpen &&
                          historyOptions.length > 0
                        ) {
                          event.preventDefault();
                          setHistoryHighlightIndex((current) =>
                            Math.min(current + 1, historyOptions.length - 1),
                          );
                          return;
                        }
                        if (
                          event.key === "ArrowUp" &&
                          historyOpen &&
                          historyOptions.length > 0
                        ) {
                          event.preventDefault();
                          setHistoryHighlightIndex((current) =>
                            Math.max(current - 1, -1),
                          );
                          return;
                        }
                        if (
                          event.key === "Enter" &&
                          newTaskText.trim() !== ""
                        ) {
                          event.preventDefault();
                          const selectedHistoryText =
                            historyOptions[historyHighlightIndex];
                          if (selectedHistoryText) {
                            const previousText = newTaskText;
                            addNewTask(selectedHistoryText, previousText);
                            return;
                          }
                          event.currentTarget.form?.requestSubmit();
                        }
                        if (event.key === "Escape") {
                          setHistoryOpen(false);
                          setHistoryHighlightIndex(-1);
                        }
                      }}
                      placeholder={t("pages.tasklist.addTaskPlaceholder")}
                      className="ll-add-task-input ll-w-full ll-rounded-14px ll-px-3x5 ll-py-2x5 ll-disabled-cursor-not-allowed ll-disabled-opacity-60"
                    />
                    {historyOpen && historyOptions.length > 0 ? (
                      <div
                        id={historyListId}
                        role="listbox"
                        aria-label={t("a11y.suggestions")}
                        className="ll-anim-pop ll-absolute ll-left-0 ll-right-0 ll-top-full ll-z-50 ll-mt-1 ll-rounded-xl ll-border ll-border-gray-300 ll-bg-white-b ll-p-1 ll-shadow-lg ll-dark-border-gray-700 ll-dark-bg-gray-900b"
                      >
                        {historyOptions.map((text, index) => (
                          <div
                            key={text}
                            id={`${historyListId}-${index}`}
                            role="option"
                            ref={
                              index === historyHighlightIndex
                                ? highlightedHistoryRef
                                : undefined
                            }
                            aria-selected={index === historyHighlightIndex}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => addNewTask(text, newTaskText)}
                            className={clsx(
                              "ll-cursor-pointer ll-rounded-lg ll-px-3 ll-py-2 ll-text-sm ll-outline-none",
                              index === historyHighlightIndex &&
                                "ll-bg-gray-50 ll-dark-bg-gray-950",
                            )}
                          >
                            {text}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <button
                      type="submit"
                      onMouseDown={(event) => event.preventDefault()}
                      disabled={newTaskText.trim() === ""}
                      aria-label={t("common.add")}
                      title={t("common.add")}
                      className={clsx(
                        "ll-add-task-submit ll-pressable ll-icon-btn ll-text-gray-900 ll-dark-text-gray-50",
                        newTaskText.trim() === ""
                          ? "ll-pointer-events-none ll-opacity-0"
                          : "ll-opacity-100",
                      )}
                    >
                      <AppIcon
                        name="send"
                        size={20}
                        aria-hidden="true"
                        focusable="false"
                      />
                    </button>
                  </div>
                </form>
                {addTaskError ? (
                  <Alert variant="error">{addTaskError}</Alert>
                ) : null}
                {tasks.length > 0 ? (
                  <div className="ll-task-toolbar ll-flex ll-items-center ll-justify-between ll-gap-2">
                    <button
                      type="button"
                      disabled={autoSort || tasks.length < 2}
                      onClick={() => {
                        void runTaskMutation({
                          buildNextTasks: (currentTasks) =>
                            getAutoSortedTasks(
                              withSequentialOrder(currentTasks),
                            ).map(toTask),
                          commit: () => sortTasks(taskList.id),
                          onSuccess: () => logAppEvent("task_sort"),
                          onError: showTaskError,
                        });
                      }}
                      className="ll-pressable ll-task-toolbar-button"
                    >
                      <span className="ll-task-toolbar-icon">
                        <AppIcon
                          name="sort"
                          size={20}
                          aria-hidden="true"
                          focusable="false"
                        />
                      </span>
                      {t("pages.tasklist.sort")}
                    </button>
                    <button
                      type="button"
                      disabled={
                        deleteCompletedPending || completedTaskCount === 0
                      }
                      onClick={() => setShowDeleteCompletedConfirm(true)}
                      className="ll-pressable ll-task-toolbar-button"
                    >
                      {deleteCompletedPending
                        ? t("common.deleting")
                        : t("pages.tasklist.deleteCompleted")}
                      <span className="ll-task-toolbar-icon">
                        <AppIcon
                          name="delete"
                          size={20}
                          aria-hidden="true"
                          focusable="false"
                        />
                      </span>
                    </button>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
          <DragDropProvider
            sensors={TASK_SORTABLE_SENSORS}
            modifiers={SORTABLE_MODIFIERS}
            plugins={taskDndPlugins}
            onBeforeDragStart={releaseHeldTasks}
            onDragStart={(event: DragStartEvent) => {
              triggerHaptic("medium");
              if (typeof event.operation.source?.id === "string") {
                onSortingChange?.(true);
              }
            }}
            onDragEnd={async (event: DragEndEvent) => {
              onSortingChange?.(false);
              if (event.canceled) return;
              const { source } = event.operation;
              if (!isSortable(source) || source.initialIndex === source.index) {
                return;
              }
              const draggedTaskId =
                typeof source.id === "string" ? source.id : null;
              const targetTaskId = tasks[source.index]?.id ?? null;
              if (!draggedTaskId || !targetTaskId) return;
              const draggedTask = tasks.find(
                (task) => task.id === draggedTaskId,
              );
              const targetTask = tasks.find((task) => task.id === targetTaskId);
              if (
                !draggedTask ||
                !targetTask ||
                !canReorderTasks(draggedTask, targetTask, autoSort)
              ) {
                return;
              }
              await runTaskMutation({
                sort: false,
                buildNextTasks: (currentTasks) => {
                  const fromIndex = currentTasks.findIndex(
                    (task) => task.id === draggedTaskId,
                  );
                  const toIndex = currentTasks.findIndex(
                    (task) => task.id === targetTaskId,
                  );
                  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
                    return currentTasks;
                  }
                  const next = [...currentTasks];
                  const [moved] = next.splice(fromIndex, 1);
                  next.splice(toIndex, 0, moved);
                  return next;
                },
                commit: (nextTasks) =>
                  updateTasksOrder(
                    taskList.id,
                    nextTasks.map((task) => task.id),
                    autoSort,
                  ),
                onSuccess: () => {
                  triggerHaptic("selection");
                  logAppEvent("task_reorder");
                },
                onError: showTaskError,
              });
            }}
          >
            {tasks.length === 0 ? (
              <TaskStateNotice
                icon="add"
                titleKey="pages.tasklist.noTasks"
                hintKey={
                  canEditTasks ? "pages.tasklist.noTasksHint" : undefined
                }
              />
            ) : (
              <div className="ll-flex ll-flex-col">
                {tasks.map((task, index) => (
                  <TaskItem
                    reminderKey={
                      canAddReminders ? `${taskList.id}:${task.id}` : null
                    }
                    key={task.id}
                    task={task}
                    todayKey={todayKey}
                    index={index}
                    canEdit={canEditTasks}
                    animateEnter={
                      knownTaskIds !== null && !knownTaskIds.has(task.id)
                    }
                    isExiting={exitingTaskIds?.has(task.id) ?? false}
                    isEditing={editingTaskId === task.id}
                    editingText={
                      editingTaskId === task.id ? editingTaskText : ""
                    }
                    onEditingTextChange={setEditingTaskText}
                    onEditStart={handleTaskEditStart}
                    onEditEnd={handleTaskEditEnd}
                    onEditCancel={handleTaskEditCancel}
                    onDragInteractionChange={handleTaskDragInteractionChange}
                    onToggle={handleTaskToggle}
                    onOpenTaskActions={handleOpenTaskActions}
                  />
                ))}
                {allTasksCompleted ? (
                  <AllTasksCompletedNotice animate={animateAllTasksCompleted} />
                ) : null}
              </div>
            )}
          </DragDropProvider>
        </div>
      </div>
      <DialogPrimitive.Root
        open={isActive && activeTaskActionTask !== null}
        onOpenChange={(open: boolean) => {
          if (!open) {
            onCloseTaskAction?.();
          }
        }}
      >
        {shownTaskActionTask ? (
          <ActionSheetContent
            title={t("pages.tasklist.setDate")}
            description={[
              shownTaskActionTask.pinned
                ? t("pages.tasklist.unpinTask")
                : t("pages.tasklist.pinTask"),
              shownTaskActionTask.date
                ? `${t("pages.tasklist.setDate")}: ${getTaskDateFormatter(
                    i18n.language,
                  ).format(
                    parseTaskDateValue(shownTaskActionTask.date) ?? new Date(),
                  )}`
                : t("pages.tasklist.setDate"),
            ].join(" / ")}
          >
            <div className="ll-flex ll-min-h-0 ll-flex-1 ll-flex-col ll-gap-3">
              <TaskSheetHeader
                title={
                  shownTaskActionTask.text.trim() || t("pages.tasklist.setDate")
                }
              />
              <div className="ll-flex ll-items-center ll-justify-between ll-gap-2">
                <button
                  type="button"
                  disabled={!shownTaskActionTask.date}
                  onClick={() => {
                    if (!shownTaskActionTask.date) return;
                    updateTaskFromAction(
                      shownTaskActionTask,
                      { date: "" },
                      "date",
                    );
                  }}
                  className={clsx(BUTTON_GHOST_CLASS, "ll-sheet-start-action")}
                >
                  {t("pages.tasklist.clearDate")}
                </button>
                <PinToggleButton
                  pinned={shownTaskActionTask.pinned}
                  onToggle={() => {
                    updateTaskFromAction(
                      shownTaskActionTask,
                      { pinned: !shownTaskActionTask.pinned },
                      "pinned",
                    );
                  }}
                />
              </div>
              <div className="ll-sheet-calendar">
                <Calendar
                  mode="single"
                  selected={parseTaskDateValue(shownTaskActionTask.date)}
                  onSelect={(next) => {
                    const nextDate = next ? formatDate(next) : "";
                    updateTaskFromAction(
                      shownTaskActionTask,
                      { date: nextDate },
                      "date",
                    );
                  }}
                />
              </div>
              {canAddReminders && uid ? (
                <AddReminderButton
                  editing={!!reminder}
                  onClick={() => {
                    const draft = {
                      sourceTaskKey,
                      reminder,
                      text: shownTaskActionTask.text.trim(),
                      date: shownTaskActionTask.date,
                    };
                    onCloseTaskAction?.(() => setReminderDraft(draft));
                  }}
                />
              ) : null}
            </div>
          </ActionSheetContent>
        ) : null}
      </DialogPrimitive.Root>
      <Dialog
        open={isActive && reminderDraft !== null}
        onOpenChange={(open: boolean) => {
          if (!open) setReminderDraft(null);
        }}
      >
        {shownReminderDraft && uid ? (
          <ReminderSheetContent
            key={reminderDraftKey}
            reminder={shownReminderDraft.reminder}
            draft={shownReminderDraft}
            language={resolvedTaskSettings.language}
            uid={uid}
            onClose={() => setReminderDraft(null)}
            requestNotifications={
              notificationsEnabled ? undefined : enableNotifications
            }
          />
        ) : null}
      </Dialog>
      <ConfirmDialog
        isOpen={showDeleteCompletedConfirm}
        onClose={() => setShowDeleteCompletedConfirm(false)}
        onConfirm={() => void handleDeleteCompleted()}
        title={t("pages.tasklist.deleteCompletedConfirmTitle")}
        message={t("pages.tasklist.deleteCompletedConfirm", {
          count: completedTaskCount,
        })}
        confirmText={t("auth.button.delete")}
        cancelText={t("common.cancel")}
        isDestructive
        disabled={deleteCompletedPending}
      />
    </section>
  );
}

export const TaskListCard = memo(TaskListCardComponent);

export type TaskSheetSubmitValues = {
  taskListId: string;
  text: string;
  pinned: boolean;
  date: string;
};

function PinToggleButton({
  pinned,
  onToggle,
  disabled = false,
}: {
  pinned: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      data-selected={pinned}
      disabled={disabled}
      onClick={onToggle}
      className="ll-pressable ll-btn ll-pin-toggle"
    >
      <AppIcon name="push-pin" size={18} aria-hidden="true" focusable="false" />
      {pinned ? t("pages.tasklist.unpinTask") : t("pages.tasklist.pinTask")}
    </button>
  );
}

function AddReminderButton({
  editing,
  onClick,
  disabled = false,
}: {
  editing: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={clsx(BUTTON_GHOST_CLASS, "ll-sheet-start-action")}
      >
        <AppIcon
          name="notifications"
          size={18}
          aria-hidden="true"
          focusable="false"
        />
        {t(editing ? "reminders.edit" : "reminders.add")}
      </button>
    </div>
  );
}

export function TaskSheetContent({
  mode,
  taskLists,
  initialTaskListId,
  initialText,
  initialPinned,
  initialDate,
  submitting,
  error,
  onSubmit,
  reminder,
  onAddReminder,
}: {
  mode: "add" | "edit";
  taskLists: TaskList[];
  initialTaskListId: string;
  initialText: string;
  initialPinned: boolean;
  initialDate: Date | null;
  submitting: boolean;
  error: string | null;
  onSubmit: (values: TaskSheetSubmitValues) => void;
  reminder: ReminderDraft["reminder"];
  onAddReminder?: (draft: Pick<ReminderValues, "text" | "date">) => void;
}) {
  const { t } = useTranslation();
  const [taskListId, setTaskListId] = useState(initialTaskListId);
  const [text, setText] = useState(initialText);
  const [pinned, setPinned] = useState(initialPinned);
  const [date, setDate] = useState<Date | null>(initialDate);
  const title = mode === "add" ? t("a11y.addTask") : t("a11y.editTask");
  const selectedTaskList = taskLists.find(
    (taskList) => taskList.id === taskListId,
  );
  const canSubmit =
    (mode === "edit" || text.trim() !== "" || pinned || date !== null) &&
    taskListId !== "" &&
    !submitting;

  return (
    <ActionSheetContent title={title}>
      <form
        className="ll-flex ll-min-h-0 ll-flex-1 ll-flex-col ll-gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSubmit) return;
          onSubmit({
            taskListId,
            text: text.trim(),
            pinned,
            date: date ? formatDate(date) : "",
          });
        }}
      >
        <TaskSheetHeader title={title} closeDisabled={submitting} />
        <div className="ll-min-h-0 ll-flex-1 ll-overflow-y-auto">
          <div className="ll-flex ll-flex-col ll-gap-3">
            {error ? <Alert variant="error">{error}</Alert> : null}
            <label className="ll-select-wrap ll-select-with-dot">
              <span className="ll-sr-only">{t("app.drawerTitle")}</span>
              <TaskListDot
                color={selectedTaskList?.background}
                className="ll-select-dot"
              />
              <select
                value={taskListId}
                onChange={(event) => setTaskListId(event.target.value)}
                className="ll-field"
              >
                {taskLists.map((taskList) => (
                  <option key={taskList.id} value={taskList.id}>
                    {taskList.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="ll-flex ll-flex-col">
              <span className="ll-sr-only">
                {t("pages.tasklist.addTaskPlaceholder")}
              </span>
              <input
                autoFocus={mode === "add"}
                type="text"
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={t("pages.tasklist.addTaskPlaceholder")}
                className="ll-field"
              />
            </label>
            <div className="ll-flex ll-items-center ll-justify-between ll-gap-2">
              <button
                type="button"
                disabled={!date || submitting}
                onClick={() => setDate(null)}
                className={clsx(BUTTON_GHOST_CLASS, "ll-sheet-start-action")}
              >
                {t("pages.tasklist.clearDate")}
              </button>
              <PinToggleButton
                pinned={pinned}
                disabled={submitting}
                onToggle={() => setPinned((current) => !current)}
              />
            </div>
            <div className="ll-sheet-calendar">
              <Calendar
                mode="single"
                selected={date ?? undefined}
                onSelect={(next) => setDate(next ?? null)}
              />
            </div>
            {mode === "edit" && onAddReminder ? (
              <AddReminderButton
                editing={!!reminder}
                disabled={submitting}
                onClick={() =>
                  onAddReminder({
                    text: text.trim(),
                    date: date ? formatDate(date) : "",
                  })
                }
              />
            ) : null}
          </div>
        </div>
        <button
          type="submit"
          disabled={!canSubmit}
          className={clsx(BUTTON_PRIMARY_CLASS, "ll-w-full ll-shrink-0")}
        >
          {submitting
            ? t("common.loading")
            : mode === "add"
              ? t("a11y.addTask")
              : t("taskList.save")}
        </button>
      </form>
    </ActionSheetContent>
  );
}
