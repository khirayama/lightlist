import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useReducer,
  useState,
  useMemo,
} from "react";
import type { Context, ReactNode } from "react";
import i18next from "i18next";
import { onAuthStateChanged } from "firebase/auth";
import type { User as FirebaseAuthUser } from "firebase/auth";
import {
  deleteField,
  doc,
  FieldPath,
  onSnapshot,
  updateDoc,
} from "firebase/firestore";
import type { DocumentData, QuerySnapshot } from "firebase/firestore";
import {
  type Settings,
  type TaskList,
  type TaskListOrderStore,
  type TaskListStore,
  areItemsIdentical,
  assertShareCodeStore,
  assertTaskListOrderStore,
  assertTaskListStore,
  compareStringIds,
  getOrderedTasks,
  isRecord,
  isSafeId,
  isShallowEqual,
  normalizeLanguage,
  normalizeShareCode,
  readTaskStoreTask,
  reuseTaskList,
} from "./model";
import {
  type RetryingListener,
  type User,
  getAuthInstance,
  getDbInstance,
  getMemberKey,
  getMemberTaskListsQuery,
  isServerSnapshot,
  listenWithRetry,
  logException,
  readLastUid,
  readStorageItem,
  reportError,
  writeLastUid,
  writeStorageItem,
} from "./firebase";
import {
  assertSettings,
  enqueueTaskListMutation,
  ensureInitialUserData,
  getTaskListOrderEntries,
} from "./sync";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type DataLoadStatus = "idle" | "loading" | "ready" | "error";

type AppState = {
  user: User | null;
  authStatus: AuthStatus;
  settings: Settings | null;
  settingsStatus: DataLoadStatus;
  taskLists: TaskList[];
  taskListOrderStatus: DataLoadStatus;
  taskListDocsStatus: DataLoadStatus;
  taskListOrderUpdatedAt: number | null;
  startupError: string | null;
};

type HapticKind = "selection" | "light" | "medium" | "success" | "warning";

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 8,
  light: 12,
  medium: 24,
  success: [12, 50, 20],
  warning: [20, 60, 20],
};

let hapticsEnabled = false;

export const supportsHaptics = () => typeof navigator.vibrate === "function";

export const triggerHaptic = (kind: HapticKind) => {
  if (!hapticsEnabled || !supportsHaptics()) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate(HAPTIC_PATTERNS[kind]);
};

const AUTH_FREE_PAGES = new Set(["404", "500"]);

export const isAuthFreePage = (): boolean =>
  AUTH_FREE_PAGES.has(document.body.dataset.page ?? "");

type SessionState = Pick<AppState, "authStatus" | "user">;

type SessionContextValue = SessionState & {
  activeUid: string | null;
  isStartupSnapshotActive: boolean;
};

type StartupLiveSource = "settings" | "taskListOrder" | "taskLists";

type SettingsState = Pick<AppState, "settings" | "settingsStatus">;

type SettingsContextValue = SettingsState & {
  isCreatingInitialData: boolean;
  setOptimisticAutoSort: (autoSort: boolean) => void;
};

type TaskListsState = {
  taskListOrder: TaskListOrderStore | null;
  taskListOrderStatus: AppState["taskListOrderStatus"];
  taskListDocsStatus: AppState["taskListDocsStatus"];
  taskListsById: Record<string, TaskListStore>;
};

const initialSessionState: SessionState = {
  authStatus: "loading",
  user: null,
};

const initialSettingsState: SettingsState = {
  settings: null,
  settingsStatus: "idle",
};

const initialTaskListsState = (
  taskListOrderStatus: AppState["taskListOrderStatus"] = "idle",
): TaskListsState => ({
  taskListOrder: null,
  taskListOrderStatus,
  taskListDocsStatus: "idle",
  taskListsById: {},
});

const toUser = (user: FirebaseAuthUser | null): User | null =>
  user ? { uid: user.uid, email: user.email } : null;

const malformedTaskCleanupKeys = new Set<string>();

function getMalformedTaskIds(taskListData: unknown): string[] {
  if (!isRecord(taskListData) || !isRecord(taskListData.tasks)) return [];
  return Object.entries(taskListData.tasks)
    .filter(
      ([taskId, task]) => taskId.length > 0 && !readTaskStoreTask(taskId, task),
    )
    .map(([taskId]) => taskId)
    .sort();
}

function scheduleMalformedTaskCleanup(
  taskListId: string,
  malformedTaskIds: string[],
) {
  if (malformedTaskIds.length === 0) return;
  const cleanupKey = `${taskListId}:${malformedTaskIds.join("|")}`;
  if (malformedTaskCleanupKeys.has(cleanupKey)) return;
  malformedTaskCleanupKeys.add(cleanupKey);
  void enqueueTaskListMutation(
    taskListId,
    async () => {
      return {
        committed: updateDoc(
          doc(getDbInstance(), "taskLists", taskListId),
          "updatedAt",
          Date.now(),
          ...malformedTaskIds.flatMap((taskId) => [
            new FieldPath("tasks", taskId),
            deleteField(),
          ]),
        ),
      };
    },
    { waitForCommit: true },
  )
    .catch((error) => {
      reportError("malformed_task_cleanup", error);
    })
    .finally(() => {
      malformedTaskCleanupKeys.delete(cleanupKey);
    });
}

const mapTaskListStoreToTaskList = (
  taskListId: string,
  taskListData: TaskListStore,
): TaskList => ({
  id: taskListId,
  name: taskListData.name,
  tasks: getOrderedTasks(taskListData),
  history: taskListData.history,
  shareCode: taskListData.shareCode,
  background: taskListData.background,
  memberCount: taskListData.memberCount,
  createdAt: taskListData.createdAt,
  updatedAt: taskListData.updatedAt,
});

const getOrderedTaskListIds = (
  taskListOrder: TaskListOrderStore | null,
): string[] =>
  getTaskListOrderEntries(taskListOrder)
    .sort((a, b) => a[1].order - b[1].order || compareStringIds(a[0], b[0]))
    .map(([taskListId]) => taskListId);

const STARTUP_SNAPSHOT_STORAGE_KEY = "lightlist.startupSnapshot";

type StartupSnapshot = {
  uid: string;
  settings: Settings;
  taskListOrder: TaskListOrderStore | null;
  taskListsById: Record<string, TaskListStore>;
};

export const clearStartupSnapshot = (): void => {
  writeStorageItem(STARTUP_SNAPSHOT_STORAGE_KEY, null);
};

const readStartupSnapshot = (uid: string | null): StartupSnapshot | null => {
  if (!uid) return null;
  const raw = readStorageItem(STARTUP_SNAPSHOT_STORAGE_KEY);
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.uid !== uid || !Array.isArray(data.taskLists)) {
      throw new Error("Startup snapshot is malformed");
    }
    const settings = assertSettings(data.settings);
    const taskListsById: Record<string, TaskListStore> = {};
    data.taskLists.forEach((taskListData: unknown) => {
      if (
        !isRecord(taskListData) ||
        typeof taskListData.id !== "string" ||
        !isSafeId(taskListData.id)
      ) {
        throw new Error("Startup snapshot is malformed");
      }
      taskListsById[taskListData.id] = assertTaskListStore(
        taskListData,
        taskListData.id,
      );
    });
    return {
      uid,
      settings,
      taskListOrder:
        data.taskListOrder == null
          ? null
          : assertTaskListOrderStore(data.taskListOrder),
      taskListsById,
    };
  } catch {
    clearStartupSnapshot();
    return null;
  }
};

const writeStartupSnapshot = (snapshot: StartupSnapshot): void => {
  const saved = writeStorageItem(
    STARTUP_SNAPSHOT_STORAGE_KEY,
    JSON.stringify({
      uid: snapshot.uid,
      settings: snapshot.settings,
      taskListOrder: snapshot.taskListOrder,
      taskLists: Object.values(snapshot.taskListsById),
    }),
  );
  if (!saved) clearStartupSnapshot();
};

const hydrateTaskListsState = (
  snapshot: StartupSnapshot | null,
): TaskListsState =>
  snapshot
    ? {
        ...initialTaskListsState("ready"),
        taskListOrder: snapshot.taskListOrder,
        taskListDocsStatus: "loading",
        taskListsById: snapshot.taskListsById,
      }
    : initialTaskListsState();

type TaskListsAction =
  | {
      type: "reset";
      taskListOrderStatus?: AppState["taskListOrderStatus"];
    }
  | {
      type: "hydrate";
      snapshot: StartupSnapshot;
    }
  | {
      type: "setTaskListOrder";
      taskListOrder: TaskListOrderStore | null;
      taskListOrderStatus: AppState["taskListOrderStatus"];
    }
  | {
      type: "setTaskListDocs";
      taskListsById: Record<string, TaskListStore>;
    }
  | {
      type: "setTaskListDocsStatus";
      taskListDocsStatus: AppState["taskListDocsStatus"];
    };

const taskListsReducer = (
  state: TaskListsState,
  action: TaskListsAction,
): TaskListsState => {
  switch (action.type) {
    case "reset":
      return initialTaskListsState(action.taskListOrderStatus ?? "idle");
    case "hydrate":
      return hydrateTaskListsState(action.snapshot);
    case "setTaskListOrder":
      return {
        ...state,
        taskListOrder: action.taskListOrder,
        taskListOrderStatus: action.taskListOrderStatus,
      };
    case "setTaskListDocs": {
      const previousIds = Object.keys(state.taskListsById);
      const nextIds = Object.keys(action.taskListsById);
      if (
        previousIds.length === nextIds.length &&
        nextIds.every(
          (taskListId) =>
            state.taskListsById[taskListId] ===
            action.taskListsById[taskListId],
        )
      ) {
        return state;
      }
      return { ...state, taskListsById: action.taskListsById };
    }
    case "setTaskListDocsStatus":
      return state.taskListDocsStatus === action.taskListDocsStatus
        ? state
        : { ...state, taskListDocsStatus: action.taskListDocsStatus };
    default:
      return state;
  }
};

type DecodedTaskList = {
  taskList: TaskListStore | null;
  malformedTaskIds: string[];
};

type TaskListsContextValue = {
  taskListOrderStatus: AppState["taskListOrderStatus"];
  taskListDocsStatus: AppState["taskListDocsStatus"];
  taskLists: TaskList[];
  hasStartupError: boolean;
};

const SessionContext = createContext<SessionContextValue | null>(null);

const SettingsContext = createContext<SettingsContextValue | null>(null);

const TaskListsContext = createContext<TaskListsContextValue | null>(null);

function useRequiredContext<T>(context: Context<T | null>): T {
  const value = useContext(context);
  if (!value) {
    throw new Error("AppStateProvider is required");
  }
  return value;
}

export function AppStateProvider({
  children,
  loadAppData = true,
}: {
  children: ReactNode;
  loadAppData?: boolean;
}) {
  const [session, setSession] = useState<SessionState>(initialSessionState);
  const [storedLastUid] = useState(readLastUid);
  const [startupSnapshot] = useState(() =>
    loadAppData && document.body.dataset.page === "app"
      ? readStartupSnapshot(storedLastUid)
      : null,
  );
  const startupLiveRef = useRef<Record<StartupLiveSource, boolean>>({
    settings: false,
    taskListOrder: false,
    taskLists: false,
  });
  const [isStartupSnapshotPending, setIsStartupSnapshotPending] = useState(
    startupSnapshot !== null,
  );
  const markStartupLive = useCallback((source: StartupLiveSource) => {
    const live = startupLiveRef.current;
    if (live[source]) return;
    live[source] = true;
    if (live.settings && live.taskListOrder && live.taskLists) {
      setIsStartupSnapshotPending(false);
    }
  }, []);
  const [settingsState, setSettingsState] = useState<SettingsState>(() =>
    startupSnapshot
      ? { settings: startupSnapshot.settings, settingsStatus: "ready" }
      : initialSettingsState,
  );
  const [isCreatingInitialData, setIsCreatingInitialData] = useState(false);
  const optimisticAutoSortRef = useRef<boolean | null>(null);
  const [taskListsState, dispatchTaskLists] = useReducer(
    taskListsReducer,
    startupSnapshot,
    hydrateTaskListsState,
  );
  const taskListOrderStateRef = useRef(taskListsState.taskListOrder);
  taskListOrderStateRef.current = taskListsState.taskListOrder;

  useEffect(() => {
    if (isAuthFreePage()) {
      setSession({ authStatus: "unauthenticated", user: null });
      return;
    }
    const unsubscribe = onAuthStateChanged(getAuthInstance(), (user) => {
      writeLastUid(user?.uid ?? null);
      if (!user) clearStartupSnapshot();
      setSession({
        authStatus: user ? "authenticated" : "unauthenticated",
        user: toUser(user),
      });
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const activeUid =
    session.user?.uid ??
    (session.authStatus === "loading" ? storedLastUid : null);
  const isStartupSnapshotActive =
    isStartupSnapshotPending && startupSnapshot?.uid === activeUid;

  const setOptimisticAutoSort = useCallback((autoSort: boolean) => {
    optimisticAutoSortRef.current = autoSort;
    setSettingsState((current) =>
      current.settings
        ? {
            ...current,
            settings: { ...current.settings, autoSort },
          }
        : current,
    );
  }, []);

  useEffect(() => {
    optimisticAutoSortRef.current = null;
    setIsCreatingInitialData(false);
    if (!loadAppData || !activeUid) {
      setSettingsState(initialSettingsState);
      return;
    }

    const settingsRef = doc(getDbInstance(), "settings", activeUid);
    const startupSettings =
      startupSnapshot?.uid === activeUid && !startupLiveRef.current.settings
        ? startupSnapshot.settings
        : null;
    setSettingsState((current) =>
      startupSettings
        ? { settings: startupSettings, settingsStatus: "ready" }
        : { settings: current.settings, settingsStatus: "loading" },
    );

    let disposed = false;
    let settingsExisted = false;
    let failed = false;
    const listener = listenWithRetry({
      source: "settings",
      onFailure: () => {
        markStartupLive("settings");
        failed = true;
        setSettingsState((current) => ({
          settings: current.settings,
          settingsStatus: "error",
        }));
      },
      subscribe: (onError) =>
        onSnapshot(
          settingsRef,
          { includeMetadataChanges: true },
          (snapshot) => {
            markStartupLive("settings");
            if (snapshot.exists()) {
              settingsExisted = true;
            } else if (settingsExisted) {
              return;
            }
            try {
              const nextSettings = assertSettings(
                snapshot.exists() ? snapshot.data() : {},
              );
              const optimisticAutoSort = optimisticAutoSortRef.current;
              if (
                optimisticAutoSort !== null &&
                nextSettings.autoSort === optimisticAutoSort
              ) {
                optimisticAutoSortRef.current = null;
              }
              const settings: Settings = {
                ...nextSettings,
                autoSort:
                  optimisticAutoSortRef.current ?? nextSettings.autoSort,
              };
              const isServerConfirmed = isServerSnapshot(snapshot);
              if (isServerConfirmed) {
                listener.markHealthy();
                failed = false;
              }
              const settingsStatus = failed ? "error" : "ready";
              setSettingsState((current) =>
                current.settingsStatus === settingsStatus &&
                current.settings &&
                isShallowEqual(current.settings, settings)
                  ? current
                  : { settings, settingsStatus },
              );
              if (
                isServerConfirmed &&
                !snapshot.exists() &&
                getAuthInstance().currentUser?.uid === activeUid
              ) {
                setIsCreatingInitialData(true);
                void ensureInitialUserData(
                  activeUid,
                  normalizeLanguage(i18next.language),
                )
                  .catch((error: unknown) => {
                    logException("initial_user_data", error);
                  })
                  .finally(() => {
                    if (!disposed) setIsCreatingInitialData(false);
                  });
              }
            } catch (error) {
              reportError("settings_decode", error);
              setSettingsState((current) => ({
                settings: current.settings,
                settingsStatus: "error",
              }));
            }
          },
          onError,
        ),
    });
    return () => {
      disposed = true;
      listener.dispose();
    };
  }, [activeUid, loadAppData, markStartupLive, startupSnapshot]);

  useEffect(() => {
    if (!loadAppData || !activeUid) {
      dispatchTaskLists({ type: "reset", taskListOrderStatus: "idle" });
      return;
    }

    const taskListOrderRef = doc(getDbInstance(), "taskListOrder", activeUid);
    if (
      startupSnapshot?.uid === activeUid &&
      !startupLiveRef.current.taskListOrder &&
      !startupLiveRef.current.taskLists
    ) {
      dispatchTaskLists({ type: "hydrate", snapshot: startupSnapshot });
    } else {
      dispatchTaskLists({ type: "reset", taskListOrderStatus: "loading" });
    }

    let failed = false;
    const markOrderError = () =>
      dispatchTaskLists({
        type: "setTaskListOrder",
        taskListOrder: taskListOrderStateRef.current,
        taskListOrderStatus: "error",
      });
    const listener = listenWithRetry({
      source: "task_list_order",
      onFailure: () => {
        markStartupLive("taskListOrder");
        failed = true;
        markOrderError();
      },
      subscribe: (onError) =>
        onSnapshot(
          taskListOrderRef,
          { includeMetadataChanges: true },
          (snapshot) => {
            markStartupLive("taskListOrder");
            try {
              const taskListOrder = snapshot.exists()
                ? assertTaskListOrderStore(snapshot.data())
                : null;
              if (isServerSnapshot(snapshot)) {
                listener.markHealthy();
                failed = false;
              }
              dispatchTaskLists({
                type: "setTaskListOrder",
                taskListOrder,
                taskListOrderStatus: failed ? "error" : "ready",
              });
            } catch (error) {
              reportError("task_list_order_decode", error);
              markOrderError();
            }
          },
          onError,
        ),
    });
    return listener.dispose;
  }, [activeUid, loadAppData, markStartupLive, startupSnapshot]);

  const orderedTaskListIds = useMemo(
    () => getOrderedTaskListIds(taskListsState.taskListOrder),
    [taskListsState.taskListOrder],
  );
  useEffect(() => {
    if (!loadAppData || !activeUid) {
      dispatchTaskLists({ type: "setTaskListDocs", taskListsById: {} });
      return;
    }
    dispatchTaskLists({
      type: "setTaskListDocsStatus",
      taskListDocsStatus: "loading",
    });

    let disposed = false;
    let failed = false;
    let listener: RetryingListener | null = null;
    // docChanges() は同じ listener の前回 snapshot との差分なので、cache は購読ごとに作り直す
    const applyTaskListSnapshot = (
      snapshot: QuerySnapshot<DocumentData>,
      decodedTaskLists: Map<string, DecodedTaskList>,
      hasAppliedSnapshot: boolean,
    ) => {
      const changes = snapshot.docChanges();
      if (hasAppliedSnapshot && changes.length === 0) {
        for (const documentSnapshot of snapshot.docs) {
          const decoded = decodedTaskLists.get(documentSnapshot.id);
          if (decoded && isServerSnapshot(documentSnapshot)) {
            scheduleMalformedTaskCleanup(
              documentSnapshot.id,
              decoded.malformedTaskIds,
            );
          }
        }
        return;
      }
      changes.forEach((change) => {
        decodedTaskLists.delete(change.doc.id);
      });
      const taskListsById: Record<string, TaskListStore> = {};
      snapshot.docs.forEach((documentSnapshot) => {
        const taskListId = documentSnapshot.id;
        let decoded = decodedTaskLists.get(taskListId);
        if (!decoded) {
          const rawTaskListData = documentSnapshot.data();
          let taskList: TaskListStore | null = null;
          try {
            taskList = assertTaskListStore(rawTaskListData, taskListId);
          } catch (error) {
            reportError("task_list_decode", error);
          }
          decoded = {
            taskList,
            malformedTaskIds: getMalformedTaskIds(rawTaskListData),
          };
          decodedTaskLists.set(taskListId, decoded);
        }
        if (isServerSnapshot(documentSnapshot)) {
          scheduleMalformedTaskCleanup(taskListId, decoded.malformedTaskIds);
        }
        if (decoded.taskList) taskListsById[taskListId] = decoded.taskList;
      });
      dispatchTaskLists({ type: "setTaskListDocs", taskListsById });
    };
    void getMemberKey(activeUid)
      .then((memberKey) => {
        if (disposed) return;
        const taskListsListener = listenWithRetry({
          source: "task_lists",
          onFailure: () => {
            markStartupLive("taskLists");
            failed = true;
            dispatchTaskLists({
              type: "setTaskListDocsStatus",
              taskListDocsStatus: "error",
            });
          },
          subscribe: (onError) => {
            const decodedTaskLists = new Map<string, DecodedTaskList>();
            let hasAppliedSnapshot = false;
            return onSnapshot(
              getMemberTaskListsQuery(getDbInstance(), memberKey),
              { includeMetadataChanges: true },
              (snapshot) => {
                markStartupLive("taskLists");
                applyTaskListSnapshot(
                  snapshot,
                  decodedTaskLists,
                  hasAppliedSnapshot,
                );
                hasAppliedSnapshot = true;
                if (isServerSnapshot(snapshot)) {
                  taskListsListener.markHealthy();
                  failed = false;
                }
                dispatchTaskLists({
                  type: "setTaskListDocsStatus",
                  taskListDocsStatus: failed ? "error" : "ready",
                });
              },
              onError,
            );
          },
        });
        listener = taskListsListener;
      })
      .catch((error: unknown) => {
        if (disposed) return;
        logException("task_lists_member_key", error);
        markStartupLive("taskLists");
        failed = true;
        dispatchTaskLists({
          type: "setTaskListDocsStatus",
          taskListDocsStatus: "error",
        });
      });
    return () => {
      disposed = true;
      listener?.dispose();
    };
  }, [activeUid, loadAppData, markStartupLive]);

  const previousTaskListsRef = useRef<TaskList[]>([]);
  const taskLists = useMemo(() => {
    const previousTaskLists = previousTaskListsRef.current;
    const previousTaskListsById = new Map(
      previousTaskLists.map((taskList) => [taskList.id, taskList]),
    );
    const nextTaskLists = orderedTaskListIds.flatMap((taskListId) => {
      const taskListData = taskListsState.taskListsById[taskListId];
      return taskListData
        ? [
            reuseTaskList(
              previousTaskListsById.get(taskListId),
              mapTaskListStoreToTaskList(taskListId, taskListData),
            ),
          ]
        : [];
    });
    if (areItemsIdentical(nextTaskLists, previousTaskLists)) {
      return previousTaskLists;
    }
    previousTaskListsRef.current = nextTaskLists;
    return nextTaskLists;
  }, [orderedTaskListIds, taskListsState.taskListsById]);

  const hasStartupError =
    settingsState.settingsStatus === "error" ||
    taskListsState.taskListOrderStatus === "error" ||
    (taskListsState.taskListDocsStatus === "error" &&
      Object.keys(taskListsState.taskListsById).length === 0);

  const taskListsContextValue = useMemo<TaskListsContextValue>(
    () => ({
      taskListOrderStatus: taskListsState.taskListOrderStatus,
      taskListDocsStatus: taskListsState.taskListDocsStatus,
      taskLists,
      hasStartupError,
    }),
    [
      hasStartupError,
      taskLists,
      taskListsState.taskListDocsStatus,
      taskListsState.taskListOrderStatus,
    ],
  );

  const persistUid =
    session.authStatus === "authenticated" ? (session.user?.uid ?? null) : null;
  useEffect(() => {
    if (
      !loadAppData ||
      !persistUid ||
      isStartupSnapshotActive ||
      !settingsState.settings ||
      settingsState.settingsStatus !== "ready" ||
      taskListsState.taskListOrderStatus !== "ready" ||
      taskListsState.taskListDocsStatus !== "ready"
    ) {
      return;
    }
    const snapshot: StartupSnapshot = {
      uid: persistUid,
      settings: settingsState.settings,
      taskListOrder: taskListsState.taskListOrder,
      taskListsById: taskListsState.taskListsById,
    };
    const write = () => {
      window.removeEventListener("pagehide", write);
      writeStartupSnapshot(snapshot);
    };
    const timer = window.setTimeout(write, 1000);
    window.addEventListener("pagehide", write);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", write);
    };
  }, [
    isStartupSnapshotActive,
    loadAppData,
    persistUid,
    settingsState.settings,
    settingsState.settingsStatus,
    taskListsState.taskListDocsStatus,
    taskListsState.taskListOrder,
    taskListsState.taskListOrderStatus,
    taskListsState.taskListsById,
  ]);

  const sessionContextValue = useMemo<SessionContextValue>(
    () => ({ ...session, activeUid, isStartupSnapshotActive }),
    [session, activeUid, isStartupSnapshotActive],
  );

  const settingsContextValue = useMemo<SettingsContextValue>(
    () => ({ ...settingsState, isCreatingInitialData, setOptimisticAutoSort }),
    [settingsState, isCreatingInitialData, setOptimisticAutoSort],
  );

  useEffect(() => {
    hapticsEnabled = settingsState.settings?.hapticsEnabled ?? false;
  }, [settingsState.settings?.hapticsEnabled]);

  return (
    <SessionContext.Provider value={sessionContextValue}>
      <SettingsContext.Provider value={settingsContextValue}>
        <TaskListsContext.Provider value={taskListsContextValue}>
          {children}
        </TaskListsContext.Provider>
      </SettingsContext.Provider>
    </SessionContext.Provider>
  );
}

export function useSessionState(): SessionContextValue {
  return useRequiredContext(SessionContext);
}

export function useAuthStatus(): AppState["authStatus"] {
  return useSessionState().authStatus;
}

export function useUser(): User | null {
  return useSessionState().user;
}

export function useSettingsState(): SettingsContextValue {
  return useRequiredContext(SettingsContext);
}

export function useSettings(): AppState["settings"] {
  return useSettingsState().settings;
}

export function useTaskListIndexState(): TaskListsContextValue {
  return useRequiredContext(TaskListsContext);
}

type SharePreviewState =
  | { status: "loading" }
  | { status: "notFound" }
  | { status: "error" }
  | { status: "ready"; taskListId: string; taskList: TaskList | null };

export function useSharePreview(shareCode: string | null): SharePreviewState {
  const [state, setState] = useState<SharePreviewState>({ status: "loading" });

  useEffect(() => {
    const normalizedCode = shareCode ? normalizeShareCode(shareCode) : null;
    if (!normalizedCode) {
      setState({ status: "notFound" });
      return;
    }
    setState({ status: "loading" });
    const listener = listenWithRetry({
      source: "share_preview",
      shouldRetry: (error) => error.code !== "permission-denied",
      onFailure: (error) => {
        setState(
          error.code === "permission-denied"
            ? { status: "notFound" }
            : { status: "error" },
        );
      },
      subscribe: (onError) =>
        onSnapshot(
          doc(getDbInstance(), "shareCodes", normalizedCode),
          { includeMetadataChanges: true },
          (snapshot) => {
            if (!snapshot.exists()) {
              setState({
                status: snapshot.metadata.fromCache ? "error" : "notFound",
              });
              return;
            }
            try {
              const shareCodeData = assertShareCodeStore(
                snapshot.data(),
                normalizedCode,
              );
              setState({
                status: "ready",
                taskListId: shareCodeData.taskListId,
                taskList: shareCodeData.preview
                  ? mapTaskListStoreToTaskList(
                      shareCodeData.taskListId,
                      shareCodeData.preview,
                    )
                  : null,
              });
              if (isServerSnapshot(snapshot)) {
                listener.markHealthy();
              }
            } catch (error) {
              reportError("share_preview_decode", error);
              setState({ status: "error" });
            }
          },
          onError,
        ),
    });
    return listener.dispose;
  }, [shareCode]);

  return state;
}
