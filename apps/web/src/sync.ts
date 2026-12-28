import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail as firebaseSendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updatePassword,
  verifyBeforeUpdateEmail,
} from "firebase/auth";
import type { User as FirebaseAuthUser } from "firebase/auth";
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  getDocs,
  query,
  increment,
  setDoc,
  updateDoc,
  waitForPendingWrites,
  writeBatch,
  where,
} from "firebase/firestore";
import type {
  DocumentReference,
  Firestore,
  WriteBatch,
} from "firebase/firestore";
import {
  DEFAULT_LANGUAGE,
  type Language,
  type ResolvedTaskSettings,
  type Settings,
  type SettingsStore,
  TASK_LIST_ORDER_METADATA_KEYS,
  type Task,
  type TaskListOrderEntry,
  type TaskListOrderStore,
  type TaskListStore,
  type TaskListStoreTask,
  assertShareCodeStore,
  assertTaskListOrderStore,
  assertTaskListStore,
  buildHistory,
  buildTaskUpdateData,
  compareStringIds,
  getAutoSortedTasks,
  getOrderedTasks,
  getSortedTasks,
  getTranslationBundle,
  hasTaskContent,
  isLanguage,
  isRecord,
  isSafeId,
  normalizeLanguage,
  normalizeShareCode,
  reorderTasksByIds,
  resolveTaskInput,
  sha256Hex,
} from "./model";
import { isAbortError, isCodedError } from "./i18n";
import {
  getAuthInstance,
  getDbInstance,
  getMemberKey,
  logException,
  resolveWebNotificationToken,
  unregisterWebNotificationDevice,
} from "./firebase";

type TaskListWrite<Result = void> = {
  committed: Promise<void>;
  result?: Result;
};

type TaskListMutationOptions = { waitForCommit?: boolean };

export const taskListMutationQueues = new Map<string, Promise<void>>();

const taskListSubmissionQueues = new Map<string, Promise<void>>();

export const syncFailureListeners = new Set<() => void>();

export function trackCommit(committed: Promise<void>) {
  void committed.catch((error: unknown) => {
    logException("sync_commit", error);
    syncFailureListeners.forEach((listener) => listener());
  });
}

export function waitForTaskListMutations(taskListIds: string[]): Promise<void> {
  return Promise.all(
    taskListIds.map((id) => taskListMutationQueues.get(id)),
  ).then(() => undefined);
}

export async function enqueueTaskListMutation<Result = void>(
  taskListId: string,
  operation: () => Promise<TaskListWrite<Result> | void>,
  options?: TaskListMutationOptions,
): Promise<Result | undefined> {
  return enqueueTaskListMutations([taskListId], operation, options);
}

async function enqueueTaskListMutations<Result = void>(
  taskListIds: string[],
  operation: () => Promise<TaskListWrite<Result> | void>,
  { waitForCommit = false }: TaskListMutationOptions = {},
): Promise<Result | undefined> {
  const ids = [...new Set(taskListIds)].sort(compareStringIds);
  const previousSubmissions = ids.map(
    (id) => taskListSubmissionQueues.get(id) ?? Promise.resolve(),
  );
  const previousWrites = ids.map(
    (id) => taskListMutationQueues.get(id) ?? Promise.resolve(),
  );
  const submitted = Promise.all(previousSubmissions).then(operation);
  const submission = submitted.then(
    () => undefined,
    () => undefined,
  );
  ids.forEach((id) => taskListSubmissionQueues.set(id, submission));
  void submission.then(() => {
    ids.forEach((id) => {
      if (taskListSubmissionQueues.get(id) === submission)
        taskListSubmissionQueues.delete(id);
    });
  });
  const committed = submitted.then((write) => write?.committed);
  const pending = Promise.allSettled([...previousWrites, committed]).then(
    () => {
      ids.forEach((id) => {
        if (taskListMutationQueues.get(id) === pending)
          taskListMutationQueues.delete(id);
      });
    },
  );
  ids.forEach((id) => taskListMutationQueues.set(id, pending));
  void committed.catch(() => undefined);
  const write = await submitted;
  if (waitForCommit) {
    await pending;
    await committed;
  } else if (write) {
    trackCommit(write.committed);
  }
  return write?.result;
}

export type AuthFormData = {
  email: string;
  password: string;
  confirmPassword?: string;
  requirePasswordConfirm?: boolean;
};

const AUTH_SIGN_IN_TIMEOUT_MS = 10_000;

export type EmailChangeFormData = {
  newEmail: string;
};

export const getTaskListOrderEntries = (
  taskListOrder: TaskListOrderStore | null,
): Array<[string, TaskListOrderEntry]> =>
  Object.entries(taskListOrder ?? {}).flatMap(([key, value]) =>
    !TASK_LIST_ORDER_METADATA_KEYS.has(key) &&
    isRecord(value) &&
    typeof value.order === "number"
      ? [[key, { order: value.order }] as [string, TaskListOrderEntry]]
      : [],
  );

const withAuthLanguage = async <T>(
  language: Language,
  fn: () => Promise<T>,
): Promise<T> => {
  const auth = getAuthInstance();
  const previousLanguageCode = auth.languageCode;
  auth.languageCode = language;
  try {
    return await fn();
  } finally {
    auth.languageCode = previousLanguageCode;
  }
};

const requireCurrentUser = (): FirebaseAuthUser => {
  const user = getAuthInstance().currentUser;
  if (!user) {
    throw new Error("No user logged in");
  }
  return user;
};

const requireCurrentUserId = (): string => requireCurrentUser().uid;

const getPreferredLanguage = async (language?: Language): Promise<Language> => {
  if (language) {
    return normalizeLanguage(language);
  }
  const uid = getAuthInstance().currentUser?.uid;
  if (!uid) {
    return DEFAULT_LANGUAGE;
  }
  const settingsSnapshot = await getDoc(doc(getDbInstance(), "settings", uid));
  return settingsSnapshot.exists()
    ? assertSettings(settingsSnapshot.data()).language
    : DEFAULT_LANGUAGE;
};

const initialUserDataRequests = new Map<string, Promise<void>>();

export const ensureInitialUserData = (
  uid: string,
  language: Language,
): Promise<void> => {
  const pendingRequest = initialUserDataRequests.get(uid);
  if (pendingRequest) return pendingRequest;
  const request = (async () => {
    const db = getDbInstance();
    const settingsRef = doc(db, "settings", uid);
    const taskListOrderRef = doc(db, "taskListOrder", uid);
    const [settingsSnapshot, taskListOrderSnapshot, memberKey] =
      await Promise.all([
        getDocFromServer(settingsRef),
        getDocFromServer(taskListOrderRef),
        getMemberKey(uid),
      ]);
    if (settingsSnapshot.exists()) return;
    const now = Date.now();
    const normalizedLanguage = normalizeLanguage(language);
    const settingsData: SettingsStore = {
      theme: "system",
      language: normalizedLanguage,
      taskInsertPosition: "top",
      autoSort: true,
      notifySharedListUpdates: false,
      notifyReminders: false,
      hapticsEnabled: false,
      startupView: "taskList",
      createdAt: now,
      updatedAt: now,
    };
    const batch = writeBatch(db);
    batch.set(settingsRef, settingsData);
    if (!taskListOrderSnapshot.exists()) {
      const taskListId = doc(collection(db, "taskLists")).id;
      setNewTaskList(
        batch,
        db,
        {
          id: taskListId,
          name: getTranslationBundle(normalizedLanguage).app
            .initialTaskListName,
          background: null,
        },
        uid,
        memberKey,
        now,
      );
      appendToTaskListOrder(batch, taskListOrderRef, null, taskListId, now);
    }
    await batch.commit();
  })().finally(() => {
    initialUserDataRequests.delete(uid);
  });
  initialUserDataRequests.set(uid, request);
  return request;
};

export async function signUp(
  email: string,
  password: string,
  language: Language,
) {
  const userCredential = await createUserWithEmailAndPassword(
    getAuthInstance(),
    email,
    password,
  );
  await ensureInitialUserData(userCredential.user.uid, language).catch(
    (error: unknown) => {
      logException("initial_user_data", error);
    },
  );
}

export async function signIn(email: string, password: string) {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      logException("auth_sign_in_timeout");
      reject(new Error("auth-timeout"));
    }, AUTH_SIGN_IN_TIMEOUT_MS);
  });

  try {
    await Promise.race([
      signInWithEmailAndPassword(getAuthInstance(), email, password),
      timeoutPromise,
    ]);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

export async function signOut(notificationDeviceRegistered: boolean) {
  const auth = getAuthInstance();
  const uid = auth.currentUser?.uid;
  if (uid) {
    await unregisterWebNotificationDevice(uid, notificationDeviceRegistered);
  }
  await firebaseSignOut(auth);
}

export async function sendPasswordResetEmail(
  email: string,
  language?: Language,
) {
  const auth = getAuthInstance();
  const languageToUse = await getPreferredLanguage(language);
  try {
    await withAuthLanguage(languageToUse, () =>
      firebaseSendPasswordResetEmail(auth, email),
    );
  } catch (error) {
    if (
      isCodedError(error) &&
      (error.code === "auth/user-not-found" ||
        error.code === "auth/invalid-credential")
    ) {
      return;
    }
    throw error;
  }
}

async function reauthenticate(password: string) {
  const user = requireCurrentUser();
  if (!user.email || !password) throw new Error("Authentication required");
  await reauthenticateWithCredential(
    user,
    EmailAuthProvider.credential(user.email, password),
  );
  return user;
}

export async function sendEmailChangeVerification(
  newEmail: string,
  password: string,
) {
  const user = await reauthenticate(password);
  const language = await getPreferredLanguage();
  await withAuthLanguage(language, () =>
    verifyBeforeUpdateEmail(user, newEmail),
  );
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
) {
  await updatePassword(await reauthenticate(currentPassword), newPassword);
}

export async function deleteAccount(password: string) {
  const user = await reauthenticate(password);
  const db = getDbInstance();
  const uid = user.uid;
  const taskListOrderRef = doc(db, "taskListOrder", uid);
  const taskListOrderSnapshot = await getDocFromServer(taskListOrderRef);
  if (taskListOrderSnapshot.exists()) {
    const taskListOrderData = assertTaskListOrderStore(
      taskListOrderSnapshot.data(),
    );
    const taskListIds = getTaskListOrderEntries(taskListOrderData).map(
      ([taskListId]) => taskListId,
    );
    for (const taskListId of taskListIds) {
      await deleteTaskList(taskListId, { serverConfirmed: true });
    }
  }

  const batch = writeBatch(db);
  batch.delete(doc(db, "settings", uid));
  batch.delete(taskListOrderRef);
  await batch.commit();
  await deleteUser(user);
}

export function assertSettings(data: unknown): Settings {
  if (!isRecord(data)) throw new Error("Settings not found");
  const theme = data.theme ?? "system";
  const language = data.language ?? DEFAULT_LANGUAGE;
  const taskInsertPosition = data.taskInsertPosition ?? "top";
  const autoSort = data.autoSort ?? true;
  if (
    (theme !== "system" && theme !== "light" && theme !== "dark") ||
    typeof language !== "string" ||
    !isLanguage(language) ||
    (taskInsertPosition !== "top" && taskInsertPosition !== "bottom") ||
    typeof autoSort !== "boolean"
  ) {
    throw new Error("Settings data is malformed");
  }
  return {
    theme,
    language,
    taskInsertPosition,
    autoSort,
    notifySharedListUpdates: data.notifySharedListUpdates === true,
    notifyReminders: data.notifyReminders === true,
    hapticsEnabled: data.hapticsEnabled === true,
    startupView:
      data.startupView === "calendar" || data.startupView === "taskLists"
        ? data.startupView
        : "taskList",
    notificationToken: resolveWebNotificationToken(data),
  };
}

const getDocCacheFirst = (ref: DocumentReference) =>
  getDocFromCache(ref).catch(() => getDoc(ref));

const isPermissionDenied = (error: unknown): boolean =>
  isCodedError(error) && error.code === "permission-denied";

const taskListOrderQueueKey = (uid: string) => `taskListOrder:${uid}`;

async function getTaskListData(taskListId: string): Promise<TaskListStore> {
  const snapshot = await getDocCacheFirst(
    doc(getDbInstance(), "taskLists", taskListId),
  );
  if (!snapshot.exists()) throw new Error("Task list not found");
  return assertTaskListStore(snapshot.data(), taskListId);
}

const getNextTaskListOrder = (taskListOrder: TaskListOrderStore | null) =>
  Math.max(
    0,
    ...getTaskListOrderEntries(taskListOrder).map(([, { order }]) => order),
  ) + 1;

// taskListOrder 文書がまだなければ作成時刻も書き、末尾に taskList を追加する
const appendToTaskListOrder = (
  batch: WriteBatch,
  ref: DocumentReference,
  taskListOrder: TaskListOrderStore | null,
  taskListId: string,
  now: number,
) =>
  batch.set(
    ref,
    {
      [taskListId]: { order: getNextTaskListOrder(taskListOrder) },
      updatedAt: now,
      ...(taskListOrder ? {} : { createdAt: now }),
    },
    { merge: true },
  );

const setNewTaskList = (
  batch: WriteBatch,
  db: Firestore,
  taskList: Pick<TaskListStore, "id" | "name" | "background">,
  uid: string,
  memberKey: string,
  now: number,
) => {
  const data: TaskListStore = {
    ...taskList,
    tasks: {},
    history: [],
    shareCode: null,
    memberCount: 1,
    memberKeys: [memberKey],
    createdAt: now,
    updatedAt: now,
  };
  batch.set(doc(db, "taskLists", taskList.id), data);
  batch.set(doc(db, "taskLists", taskList.id, "members", uid), {
    joinedAt: now,
    joinCode: null,
  });
};

const deleteShareCodeDoc = (
  batch: WriteBatch,
  db: Firestore,
  shareCode: string | null,
) => {
  const normalizedCode = shareCode ? normalizeShareCode(shareCode) : null;
  if (normalizedCode) batch.delete(doc(db, "shareCodes", normalizedCode));
};

export const COMPLETION_SETTLE_MS = 200;

export const TASK_EXIT_MS = 120;

export async function createTaskList(name: string, background?: string | null) {
  const uid = requireCurrentUserId();
  const taskListId = await enqueueTaskListMutation<string>(
    taskListOrderQueueKey(uid),
    async () => {
      const db = getDbInstance();
      const nextTaskListId = doc(collection(db, "taskLists")).id;
      const now = Date.now();
      const taskListOrderRef = doc(db, "taskListOrder", uid);
      const [taskListOrderSnapshot, memberKey] = await Promise.all([
        getDocCacheFirst(taskListOrderRef),
        getMemberKey(uid),
      ]);
      const taskListOrder = taskListOrderSnapshot.exists()
        ? assertTaskListOrderStore(taskListOrderSnapshot.data())
        : null;
      const batch = writeBatch(db);
      setNewTaskList(
        batch,
        db,
        {
          id: nextTaskListId,
          name: name.trim(),
          background: background ?? null,
        },
        uid,
        memberKey,
        now,
      );
      appendToTaskListOrder(
        batch,
        taskListOrderRef,
        taskListOrder,
        nextTaskListId,
        now,
      );
      return { committed: batch.commit(), result: nextTaskListId };
    },
  );
  if (!taskListId) throw new Error("Task list creation failed");
  return taskListId;
}

export async function updateTaskList(
  taskListId: string,
  updates: { name?: string; background?: string | null },
) {
  await enqueueTaskListMutation(taskListId, async () => ({
    committed: updateDoc(doc(getDbInstance(), "taskLists", taskListId), {
      ...updates,
      updatedAt: Date.now(),
    }),
  }));
}

export async function deleteTaskList(
  taskListId: string,
  { serverConfirmed = false }: { serverConfirmed?: boolean } = {},
) {
  const uid = requireCurrentUserId();
  await enqueueTaskListMutations(
    [taskListId, taskListOrderQueueKey(uid)],
    async () => {
      const db = getDbInstance();
      const taskListRef = doc(db, "taskLists", taskListId);
      const taskListOrderRef = doc(db, "taskListOrder", uid);
      const membershipRef = doc(db, "taskLists", taskListId, "members", uid);
      const read = serverConfirmed ? getDocFromServer : getDocCacheFirst;
      const [taskListSnapshot, taskListOrderSnapshot, memberKey] =
        await Promise.all([
          read(taskListRef).catch((error: unknown) => {
            if (isPermissionDenied(error)) return null;
            throw error;
          }),
          read(taskListOrderRef),
          getMemberKey(uid),
        ]);
      const taskList = taskListSnapshot?.exists()
        ? assertTaskListStore(taskListSnapshot.data(), taskListId)
        : null;
      if (!taskListOrderSnapshot.exists()) {
        return;
      }
      const taskListOrder = assertTaskListOrderStore(
        taskListOrderSnapshot.data(),
      );
      if (
        !getTaskListOrderEntries(taskListOrder).some(
          ([id]) => id === taskListId,
        )
      ) {
        return;
      }
      const now = Date.now();
      const batch = writeBatch(db);
      batch.update(taskListOrderRef, {
        [taskListId]: deleteField(),
        updatedAt: now,
      });
      if (taskListSnapshot && !taskList) {
        batch.delete(membershipRef);
      }
      if (!taskList || !taskList.memberKeys.includes(memberKey)) {
        return { committed: batch.commit() };
      }
      batch.delete(membershipRef);
      if (taskList.memberCount <= 1) {
        deleteShareCodeDoc(batch, db, taskList.shareCode);
        batch.delete(taskListRef);
      } else {
        batch.update(taskListRef, {
          memberCount: increment(-1),
          memberKeys: arrayRemove(memberKey),
          updatedAt: now,
        });
      }
      return { committed: batch.commit() };
    },
    { waitForCommit: serverConfirmed },
  );
}

export async function updateTaskListOrder(
  taskListOrders: Array<{ taskListId: string; order: number }>,
) {
  const uid = requireCurrentUserId();
  const queueKey = taskListOrderQueueKey(uid);
  await enqueueTaskListMutation(queueKey, async () => {
    const updates: Record<string, unknown> = { updatedAt: Date.now() };
    taskListOrders.forEach(({ taskListId, order }) => {
      updates[`${taskListId}.order`] = order;
    });
    return {
      committed: updateDoc(doc(getDbInstance(), "taskListOrder", uid), updates),
    };
  });
  await waitForTaskListMutations([queueKey]);
}

export async function addTask(
  taskListId: string,
  rawText: string,
  settings: ResolvedTaskSettings,
  options?: {
    taskId?: string;
    date?: string;
    pinned?: boolean;
    onCommitFailure?: () => void;
  },
) {
  await enqueueTaskListMutation(taskListId, async () => {
    const taskList = await getTaskListData(taskListId);
    const parsed = resolveTaskInput(rawText, settings.language);
    const task = {
      id: options?.taskId ?? doc(collection(getDbInstance(), "taskLists")).id,
      text: parsed.text,
      completed: false,
      date: options?.date ?? parsed.date,
      pinned: options?.pinned ?? parsed.pinned,
    };
    if (!hasTaskContent(task)) {
      throw new Error("Task has no content");
    }
    const tasks = getOrderedTasks(taskList);
    const committed = updateDoc(doc(getDbInstance(), "taskLists", taskListId), {
      ...buildTaskUpdateData(tasks, insertTask(tasks, task, settings)),
      history: buildHistory(taskList, parsed.text),
      updatedAt: Date.now(),
    });
    if (options?.onCommitFailure) void committed.catch(options.onCommitFailure);
    return { committed };
  });
}

export async function updateTask(
  taskListId: string,
  taskId: string,
  updates: TaskUpdates,
  settings: ResolvedTaskSettings,
) {
  await enqueueTaskListMutation(taskListId, async () => {
    const taskList = await getTaskListData(taskListId);
    if (!Object.hasOwn(taskList.tasks, taskId)) {
      throw new Error("Task not found");
    }
    const currentTask = taskList.tasks[taskId];
    const taskListRef = doc(getDbInstance(), "taskLists", taskListId);
    const changes = resolveTaskUpdates(currentTask, updates, settings.language);
    const now = Date.now();
    const nextTask = { ...currentTask, ...changes };
    if (!hasTaskContent(nextTask)) {
      return { committed: updateDoc(taskListRef, deleteTaskData(taskId, now)) };
    }
    // 並び順が変わりうる更新だけ全 task を並べ直し、それ以外は変更した field だけを書く
    const tasks = getOrderedTasks(taskList);
    const nextUpdates: Record<string, unknown> =
      settings.autoSort || changes.pinned !== undefined
        ? buildTaskUpdateData(
            tasks,
            getSortedTasks(
              tasks.map((task) => (task.id === taskId ? nextTask : task)),
              settings,
            ),
          )
        : Object.fromEntries(
            Object.entries(changes).map(([key, value]) => [
              `tasks.${taskId}.${key}`,
              value,
            ]),
          );
    nextUpdates.updatedAt = now;
    if (
      changes.text !== undefined &&
      changes.text.trim() !== currentTask.text.trim()
    ) {
      nextUpdates.history = buildHistory(
        taskList,
        changes.text,
        currentTask.text,
      );
    }
    return { committed: updateDoc(taskListRef, nextUpdates) };
  });
}

type TaskUpdates = Partial<
  Pick<Task, "completed" | "date" | "pinned" | "text">
>;

function resolveTaskUpdates(
  task: Pick<Task, "text" | "date" | "pinned">,
  updates: TaskUpdates,
  language: Language,
): TaskUpdates {
  if (updates.text === undefined) return updates;
  const resolved = resolveTaskInput(updates.text, language, task);
  return {
    ...updates,
    text: resolved.text,
    date: updates.date ?? resolved.date,
    ...(updates.pinned !== undefined || resolved.pinnedChanged
      ? { pinned: updates.pinned ?? resolved.pinned }
      : {}),
  };
}

function deleteTaskData(taskId: string, now: number) {
  return { [`tasks.${taskId}`]: deleteField(), updatedAt: now };
}

function insertTask(
  tasks: TaskListStoreTask[],
  task: Omit<TaskListStoreTask, "order">,
  settings: ResolvedTaskSettings,
): TaskListStoreTask[] {
  const atTop = settings.taskInsertPosition === "top";
  const nextTask: TaskListStoreTask = {
    ...task,
    order: atTop
      ? (tasks[0]?.order ?? 1) - 1
      : (tasks[tasks.length - 1]?.order ?? 0) + 1,
  };
  return getSortedTasks(
    atTop ? [nextTask, ...tasks] : [...tasks, nextTask],
    settings,
  );
}

export async function moveTask(
  sourceTaskListId: string,
  targetTaskListId: string,
  taskId: string,
  updates: Omit<TaskUpdates, "completed">,
  settings: ResolvedTaskSettings,
) {
  await enqueueTaskListMutations(
    [sourceTaskListId, targetTaskListId],
    async () => {
      const [sourceTaskList, targetTaskList] = await Promise.all([
        getTaskListData(sourceTaskListId),
        getTaskListData(targetTaskListId),
      ]);
      if (!Object.hasOwn(sourceTaskList.tasks, taskId)) {
        throw new Error("Task not found");
      }
      const currentTask = sourceTaskList.tasks[taskId];
      const now = Date.now();
      const db = getDbInstance();
      const sourceRef = doc(db, "taskLists", sourceTaskListId);
      const movedTask = {
        ...currentTask,
        ...resolveTaskUpdates(currentTask, updates, settings.language),
      };
      if (!hasTaskContent(movedTask)) {
        return { committed: updateDoc(sourceRef, deleteTaskData(taskId, now)) };
      }
      if (Object.hasOwn(targetTaskList.tasks, taskId)) {
        throw new Error("Task already exists");
      }
      const targetTasks = getOrderedTasks(targetTaskList);
      const batch = writeBatch(db);
      batch.update(sourceRef, deleteTaskData(taskId, now));
      batch.update(doc(db, "taskLists", targetTaskListId), {
        ...buildTaskUpdateData(
          targetTasks,
          insertTask(targetTasks, movedTask, settings),
        ),
        history: buildHistory(targetTaskList, movedTask.text),
        updatedAt: now,
      });
      return { committed: batch.commit() };
    },
  );
}

export async function deleteCompletedTasks(
  taskListId: string,
  settings: ResolvedTaskSettings,
) {
  await enqueueTaskListMutation(taskListId, async () => {
    const taskList = await getTaskListData(taskListId);
    const tasks = getOrderedTasks(taskList);
    const remainingTasks = getSortedTasks(
      tasks.filter((task) => !task.completed),
      settings,
    );
    return {
      committed: updateDoc(doc(getDbInstance(), "taskLists", taskListId), {
        ...buildTaskUpdateData(tasks, remainingTasks),
        updatedAt: Date.now(),
      }),
    };
  });
}

export async function sortTasks(taskListId: string) {
  await enqueueTaskListMutation(taskListId, async () => {
    const taskList = await getTaskListData(taskListId);
    const tasks = getOrderedTasks(taskList);
    return {
      committed: updateDoc(doc(getDbInstance(), "taskLists", taskListId), {
        ...buildTaskUpdateData(tasks, getAutoSortedTasks(tasks)),
        updatedAt: Date.now(),
      }),
    };
  });
}

export async function updateTasksOrder(
  taskListId: string,
  orderedTaskIds: string[],
  autoSort: boolean,
) {
  await enqueueTaskListMutation(taskListId, async () => {
    const taskList = await getTaskListData(taskListId);
    const tasks = getOrderedTasks(taskList, autoSort);
    const nextTasks = reorderTasksByIds(tasks, orderedTaskIds, autoSort);
    if (!nextTasks) return;
    return {
      committed: updateDoc(doc(getDbInstance(), "taskLists", taskListId), {
        ...buildTaskUpdateData(tasks, nextTasks),
        updatedAt: Date.now(),
      }),
    };
  });
}

export type ApiTokenStore = { id: string; name: string; createdAt: number };

export const API_TOKEN_NAME_MAX_LENGTH = 50;

const API_TOKEN_ID_PATTERN = /^[0-9a-f]{64}$/;

export const MCP_ENDPOINT_URL = import.meta.env.DEV
  ? "http://127.0.0.1:5001/lightlist-dev/asia-northeast1/mcp"
  : "https://lightlist.app/mcp";

type McpClientExample = {
  id: string;
  name: string;
  location: string | null;
  snippet: string;
};

export const buildMcpClientExamples = (
  endpoint: string,
  token: string,
): McpClientExample[] => {
  const header = `Authorization: Bearer ${token}`;
  const jsonConfig = (root: string, server: Record<string, unknown>) =>
    JSON.stringify(
      {
        [root]: {
          lightlist: {
            ...server,
            headers: { Authorization: `Bearer ${token}` },
          },
        },
      },
      null,
      2,
    );
  return [
    {
      id: "claude-code",
      name: "Claude Code",
      location: null,
      snippet: `claude mcp add --transport http lightlist ${endpoint} --header "${header}"`,
    },
    {
      id: "codex",
      name: "Codex",
      location: "~/.codex/config.toml",
      snippet: `[mcp_servers.lightlist]\nurl = "${endpoint}"\nhttp_headers = { "Authorization" = "Bearer ${token}" }`,
    },
    {
      id: "cursor",
      name: "Cursor",
      location: "~/.cursor/mcp.json",
      snippet: jsonConfig("mcpServers", { url: endpoint }),
    },
    {
      id: "vscode",
      name: "VS Code",
      location: "MCP: Open User Configuration",
      snippet: jsonConfig("servers", { type: "http", url: endpoint }),
    },
    {
      id: "gemini-cli",
      name: "Gemini CLI",
      location: null,
      snippet: `gemini mcp add --scope user --transport http --header "${header}" lightlist ${endpoint}`,
    },
  ];
};

function assertApiTokenStore(data: unknown, id: string): ApiTokenStore {
  if (
    !isRecord(data) ||
    !API_TOKEN_ID_PATTERN.test(id) ||
    typeof data.name !== "string" ||
    typeof data.createdAt !== "number" ||
    !Number.isFinite(data.createdAt)
  ) {
    throw new Error(`ApiToken data is malformed: ${id}`);
  }
  return { id, name: data.name, createdAt: data.createdAt };
}

const truncateApiTokenName = (name: string): string => {
  let result = "";
  for (const char of name.trim()) {
    if (result.length + char.length > API_TOKEN_NAME_MAX_LENGTH) break;
    result += char;
  }
  return result;
};

export async function fetchApiTokens(): Promise<ApiTokenStore[]> {
  const uid = requireCurrentUserId();
  const snapshot = await getDocs(
    query(collection(getDbInstance(), "apiTokens"), where("uid", "==", uid)),
  );
  return snapshot.docs
    .flatMap((tokenDoc) => {
      try {
        return [assertApiTokenStore(tokenDoc.data(), tokenDoc.id)];
      } catch {
        return [];
      }
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function createApiToken(
  name: string,
): Promise<{ token: string; apiToken: ApiTokenStore }> {
  const uid = requireCurrentUserId();
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = `ll_${btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")}`;
  const id = await sha256Hex(token);
  const apiToken = {
    id,
    name: truncateApiTokenName(name),
    createdAt: Date.now(),
  };
  await setDoc(doc(getDbInstance(), "apiTokens", id), {
    uid,
    name: apiToken.name,
    createdAt: apiToken.createdAt,
  });
  return { token, apiToken };
}

export async function deleteApiToken(id: string) {
  await deleteDoc(doc(getDbInstance(), "apiTokens", id));
}

const MAX_SHARE_CODE_ATTEMPTS = 10;

export async function fetchTaskListIdByShareCode(shareCode: string) {
  const normalizedCode = normalizeShareCode(shareCode);
  if (!normalizedCode) return null;
  try {
    const snapshot = await getDocFromServer(
      doc(getDbInstance(), "shareCodes", normalizedCode),
    );
    return snapshot.exists()
      ? assertShareCodeStore(snapshot.data(), normalizedCode).taskListId
      : null;
  } catch (error) {
    if (isPermissionDenied(error)) return null;
    throw error;
  }
}

export async function addSharedTaskListToOrder(
  taskListId: string,
  shareCode: string,
) {
  const uid = requireCurrentUserId();
  const normalizedCode = normalizeShareCode(shareCode);
  if (!normalizedCode) throw new Error("Invalid share code");
  if (!isSafeId(taskListId)) throw new Error("Invalid task list ID");
  await enqueueTaskListMutations(
    [taskListId, taskListOrderQueueKey(uid)],
    async () => {
      const db = getDbInstance();
      const taskListRef = doc(db, "taskLists", taskListId);
      const taskListOrderRef = doc(db, "taskListOrder", uid);
      const membershipRef = doc(db, "taskLists", taskListId, "members", uid);
      const [taskListOrderSnapshot, membershipSnapshot, memberKey] =
        await Promise.all([
          getDocFromServer(taskListOrderRef),
          getDocFromServer(membershipRef),
          getMemberKey(uid),
        ]);
      const taskListOrder = taskListOrderSnapshot.exists()
        ? assertTaskListOrderStore(taskListOrderSnapshot.data())
        : null;
      if (
        taskListOrder &&
        getTaskListOrderEntries(taskListOrder).some(
          ([id]) => id === taskListId,
        ) &&
        membershipSnapshot.exists()
      ) {
        return;
      }
      const now = Date.now();
      const batch = writeBatch(db);
      appendToTaskListOrder(
        batch,
        taskListOrderRef,
        taskListOrder,
        taskListId,
        now,
      );
      if (!membershipSnapshot.exists()) {
        batch.set(membershipRef, {
          joinedAt: now,
          joinCode: normalizedCode,
        });
        batch.update(taskListRef, {
          memberCount: increment(1),
          memberKeys: arrayUnion(memberKey),
          updatedAt: now,
        });
      }
      return { committed: batch.commit() };
    },
    { waitForCommit: true },
  );
}

export async function removeShareCode(taskListId: string) {
  await enqueueTaskListMutation(
    taskListId,
    async () => {
      const db = getDbInstance();
      const snapshot = await getDocFromServer(doc(db, "taskLists", taskListId));
      const taskList = assertTaskListStore(snapshot.data(), taskListId);
      if (!taskList.shareCode) return;
      const batch = writeBatch(db);
      deleteShareCodeDoc(batch, db, taskList.shareCode);
      batch.update(doc(db, "taskLists", taskListId), {
        shareCode: null,
        updatedAt: Date.now(),
      });
      return { committed: batch.commit() };
    },
    { waitForCommit: true },
  );
}

function generateRandomShareCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const largestAcceptableByte = 256 - (256 % chars.length);
  let result = "";
  while (result.length < 8) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte >= largestAcceptableByte) continue;
      result += chars[byte % chars.length];
      if (result.length === 8) break;
    }
  }
  return result;
}

export async function generateShareCode(taskListId: string): Promise<string> {
  const shareCode = await enqueueTaskListMutation<string>(
    taskListId,
    async () => {
      const db = getDbInstance();
      for (let attempt = 0; attempt < MAX_SHARE_CODE_ATTEMPTS; attempt += 1) {
        try {
          const nextShareCode = generateRandomShareCode();
          const shareCodeRef = doc(db, "shareCodes", nextShareCode);
          const shareCodeExists = await getDocFromServer(shareCodeRef).then(
            (shareCodeSnapshot) => shareCodeSnapshot.exists(),
            (error: unknown) => {
              // 他のリストが使っている共有コードは読めないため、使用中として扱う
              if (isPermissionDenied(error)) return true;
              throw error;
            },
          );
          if (shareCodeExists) continue;
          const snapshot = await getDocFromServer(
            doc(db, "taskLists", taskListId),
          );
          const taskList = assertTaskListStore(snapshot.data(), taskListId);
          const batch = writeBatch(db);
          deleteShareCodeDoc(batch, db, taskList.shareCode);
          batch.set(shareCodeRef, {
            taskListId,
            createdAt: Date.now(),
          });
          batch.update(doc(db, "taskLists", taskListId), {
            shareCode: nextShareCode,
            updatedAt: Date.now(),
          });
          return { committed: batch.commit(), result: nextShareCode };
        } catch (error) {
          if (isAbortError(error) && attempt + 1 < MAX_SHARE_CODE_ATTEMPTS) {
            continue;
          }
          throw error;
        }
      }
      throw new Error("Failed to generate share code");
    },
    { waitForCommit: true },
  );
  if (!shareCode) throw new Error("Failed to generate share code");
  return shareCode;
}

const PENDING_WRITES_CHECK_MS = 1000;

export function updateSettings(settings: Partial<Settings>): Promise<void> {
  const uid = requireCurrentUserId();
  const committed = setDoc(
    doc(getDbInstance(), "settings", uid),
    {
      ...settings,
      updatedAt: Date.now(),
    },
    { merge: true },
  );
  trackCommit(committed);
  return committed;
}

export async function hasPendingWrites(): Promise<boolean> {
  return Promise.race([
    waitForPendingWrites(getDbInstance()).then(
      () => false,
      () => false,
    ),
    new Promise<boolean>((resolve) =>
      setTimeout(() => resolve(true), PENDING_WRITES_CHECK_MS),
    ),
  ]);
}
