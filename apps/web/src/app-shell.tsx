import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useMemo,
  useLayoutEffect,
  startTransition,
  lazy,
  Suspense,
} from "react";
import type { ComponentProps, ReactNode } from "react";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { DragDropProvider } from "@dnd-kit/react";
import type { DragEndEvent } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import {
  type TaskList,
  getLanguageDirection,
  isRecord,
  isSafeId,
  normalizeLanguage,
  normalizeShareCodeInput,
} from "./model";
import { LocalizedError, resolveErrorMessage } from "./i18n";
import { logAppEvent, readStorageItem, writeStorageItem } from "./firebase";
import {
  addSharedTaskListToOrder,
  createTaskList,
  fetchTaskListIdByShareCode,
  syncFailureListeners,
  updateTaskListOrder,
} from "./sync";
import {
  triggerHaptic,
  useSessionState,
  useSettingsState,
  useTaskListIndexState,
} from "./state";
import {
  ActionSheetContent,
  Alert,
  AppIcon,
  type AppIconName,
  BUTTON_PRIMARY_CLASS,
  BUTTON_TONAL_CLASS,
  Carousel,
  ConnectionRequiredNote,
  Dialog,
  DialogTrigger,
  ICON_BUTTON_CLASS,
  MAIN_CONTENT_ID,
  SORTABLE_MODIFIERS,
  SORTABLE_SENSORS,
  Spinner,
  TaskListFields,
  TodayDate,
  leavePage,
  buildDndAccessibility,
  getDialogHistoryDepth,
  getStringId,
  resolveTaskListBackground,
  useDocumentTitle,
  useIsOnline,
  useOptimisticReorder,
  AppHeader,
  TaskListDot,
  TaskSheetHeader,
  TaskStateNotice,
} from "./ui";
import { RemindersProvider, RemindersView } from "./reminders";
import { TaskListCard } from "./task-list";
import { CalendarScreen } from "./calendar";
import {
  type AppView,
  type KnownAppHashRoute,
  type RouteView,
  buildAppHistoryState,
  getAppHistoryDepth,
  initializeAppHistory,
  isInitializedAppHistoryState,
  parseAppHashRoute,
  readTaskActionHistoryState,
  toAppUrl,
} from "./routes";

const LAST_TASK_LIST_STORAGE_KEY_PREFIX = "lightlist.lastTaskList.";

type LastTaskListSnapshot = {
  id: string;
  background: string;
};

const readLastTaskListSnapshot = (
  uid: string | null,
): LastTaskListSnapshot | null => {
  if (!uid) return null;
  const raw = readStorageItem(`${LAST_TASK_LIST_STORAGE_KEY_PREFIX}${uid}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LastTaskListSnapshot>;
    if (
      typeof parsed.id !== "string" ||
      typeof parsed.background !== "string"
    ) {
      return null;
    }
    return { id: parsed.id, background: parsed.background };
  } catch {
    return null;
  }
};

const writeLastTaskListSnapshot = (
  uid: string | null,
  snapshot: LastTaskListSnapshot,
): void => {
  if (!uid) return;
  writeStorageItem(
    `${LAST_TASK_LIST_STORAGE_KEY_PREFIX}${uid}`,
    JSON.stringify(snapshot),
  );
};

// compact で常時マウントするパネル。他は表示中と退出アニメーション中だけマウントする
const ALWAYS_MOUNTED_COMPACT_VIEWS: readonly AppView[] = [
  "taskLists",
  "detail",
];

const COMPACT_PANEL_RETAIN_MS = 350;

function CompactPanel({
  active,
  transform,
  enterFrom,
  animationReady,
  transitionClassName,
  className,
  children,
}: {
  active: boolean;
  transform: string;
  enterFrom: "left" | "right";
  animationReady: boolean;
  transitionClassName: string;
  className?: string;
  children: ReactNode;
}) {
  // 表示中としてマウントされたパネルだけ、マウント時点の向きで 1 回入場させる
  const [enterAnimation] = useState(
    active && animationReady
      ? enterFrom === "right"
        ? "ll-anim-panel-enter-right"
        : "ll-anim-panel-enter-left"
      : null,
  );
  return (
    <div
      aria-hidden={!active}
      inert={!active}
      className={clsx(
        "ll-absolute ll-inset-0 ll-h-full ll-overflow-hidden ll-will-change-transform",
        transitionClassName,
        active ? "ll-z-20" : "ll-pointer-events-none ll-z-10",
        enterAnimation,
        className,
      )}
      style={{ transform }}
    >
      {children}
    </div>
  );
}

type SortableTaskListItemProps = {
  taskList: TaskList;
  index: number;
  onSelect: (taskListId: string) => void;
  dragHintLabel: string;
  taskCount: number;
  taskCountLabel: string;
  isActive: boolean;
};

function RollingCountLabel({ label, count }: { label: string; count: number }) {
  const [roll, setRoll] = useState<{
    count: number;
    direction: "up" | "down" | null;
  }>({ count, direction: null });
  if (roll.count !== count) {
    setRoll({ count, direction: count > roll.count ? "up" : "down" });
  }
  const countText = String(count);
  const countIndex = label.indexOf(countText);
  if (countIndex === -1) return label;
  return (
    <>
      {label.slice(0, countIndex)}
      <span
        key={countText}
        className="ll-count-roll"
        data-direction={roll.direction ?? undefined}
      >
        {countText}
      </span>
      {label.slice(countIndex + countText.length)}
    </>
  );
}

function SortableTaskListItem({
  taskList,
  index,
  onSelect,
  dragHintLabel,
  taskCount,
  taskCountLabel,
  isActive,
}: SortableTaskListItemProps) {
  const { ref, handleRef, isDragging } = useSortable({
    id: taskList.id,
    index,
    transition: {
      duration: 220,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    },
  });

  return (
    <div
      ref={ref}
      style={{
        scale: isDragging ? "1.03" : undefined,
        opacity: isDragging ? 0.5 : 1,
      }}
      data-active={isActive ? "true" : "false"}
      className="ll-sidebar-item ll-reveal-group"
    >
      <button
        type="button"
        onClick={() => onSelect(taskList.id)}
        aria-current={isActive ? "page" : undefined}
        className="ll-sidebar-item-main"
      >
        <span className="ll-sidebar-icon-slot">
          <TaskListDot color={taskList.background} />
        </span>
        <span className="ll-flex ll-min-w-0 ll-flex-1 ll-flex-col">
          <span
            className={clsx(
              "ll-truncate ll-text-sm",
              isActive ? "ll-font-semibold" : "ll-font-medium",
            )}
          >
            {taskList.name}
          </span>
          <span className="ll-muted-text ll-truncate ll-text-xs">
            <RollingCountLabel label={taskCountLabel} count={taskCount} />
          </span>
        </span>
      </button>
      <button
        ref={handleRef}
        title={dragHintLabel}
        aria-label={dragHintLabel}
        type="button"
        className="ll-sidebar-item-handle ll-reveal-on-hover ll-muted-icon"
      >
        <AppIcon
          name="drag-indicator"
          size={20}
          aria-hidden="true"
          focusable="false"
        />
      </button>
    </div>
  );
}

function SidebarNavRow({
  icon,
  label,
  isActive,
  onClick,
  trailing,
}: {
  icon: AppIconName;
  label: string;
  isActive: boolean;
  onClick: () => void;
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
      className="ll-nav-row"
    >
      <span className="ll-sidebar-icon-slot">
        <AppIcon name={icon} size={20} aria-hidden="true" focusable="false" />
      </span>
      <span className="ll-min-w-0 ll-flex-1 ll-truncate">{label}</span>
      {trailing}
    </button>
  );
}

type SidebarProps = {
  hasTaskLists: boolean;
  hasLoadError: boolean;
  calendarActive: boolean;
  remindersActive: boolean;
  settingsActive: boolean;
  taskLists: TaskList[];
  onOpenCalendar: () => void;
  onOpenReminders: () => void;
  onReorderTaskList: (
    draggedId: string,
    targetId: string,
  ) => void | Promise<void>;
  selectedTaskListId: string | null;
  onSelectTaskList: (taskListId: string) => void;
  onOpenSettings: () => void;
  onHideSidebar?: () => void;
  onCreateList: (name: string, background: string | null) => Promise<string>;
  onJoinList: (code: string) => Promise<void>;
};

// 設定画面は起動時の描画に不要なため別 chunk にし、mount 後に先読みする
const loadSettings = () => import("./settings");
const LazySettingsView = lazy(() =>
  loadSettings().then((module) => ({ default: module.SettingsView })),
);
const LazyLicensesView = lazy(() =>
  loadSettings().then((module) => ({ default: module.LicensesView })),
);

const SettingsView = (props: ComponentProps<typeof LazySettingsView>) => (
  <Suspense fallback={null}>
    <LazySettingsView {...props} />
  </Suspense>
);

const LicensesView = (props: ComponentProps<typeof LazyLicensesView>) => (
  <Suspense fallback={null}>
    <LazyLicensesView {...props} />
  </Suspense>
);

const SIDEBAR_ID = "ll-sidebar";
const SIDEBAR_HIDE_BUTTON_ID = "ll-sidebar-hide";
const SIDEBAR_SHOW_BUTTON_ID = "ll-sidebar-show";

const focusAfterRender = (id: string) =>
  requestAnimationFrame(() => document.getElementById(id)?.focus());

function TaskListSidebarPanel({
  hasTaskLists,
  hasLoadError,
  calendarActive,
  remindersActive,
  settingsActive,
  taskLists,
  onOpenCalendar,
  onOpenReminders,
  onReorderTaskList,
  selectedTaskListId,
  onSelectTaskList,
  onOpenSettings,
  onHideSidebar,
  onCreateList,
  onJoinList,
}: SidebarProps) {
  const { t } = useTranslation();
  const [showCreateListDialog, setShowCreateListDialog] = useState(false);
  const [createListInput, setCreateListInput] = useState("");
  const [createListBackground, setCreateListBackground] = useState<
    string | null
  >(null);
  const [creatingList, setCreatingList] = useState(false);
  const [createListError, setCreateListError] = useState<string | null>(null);
  const [showJoinListDialog, setShowJoinListDialog] = useState(false);
  const [joinListInput, setJoinListInput] = useState("");
  const [joiningList, setJoiningList] = useState(false);
  const isOnline = useIsOnline();
  const [joinListError, setJoinListError] = useState<string | null>(null);

  const taskListsRef = useRef(taskLists);
  taskListsRef.current = taskLists;
  const taskListDndAccessibility = useMemo(
    () =>
      buildDndAccessibility(
        t,
        (id) =>
          taskListsRef.current.find((taskList) => taskList.id === id)?.name ??
          "",
      ),
    [t],
  );
  const taskListDndPlugins = useCallback(
    <T,>(defaults: T[]) => [...defaults, taskListDndAccessibility],
    [taskListDndAccessibility],
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    if (event.canceled) return;
    const { source } = event.operation;
    if (!isSortable(source) || source.initialIndex === source.index) return;
    const draggedId = getStringId(source.id);
    const targetId = taskLists[source.index]?.id ?? null;
    if (draggedId && targetId) {
      triggerHaptic("selection");
      await onReorderTaskList(draggedId, targetId);
    }
  };

  const handleCreateList = async () => {
    const name = createListInput.trim();
    if (!name || creatingList) return;
    setCreatingList(true);
    setCreateListError(null);
    try {
      await onCreateList(name, createListBackground);
      setCreateListInput("");
      setCreateListBackground(null);
      setShowCreateListDialog(false);
    } catch (err) {
      setCreateListError(resolveErrorMessage(err, t, "common.error"));
    } finally {
      setCreatingList(false);
    }
  };

  const handleJoinList = async () => {
    if (joiningList || !navigator.onLine) return;
    const code = normalizeShareCodeInput(joinListInput);
    if (!code) {
      setJoinListError(t("pages.sharecode.notFound"));
      return;
    }
    setJoiningList(true);
    setJoinListError(null);
    try {
      await onJoinList(code);
      setJoinListInput("");
      setJoinListError(null);
      setShowJoinListDialog(false);
    } catch (err) {
      setJoinListError(
        resolveErrorMessage(err, t, "pages.sharecode.addToOrderError"),
      );
    } finally {
      setJoiningList(false);
    }
  };

  return (
    <div className="ll-sidebar">
      <div className="ll-sidebar-header">
        <h2 id="drawer-task-lists-title" className="ll-sr-only">
          {t("app.drawerTitle")}
        </h2>
        <span className="ll-sidebar-brand">
          <img
            src="/brand/logo.svg"
            alt=""
            aria-hidden="true"
            className="ll-sidebar-brand-logo"
          />
          <span className="ll-truncate">{t("title")}</span>
        </span>
        <div className="ll-sidebar-actions">
          {onHideSidebar ? (
            <button
              type="button"
              id={SIDEBAR_HIDE_BUTTON_ID}
              onClick={onHideSidebar}
              title={t("app.sidebarHide")}
              aria-label={t("app.sidebarHide")}
              aria-expanded="true"
              aria-controls={SIDEBAR_ID}
              className={clsx(ICON_BUTTON_CLASS, "ll-sidebar-toggle")}
            >
              <AppIcon
                name="menu-open"
                size={20}
                aria-hidden="true"
                focusable="false"
              />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onOpenSettings}
            title={t("settings.title")}
            aria-label={t("settings.title")}
            aria-current={settingsActive ? "page" : undefined}
            className={clsx(ICON_BUTTON_CLASS, "ll-sidebar-settings")}
          >
            <AppIcon
              name="settings"
              size={20}
              aria-hidden="true"
              focusable="false"
            />
          </button>
        </div>
      </div>

      <nav aria-label={t("app.drawerTitle")} className="ll-sidebar-nav">
        <SidebarNavRow
          icon="calendar-today"
          label={t("app.calendar")}
          isActive={calendarActive}
          onClick={onOpenCalendar}
          trailing={<TodayDate />}
        />
        <SidebarNavRow
          icon="notifications"
          label={t("reminders.title")}
          isActive={remindersActive}
          onClick={onOpenReminders}
        />
      </nav>

      <div className="ll-sidebar-lists">
        <p className="ll-sidebar-section-label">{t("app.drawerTitle")}</p>
        {hasTaskLists ? (
          <DragDropProvider
            sensors={SORTABLE_SENSORS}
            modifiers={SORTABLE_MODIFIERS}
            plugins={taskListDndPlugins}
            onDragStart={() => triggerHaptic("medium")}
            onDragEnd={handleDragEnd}
          >
            {taskLists.map((taskList, index) => {
              const remainingTaskCount = taskList.tasks.filter(
                (task) => !task.completed,
              ).length;
              return (
                <SortableTaskListItem
                  key={taskList.id}
                  taskList={taskList}
                  index={index}
                  onSelect={onSelectTaskList}
                  dragHintLabel={t("app.dragHint")}
                  taskCount={remainingTaskCount}
                  taskCountLabel={t("taskList.remainingCount", {
                    count: remainingTaskCount,
                  })}
                  isActive={selectedTaskListId === taskList.id}
                />
              );
            })}
          </DragDropProvider>
        ) : hasLoadError ? (
          <Alert variant="error">{t("app.error")}</Alert>
        ) : (
          <TaskStateNotice
            icon="menu"
            titleKey="app.emptyState"
            hintKey="app.emptyStateHint"
          />
        )}

        <div className="ll-sidebar-create">
          <Dialog
            open={showCreateListDialog}
            onOpenChange={(open: boolean) => {
              if (creatingList) return;
              setShowCreateListDialog(open);
              if (!open) {
                setCreateListInput("");
                setCreateListBackground(null);
                setCreateListError(null);
              }
            }}
          >
            <DialogTrigger asChild>
              <button type="button" className={BUTTON_TONAL_CLASS}>
                <AppIcon
                  name="add"
                  size={18}
                  aria-hidden="true"
                  focusable="false"
                />
                {t("app.createNew")}
              </button>
            </DialogTrigger>
            <ActionSheetContent title={t("app.createTaskList")}>
              <form
                className="ll-flex ll-min-h-0 ll-flex-1 ll-flex-col ll-gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleCreateList();
                }}
              >
                <TaskSheetHeader
                  title={t("app.createTaskList")}
                  closeDisabled={creatingList}
                />
                <div className="ll-min-h-0 ll-flex-1 ll-overflow-y-auto">
                  <div className="ll-flex ll-flex-col ll-gap-4">
                    {createListError ? (
                      <Alert variant="error">{createListError}</Alert>
                    ) : null}
                    <TaskListFields
                      name={createListInput}
                      onNameChange={setCreateListInput}
                      background={createListBackground}
                      onBackgroundChange={setCreateListBackground}
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={!createListInput.trim() || creatingList}
                  className={clsx(
                    BUTTON_PRIMARY_CLASS,
                    "ll-w-full ll-shrink-0",
                  )}
                >
                  {t("app.create")}
                </button>
              </form>
            </ActionSheetContent>
          </Dialog>

          <Dialog
            open={showJoinListDialog}
            onOpenChange={(open: boolean) => {
              if (joiningList) return;
              setShowJoinListDialog(open);
              if (!open) {
                setJoinListInput("");
                setJoinListError(null);
              }
            }}
          >
            <DialogTrigger asChild>
              <button type="button" className={BUTTON_TONAL_CLASS}>
                <AppIcon
                  name="link"
                  size={18}
                  aria-hidden="true"
                  focusable="false"
                />
                {t("app.joinList")}
              </button>
            </DialogTrigger>
            <ActionSheetContent
              title={t("app.joinListTitle")}
              description={t("app.joinListDescription")}
            >
              <form
                className="ll-flex ll-min-h-0 ll-flex-1 ll-flex-col ll-gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleJoinList();
                }}
              >
                <TaskSheetHeader
                  title={t("app.joinListTitle")}
                  closeDisabled={joiningList}
                />
                <div className="ll-min-h-0 ll-flex-1 ll-overflow-y-auto">
                  <div className="ll-flex ll-flex-col ll-gap-4">
                    <p className="ll-m-0 ll-text-sm ll-muted-text">
                      {t("app.joinListDescription")}
                    </p>
                    {joinListError ? (
                      <Alert variant="error">{joinListError}</Alert>
                    ) : null}
                    <label className="ll-flex ll-flex-col ll-gap-2">
                      <span className="ll-field-label">
                        {t("taskList.shareCode")}
                      </span>
                      <input
                        type="text"
                        value={joinListInput}
                        onChange={(e) => {
                          setJoinListInput(e.target.value);
                          setJoinListError(null);
                        }}
                        placeholder={t("app.shareCodePlaceholder")}
                        className="ll-field"
                      />
                    </label>
                    {isOnline ? null : <ConnectionRequiredNote className="" />}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={!joinListInput.trim() || joiningList || !isOnline}
                  className={clsx(
                    BUTTON_PRIMARY_CLASS,
                    "ll-w-full ll-shrink-0",
                  )}
                >
                  {joiningList ? t("app.joining") : t("app.join")}
                </button>
              </form>
            </ActionSheetContent>
          </Dialog>
        </div>
      </div>
    </div>
  );
}

export function AppShellPage() {
  return (
    <RemindersProvider>
      <AppShellContent />
    </RemindersProvider>
  );
}

function AppShellContent() {
  const { t, i18n } = useTranslation();
  const { authStatus, activeUid, isStartupSnapshotActive } = useSessionState();
  const isSessionActive =
    authStatus === "authenticated" ||
    (authStatus === "loading" && activeUid !== null);
  const { settings, settingsStatus, isCreatingInitialData } =
    useSettingsState();
  const {
    hasStartupError,
    taskListDocsStatus,
    taskListOrderStatus,
    taskLists: stateTaskLists,
  } = useTaskListIndexState();
  const [startupTaskListSnapshot] = useState(() =>
    readLastTaskListSnapshot(activeUid),
  );
  const [selectedTaskListId, setSelectedTaskListId] = useState<string | null>(
    startupTaskListSnapshot?.id ?? null,
  );
  const [isSidebarHidden, setIsSidebarHidden] = useState(false);
  useEffect(() => {
    void loadSettings().catch(() => {});
  }, []);
  const [focusedNewTaskListId, setFocusedNewTaskListId] = useState<
    string | null
  >(null);
  const [awaitingTaskListId, setAwaitingTaskListId] = useState<string | null>(
    null,
  );
  const moveNewTaskFocusOnCarouselScrollRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const { items: taskLists, reorder: reorderTaskList } = useOptimisticReorder(
    stateTaskLists,
    async (_draggedId, _targetId, nextItems) => {
      await updateTaskListOrder(
        nextItems.map((taskList, index) => ({
          taskListId: taskList.id,
          order: index + 1,
        })),
      );
    },
  );
  const [isWideLayout, setIsWideLayout] = useState(
    () => window.innerWidth >= 1024,
  );
  const [isTaskSorting, setIsTaskSorting] = useState(false);
  const [isTaskDragInteracting, setIsTaskDragInteracting] = useState(false);
  const [isCarouselScrolling, setIsCarouselScrolling] = useState(false);
  const [currentView, setCurrentView] = useState<AppView>("detail");
  const previousViewRef = useRef(currentView);
  const [isViewAnimationReady, setIsViewAnimationReady] = useState(false);
  const [compactPanelViews, setCompactPanelViews] = useState<{
    current: AppView;
    leaving: AppView | null;
  }>({ current: currentView, leaving: null });
  // 退出するパネルを同じ描画で保持し、スライドアウトの途中でアンマウントしない
  if (compactPanelViews.current !== currentView) {
    setCompactPanelViews({
      current: currentView,
      leaving: compactPanelViews.current,
    });
  }
  const [viewTransitionDirection, setViewTransitionDirection] = useState<
    "forward" | "backward"
  >("forward");
  const historyDepthRef = useRef(0);
  const [pendingInitialTaskListRoute, setPendingInitialTaskListRoute] =
    useState(false);
  const notificationTaskListRouteHandledRef = useRef(false);
  const [activeTaskAction, setActiveTaskAction] = useState<{
    taskListId: string;
    taskId: string;
  } | null>(null);

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      leavePage("/");
    }
  }, [authStatus]);

  useEffect(() => {
    if (!compactPanelViews.leaving) return;
    const timeoutId = window.setTimeout(() => {
      setCompactPanelViews((current) => ({ ...current, leaving: null }));
    }, COMPACT_PANEL_RETAIN_MS);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [compactPanelViews]);

  useEffect(() => {
    if (previousViewRef.current === currentView) return;
    previousViewRef.current = currentView;
    if (isWideLayout) return;
    document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
  }, [currentView, isWideLayout]);

  useLayoutEffect(() => {
    const syncView = () => {
      const route = parseAppHashRoute(window.location.hash);
      if (route.view === "unknown") {
        return;
      }
      const nextTaskAction = readTaskActionHistoryState(window.history.state);
      const nextHistoryDepth = getAppHistoryDepth(window.history.state);

      setViewTransitionDirection(
        nextHistoryDepth < historyDepthRef.current ||
          (route.view === "taskLists" &&
            previousViewRef.current !== "taskLists")
          ? "backward"
          : "forward",
      );
      historyDepthRef.current = nextHistoryDepth;
      setCurrentView(route.view);
      if (route.view === "detail") {
        setSelectedTaskListId(route.taskListId);
        setActiveTaskAction(nextTaskAction);
        return;
      }
      setActiveTaskAction(null);
    };

    syncView();
    window.addEventListener("hashchange", syncView);
    window.addEventListener("popstate", syncView);
    return () => {
      window.removeEventListener("hashchange", syncView);
      window.removeEventListener("popstate", syncView);
    };
  }, []);

  useEffect(() => {
    if (
      isViewAnimationReady ||
      !isSessionActive ||
      pendingInitialTaskListRoute
    ) {
      return;
    }
    const animationFrameId = window.requestAnimationFrame(() => {
      setIsViewAnimationReady(true);
    });
    return () => {
      window.cancelAnimationFrame(animationFrameId);
    };
  }, [isSessionActive, isViewAnimationReady, pendingInitialTaskListRoute]);

  useEffect(() => {
    if (taskLists.length > 0 && !selectedTaskListId) {
      setSelectedTaskListId(taskLists[0].id);
    }
  }, [selectedTaskListId, taskLists]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    const updateLayout = () => {
      setIsWideLayout(mediaQuery.matches);
    };

    updateLayout();
    mediaQuery.addEventListener("change", updateLayout);
    return () => {
      mediaQuery.removeEventListener("change", updateLayout);
    };
  }, []);

  useEffect(() => {
    if (!isSessionActive) {
      return;
    }

    if (isInitializedAppHistoryState(window.history.state)) {
      return;
    }

    const initializedState = initializeAppHistory(
      parseAppHashRoute(window.location.hash),
    );
    historyDepthRef.current = getAppHistoryDepth(window.history.state);
    setCurrentView(initializedState.currentView);
    if (!initializedState.pendingInitialTaskListRoute) {
      setSelectedTaskListId(initializedState.selectedTaskListId);
    }
    setPendingInitialTaskListRoute(
      initializedState.pendingInitialTaskListRoute,
    );
  }, [isSessionActive]);

  const isSessionPending = !isSessionActive && authStatus === "loading";
  const isTaskListsHydrating =
    taskListOrderStatus !== "ready" ||
    (stateTaskLists.length === 0 &&
      (taskListDocsStatus === "loading" || isCreatingInitialData));
  const hasResolvedTaskLists = !isTaskListsHydrating;
  const showsTaskListsSkeleton =
    isSessionPending || (!hasStartupError && isTaskListsHydrating);
  const hasTaskLists = taskLists.length > 0;
  const selectedTaskList = taskLists.find(
    (taskList) => taskList.id === selectedTaskListId,
  );
  const firstTaskListId = taskLists[0]?.id ?? null;
  useDocumentTitle(
    {
      detail: selectedTaskList?.name,
      settings: t("settings.title"),
      licenses: t("settings.licenses.title"),
      calendar: t("app.calendar"),
      reminders: t("reminders.title"),
      taskLists: t("app.drawerTitle"),
    }[currentView],
  );
  const selectedTaskListIndex = Math.max(
    0,
    taskLists.findIndex((taskList) => taskList.id === selectedTaskListId),
  );
  const carouselDirection = getLanguageDirection(
    i18n.resolvedLanguage ?? i18n.language,
  );
  const isRtl = carouselDirection === "rtl";
  const taskListsPanelSkeleton = (
    <div
      className="ll-flex ll-flex-col ll-gap-3 ll-p-4"
      role="status"
      aria-label={t("common.loading")}
      aria-busy="true"
    >
      <div
        aria-hidden="true"
        className="ll-h-8 ll-w-32 ll-animate-pulse ll-rounded-lg ll-bg-gray-300 ll-dark-bg-gray-700"
      />
      <div className="ll-h-10 ll-w-full ll-animate-pulse ll-rounded-xl ll-bg-gray-300 ll-dark-bg-gray-700" />
      <div className="ll-h-10 ll-w-full ll-animate-pulse ll-rounded-xl ll-bg-gray-300 ll-dark-bg-gray-700" />
      <div className="ll-h-10 ll-w-full ll-animate-pulse ll-rounded-xl ll-bg-gray-300 ll-dark-bg-gray-700" />
    </div>
  );

  const setViewState = useCallback(
    (
      route: KnownAppHashRoute,
      mode: "push" | "replace",
      historyDepthOverride?: number,
      sheetDepth?: number,
    ) => {
      const currentHistoryDepth = getAppHistoryDepth(window.history.state);
      const nextHistoryDepth =
        historyDepthOverride ??
        (mode === "push" ? currentHistoryDepth + 1 : currentHistoryDepth);
      const nextViewTransitionDirection =
        nextHistoryDepth < currentHistoryDepth ||
        (route.view === "taskLists" && previousViewRef.current !== "taskLists")
          ? "backward"
          : "forward";

      startTransition(() => {
        setViewTransitionDirection(nextViewTransitionDirection);
        setCurrentView(route.view);
        setActiveTaskAction(null);
        if (route.view === "detail") {
          setSelectedTaskListId(route.taskListId);
        }
        setPendingInitialTaskListRoute(false);
      });

      historyDepthRef.current = nextHistoryDepth;
      const nextState = buildAppHistoryState(
        route,
        window.history.state,
        null,
        nextHistoryDepth,
        sheetDepth,
      );
      if (mode === "push") {
        window.history.pushState(nextState, "", toAppUrl(route));
        return;
      }

      window.history.replaceState(nextState, "", toAppUrl(route));
    },
    [],
  );
  const showTaskListsRoot = useCallback(
    () => setViewState({ view: "taskLists" }, "replace", 0),
    [setViewState],
  );
  const openTaskList = useCallback(
    (taskListId: string, mode: "push" | "replace" = "replace") =>
      setViewState(
        { view: "detail", taskListId },
        isWideLayout ? "replace" : mode,
      ),
    [isWideLayout, setViewState],
  );
  // 削除されたリストの sheet が閉じるときに取り除く履歴の段を残す
  const replaceMissingTaskList = useCallback(
    (taskListId: string) =>
      setViewState(
        { view: "detail", taskListId },
        "replace",
        undefined,
        getDialogHistoryDepth(window.history.state),
      ),
    [setViewState],
  );
  // wide layout は画面を横に並べるため履歴を積まず、compact だけ戻る操作の段を作る
  const openView = useCallback(
    (
      view: Exclude<RouteView, "taskLists">,
      mode: "push" | "replace" = "replace",
    ) => setViewState({ view }, isWideLayout ? "replace" : mode),
    [isWideLayout, setViewState],
  );
  const [notificationTaskListRoute, setNotificationTaskListRoute] = useState<{
    taskListId: string;
    mode: "push" | "replace";
  } | null>(() => {
    const taskListId = new URLSearchParams(window.location.search).get(
      "taskListId",
    );
    return taskListId && isSafeId(taskListId)
      ? { taskListId, mode: "replace" }
      : null;
  });
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const handleMessage = (event: MessageEvent) => {
      const data: unknown = event.data;
      if (
        isRecord(data) &&
        data.type === "lightlist-open-task-list" &&
        typeof data.taskListId === "string" &&
        isSafeId(data.taskListId)
      ) {
        setNotificationTaskListRoute({
          taskListId: data.taskListId,
          mode: "push",
        });
      }
      if (isRecord(data) && data.type === "lightlist-open-reminders") {
        notificationTaskListRouteHandledRef.current = true;
        openView("reminders", "push");
      }
    };
    navigator.serviceWorker.addEventListener("message", handleMessage);
    return () =>
      navigator.serviceWorker.removeEventListener("message", handleMessage);
  }, [openView]);
  useEffect(() => {
    if (!notificationTaskListRoute || !hasResolvedTaskLists) return;
    const { taskListId, mode } = notificationTaskListRoute;
    if (taskLists.some((taskList) => taskList.id === taskListId)) {
      notificationTaskListRouteHandledRef.current = true;
      setPendingInitialTaskListRoute(false);
      openTaskList(taskListId, mode);
    }
    setNotificationTaskListRoute(null);
    const url = new URL(window.location.href);
    if (!url.searchParams.has("taskListId")) return;
    url.searchParams.delete("taskListId");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [
    hasResolvedTaskLists,
    notificationTaskListRoute,
    openTaskList,
    taskLists,
  ]);
  const getCurrentDetailRoute = (): KnownAppHashRoute | null => {
    if (currentView !== "detail" || selectedTaskListId === null) {
      return null;
    }
    return { view: "detail", taskListId: selectedTaskListId };
  };
  const openTaskAction = (taskListId: string, taskId: string) => {
    setActiveTaskAction({ taskListId, taskId });
    const route = getCurrentDetailRoute();
    if (route === null) {
      return;
    }
    window.history.pushState(
      buildAppHistoryState(
        route,
        window.history.state,
        { taskListId, taskId },
        getAppHistoryDepth(window.history.state) + 1,
      ),
      "",
      toAppUrl(route),
    );
  };
  const closeTaskAction = (onClosed?: () => void) => {
    setActiveTaskAction(null);
    if (readTaskActionHistoryState(window.history.state) !== null) {
      if (onClosed) {
        window.addEventListener("popstate", onClosed, { once: true });
      }
      window.history.back();
      return;
    }
    const route = getCurrentDetailRoute();
    if (route !== null) {
      window.history.replaceState(
        buildAppHistoryState(route, window.history.state, null),
        "",
        toAppUrl(route),
      );
    }
    onClosed?.();
  };

  const handleBackToTaskLists = () => {
    if (
      getAppHistoryDepth(window.history.state) > 0 &&
      currentView !== "taskLists"
    ) {
      window.history.back();
      return;
    }
    showTaskListsRoot();
  };

  useEffect(() => {
    if (!pendingInitialTaskListRoute) return;
    // pending の解除は transition で遅れるため、起動画面の段を積んだ後の再実行を無視する
    if (getAppHistoryDepth(window.history.state) > 0) return;
    if (notificationTaskListRoute) return;
    if (notificationTaskListRouteHandledRef.current) return;
    if (settingsStatus === "idle" || settingsStatus === "loading") return;

    const startupView = settings?.startupView ?? "taskList";
    if (startupView === "calendar") {
      previousViewRef.current = "calendar";
      openView("calendar", "push");
      return;
    }
    if (startupView === "taskLists" && !isWideLayout) {
      previousViewRef.current = "taskLists";
      setPendingInitialTaskListRoute(false);
      showTaskListsRoot();
      return;
    }

    if (!hasResolvedTaskLists) return;

    if (!hasTaskLists || !firstTaskListId) {
      setPendingInitialTaskListRoute(false);
      showTaskListsRoot();
      return;
    }

    const initialTaskListId =
      selectedTaskListId &&
      taskLists.some((taskList) => taskList.id === selectedTaskListId)
        ? selectedTaskListId
        : firstTaskListId;
    openTaskList(initialTaskListId, "push");
  }, [
    firstTaskListId,
    hasResolvedTaskLists,
    hasTaskLists,
    isWideLayout,
    notificationTaskListRoute,
    pendingInitialTaskListRoute,
    selectedTaskListId,
    settings,
    settingsStatus,
    taskLists,
    openView,
    openTaskList,
    showTaskListsRoot,
  ]);

  useEffect(() => {
    if (!selectedTaskList) {
      return;
    }
    writeLastTaskListSnapshot(activeUid, {
      id: selectedTaskList.id,
      background: resolveTaskListBackground(selectedTaskList.background),
    });
  }, [activeUid, selectedTaskList]);

  const closeTaskActionRef = useRef(closeTaskAction);
  closeTaskActionRef.current = closeTaskAction;
  const openTaskActionRef = useRef(openTaskAction);
  openTaskActionRef.current = openTaskAction;
  const handleOpenTaskAction = useCallback(
    (taskListId: string, taskId: string) =>
      openTaskActionRef.current(taskListId, taskId),
    [],
  );
  const handleCloseTaskAction = useCallback(
    (onClosed?: () => void) => closeTaskActionRef.current(onClosed),
    [],
  );
  const handleNewTaskInputFocusChange = useCallback(
    (taskListId: string, isFocused: boolean) => {
      setFocusedNewTaskListId((currentTaskListId) =>
        isFocused
          ? taskListId
          : currentTaskListId === taskListId
            ? null
            : currentTaskListId,
      );
    },
    [],
  );
  const taskListDeletedRef = useRef(() => {});
  taskListDeletedRef.current = () => {
    const remainingLists = stateTaskLists.filter(
      (currentTaskList) => currentTaskList.id !== selectedTaskListId,
    );
    const nextTaskListId = remainingLists[0]?.id ?? null;
    if (nextTaskListId) {
      replaceMissingTaskList(nextTaskListId);
      return;
    }

    setSelectedTaskListId(null);
    showTaskListsRoot();
  };
  const handleTaskListDeleted = useCallback(
    () => taskListDeletedRef.current(),
    [],
  );
  useEffect(() => {
    if (activeTaskAction === null) {
      return;
    }
    const taskList = taskLists.find(
      (candidate) => candidate.id === activeTaskAction.taskListId,
    );
    if (
      !taskList?.tasks.some((task) => task.id === activeTaskAction.taskId) ||
      currentView !== "detail" ||
      selectedTaskListId !== taskList.id
    ) {
      closeTaskActionRef.current();
    }
  }, [activeTaskAction, currentView, selectedTaskListId, taskLists]);

  useEffect(() => {
    if (!awaitingTaskListId) return;
    const clearAwaitingTaskList = () => setAwaitingTaskListId(null);
    syncFailureListeners.add(clearAwaitingTaskList);
    return () => {
      syncFailureListeners.delete(clearAwaitingTaskList);
    };
  }, [awaitingTaskListId]);

  useEffect(() => {
    if (selectedTaskList && selectedTaskList.id === awaitingTaskListId) {
      setAwaitingTaskListId(null);
    }
    if (!hasResolvedTaskLists || currentView !== "detail" || selectedTaskList) {
      return;
    }
    if (selectedTaskListId && selectedTaskListId === awaitingTaskListId) {
      return;
    }

    if (!hasTaskLists || !firstTaskListId) {
      showTaskListsRoot();
      return;
    }

    replaceMissingTaskList(firstTaskListId);
  }, [
    awaitingTaskListId,
    currentView,
    firstTaskListId,
    hasResolvedTaskLists,
    hasTaskLists,
    replaceMissingTaskList,
    selectedTaskList,
    selectedTaskListId,
    showTaskListsRoot,
  ]);

  const drawerPanel = (
    <TaskListSidebarPanel
      hasTaskLists={hasTaskLists}
      hasLoadError={hasStartupError}
      calendarActive={isWideLayout && currentView === "calendar"}
      remindersActive={isWideLayout && currentView === "reminders"}
      settingsActive={
        isWideLayout &&
        (currentView === "settings" || currentView === "licenses")
      }
      taskLists={taskLists}
      onOpenCalendar={() => openView("calendar", "push")}
      onOpenReminders={() => openView("reminders", "push")}
      onReorderTaskList={async (draggedTaskListId, targetTaskListId) => {
        setError(null);
        try {
          await reorderTaskList(draggedTaskListId, targetTaskListId);
          logAppEvent("task_list_reorder");
        } catch (err) {
          setError(resolveErrorMessage(err, t, "common.error"));
        }
      }}
      selectedTaskListId={
        !isWideLayout || currentView === "detail" ? selectedTaskListId : null
      }
      onSelectTaskList={(taskListId) => openTaskList(taskListId, "push")}
      onOpenSettings={() => openView("settings", "push")}
      onHideSidebar={
        isWideLayout
          ? () => {
              setIsSidebarHidden(true);
              focusAfterRender(SIDEBAR_SHOW_BUTTON_ID);
            }
          : undefined
      }
      onCreateList={async (name, background) => {
        setError(null);
        const newTaskListId = await createTaskList(name, background);
        setAwaitingTaskListId(newTaskListId);
        openTaskList(newTaskListId, "push");
        logAppEvent("task_list_create");
        return newTaskListId;
      }}
      onJoinList={async (code) => {
        setError(null);
        const taskListId = await fetchTaskListIdByShareCode(code);
        if (!taskListId) {
          throw new LocalizedError("pages.sharecode.notFound");
        }

        if (stateTaskLists.some((taskList) => taskList.id === taskListId)) {
          openTaskList(taskListId, "push");
          return;
        }

        await addSharedTaskListToOrder(taskListId, code);
        setAwaitingTaskListId(taskListId);
        openTaskList(taskListId, "push");
        logAppEvent("share_code_join");
      }}
    />
  );

  const mobileSlideTransitionClass = isViewAnimationReady
    ? "ll-motion-safe-transition-transform ll-motion-safe-duration-300 ll-motion-safe-ease-out-expo ll-motion-reduce-transition-none ll-motion-reduce-duration-0"
    : "ll-transition-none";
  const compactForwardTransform = isRtl
    ? "translateX(-100%)"
    : "translateX(100%)";
  const compactBackTransform = isRtl ? "translateX(100%)" : "translateX(-100%)";
  const getCompactPanelOffscreenTransform = (view: AppView) => {
    if (view === "taskLists") {
      return viewTransitionDirection === "forward"
        ? compactBackTransform
        : compactForwardTransform;
    }

    return viewTransitionDirection === "forward"
      ? compactForwardTransform
      : compactBackTransform;
  };
  const isSkeletonOnColoredBackground = Boolean(
    startupTaskListSnapshot?.background.startsWith("#"),
  );
  const isDetailOnColoredBackground = showsTaskListsSkeleton
    ? isSkeletonOnColoredBackground
    : !hasStartupError && Boolean(taskLists[selectedTaskListIndex]?.background);
  const systemBarBackground =
    isWideLayout || currentView !== "detail" || !isDetailOnColoredBackground
      ? null
      : showsTaskListsSkeleton
        ? (startupTaskListSnapshot?.background ?? null)
        : (taskLists[selectedTaskListIndex]?.background ?? null);
  useEffect(() => {
    if (!systemBarBackground) return;
    const root = document.documentElement;
    root.style.backgroundColor = systemBarBackground;
    return () => {
      root.style.removeProperty("background-color");
    };
  }, [systemBarBackground]);
  const renderDetailSkeleton = (taskRowCount: number) => (
    <div
      className="ll-loading-state ll-h-full ll-p-4"
      role="status"
      aria-label={t("common.loading")}
      aria-busy="true"
      data-colored-background={
        isSkeletonOnColoredBackground ? "true" : undefined
      }
      style={
        startupTaskListSnapshot
          ? { backgroundColor: startupTaskListSnapshot.background }
          : undefined
      }
    >
      <div
        className={clsx(
          "ll-task-column ll-mx-auto ll-w-full ll-flex ll-flex-col ll-gap-4",
          isWideLayout ? "ll-loading-detail-wide" : "ll-pt-24",
        )}
      >
        <div
          aria-hidden="true"
          className="ll-h-6 ll-w-40 ll-animate-pulse ll-rounded ll-bg-gray-300 ll-dark-bg-gray-700"
        />
        <div
          aria-hidden="true"
          className="ll-h-10 ll-w-full ll-animate-pulse ll-rounded-xl ll-bg-gray-300 ll-dark-bg-gray-700"
        />
        <div aria-hidden="true" className="ll-h-10 ll-w-full" />
        <div aria-hidden="true" className="ll-flex ll-flex-col ll-gap-2">
          {Array.from({ length: taskRowCount }, (_, index) => (
            <div
              key={index}
              className="ll-flex ll-h-10 ll-items-center ll-gap-3"
            >
              <div className="ll-h-5 ll-w-5 ll-animate-pulse ll-rounded-full ll-bg-gray-300 ll-dark-bg-gray-700" />
              <div
                className={clsx(
                  "ll-loading-task-text ll-animate-pulse ll-rounded ll-bg-gray-300 ll-dark-bg-gray-700",
                  index === taskRowCount - 1 ? "ll-w-32" : "ll-w-40",
                )}
              />
            </div>
          ))}
        </div>
        <p className="ll-loading-label ll-muted-text" aria-hidden="true">
          {t("common.loading")}
        </p>
      </div>
    </div>
  );
  const renderCompactPanel = (
    view: AppView,
    content: ReactNode,
    className?: string,
  ) => {
    if (
      view !== currentView &&
      view !== compactPanelViews.leaving &&
      !ALWAYS_MOUNTED_COMPACT_VIEWS.includes(view)
    ) {
      return null;
    }
    const offscreenTransform = getCompactPanelOffscreenTransform(view);
    return (
      <CompactPanel
        key={view}
        active={currentView === view}
        transform={currentView === view ? "translateX(0%)" : offscreenTransform}
        enterFrom={offscreenTransform === "translateX(100%)" ? "right" : "left"}
        animationReady={isViewAnimationReady}
        transitionClassName={mobileSlideTransitionClass}
        className={className}
      >
        {content}
      </CompactPanel>
    );
  };

  const taskListsRef = useRef(taskLists);
  taskListsRef.current = taskLists;
  const focusedNewTaskListIdRef = useRef(focusedNewTaskListId);
  focusedNewTaskListIdRef.current = focusedNewTaskListId;
  const selectedTaskListIdRef = useRef(selectedTaskListId);
  selectedTaskListIdRef.current = selectedTaskListId;

  const handleCarouselScrollStart = useCallback(() => {
    setIsCarouselScrolling(true);
    moveNewTaskFocusOnCarouselScrollRef.current =
      focusedNewTaskListIdRef.current === selectedTaskListIdRef.current;
  }, []);

  const handleCarouselScrollEnd = useCallback((index: number) => {
    setIsCarouselScrolling(false);
    const taskList = taskListsRef.current[index];
    if (moveNewTaskFocusOnCarouselScrollRef.current && taskList) {
      setFocusedNewTaskListId(taskList.id);
    }
    moveNewTaskFocusOnCarouselScrollRef.current = false;
  }, []);

  const handleCarouselIndexChange = useCallback(
    (index: number) => {
      const taskList = taskListsRef.current[index];
      if (taskList) {
        openTaskList(taskList.id);
      }
    },
    [openTaskList],
  );

  const getCarouselIndicatorLabel = useCallback(
    (index: number, total: number) => {
      const taskList = taskListsRef.current[index];
      const position = t("a11y.listPosition", {
        index: index + 1,
        total,
      });
      return taskList ? `${taskList.name}, ${position}` : position;
    },
    [t],
  );

  const calendarTaskSettings = useMemo(
    () => ({
      autoSort: settings?.autoSort ?? true,
      language: normalizeLanguage(i18n.language),
      taskInsertPosition: settings?.taskInsertPosition ?? ("top" as const),
    }),
    [i18n.language, settings?.autoSort, settings?.taskInsertPosition],
  );

  const handleSelectCalendarTaskList = useCallback(
    (taskListId: string) =>
      openTaskList(taskListId, isWideLayout ? "replace" : "push"),
    [isWideLayout, openTaskList],
  );

  const detailContent = (
    <div
      className={clsx(
        "ll-min-h-full",
        isWideLayout ? "ll-flex ll-flex-col" : "ll-h-full ll-overflow-hidden",
      )}
    >
      {isSessionPending ? (
        renderDetailSkeleton(4)
      ) : hasStartupError ? (
        <div className="ll-flex ll-h-full ll-items-center ll-justify-center ll-p-4">
          <Alert variant="error">{t("app.error")}</Alert>
        </div>
      ) : isTaskListsHydrating ? (
        renderDetailSkeleton(3)
      ) : hasTaskLists ? (
        <Carousel
          className={isWideLayout ? "ll-min-h-full ll-flex-1" : "ll-h-full"}
          fitContent={isWideLayout}
          indicatorOnColoredBackground={isDetailOnColoredBackground}
          indicatorBackground={
            isCarouselScrolling
              ? null
              : resolveTaskListBackground(
                  taskLists[selectedTaskListIndex]?.background ?? null,
                )
          }
          index={selectedTaskListIndex}
          direction={carouselDirection}
          scrollEnabled={!isTaskSorting && !isTaskDragInteracting}
          onScrollStart={handleCarouselScrollStart}
          onScrollEnd={handleCarouselScrollEnd}
          onIndexChange={handleCarouselIndexChange}
          showIndicators={!isWideLayout}
          ariaLabel={t("app.taskListLocator.label")}
          getIndicatorLabel={getCarouselIndicatorLabel}
        >
          {taskLists.map((taskList) => (
            <div
              key={taskList.id}
              className={clsx(
                "ll-flex ll-w-full ll-flex-col",
                isWideLayout ? "ll-min-h-full" : "ll-h-full",
              )}
              data-colored-background={taskList.background ? "true" : undefined}
              style={{
                backgroundColor: resolveTaskListBackground(taskList.background),
              }}
            >
              <div className={isWideLayout ? "ll-h-10" : "ll-h-88px"} />
              <div
                className={clsx(
                  !isWideLayout && "ll-h-full ll-overflow-y-auto ll-safe-pb-10",
                  isWideLayout &&
                    "ll-task-column ll-mx-auto ll-w-full ll-safe-pb-12",
                )}
              >
                <TaskListCard
                  taskList={taskList}
                  autoSort={settings?.autoSort ?? true}
                  taskInsertPosition={settings?.taskInsertPosition ?? "top"}
                  isActive={selectedTaskListId === taskList.id}
                  shouldFocusNewTaskInput={focusedNewTaskListId === taskList.id}
                  onNewTaskInputFocusChange={handleNewTaskInputFocusChange}
                  onActivate={openTaskList}
                  onSortingChange={setIsTaskSorting}
                  onDragInteractionChange={setIsTaskDragInteracting}
                  activeTaskActionTaskId={
                    !isStartupSnapshotActive &&
                    activeTaskAction?.taskListId === taskList.id
                      ? activeTaskAction.taskId
                      : null
                  }
                  onOpenTaskAction={handleOpenTaskAction}
                  onCloseTaskAction={handleCloseTaskAction}
                  onDeleted={handleTaskListDeleted}
                />
              </div>
            </div>
          ))}
        </Carousel>
      ) : (
        <div className="ll-flex ll-h-full ll-items-center ll-justify-center ll-p-4">
          <TaskStateNotice
            icon="menu"
            titleKey="app.emptyState"
            hintKey="app.emptyStateHint"
          />
        </div>
      )}
    </div>
  );

  const calendarContent = (
    <CalendarScreen
      showCompactHeaderOffset={!isWideLayout}
      isLoading={showsTaskListsSkeleton}
      hasLoadError={hasStartupError}
      taskLists={taskLists}
      taskSettings={calendarTaskSettings}
      defaultTaskListId={selectedTaskListId}
      onSelectTaskList={handleSelectCalendarTaskList}
    />
  );

  const taskListsRootContent = (
    <div className="ll-h-full ll-overflow-y-auto ll-bg-white-b ll-dark-bg-gray-900b">
      <h1 className="ll-sr-only">{t("app.drawerTitle")}</h1>
      {error ? (
        <Alert variant="error" className="ll-sidebar-alert">
          {error}
        </Alert>
      ) : null}
      {showsTaskListsSkeleton ? taskListsPanelSkeleton : drawerPanel}
    </div>
  );

  if (authStatus === "unauthenticated") {
    return <Spinner fullPage />;
  }

  return (
    <div
      inert={isStartupSnapshotActive}
      className="ll-app-shell ll-h-full ll-min-h-full ll-w-full ll-overflow-hidden ll-text-gray-900 ll-dark-text-gray-50"
    >
      <div
        className={clsx(
          "ll-flex ll-h-full",
          isWideLayout ? "ll-flex-row ll-items-start" : "ll-flex-col",
        )}
      >
        {isWideLayout && isSidebarHidden ? (
          <div
            data-colored-background={
              currentView === "detail" && isDetailOnColoredBackground
                ? "true"
                : undefined
            }
          >
            <button
              type="button"
              id={SIDEBAR_SHOW_BUTTON_ID}
              onClick={() => {
                setIsSidebarHidden(false);
                focusAfterRender(SIDEBAR_HIDE_BUTTON_ID);
              }}
              title={t("app.sidebarShow")}
              aria-label={t("app.sidebarShow")}
              aria-expanded="false"
              aria-controls={SIDEBAR_ID}
              className={clsx(
                ICON_BUTTON_CLASS,
                "ll-sidebar-toggle ll-sidebar-show",
              )}
            >
              <AppIcon name="menu" aria-hidden="true" focusable="false" />
            </button>
          </div>
        ) : null}
        {isWideLayout && !isSidebarHidden ? (
          <aside
            id={SIDEBAR_ID}
            className="ll-sticky ll-top-0 ll-w-360px ll-max-w-420px ll-shrink-0b ll-self-stretch"
          >
            <div className="ll-flex ll-h-full ll-flex-col ll-overflow-y-auto ll-bg-white-b ll-dark-bg-gray-900b">
              {error ? (
                <Alert variant="error" className="ll-sidebar-alert">
                  {error}
                </Alert>
              ) : null}
              {showsTaskListsSkeleton ? taskListsPanelSkeleton : drawerPanel}
            </div>
          </aside>
        ) : null}

        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className={clsx(
            "ll-flex ll-h-full ll-min-h-0 ll-w-full ll-min-w-0 ll-flex-1 ll-flex-col",
            isWideLayout && "ll-overflow-y-auto",
          )}
        >
          {isWideLayout ? (
            <div className="ll-min-h-full">
              {currentView === "settings" ? (
                <div className="ll-h-full ll-overflow-y-auto">
                  <SettingsView onOpenLicenses={() => openView("licenses")} />
                </div>
              ) : currentView === "licenses" ? (
                <div className="ll-h-full ll-overflow-y-auto">
                  <LicensesView
                    onBack={() => openView("settings")}
                    showBackButton
                  />
                </div>
              ) : currentView === "calendar" ? (
                calendarContent
              ) : currentView === "reminders" ? (
                <div className="ll-h-full ll-overflow-y-auto">
                  <RemindersView />
                </div>
              ) : (
                detailContent
              )}
            </div>
          ) : (
            <div className="ll-relative ll-h-full ll-overflow-hidden">
              {renderCompactPanel("taskLists", taskListsRootContent)}
              {renderCompactPanel(
                "detail",
                <>
                  <div
                    className="ll-absolute ll-z-20 ll-w-full"
                    data-colored-background={
                      isDetailOnColoredBackground ? "true" : undefined
                    }
                  >
                    <AppHeader
                      backLabel={t("common.back")}
                      onBack={handleBackToTaskLists}
                      center={<TodayDate />}
                    />
                  </div>
                  {detailContent}
                </>,
              )}
              {renderCompactPanel(
                "settings",
                <div className="ll-h-full ll-overflow-y-auto">
                  <SettingsView
                    onBack={handleBackToTaskLists}
                    showBackButton
                    onOpenLicenses={() => openView("licenses", "push")}
                  />
                </div>,
                "ll-bg-gray-50 ll-dark-bg-gray-950",
              )}
              {renderCompactPanel(
                "licenses",
                <div className="ll-h-full ll-overflow-y-auto">
                  <LicensesView onBack={handleBackToTaskLists} compact />
                </div>,
                "ll-bg-gray-50 ll-dark-bg-gray-950",
              )}
              {renderCompactPanel(
                "calendar",
                <>
                  <div className="ll-absolute ll-z-20 ll-w-full">
                    <AppHeader
                      backLabel={t("common.back")}
                      onBack={handleBackToTaskLists}
                      title={t("app.calendar")}
                    />
                  </div>
                  {calendarContent}
                </>,
                "ll-bg-gray-50 ll-dark-bg-gray-950",
              )}
              {renderCompactPanel(
                "reminders",
                <div className="ll-h-full ll-overflow-y-auto">
                  <RemindersView onBack={handleBackToTaskLists} />
                </div>,
                "ll-bg-gray-50 ll-dark-bg-gray-950",
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
