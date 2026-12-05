import {
  StrictMode,
  Component,
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useReducer,
  useState,
  useMemo,
  useDeferredValue,
  Children,
  isValidElement,
  memo,
  useLayoutEffect,
  startTransition,
} from "react";
import type {
  HTMLInputTypeAttribute,
  Context,
  ErrorInfo,
  ReactNode,
  SVGProps,
  ComponentProps,
  HTMLAttributes,
  MouseEvent,
  SubmitEvent,
} from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import "@/styles/globals.css";
import i18next from "i18next";
import type { Resource, TFunction } from "i18next";
import jaLocale from "./locales/ja.json";
import englishDatePatterns from "./english-date-patterns.json";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import clsx from "clsx";
import LanguageDetector from "i18next-browser-languagedetector";
import {
  initReactI18next,
  useTranslation,
  withTranslation,
} from "react-i18next";
import type { WithTranslation } from "react-i18next";
import { QRCodeSVG } from "qrcode.react";
import { getApps, initializeApp } from "firebase/app";
import type { FirebaseApp } from "firebase/app";
import type { Analytics } from "firebase/analytics";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  browserLocalPersistence,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  sendPasswordResetEmail as firebaseSendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  verifyBeforeUpdateEmail,
} from "firebase/auth";
import type { Auth, User as FirebaseAuthUser } from "firebase/auth";
import {
  arrayRemove,
  arrayUnion,
  CACHE_SIZE_UNLIMITED,
  collection,
  deleteDoc,
  deleteField,
  disableNetwork,
  doc,
  enableNetwork,
  FieldPath,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  getDocs,
  getDocsFromCache,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  increment,
  setDoc,
  updateDoc,
  waitForPendingWrites,
  writeBatch,
  where,
} from "firebase/firestore";
import type {
  DocumentData,
  DocumentReference,
  Firestore,
  FirestoreError,
  QuerySnapshot,
} from "firebase/firestore";
import { Command as CommandPrimitive } from "cmdk";
import type { Locale } from "date-fns";
import { RestrictToVerticalAxis } from "@dnd-kit/abstract/modifiers";
import type { UniqueIdentifier } from "@dnd-kit/abstract";
import { Accessibility, PointerActivationConstraints } from "@dnd-kit/dom";
import {
  DragDropProvider,
  KeyboardSensor,
  PointerSensor,
} from "@dnd-kit/react";
import type {
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
} from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { DayButton as DayPickerDayButton, DayPicker } from "react-day-picker";
import type { DayButtonProps } from "react-day-picker";

const SORTABLE_SENSORS = [
  PointerSensor.configure({
    activationConstraints: [
      new PointerActivationConstraints.Distance({ value: 8 }),
    ],
  }),
  KeyboardSensor,
];

const TASK_LONG_PRESS_MS = 400;

function isDragHandleEvent(
  event: PointerEvent,
  source: { handle?: Element },
): boolean {
  const { target } = event;
  return (
    target instanceof Element &&
    source.handle !== undefined &&
    source.handle.contains(target)
  );
}

const TASK_SORTABLE_SENSORS = [
  PointerSensor.configure({
    activatorElements: (source) => [source.handle, source.element],
    activationConstraints: (event, source) =>
      isDragHandleEvent(event, source)
        ? [new PointerActivationConstraints.Distance({ value: 8 })]
        : [
            new PointerActivationConstraints.Delay({
              value: TASK_LONG_PRESS_MS,
              tolerance: 5,
            }),
          ],
    preventActivation: (event, source) => {
      if (isDragHandleEvent(event, source)) return false;
      if (event.pointerType !== "touch") return true;
      const { target } = event;
      return !(
        target instanceof Element && target.closest("[data-task-text]") !== null
      );
    },
  }),
  KeyboardSensor,
];

const SORTABLE_MODIFIERS = [RestrictToVerticalAxis];

function buildDndAccessibility(
  t: TFunction,
  getName: (id: string) => string,
  getIds: () => string[],
): ReturnType<typeof Accessibility.configure> {
  const positionOf = (id: string): number | null => {
    const index = getIds().indexOf(id);
    return index >= 0 ? index + 1 : null;
  };
  return Accessibility.configure({
    screenReaderInstructions: { draggable: t("a11y.dragInstructions") },
    announcements: {
      dragstart: ({ operation }: DragStartEvent) => {
        const source = operation.source;
        if (!source) return undefined;
        return t("a11y.dragStart", { item: getName(String(source.id)) });
      },
      dragover: ({ operation }: DragOverEvent) => {
        const source = operation.source;
        const target = operation.target;
        if (!source || !target) return undefined;
        const position = positionOf(String(target.id));
        if (position === null) return undefined;
        return t("a11y.dragOver", {
          item: getName(String(source.id)),
          position,
        });
      },
      dragend: ({ operation, canceled }: DragEndEvent) => {
        const source = operation.source;
        if (!source) return undefined;
        if (canceled) {
          return t("a11y.dragCancel", { item: getName(String(source.id)) });
        }
        const target = operation.target;
        if (!target) return undefined;
        const position = positionOf(String(target.id));
        if (position === null) return undefined;
        return t("a11y.dragEnd", {
          item: getName(String(source.id)),
          position,
        });
      },
    },
  });
}

// common.tsx
type Theme = "system" | "light" | "dark";

type Language =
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

type TaskInsertPosition = "bottom" | "top";
type StartupView = "taskList" | "calendar" | "taskLists";
type AuthStatus = "loading" | "authenticated" | "unauthenticated";
type DataLoadStatus = "idle" | "loading" | "ready" | "error";

type User = {
  uid: string;
  email: string | null;
};

type SettingsStore = {
  theme: Theme;
  language: Language;
  taskInsertPosition: TaskInsertPosition;
  autoSort: boolean;
  notifySharedListUpdates: boolean;
  notifyReminders: boolean;
  hapticsEnabled: boolean;
  notificationToken?: string;
  startupView?: StartupView;
  createdAt?: number;
  updatedAt?: number;
};

type TaskListOrderEntry = {
  order: number;
};

type TaskListOrderStore = Record<string, TaskListOrderEntry | number> & {
  createdAt: number;
  updatedAt: number;
};

type TaskListStoreTask = {
  id: string;
  text: string;
  completed: boolean;
  date: string;
  order: number;
  pinned: boolean;
};

type TaskListStore = {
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const RESERVED_ID_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const isSafeId = (id: string): boolean =>
  /^[A-Za-z0-9_-]{1,128}$/.test(id) && !RESERVED_ID_KEYS.has(id);

// For App
// User, SettingsStore, TaskListOrderStore, TaskListStoreのデータを利用して、生成される
type Settings = {
  theme: Theme;
  language: Language;
  taskInsertPosition: TaskInsertPosition;
  autoSort: boolean;
  notifySharedListUpdates: boolean;
  notifyReminders: boolean;
  hapticsEnabled: boolean;
  notificationToken?: string;
  startupView: StartupView;
};

type Task = {
  id: string;
  text: string;
  completed: boolean;
  date: string;
  pinned: boolean;
};

type TaskList = {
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

const areTasksEqual = (left: Task[], right: Task[]) =>
  left.length === right.length &&
  left.every((task, index) => {
    const other = right[index];
    return other !== undefined && isSameTask(task, other);
  });

const isShallowEqual = <T extends object>(left: T, right: T) => {
  const leftKeys = Object.keys(left) as Array<keyof T>;
  return (
    leftKeys.length === Object.keys(right).length &&
    leftKeys.every((key) => left[key] === right[key])
  );
};

const areItemsIdentical = <T,>(left: readonly T[], right: readonly T[]) =>
  left.length === right.length &&
  left.every((item, index) => item === right[index]);

const reuseTaskList = (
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

type TaskListWrite<Result = void> = {
  committed: Promise<void>;
  result?: Result;
};
type TaskListMutationOptions = { waitForCommit?: boolean };
const taskListMutationQueues = new Map<string, Promise<void>>();
const taskListSubmissionQueues = new Map<string, Promise<void>>();
const syncFailureListeners = new Set<() => void>();

function trackCommit(committed: Promise<void>) {
  void committed.catch((error: unknown) => {
    logException("sync_commit", error);
    syncFailureListeners.forEach((listener) => listener());
  });
}

function waitForTaskListMutations(taskListIds: string[]): Promise<void> {
  return Promise.all(
    taskListIds.map((id) => taskListMutationQueues.get(id)),
  ).then(() => undefined);
}

async function enqueueTaskListMutation<Result = void>(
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

type WebBootstrapState = {
  auth?: Auth;
  db?: Firestore;
  analytics?: Analytics | null;
  root?: Root;
};

declare global {
  var __LIGHTLIST_WEB_BOOTSTRAP__: WebBootstrapState | undefined;
}

const webBootstrapState =
  globalThis.__LIGHTLIST_WEB_BOOTSTRAP__ ??
  (globalThis.__LIGHTLIST_WEB_BOOTSTRAP__ = {});

let cachedAuth: Auth | null = webBootstrapState.auth ?? null;
let cachedDb: Firestore | null = webBootstrapState.db ?? null;

const getApp = (): FirebaseApp => {
  const app =
    getApps().length === 0
      ? initializeApp({
          apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
          authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
          projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
          storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
          messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
          appId: import.meta.env.VITE_FIREBASE_APP_ID,
        })
      : getApps()[0];
  return app;
};

const WEB_NOTIFICATION_DEVICE_ID_KEY = "lightlist.notificationDeviceId";

const WEB_NOTIFICATION_TOKEN_OWNER_KEY = "lightlist.notificationTokenOwnerUid";

let webNotificationTokenIssued = false;
let webNotificationTokenRelease: Promise<void> | null = null;

function readStorageItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageItem(key: string, value: string | null): boolean {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function writeWebNotificationTokenOwner(uid: string | null) {
  writeStorageItem(WEB_NOTIFICATION_TOKEN_OWNER_KEY, uid);
}

function releaseStaleWebNotificationToken(
  currentUid: string | null,
): Promise<void> {
  webNotificationTokenRelease ??= (async () => {
    const ownerUid = readStorageItem(WEB_NOTIFICATION_TOKEN_OWNER_KEY);
    if (!ownerUid || ownerUid === currentUid) return;
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager?.getSubscription();
      if (subscription && !(await subscription.unsubscribe())) {
        throw new Error("notification-unavailable");
      }
    }
    writeWebNotificationTokenOwner(null);
  })().finally(() => {
    webNotificationTokenRelease = null;
  });
  return webNotificationTokenRelease;
}

function getWebNotificationDeviceId(): string {
  const storedId = readStorageItem(WEB_NOTIFICATION_DEVICE_ID_KEY);
  if (storedId) return storedId;
  const deviceId = crypto.randomUUID();
  if (!writeStorageItem(WEB_NOTIFICATION_DEVICE_ID_KEY, deviceId)) {
    throw new Error("notification-unavailable");
  }
  return deviceId;
}

function resolveWebNotificationToken(
  settingsData: Record<string, unknown>,
): string | undefined {
  const deviceId = readStorageItem(WEB_NOTIFICATION_DEVICE_ID_KEY);
  const devices = settingsData.notificationDevices;
  const device = deviceId && isRecord(devices) ? devices[deviceId] : undefined;
  return isRecord(device) && typeof device.token === "string"
    ? device.token
    : undefined;
}

function waitForServiceWorkerActivation(
  registration: ServiceWorkerRegistration,
): Promise<void> {
  if (registration.active) return Promise.resolve();
  const worker = registration.installing ?? registration.waiting;
  if (!worker) return Promise.reject(new Error("notification-unavailable"));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("notification-unavailable")),
      10000,
    );
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") {
        clearTimeout(timer);
        resolve();
      } else if (worker.state === "redundant") {
        clearTimeout(timer);
        reject(new Error("notification-unavailable"));
      }
    });
  });
}

async function registerWebNotificationDevice(
  uid: string,
  options: {
    requestPermission: boolean;
    registeredToken?: string;
    enable?: "notifySharedListUpdates" | "notifyReminders";
  },
): Promise<void> {
  if (
    typeof Notification === "undefined" ||
    !("serviceWorker" in navigator) ||
    !window.isSecureContext
  ) {
    throw new Error("notification-unavailable");
  }
  if (options.requestPermission && Notification.permission !== "granted") {
    const permission = await Notification.requestPermission();
    if (permission !== "granted")
      throw new Error("notification-permission-denied");
  }
  if (Notification.permission !== "granted") {
    throw new Error("notification-permission-denied");
  }
  const messagingSdk = await import("firebase/messaging");
  if (!(await messagingSdk.isSupported())) {
    throw new Error("notification-unavailable");
  }
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) throw new Error("notification-unavailable");
  const deviceId = getWebNotificationDeviceId();
  await releaseStaleWebNotificationToken(uid);
  const registration = await navigator.serviceWorker.register("/sw.js");
  await waitForServiceWorkerActivation(registration);
  const token = await messagingSdk.getToken(
    messagingSdk.getMessaging(getApp()),
    { vapidKey, serviceWorkerRegistration: registration },
  );
  if (!token) throw new Error("notification-unavailable");
  webNotificationTokenIssued = true;
  writeWebNotificationTokenOwner(uid);
  if (!options.requestPermission && token === options.registeredToken) return;
  const deviceWrite = updateDoc(doc(getDbInstance(), "settings", uid), {
    [`notificationDevices.${deviceId}`]: {
      token,
      platform: "web",
      updatedAt: Date.now(),
    },
    ...(options.enable
      ? { [options.enable]: true, updatedAt: Date.now() }
      : {}),
  });
  trackCommit(deviceWrite);
  await deviceWrite;
}

async function unregisterWebNotificationDevice(
  uid: string,
  registered: boolean,
): Promise<void> {
  const deviceId = readStorageItem(WEB_NOTIFICATION_DEVICE_ID_KEY);
  const removals: Promise<unknown>[] = [];
  if (registered && deviceId) {
    removals.push(
      updateDoc(doc(getDbInstance(), "settings", uid), {
        [`notificationDevices.${deviceId}`]: deleteField(),
      }).catch(() => {}),
    );
  }
  if (webNotificationTokenIssued) {
    webNotificationTokenIssued = false;
    removals.push(
      import("firebase/messaging")
        .then((sdk) => sdk.deleteToken(sdk.getMessaging(getApp())))
        .then(() => writeWebNotificationTokenOwner(null))
        .catch(() => {}),
    );
  }
  if (removals.length === 0 || !navigator.onLine) return;
  await Promise.race([
    Promise.all(removals),
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ]);
}

type NotificationSettingKey = "notifySharedListUpdates" | "notifyReminders";

async function setNotificationSetting(
  uid: string,
  key: NotificationSettingKey,
  enabled: boolean,
  settings: Settings | null,
): Promise<void> {
  if (enabled) {
    await registerWebNotificationDevice(uid, {
      requestPermission: true,
      enable: key,
    });
    return;
  }
  const otherEnabled =
    key === "notifyReminders"
      ? settings?.notifySharedListUpdates
      : settings?.notifyReminders;
  const write = updateDoc(doc(getDbInstance(), "settings", uid), {
    [key]: false,
    ...(otherEnabled ? {} : { notificationDevices: {} }),
    updatedAt: Date.now(),
  });
  trackCommit(write);
  await write;
}

const resolveNotificationError = (
  err: unknown,
  t: TFunction<"translation">,
): string => {
  const code = err instanceof Error ? err.message : "";
  return code === "notification-permission-denied"
    ? t("settings.notifications.permissionDenied")
    : code === "notification-unavailable"
      ? t("settings.notifications.unavailable")
      : resolveErrorMessage(err, t, "auth.error.general");
};

const getAuthInstance = (): Auth => {
  if (cachedAuth) {
    return cachedAuth;
  }

  const app = getApp();
  cachedAuth = initializeAuth(app, {
    persistence: [
      indexedDBLocalPersistence,
      browserLocalPersistence,
      browserSessionPersistence,
    ],
  });
  webBootstrapState.auth = cachedAuth;
  return cachedAuth;
};

const FIRESTORE_RESTART_HIDDEN_MS = 30_000;

const restartNetworkAfterHidden = (db: Firestore) => {
  let hiddenAt: number | null = null;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      return;
    }
    const hiddenMs = hiddenAt === null ? 0 : Date.now() - hiddenAt;
    hiddenAt = null;
    if (hiddenMs < FIRESTORE_RESTART_HIDDEN_MS) return;
    void disableNetwork(db)
      .then(() => enableNetwork(db))
      .catch((error: unknown) => {
        logException("firestore_network_restart", error);
      });
  });
};

const getDbInstance = (): Firestore => {
  if (cachedDb) {
    return cachedDb;
  }

  const app = getApp();
  try {
    cachedDb = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
        cacheSizeBytes: CACHE_SIZE_UNLIMITED,
      }),
    });
    restartNetworkAfterHidden(cachedDb);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("initializeFirestore() has already been called")
    ) {
      cachedDb = getFirestore(app);
    } else {
      throw error;
    }
  }
  webBootstrapState.db = cachedDb;
  return cachedDb;
};

let cached: Analytics | null | undefined = webBootstrapState.analytics;
type FirebaseAnalyticsModule = typeof import("firebase/analytics");
let analyticsModulePromise: Promise<FirebaseAnalyticsModule> | null = null;

const getAnalyticsModule = () => {
  analyticsModulePromise ??= import("firebase/analytics");
  return analyticsModulePromise;
};

const getAnalyticsInstance = async (): Promise<Analytics | null> => {
  if (cached !== undefined) return cached;
  const { getAnalytics, initializeAnalytics, isSupported } =
    await getAnalyticsModule();
  const supported = await isSupported();
  if (!supported) {
    cached = null;
    webBootstrapState.analytics = cached;
    return null;
  }
  const apps = getApps();
  if (apps.length === 0) {
    cached = null;
    webBootstrapState.analytics = cached;
    return null;
  }
  // 自動 page_view は共有コードや共有リスト名を page_location / page_title へ載せるため送らない
  try {
    cached = initializeAnalytics(apps[0], {
      config: { send_page_view: false },
    });
  } catch {
    cached = getAnalytics(apps[0]);
  }
  webBootstrapState.analytics = cached;
  return cached;
};

const log = async (eventName: string, params?: Record<string, unknown>) => {
  try {
    if (import.meta.env.DEV) {
      console.log("[analytics]", eventName, params ?? {});
    }
    const analytics = await getAnalyticsInstance();
    if (!analytics) return;
    const { logEvent } = await getAnalyticsModule();
    logEvent(analytics, eventName, params);
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn("[analytics] unavailable", error);
    }
  }
};

const logAppEvent = (eventName: string, params?: Record<string, unknown>) =>
  log(`app_${eventName}`, params);

type HapticKind = "selection" | "light" | "medium" | "success" | "warning";
const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 8,
  light: 12,
  medium: 24,
  success: [12, 50, 20],
  warning: [20, 60, 20],
};
let hapticsEnabled = false;
const supportsHaptics = () => typeof navigator.vibrate === "function";
const triggerHaptic = (kind: HapticKind) => {
  if (!hapticsEnabled || !supportsHaptics()) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate(HAPTIC_PATTERNS[kind]);
};
const getErrorCategory = (error: unknown): string => {
  if (isRecord(error) && typeof error.code === "string") {
    return error.code;
  }
  if (error instanceof Error && error.name) {
    return error.name;
  }
  return "unknown";
};
const logException = (operation: string, error?: unknown) => {
  const params: Record<string, unknown> = { operation };
  if (error !== undefined) {
    params.error_category = getErrorCategory(error);
  }
  return logAppEvent("exception", params);
};
type SyncListenerSource =
  "settings" | "task_list_order" | "task_lists" | "share_preview" | "reminders";
const logSyncListenerError = (
  source: SyncListenerSource,
  errorCategory: string,
) =>
  logAppEvent("sync_listener_error", { source, error_category: errorCategory });

const DEFAULT_LANGUAGE = "ja" satisfies Language;

const SUPPORTED_LANGUAGES = [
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

const RTL_LANGUAGES = ["ar"] as const;

const LANGUAGE_DISPLAY_NAMES: Record<Language, string> = {
  ja: "日本語",
  en: "English",
  es: "Español",
  de: "Deutsch",
  fr: "Français",
  ko: "한국어",
  "zh-CN": "简体中文",
  hi: "हिन्दी",
  ar: "العربية",
  "pt-BR": "Português (Brasil)",
  id: "Bahasa Indonesia",
};

const SUPPORTED_LANGUAGE_SET = new Set<Language>(SUPPORTED_LANGUAGES);

function normalizeLanguage(value: string | null | undefined): Language {
  if (!value) return DEFAULT_LANGUAGE;
  if (SUPPORTED_LANGUAGE_SET.has(value as Language)) {
    return value as Language;
  }

  const primary = value.toLowerCase().split(/[-_]/)[0];

  if (primary === "ja") return "ja";
  if (primary === "en") return "en";
  if (primary === "es") return "es";
  if (primary === "de") return "de";
  if (primary === "fr") return "fr";
  if (primary === "ko") return "ko";
  if (primary === "zh") return "zh-CN";
  if (primary === "hi") return "hi";
  if (primary === "ar") return "ar";
  if (primary === "pt") return "pt-BR";
  if (primary === "id" || primary === "in") return "id";

  return DEFAULT_LANGUAGE;
}

function getLanguageDirection(value: string | null | undefined): "ltr" | "rtl" {
  const language = normalizeLanguage(value);
  return RTL_LANGUAGES.includes(language as (typeof RTL_LANGUAGES)[number])
    ? "rtl"
    : "ltr";
}

const LOCALE_LOADERS: Record<
  Exclude<Language, typeof DEFAULT_LANGUAGE>,
  () => Promise<{ default: Record<string, unknown> }>
> = {
  en: () => import("./locales/en.json"),
  es: () => import("./locales/es.json"),
  de: () => import("./locales/de.json"),
  fr: () => import("./locales/fr.json"),
  ko: () => import("./locales/ko.json"),
  "zh-CN": () => import("./locales/zh-CN.json"),
  hi: () => import("./locales/hi.json"),
  ar: () => import("./locales/ar.json"),
  "pt-BR": () => import("./locales/pt-BR.json"),
  id: () => import("./locales/id.json"),
};

const localeLoadPromises = new Map<Language, Promise<void>>();

const loadLocaleResources = (language: Language): Promise<void> => {
  if (language === DEFAULT_LANGUAGE) return Promise.resolve();
  const existing = localeLoadPromises.get(language);
  if (existing) return existing;
  const promise = LOCALE_LOADERS[language]()
    .then((module) => {
      i18next.addResourceBundle(language, "translation", module.default);
    })
    .catch((error: unknown) => {
      localeLoadPromises.delete(language);
      throw error;
    });
  localeLoadPromises.set(language, promise);
  return promise;
};

const changeAppLanguage = async (value: string): Promise<void> => {
  const language = normalizeLanguage(value);
  await loadLocaleResources(language).catch(() => {});
  await i18next.changeLanguage(language);
  document.documentElement.lang = language;
  document.documentElement.dir = getLanguageDirection(language);
};

const resources: Resource = {
  [DEFAULT_LANGUAGE]: { translation: jaLocale },
};

i18next
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: [...SUPPORTED_LANGUAGES],
    nonExplicitSupportedLngs: true,
    defaultNS: "translation",
    ns: ["translation"],
    resources,
    partialBundledLanguages: true,
    detection: {
      order: ["querystring", "localStorage", "navigator", "htmlTag"],
      lookupQuerystring: "lang",
      caches: ["localStorage"],
    },
    interpolation: {
      escapeValue: false,
    },
  });

const ERROR_KEY_MAP = {
  "auth/invalid-credential": "auth.error.invalidCredential",
  "auth/user-not-found": "auth.error.invalidCredential",
  "auth/email-already-in-use": "auth.error.emailAlreadyInUse",
  "auth/weak-password": "auth.error.weakPassword",
  "auth/invalid-email": "auth.error.invalidEmail",
  "auth/operation-not-allowed": "auth.error.operationNotAllowed",
  "auth/too-many-requests": "auth.error.tooManyRequests",
  "auth/requires-recent-login": "auth.error.requiresRecentLogin",
} as const;

type AuthErrorCode = keyof typeof ERROR_KEY_MAP;

type FormErrors = Partial<{
  email: string;
  password: string;
  confirmPassword: string;
  general: string;
}>;

type AuthFormData = {
  email: string;
  password: string;
  confirmPassword?: string;
  requirePasswordConfirm?: boolean;
};

const AUTH_SIGN_IN_TIMEOUT_MS = 10_000;

type EmailChangeFormData = {
  newEmail: string;
};

const isAuthErrorCode = (code: unknown): code is AuthErrorCode =>
  typeof code === "string" && code in ERROR_KEY_MAP;

const isCodedError = (error: unknown): error is { code: string } =>
  Boolean(
    error &&
    typeof error === "object" &&
    typeof (error as { code?: unknown }).code === "string",
  );

class LocalizedError extends Error {
  readonly translationKey: string;

  constructor(translationKey: string) {
    super(translationKey);
    this.translationKey = translationKey;
  }
}

const isAbortError = (error: unknown): boolean => {
  if (!error || typeof error !== "object") {
    return false;
  }

  const name = "name" in error ? (error as { name?: unknown }).name : undefined;
  const code = "code" in error ? (error as { code?: unknown }).code : undefined;
  const message =
    "message" in error ? (error as { message?: unknown }).message : undefined;

  return (
    name === "AbortError" ||
    code === "aborted" ||
    (typeof message === "string" &&
      message.toLowerCase().includes("aborted a request"))
  );
};

const isRetryableFirestoreListenerError = (
  error: FirestoreError,
  authIsLoading = false,
): boolean =>
  ["aborted", "deadline-exceeded", "internal", "unavailable"].includes(
    error.code,
  ) ||
  (authIsLoading && error.code === "permission-denied");

type RetryingListener = { markHealthy: () => void; dispose: () => void };

function listenWithRetry({
  source,
  subscribe,
  onFailure,
  isAuthLoading,
}: {
  source: SyncListenerSource;
  subscribe: (onError: (error: FirestoreError) => void) => () => void;
  onFailure: (error: FirestoreError) => void;
  isAuthLoading: () => boolean;
}): RetryingListener {
  let disposed = false;
  let retryTimer: number | null = null;
  let retryDelayMs = 1000;
  let reportedError = false;
  let unsubscribe: (() => void) | null = null;
  const clearListener = () => {
    unsubscribe?.();
    unsubscribe = null;
  };
  const install = () => {
    if (disposed) return;
    clearListener();
    unsubscribe = subscribe((error) => {
      if (disposed || retryTimer !== null) return;
      if (!reportedError) {
        void logSyncListenerError(source, error.code);
        reportedError = true;
      }
      onFailure(error);
      clearListener();
      if (!isRetryableFirestoreListenerError(error, isAuthLoading())) return;
      const delayMs = retryDelayMs;
      retryDelayMs = Math.min(retryDelayMs * 2, 30000);
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        install();
      }, delayMs);
    });
  };
  install();
  return {
    markHealthy: () => {
      retryDelayMs = 1000;
      reportedError = false;
    },
    dispose: () => {
      disposed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      clearListener();
    },
  };
}

const getErrorMessage = (
  errorCode: string,
  t: TFunction<"translation">,
): string | null => {
  if (isAuthErrorCode(errorCode)) {
    return t(ERROR_KEY_MAP[errorCode]);
  }
  return null;
};

const validateEmail = (email: string): boolean => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

const BLOCKED_EMAIL_DOMAINS = [
  "example.com",
  "example.net",
  "example.org",
  "test",
  "invalid",
  "example",
  "localhost",
  "test.com",
  "10minutemail.com",
  "burnermail.io",
  "dispostable.com",
  "emailondeck.com",
  "fakeinbox.com",
  "getnada.com",
  "grr.la",
  "guerrillamail.biz",
  "guerrillamail.com",
  "guerrillamail.net",
  "guerrillamail.org",
  "mail.tm",
  "mailcatch.com",
  "maildrop.cc",
  "mailinator.com",
  "mohmal.com",
  "sharklasers.com",
  "spam4.me",
  "temp-mail.org",
  "tempmail.com",
  "tempmailo.com",
  "throwawaymail.com",
  "trashmail.com",
  "yopmail.com",
];

const isBlockedEmailDomain = (email: string): boolean => {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  return BLOCKED_EMAIL_DOMAINS.some(
    (blocked) => domain === blocked || domain.endsWith(`.${blocked}`),
  );
};

const resolveErrorMessage = (
  error: unknown,
  t: TFunction<"translation">,
  fallbackKey: Parameters<TFunction<"translation">>[0],
): string => {
  if (error instanceof LocalizedError) {
    return t(error.translationKey as never);
  }
  if (isCodedError(error)) {
    return getErrorMessage(error.code, t) ?? t(fallbackKey as never);
  }
  return t(fallbackKey as never);
};

const validateAuthForm = (
  data: AuthFormData,
  t: TFunction<"translation">,
  rejectBlockedDomain = false,
): FormErrors => {
  const errors: FormErrors = {};
  const email = data.email.trim();

  if (!email) {
    errors.email = t("auth.validation.email.required");
  } else if (!validateEmail(email)) {
    errors.email = t("auth.validation.email.invalid");
  } else if (rejectBlockedDomain && isBlockedEmailDomain(email)) {
    errors.email = t("auth.validation.email.domainNotAllowed");
  }

  if (!data.password) {
    errors.password = t("auth.validation.password.required");
  } else if (data.requirePasswordConfirm && data.password.length < 8) {
    errors.password = t("auth.validation.password.tooShort");
  }

  if (data.requirePasswordConfirm) {
    if (!data.confirmPassword) {
      errors.confirmPassword = t("auth.validation.confirmPassword.required");
    } else if (data.password !== data.confirmPassword) {
      errors.confirmPassword = t("auth.validation.confirmPassword.notMatch");
    }
  }

  return errors;
};

const validateEmailChangeForm = (
  data: EmailChangeFormData,
  t: TFunction<"translation">,
): FormErrors => {
  const errors: FormErrors = {};
  const newEmail = data.newEmail.trim();
  if (!newEmail) {
    errors.email = t("auth.validation.email.required");
  } else if (!validateEmail(newEmail)) {
    errors.email = t("auth.validation.email.invalid");
  } else if (isBlockedEmailDomain(newEmail)) {
    errors.email = t("auth.validation.email.domainNotAllowed");
  }
  return errors;
};

const MAIN_CONTENT_ID = "main-content";

const AUTH_FREE_PAGES = new Set(["404", "500"]);

const isAuthFreePage = (): boolean =>
  AUTH_FREE_PAGES.has(document.body.dataset.page ?? "");

const LAST_UID_STORAGE_KEY = "lightlist.lastUid";

const readLastUid = (): string | null => readStorageItem(LAST_UID_STORAGE_KEY);

const writeLastUid = (uid: string | null): void => {
  writeStorageItem(LAST_UID_STORAGE_KEY, uid || null);
};

const MEMBER_KEY_PREFIX = "lightlist-member:";
const memberKeyRequests = new Map<string, Promise<string>>();

const getMemberKey = (uid: string): Promise<string> => {
  const pendingRequest = memberKeyRequests.get(uid);
  if (pendingRequest) return pendingRequest;
  const request = crypto.subtle
    .digest("SHA-256", new TextEncoder().encode(`${MEMBER_KEY_PREFIX}${uid}`))
    .then((digest) =>
      Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join(""),
    );
  memberKeyRequests.set(uid, request);
  return request;
};

const getMemberTaskListsQuery = (db: Firestore, memberKey: string) =>
  query(
    collection(db, "taskLists"),
    where("memberKeys", "array-contains", memberKey),
  );

const applyTheme = (theme: Theme) => {
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", isDark);
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((meta) => {
      const media = meta.getAttribute("media") ?? "";
      const metaIsDark = theme === "system" ? media.includes("dark") : isDark;
      meta.content = metaIsDark ? "#030712" : "#ffffff";
    });
  writeStorageItem("lightlist.theme", theme);
};

interface ErrorBoundaryProps extends WithTranslation {
  children?: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

const ERROR_PAGE_ACTION_CLASS =
  "ll-inline-flex ll-items-center ll-justify-center ll-rounded-lg ll-bg-gray-900 ll-px-4 ll-py-2 ll-text-sm ll-font-medium ll-text-gray-50 ll-hover-opacity-90 ll-focus-outline-none ll-focus-ring-2 ll-focus-ring-gray-900 ll-focus-ring-offset-2 ll-dark-bg-gray-50 ll-dark-text-gray-900 ll-dark-hover-opacity-90";

function ErrorPageContent({
  title,
  description,
  actionLabel,
  href,
  onAction,
  destructive = false,
  headingLevel = "h1",
}: {
  title: string;
  description: string;
  actionLabel: string;
  href?: string;
  onAction?: () => void;
  destructive?: boolean;
  headingLevel?: "h1" | "h2";
}) {
  const Heading = headingLevel;
  const Container = headingLevel === "h1" ? "main" : "div";
  return (
    <Container
      id={headingLevel === "h1" ? MAIN_CONTENT_ID : undefined}
      tabIndex={headingLevel === "h1" ? -1 : undefined}
      className="ll-flex ll-min-h-dvh ll-w-full ll-flex-col ll-items-center ll-justify-center ll-bg-white-b ll-p-4 ll-text-gray-900 ll-dark-bg-gray-950 ll-dark-text-gray-50"
    >
      <div className="ll-w-full ll-max-w-md ll-space-y-4 ll-text-center">
        <div
          className={clsx(
            "ll-mx-auto ll-flex ll-h-12 ll-w-12 ll-items-center ll-justify-center ll-rounded-full",
            destructive
              ? "ll-bg-red-100 ll-dark-bg-red-900-20"
              : "ll-bg-gray-100 ll-dark-bg-gray-800",
          )}
        >
          <AppIcon
            name="alert-circle"
            className={clsx(
              "ll-h-6 ll-w-6",
              destructive
                ? "ll-text-red-600v ll-dark-text-red-400v"
                : "ll-text-gray-600v ll-dark-text-gray-400",
            )}
          />
        </div>
        <Heading className="ll-font-display ll-text-lg ll-font-semibold">
          {title}
        </Heading>
        <p className="ll-text-sm ll-text-gray-600 ll-dark-text-gray-300">
          {description}
        </p>
        {href ? (
          <a href={href} className={ERROR_PAGE_ACTION_CLASS}>
            {actionLabel}
          </a>
        ) : (
          <button onClick={onAction} className={ERROR_PAGE_ACTION_CLASS}>
            {actionLabel}
          </button>
        )}
      </div>
    </Container>
  );
}

class ErrorBoundaryBase extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[ErrorBoundary] Uncaught error:", error, errorInfo);
    logException("error_boundary", error);
  }

  public render() {
    const { t, children, fallback } = this.props;

    if (this.state.hasError) {
      if (fallback) {
        return fallback;
      }

      return (
        <ErrorPageContent
          title={t("pages.error.title")}
          description={t("pages.error.description")}
          destructive
          actionLabel={t("pages.error.reload")}
          onAction={() => window.location.reload()}
        />
      );
    }

    return children;
  }
}

const ErrorBoundary = withTranslation()(ErrorBoundaryBase);

function useIsOnline() {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return isOnline;
}

function ConnectionRequiredNote({
  className = "ll-pb-3",
}: {
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <p className={clsx("ll-m-0 ll-text-xs ll-muted-text", className)}>
      {t("common.requiresConnection")}
    </p>
  );
}

function OfflineNotice() {
  const { t } = useTranslation();
  const isOnline = useIsOnline();
  const [hasSyncFailure, setHasSyncFailure] = useState(false);

  useEffect(() => {
    const listener = () => setHasSyncFailure(true);
    syncFailureListeners.add(listener);
    return () => {
      syncFailureListeners.delete(listener);
    };
  }, []);

  return (
    <div className="ll-offline-notice">
      <div role="alert">
        {hasSyncFailure ? (
          <p className="ll-offline-notice-pill ll-offline-notice-action ll-m-0">
            <span>{t("common.syncFailed")}</span>
            <button
              type="button"
              onClick={() => setHasSyncFailure(false)}
              className="ll-offline-notice-close"
            >
              {t("common.close")}
            </button>
          </p>
        ) : null}
      </div>
      <div role="status">
        {isOnline ? null : (
          <p className="ll-offline-notice-pill ll-m-0">{t("common.offline")}</p>
        )}
      </div>
    </div>
  );
}

function AppWrapperBody({ children }: { children: ReactNode }) {
  const prevLanguageRef = useRef<string | null>(null);
  const settingsRef = useRef<ReturnType<typeof useSettings> | null>(null);
  const { t } = useTranslation();
  const { activeUid, authStatus, isStartupSnapshotActive } = useSessionState();
  const settings = useSettings();
  settingsRef.current = settings;
  useEffect(() => {
    // 404 / 500 は Auth を購読せず uid が null になるため、所有者の購読を解除しない
    if (authStatus === "loading" || isAuthFreePage()) return;
    void releaseStaleWebNotificationToken(activeUid).catch(() => {});
  }, [activeUid, authStatus]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const handleWindowError = (event: ErrorEvent) => {
      if (isAbortError(event.error ?? event)) {
        return;
      }
      logException("window_error", event.error ?? event);
    };
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (isAbortError(event.reason)) {
        event.preventDefault();
        return;
      }
      logException("unhandled_rejection", event.reason);
    };
    window.addEventListener("error", handleWindowError);
    window.addEventListener("unhandledrejection", handleUnhandledRejection);

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const handleMediaChange = () => {
      if (settingsRef.current?.theme === "system") {
        applyTheme("system");
      }
    };

    mediaQuery.addEventListener("change", handleMediaChange);

    return () => {
      window.removeEventListener("error", handleWindowError);
      window.removeEventListener(
        "unhandledrejection",
        handleUnhandledRejection,
      );
      mediaQuery.removeEventListener("change", handleMediaChange);
    };
  }, []);

  useEffect(() => {
    if (settings) {
      applyTheme(settings.theme);
      if (prevLanguageRef.current !== settings.language) {
        prevLanguageRef.current = settings.language;
        void changeAppLanguage(settings.language);
      }
    }
  }, [settings]);

  const notificationsEnabled =
    (settings?.notifySharedListUpdates ?? false) ||
    (settings?.notifyReminders ?? false);
  const registeredToken = settings?.notificationToken;
  useEffect(() => {
    if (!activeUid || !notificationsEnabled || isStartupSnapshotActive) return;
    void registerWebNotificationDevice(activeUid, {
      requestPermission: false,
      registeredToken,
    }).catch(() => {});
  }, [
    activeUid,
    isStartupSnapshotActive,
    notificationsEnabled,
    registeredToken,
  ]);

  useEffect(() => {
    const language = normalizeLanguage(
      settings?.language ?? i18next.resolvedLanguage,
    );
    document.documentElement.lang = language;
    document.documentElement.dir = getLanguageDirection(language);
  }, [settings?.language]);

  return (
    <ErrorBoundary>
      <div className="ll-safe-px ll-h-dvh ll-w-full ll-overflow-hidden ll-font-sans">
        <div className="ll-h-full ll-w-full ll-overflow-y-auto">
          <a
            href={`#${MAIN_CONTENT_ID}`}
            className="ll-pointer-events-none ll-absolute ll-top-2 ll-z-2000 ll-translate-y-neg-16 ll-rounded-lg ll-bg-gray-900 ll-px-4 ll-py-2 ll-text-sm ll-font-semibold ll-text-gray-50 ll-opacity-0 ll-shadow-lg ll-transition ll-focus-pointer-events-auto ll-focus-translate-y-0 ll-focus-opacity-100 ll-focus-outline-1 ll-focus-outline-2 ll-focus-outline-offset-2 ll-focus-outline-gray-600 ll-dark-bg-gray-50 ll-dark-text-gray-900 ll-dark-focus-outline-gray-300"
            style={{ insetInlineStart: "1rem" }}
          >
            {t("common.skipToMain")}
          </a>
          {children}
        </div>
      </div>
      <OfflineNotice />
    </ErrorBoundary>
  );
}

function AppWrapper({
  children,
  loadAppData,
}: {
  children: ReactNode;
  loadAppData: boolean;
}) {
  return (
    <AppStateProvider loadAppData={loadAppData}>
      <AppWrapperBody>{children}</AppWrapperBody>
    </AppStateProvider>
  );
}

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: { translation: typeof jaLocale };
  }
}

type SessionState = Pick<AppState, "authStatus" | "user">;
type SessionContextValue = SessionState & {
  activeUid: string | null;
  isStartupSnapshotActive: boolean;
};
type StartupLiveSource = "settings" | "taskListOrder" | "taskLists";
type SettingsState = Pick<AppState, "settings" | "settingsStatus">;
type SettingsContextValue = SettingsState & {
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

const TASK_LIST_ORDER_METADATA_KEYS = new Set(["createdAt", "updatedAt"]);

const initialTaskListsState = (
  taskListOrderStatus: AppState["taskListOrderStatus"] = "idle",
): TaskListsState => ({
  taskListOrder: null,
  taskListOrderStatus,
  taskListDocsStatus: "idle",
  taskListsById: {},
});

const toUser = (user: FirebaseAuthUser | null): User | null => {
  if (!user) {
    return null;
  }
  return {
    uid: user.uid,
    email: user.email,
  };
};

const mapSettingsStore = (
  settingsStore: SettingsStore | null,
): Settings | null =>
  settingsStore
    ? {
        theme: settingsStore.theme,
        language: settingsStore.language,
        taskInsertPosition: settingsStore.taskInsertPosition,
        autoSort: settingsStore.autoSort,
        notifySharedListUpdates: settingsStore.notifySharedListUpdates,
        notifyReminders: settingsStore.notifyReminders,
        hapticsEnabled: settingsStore.hapticsEnabled,
        notificationToken: settingsStore.notificationToken,
        startupView: normalizeStartupView(settingsStore.startupView),
      }
    : null;

const normalizeStartupView = (value: unknown): StartupView =>
  value === "calendar" || value === "taskLists" ? value : "taskList";

const malformedTaskCleanupKeys = new Set<string>();

function isCompleteTaskStoreTask(
  taskId: string,
  value: unknown,
): value is TaskListStoreTask {
  if (typeof value !== "object" || value === null) return false;
  const task = value as Record<string, unknown>;
  return (
    isSafeId(taskId) &&
    task.id === taskId &&
    typeof task.text === "string" &&
    typeof task.completed === "boolean" &&
    typeof task.date === "string" &&
    typeof task.order === "number" &&
    Number.isFinite(task.order) &&
    (task.pinned == null || typeof task.pinned === "boolean")
  );
}

function getMalformedTaskIds(taskListData: unknown): string[] {
  if (typeof taskListData !== "object" || taskListData === null) return [];
  const tasks = (taskListData as Record<string, unknown>).tasks;
  if (typeof tasks !== "object" || tasks === null) return [];
  return Object.entries(tasks)
    .filter(
      ([taskId, task]) =>
        taskId.length > 0 && !isCompleteTaskStoreTask(taskId, task),
    )
    .map(([taskId]) => taskId)
    .sort();
}

function scheduleMalformedTaskCleanup(
  taskListId: string,
  taskListData: unknown,
  fromCache: boolean,
  hasPendingWrites: boolean,
) {
  if (fromCache || hasPendingWrites) return;
  const malformedTaskIds = getMalformedTaskIds(taskListData);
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
      console.error("malformed task cleanup error:", error);
      logException("malformed_task_cleanup", error);
    })
    .finally(() => {
      malformedTaskCleanupKeys.delete(cleanupKey);
    });
}

function normalizeTaskListStore(taskListData: TaskListStore): TaskListStore {
  let didNormalize = false;
  const normalizedTasks: TaskListStore["tasks"] = Object.fromEntries(
    Object.entries(taskListData.tasks).flatMap(
      ([taskId, task]): [string, TaskListStoreTask][] => {
        if (!isCompleteTaskStoreTask(taskId, task)) return [];

        const normalizedDate =
          task.date && parseTaskDateValue(task.date) ? task.date : "";
        const normalizedPinned = task.pinned === true;
        if (normalizedDate === task.date && normalizedPinned === task.pinned) {
          return [[taskId, task]];
        }

        didNormalize = true;
        return [
          [taskId, { ...task, date: normalizedDate, pinned: normalizedPinned }],
        ];
      },
    ),
  );
  if (
    !didNormalize &&
    Object.keys(normalizedTasks).length ===
      Object.keys(taskListData.tasks).length
  ) {
    return taskListData;
  }
  return { ...taskListData, tasks: normalizedTasks };
}

const getTaskListOrderEntries = (
  taskListOrder: TaskListOrderStore | null,
): Array<[string, TaskListOrderEntry]> =>
  taskListOrder
    ? (Object.entries(taskListOrder).filter(
        ([key, value]) =>
          !TASK_LIST_ORDER_METADATA_KEYS.has(key) &&
          typeof value === "object" &&
          value !== null &&
          typeof (value as TaskListOrderEntry).order === "number",
      ) as Array<[string, TaskListOrderEntry]>)
    : [];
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

const clearStartupSnapshot = (): void => {
  writeStorageItem(STARTUP_SNAPSHOT_STORAGE_KEY, null);
};

const readStartupSnapshot = (uid: string | null): StartupSnapshot | null => {
  if (!uid) return null;
  const raw = readStorageItem(STARTUP_SNAPSHOT_STORAGE_KEY);
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.uid !== uid || !Array.isArray(data.taskLists)) {
      return null;
    }
    const settings = mapSettingsStore(assertSettingsStore(data.settings, uid));
    if (!settings) return null;
    const taskListsById: Record<string, TaskListStore> = {};
    data.taskLists.forEach((taskListData: unknown) => {
      if (
        !isRecord(taskListData) ||
        typeof taskListData.id !== "string" ||
        !isSafeId(taskListData.id)
      ) {
        throw new Error("Startup snapshot is malformed");
      }
      taskListsById[taskListData.id] = normalizeTaskListStore(
        assertTaskListStore(taskListData, taskListData.id),
      );
    });
    return {
      uid,
      settings,
      taskListOrder:
        data.taskListOrder == null
          ? null
          : assertTaskListOrderStore(data.taskListOrder, uid),
      taskListsById,
    };
  } catch {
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

function AppStateProvider({
  children,
  loadAppData = true,
}: {
  children: ReactNode;
  loadAppData?: boolean;
}) {
  const [session, setSession] = useState<SessionState>(initialSessionState);
  const sessionRef = useRef(session);
  sessionRef.current = session;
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
  const optimisticAutoSortRef = useRef<boolean | null>(null);
  const [taskListsState, dispatchTaskLists] = useReducer(
    taskListsReducer,
    startupSnapshot,
    hydrateTaskListsState,
  );
  const taskListOrderStateRef = useRef(taskListsState.taskListOrder);
  taskListOrderStateRef.current = taskListsState.taskListOrder;
  const isAuthLoading = useCallback(
    () => sessionRef.current.authStatus === "loading",
    [],
  );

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

    let settingsExisted = false;
    const listener = listenWithRetry({
      source: "settings",
      isAuthLoading,
      onFailure: () => {
        markStartupLive("settings");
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
              const nextSettings = mapSettingsStore(
                assertSettingsStore(
                  snapshot.exists() ? snapshot.data() : {},
                  activeUid,
                ),
              );
              if (!nextSettings) {
                throw new Error(`Settings mapping failed: ${activeUid}`);
              }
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
              setSettingsState((current) =>
                current.settingsStatus === "ready" &&
                current.settings &&
                isShallowEqual(current.settings, settings)
                  ? current
                  : { settings, settingsStatus: "ready" },
              );
              if (
                !snapshot.metadata.fromCache &&
                !snapshot.metadata.hasPendingWrites
              ) {
                listener.markHealthy();
                if (
                  !snapshot.exists() &&
                  getAuthInstance().currentUser?.uid === activeUid
                ) {
                  void ensureInitialUserData(
                    activeUid,
                    normalizeLanguage(i18next.language),
                  ).catch((error: unknown) => {
                    logException("initial_user_data", error);
                  });
                }
              }
            } catch (error) {
              console.error("settings decode error:", error);
              logException("settings_decode", error);
              setSettingsState((current) => ({
                settings: current.settings,
                settingsStatus: "error",
              }));
            }
          },
          onError,
        ),
    });
    return listener.dispose;
  }, [activeUid, isAuthLoading, loadAppData, markStartupLive, startupSnapshot]);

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

    const markOrderError = () =>
      dispatchTaskLists({
        type: "setTaskListOrder",
        taskListOrder: taskListOrderStateRef.current,
        taskListOrderStatus: "error",
      });
    const listener = listenWithRetry({
      source: "task_list_order",
      isAuthLoading,
      onFailure: () => {
        markStartupLive("taskListOrder");
        markOrderError();
      },
      subscribe: (onError) =>
        onSnapshot(
          taskListOrderRef,
          { includeMetadataChanges: true },
          (snapshot) => {
            markStartupLive("taskListOrder");
            try {
              dispatchTaskLists({
                type: "setTaskListOrder",
                taskListOrder: snapshot.exists()
                  ? assertTaskListOrderStore(snapshot.data(), activeUid)
                  : null,
                taskListOrderStatus: "ready",
              });
              if (
                !snapshot.metadata.fromCache &&
                !snapshot.metadata.hasPendingWrites
              ) {
                listener.markHealthy();
              }
            } catch (error) {
              console.error("taskListOrder decode error:", error);
              logException("task_list_order_decode", error);
              markOrderError();
            }
          },
          onError,
        ),
    });
    return listener.dispose;
  }, [activeUid, isAuthLoading, loadAppData, markStartupLive, startupSnapshot]);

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
    const applyTaskListSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
      const taskListsById: Record<string, TaskListStore> = {};
      snapshot.docs.forEach((documentSnapshot) => {
        const rawTaskListData = documentSnapshot.data();
        scheduleMalformedTaskCleanup(
          documentSnapshot.id,
          rawTaskListData,
          documentSnapshot.metadata.fromCache,
          documentSnapshot.metadata.hasPendingWrites,
        );
        try {
          taskListsById[documentSnapshot.id] = normalizeTaskListStore(
            assertTaskListStore(rawTaskListData, documentSnapshot.id),
          );
        } catch (error) {
          console.error("taskList decode error:", error);
          logException("task_list_decode", error);
        }
      });
      dispatchTaskLists({ type: "setTaskListDocs", taskListsById });
    };
    void getMemberKey(activeUid).then((memberKey) => {
      if (disposed) return;
      const taskListsListener = listenWithRetry({
        source: "task_lists",
        isAuthLoading,
        onFailure: () => {
          markStartupLive("taskLists");
          failed = true;
          dispatchTaskLists({
            type: "setTaskListDocsStatus",
            taskListDocsStatus: "error",
          });
        },
        subscribe: (onError) =>
          onSnapshot(
            getMemberTaskListsQuery(getDbInstance(), memberKey),
            { includeMetadataChanges: true },
            (snapshot) => {
              markStartupLive("taskLists");
              applyTaskListSnapshot(snapshot);
              if (
                !snapshot.metadata.fromCache &&
                !snapshot.metadata.hasPendingWrites
              ) {
                taskListsListener.markHealthy();
                failed = false;
              }
              dispatchTaskLists({
                type: "setTaskListDocsStatus",
                taskListDocsStatus: failed ? "error" : "ready",
              });
            },
            onError,
          ),
      });
      listener = taskListsListener;
    });
    return () => {
      disposed = true;
      listener?.dispose();
    };
  }, [activeUid, isAuthLoading, loadAppData, markStartupLive]);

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
    const write = () => writeStartupSnapshot(snapshot);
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
    () => ({ ...settingsState, setOptimisticAutoSort }),
    [settingsState, setOptimisticAutoSort],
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

function useSessionState(): SessionContextValue {
  return useRequiredContext(SessionContext);
}

function useAuthStatus(): AppState["authStatus"] {
  return useSessionState().authStatus;
}

function useUser(): User | null {
  return useSessionState().user;
}

function useSettingsState(): SettingsContextValue {
  return useRequiredContext(SettingsContext);
}

function useSettings(): AppState["settings"] {
  return useSettingsState().settings;
}

function useTaskListIndexState(): TaskListsContextValue {
  return useRequiredContext(TaskListsContext);
}

type SharePreviewState =
  | { status: "loading" }
  | { status: "notFound" }
  | { status: "error" }
  | { status: "ready"; taskListId: string; taskList: TaskList | null };

function useSharePreview(shareCode: string | null): SharePreviewState {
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
      isAuthLoading: () => false,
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
              setState({ status: "notFound" });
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
              if (
                !snapshot.metadata.fromCache &&
                !snapshot.metadata.hasPendingWrites
              ) {
                listener.markHealthy();
              }
            } catch (error) {
              console.error("share preview decode error:", error);
              logException("share_preview_decode", error);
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

const withAuthLanguage = async <T,>(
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

const getTranslationBundle = (language: Language): TranslationBundle =>
  (i18next.getResourceBundle(language, "translation") ??
    i18next.getResourceBundle(
      DEFAULT_LANGUAGE,
      "translation",
    )) as TranslationBundle;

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
  const settingsStore = settingsSnapshot.exists()
    ? assertSettingsStore(settingsSnapshot.data(), uid)
    : null;
  return normalizeLanguage(settingsStore?.language ?? DEFAULT_LANGUAGE);
};

const initialUserDataRequests = new Map<string, Promise<void>>();

const ensureInitialUserData = (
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
      const taskListData: TaskListStore = {
        id: taskListId,
        name: getTranslationBundle(normalizedLanguage).app.initialTaskListName,
        tasks: {},
        history: [],
        shareCode: null,
        background: null,
        memberCount: 1,
        memberKeys: [memberKey],
        createdAt: now,
        updatedAt: now,
      };
      const taskListOrderData: TaskListOrderStore = {
        [taskListId]: { order: 1.0 },
        createdAt: now,
        updatedAt: now,
      };
      batch.set(doc(db, "taskLists", taskListId), taskListData);
      batch.set(doc(db, "taskLists", taskListId, "members", uid), {
        joinedAt: now,
        joinCode: null,
      });
      batch.set(taskListOrderRef, taskListOrderData);
    }
    await batch.commit();
  })().finally(() => {
    initialUserDataRequests.delete(uid);
  });
  initialUserDataRequests.set(uid, request);
  return request;
};

async function signUp(email: string, password: string, language: Language) {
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

async function signIn(email: string, password: string) {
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

async function signOut(notificationDeviceRegistered: boolean) {
  const auth = getAuthInstance();
  const uid = auth.currentUser?.uid;
  if (uid) {
    await unregisterWebNotificationDevice(uid, notificationDeviceRegistered);
  }
  await firebaseSignOut(auth);
}

async function sendPasswordResetEmail(email: string, language?: Language) {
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

async function sendEmailChangeVerification(newEmail: string) {
  const user = requireCurrentUser();
  const language = await getPreferredLanguage();
  await withAuthLanguage(language, () =>
    verifyBeforeUpdateEmail(user, newEmail),
  );
}

async function deleteAccount(password: string) {
  const user = requireCurrentUser();
  if (!user.email || !password) throw new Error("Authentication required");
  await reauthenticateWithCredential(
    user,
    EmailAuthProvider.credential(user.email, password),
  );
  const db = getDbInstance();
  const uid = user.uid;
  const taskListOrderRef = doc(db, "taskListOrder", uid);
  const taskListOrderSnapshot = await getDocFromServer(taskListOrderRef);
  if (taskListOrderSnapshot.exists()) {
    const taskListOrderData = assertTaskListOrderStore(
      taskListOrderSnapshot.data(),
      uid,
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

type ResolvedTaskSettings = {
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

const formatDate = (date: Date): string => {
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
      if (offset === null) continue;
      const date = new Date();
      date.setDate(date.getDate() + offset);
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

function resolveTaskSheetInput(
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
  const prefix = resolveTaskInput(values.text, language);
  return {
    text: currentTask
      ? resolveTaskInput(values.text, language, currentTask).text
      : prefix.text,
    textChanged: true,
    date: prefix.date || values.date,
    pinned: values.pinned || prefix.pinned,
  };
}

function resolveTaskInput(
  text: string,
  language: Language,
  currentTask?: Pick<Task, "text" | "date" | "pinned">,
): { text: string; date: string; pinned: boolean; pinnedChanged: boolean } {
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
      pinned,
      pinnedChanged: pinned !== currentTask.pinned,
    };
  }
  return {
    text: parsedText,
    date: date ?? "",
    pinned: pinnedFromInput,
    pinnedChanged: pinnedFromInput,
  };
}

function assertTaskListStore(data: unknown, id: string): TaskListStore {
  if (!isRecord(data)) throw new Error(`TaskList not found: ${id}`);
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
    typeof data.updatedAt !== "number"
  ) {
    throw new Error(`TaskList data is malformed: ${id}`);
  }
  const validTasks: Record<string, TaskListStoreTask> = {};
  for (const [taskId, task] of Object.entries(tasks)) {
    if (isCompleteTaskStoreTask(taskId, task)) {
      validTasks[taskId] = { ...task, pinned: task.pinned === true };
    }
  }
  return {
    id,
    name: data.name,
    tasks: validTasks,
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

function assertTaskListOrderStore(
  data: unknown,
  uid: string,
): TaskListOrderStore {
  if (!isRecord(data)) throw new Error(`TaskListOrder not found: ${uid}`);
  if (
    typeof data.createdAt !== "number" ||
    !Number.isFinite(data.createdAt) ||
    typeof data.updatedAt !== "number" ||
    !Number.isFinite(data.updatedAt)
  ) {
    throw new Error(`TaskListOrder data is malformed: ${uid}`);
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

function assertSettingsStore(data: unknown, uid: string): SettingsStore {
  if (!isRecord(data)) throw new Error(`Settings not found: ${uid}`);
  const theme = data.theme == null ? "system" : data.theme;
  const language = data.language == null ? DEFAULT_LANGUAGE : data.language;
  const taskInsertPosition =
    data.taskInsertPosition == null ? "top" : data.taskInsertPosition;
  const startupView = data.startupView == null ? undefined : data.startupView;
  if (
    (theme !== "system" && theme !== "light" && theme !== "dark") ||
    typeof language !== "string" ||
    !SUPPORTED_LANGUAGE_SET.has(language as Language) ||
    (taskInsertPosition !== "top" && taskInsertPosition !== "bottom") ||
    (data.autoSort != null && typeof data.autoSort !== "boolean")
  ) {
    throw new Error(`Settings data is malformed: ${uid}`);
  }
  return {
    theme: theme as Theme,
    language: language as Language,
    taskInsertPosition: taskInsertPosition as TaskInsertPosition,
    autoSort: data.autoSort ?? true,
    notifySharedListUpdates:
      typeof data.notifySharedListUpdates === "boolean"
        ? data.notifySharedListUpdates
        : false,
    notifyReminders:
      typeof data.notifyReminders === "boolean" ? data.notifyReminders : false,
    hapticsEnabled:
      typeof data.hapticsEnabled === "boolean" ? data.hapticsEnabled : false,
    notificationToken: resolveWebNotificationToken(data),
    startupView:
      startupView === undefined ? undefined : normalizeStartupView(startupView),
    createdAt: typeof data.createdAt === "number" ? data.createdAt : undefined,
    updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : undefined,
  };
}

function assertShareCodeStore(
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
    throw new Error(`ShareCode data is malformed: ${shareCode}`);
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
    throw new Error(`ShareCode preview is malformed: ${shareCode}`);
  }
  const tasks: Record<string, TaskListStoreTask> = {};
  for (const [taskId, task] of Object.entries(preview.tasks)) {
    if (isCompleteTaskStoreTask(taskId, task)) {
      tasks[taskId] = { ...task, pinned: task.pinned === true };
    }
  }
  return {
    taskListId: data.taskListId,
    createdAt: data.createdAt,
    preview: normalizeTaskListStore({
      id: data.taskListId,
      name: preview.name,
      tasks,
      history: [],
      shareCode,
      background: preview.background,
      memberCount: 1,
      memberKeys: [],
      createdAt: data.createdAt,
      updatedAt: preview.syncedAt,
    }),
  };
}

const shareCodePattern = /^[A-Z0-9]{8}$/;

const normalizeShareCode = (shareCode: string): string | null => {
  const normalized = shareCode.trim().toUpperCase();
  return shareCodePattern.test(normalized) ? normalized : null;
};

const normalizeShareCodeInput = (input: string): string | null => {
  const value = input.trim();
  return normalizeShareCode(
    URL.canParse(value)
      ? (new URL(value).searchParams.get("code") ?? "")
      : value,
  );
};

function compareStringIds(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function getAutoSortedTasks(tasks: TaskListStoreTask[]): TaskListStoreTask[] {
  const getDateKey = (task: TaskListStoreTask): string =>
    task.date || "9999-12-31";

  return renumberTasks(
    [...tasks].sort((a, b) => {
      const aGroup = getTaskDisplayGroup(a);
      const bGroup = getTaskDisplayGroup(b);
      if (aGroup !== bGroup) {
        return aGroup - bGroup;
      }
      const aDate = getDateKey(a);
      const bDate = getDateKey(b);
      if (aDate !== bDate) {
        return aDate < bDate ? -1 : 1;
      }
      return a.order - b.order || compareStringIds(a.id, b.id);
    }),
  );
}

async function getTaskListData(taskListId: string): Promise<TaskListStore> {
  const taskListRef = doc(getDbInstance(), "taskLists", taskListId);
  const snapshot = await getDocFromCache(taskListRef).catch(() =>
    getDoc(taskListRef),
  );
  if (!snapshot.exists()) throw new Error("Task list not found");
  return normalizeTaskListStore(
    assertTaskListStore(snapshot.data(), taskListId),
  );
}

function getOrderedTaskListOrders(taskListOrder: TaskListOrderStore): number[] {
  return getTaskListOrderEntries(taskListOrder).map(([, value]) => value.order);
}

function renumberTasks(tasks: TaskListStoreTask[]): TaskListStoreTask[] {
  return tasks.map((task, index) => ({ ...task, order: index + 1 }));
}

function getTaskDisplayGroup(
  task: Pick<TaskListStoreTask, "completed" | "pinned">,
) {
  if (task.completed) return 2;
  return task.pinned ? 0 : 1;
}

function hasTaskContent(
  task: Pick<TaskListStoreTask, "date" | "pinned" | "text">,
) {
  return task.text.trim().length > 0 || Boolean(task.date) || task.pinned;
}

function getOrderedTasks(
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

function getDisplayOrderedTaskArray(tasks: Task[], autoSort: boolean): Task[] {
  if (!autoSort) return tasks;
  const taskRecords: Record<string, TaskListStoreTask> = Object.fromEntries(
    tasks.map((task, index) => [task.id, { ...task, order: index + 1 }]),
  );
  return getOrderedTasks({ tasks: taskRecords }, true).map(
    ({ id, text, completed, date, pinned }) => ({
      id,
      text,
      completed,
      date,
      pinned,
    }),
  );
}

function canReorderTasks(
  first: Pick<TaskListStoreTask, "completed" | "date" | "pinned">,
  second: Pick<TaskListStoreTask, "completed" | "date" | "pinned">,
  autoSort: boolean,
) {
  if (!autoSort) return true;
  return (
    getTaskDisplayGroup(first) === getTaskDisplayGroup(second) &&
    first.date === second.date
  );
}

function reorderTasksByIds(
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
  const reorderedTasks = orderedTaskIds.map((taskId) => tasksById.get(taskId));
  if (reorderedTasks.some((task) => task === undefined)) return null;
  const nextTasks = reorderedTasks as TaskListStoreTask[];
  if (
    nextTasks.some(
      (task, index) => !canReorderTasks(task, tasks[index], autoSort),
    )
  ) {
    return null;
  }
  return renumberTasks(nextTasks);
}

function getSortedTasks(
  tasks: TaskListStoreTask[],
  settings: ResolvedTaskSettings,
): TaskListStoreTask[] {
  return settings.autoSort ? getAutoSortedTasks(tasks) : renumberTasks(tasks);
}

const COMPLETION_SETTLE_MS = 200;
const TASK_EXIT_MS = 120;

function holdTaskPositions<T extends { id: string }>(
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

function buildHistory(
  taskList: TaskListStore,
  newText: string,
  oldText?: string,
): string[] {
  const candidate = newText.trim();
  if (!candidate) return taskList.history ?? [];
  const trimmedOldText = oldText?.trim();
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of [candidate, ...(taskList.history ?? [])]) {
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

function buildTaskUpdateData(params: {
  previousTasks?: TaskListStoreTask[];
  tasks: TaskListStoreTask[];
  deletedTaskIds?: string[];
}): Record<string, unknown> {
  const updates: Record<string, unknown> = {};
  const previousTasks = params.previousTasks ?? [];
  const previousById = new Map(previousTasks.map((task) => [task.id, task]));
  const nextTaskIds = new Set(params.tasks.map((task) => task.id));
  previousTasks.forEach((task) => {
    if (!nextTaskIds.has(task.id)) {
      updates[`tasks.${task.id}`] = deleteField();
    }
  });
  params.deletedTaskIds?.forEach((taskId) => {
    updates[`tasks.${taskId}`] = deleteField();
  });
  params.tasks.forEach((task) => {
    const previous = previousById.get(task.id);
    if (!previous) {
      updates[`tasks.${task.id}`] = task;
      return;
    }
    if (previous.text !== task.text)
      updates[`tasks.${task.id}.text`] = task.text;
    if (previous.completed !== task.completed) {
      updates[`tasks.${task.id}.completed`] = task.completed;
    }
    if (previous.date !== task.date)
      updates[`tasks.${task.id}.date`] = task.date;
    if (previous.order !== task.order) {
      updates[`tasks.${task.id}.order`] = task.order;
    }
    if (previous.pinned !== task.pinned) {
      updates[`tasks.${task.id}.pinned`] = task.pinned;
    }
  });
  return updates;
}

async function createTaskList(name: string, background?: string | null) {
  const uid = requireCurrentUserId();
  const taskListId = await enqueueTaskListMutation<string>(
    `taskListOrder:${uid}`,
    async () => {
      const db = getDbInstance();
      const nextTaskListId = doc(collection(db, "taskLists")).id;
      const now = Date.now();
      const taskListOrderRef = doc(db, "taskListOrder", uid);
      const [taskListOrderSnapshot, memberKey] = await Promise.all([
        getDocFromCache(taskListOrderRef).catch(() => getDoc(taskListOrderRef)),
        getMemberKey(uid),
      ]);
      const taskListOrder = taskListOrderSnapshot.exists()
        ? assertTaskListOrderStore(taskListOrderSnapshot.data(), uid)
        : null;
      const nextOrder =
        Math.max(
          0,
          ...(taskListOrder ? getOrderedTaskListOrders(taskListOrder) : []),
        ) + 1;
      const normalizedName = name.trim();
      const batch = writeBatch(db);
      batch.set(doc(db, "taskLists", nextTaskListId), {
        id: nextTaskListId,
        name: normalizedName,
        tasks: {},
        history: [],
        shareCode: null,
        background: background ?? null,
        memberCount: 1,
        memberKeys: [memberKey],
        createdAt: now,
        updatedAt: now,
      });
      batch.set(doc(db, "taskLists", nextTaskListId, "members", uid), {
        joinedAt: now,
        joinCode: null,
      });
      batch.set(
        doc(db, "taskListOrder", uid),
        {
          [nextTaskListId]: { order: nextOrder },
          updatedAt: now,
          ...(taskListOrder ? {} : { createdAt: now }),
        },
        { merge: true },
      );
      return { committed: batch.commit(), result: nextTaskListId };
    },
  );
  if (!taskListId) throw new Error("Task list creation failed");
  return taskListId;
}

async function updateTaskList(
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

async function deleteTaskList(
  taskListId: string,
  { serverConfirmed = false }: { serverConfirmed?: boolean } = {},
) {
  const uid = requireCurrentUserId();
  await enqueueTaskListMutations(
    [taskListId, `taskListOrder:${uid}`],
    async () => {
      const db = getDbInstance();
      const taskListRef = doc(db, "taskLists", taskListId);
      const taskListOrderRef = doc(db, "taskListOrder", uid);
      const membershipRef = doc(db, "taskLists", taskListId, "members", uid);
      const read = (ref: DocumentReference) =>
        serverConfirmed
          ? getDocFromServer(ref)
          : getDocFromCache(ref).catch(() => getDoc(ref));
      const [taskListSnapshot, taskListOrderSnapshot, memberKey] =
        await Promise.all([
          read(taskListRef).catch((error: unknown) => {
            if (isCodedError(error) && error.code === "permission-denied") {
              return null;
            }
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
        uid,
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
        if (taskList.shareCode) {
          const shareCode = normalizeShareCode(taskList.shareCode);
          if (shareCode) {
            batch.delete(doc(db, "shareCodes", shareCode));
          }
        }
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

async function updateTaskListOrder(
  taskListOrders: Array<{ taskListId: string; order: number }>,
) {
  const uid = requireCurrentUserId();
  await enqueueTaskListMutation(`taskListOrder:${uid}`, async () => {
    const updates: Record<string, unknown> = { updatedAt: Date.now() };
    taskListOrders.forEach(({ taskListId, order }) => {
      updates[`${taskListId}.order`] = order;
    });
    return {
      committed: updateDoc(doc(getDbInstance(), "taskListOrder", uid), updates),
    };
  });
  await waitForTaskListMutations([`taskListOrder:${uid}`]);
}

async function addTask(
  taskListId: string,
  rawText: string,
  settings: ResolvedTaskSettings,
  options?: { taskId?: string; date?: string; pinned?: boolean },
) {
  await enqueueTaskListMutation(taskListId, async () => {
    const taskList = await getTaskListData(taskListId);
    const parsed = resolveTaskInput(rawText, settings.language);
    const now = Date.now();
    const tasks = getOrderedTasks(taskList);
    const nextOrder =
      settings.taskInsertPosition === "bottom"
        ? (tasks[tasks.length - 1]?.order ?? 0) + 1
        : (tasks[0]?.order ?? 1) - 1;
    const nextTask: TaskListStoreTask = {
      id: options?.taskId ?? doc(collection(getDbInstance(), "taskLists")).id,
      text: parsed.text,
      completed: false,
      date: options?.date ?? parsed.date,
      order: nextOrder,
      pinned: options?.pinned ?? parsed.pinned,
    };
    if (!hasTaskContent(nextTask)) {
      throw new Error("Task has no content");
    }
    const nextTasks = getSortedTasks(
      settings.taskInsertPosition === "top"
        ? [nextTask, ...tasks]
        : [...tasks, nextTask],
      settings,
    );
    return {
      committed: updateDoc(doc(getDbInstance(), "taskLists", taskListId), {
        ...buildTaskUpdateData({ previousTasks: tasks, tasks: nextTasks }),
        history: buildHistory(taskList, parsed.text),
        updatedAt: now,
      }),
    };
  });
}

async function updateTask(
  taskListId: string,
  taskId: string,
  updates: Partial<Pick<Task, "completed" | "date" | "pinned" | "text">>,
  settings: ResolvedTaskSettings,
) {
  await enqueueTaskListMutation(taskListId, async () => {
    const taskList = await getTaskListData(taskListId);
    const currentTask = taskList.tasks[taskId];
    if (!currentTask) {
      throw new Error("Task not found");
    }
    const resolvedTextAndDate =
      typeof updates.text === "string"
        ? resolveTaskInput(updates.text, settings.language, currentTask)
        : null;
    const normalizedUpdates: Partial<
      Pick<Task, "completed" | "date" | "pinned" | "text">
    > = {
      ...updates,
    };
    if (resolvedTextAndDate) {
      normalizedUpdates.text = resolvedTextAndDate.text;
      if (!("date" in updates)) {
        normalizedUpdates.date = resolvedTextAndDate.date;
      }
      if (!("pinned" in updates) && resolvedTextAndDate.pinnedChanged) {
        normalizedUpdates.pinned = resolvedTextAndDate.pinned;
      }
    }
    const now = Date.now();
    const historyUpdate =
      resolvedTextAndDate &&
      resolvedTextAndDate.text.trim() !== currentTask.text.trim()
        ? buildHistory(taskList, resolvedTextAndDate.text, currentTask.text)
        : null;

    const nextCurrentTask = { ...currentTask, ...normalizedUpdates };
    if (!hasTaskContent(nextCurrentTask)) {
      return {
        committed: updateDoc(doc(getDbInstance(), "taskLists", taskListId), {
          [`tasks.${taskId}`]: deleteField(),
          updatedAt: now,
        }),
      };
    }

    if (!settings.autoSort && typeof normalizedUpdates.pinned !== "boolean") {
      const nextUpdates: Record<string, unknown> = {
        updatedAt: now,
      };
      Object.entries(normalizedUpdates).forEach(([key, value]) => {
        nextUpdates[`tasks.${taskId}.${key}`] = value;
      });
      if (historyUpdate) {
        nextUpdates.history = historyUpdate;
      }
      return {
        committed: updateDoc(
          doc(getDbInstance(), "taskLists", taskListId),
          nextUpdates,
        ),
      };
    }

    const tasks = getOrderedTasks(taskList);
    const updatedTasks = tasks.map((task) => {
      if (task.id !== taskId) return task;
      const nextTask: TaskListStoreTask = {
        ...task,
        ...normalizedUpdates,
      };
      return nextTask;
    });
    const nextTasks = getSortedTasks(updatedTasks, settings);
    const nextUpdates: Record<string, unknown> = {
      ...buildTaskUpdateData({ previousTasks: tasks, tasks: nextTasks }),
      updatedAt: now,
    };
    if (historyUpdate) {
      nextUpdates.history = historyUpdate;
    }
    return {
      committed: updateDoc(
        doc(getDbInstance(), "taskLists", taskListId),
        nextUpdates,
      ),
    };
  });
}

async function moveTask(
  sourceTaskListId: string,
  targetTaskListId: string,
  taskId: string,
  updates: Partial<Pick<Task, "date" | "pinned" | "text">>,
  settings: ResolvedTaskSettings,
) {
  await enqueueTaskListMutations(
    [sourceTaskListId, targetTaskListId],
    async () => {
      const [sourceTaskList, targetTaskList] = await Promise.all([
        getTaskListData(sourceTaskListId),
        getTaskListData(targetTaskListId),
      ]);
      const currentTask = sourceTaskList.tasks[taskId];
      if (!currentTask) {
        throw new Error("Task not found");
      }
      const resolved =
        typeof updates.text === "string"
          ? resolveTaskInput(updates.text, settings.language, currentTask)
          : null;
      const nextText = resolved ? resolved.text : currentTask.text;
      const nextDate =
        updates.date !== undefined
          ? updates.date
          : (resolved?.date ?? currentTask.date);
      const nextPinned =
        typeof updates.pinned === "boolean"
          ? updates.pinned
          : resolved?.pinnedChanged
            ? resolved.pinned
            : currentTask.pinned;
      if (
        !hasTaskContent({
          text: nextText,
          date: nextDate,
          pinned: nextPinned,
        })
      ) {
        return {
          committed: updateDoc(
            doc(getDbInstance(), "taskLists", sourceTaskListId),
            {
              [`tasks.${taskId}`]: deleteField(),
              updatedAt: Date.now(),
            },
          ),
        };
      }
      const now = Date.now();
      const targetTasks = getOrderedTasks(targetTaskList);
      const nextOrder =
        settings.taskInsertPosition === "bottom"
          ? (targetTasks[targetTasks.length - 1]?.order ?? 0) + 1
          : (targetTasks[0]?.order ?? 1) - 1;
      const movedTask: TaskListStoreTask = {
        id: taskId,
        text: nextText,
        completed: currentTask.completed,
        date: nextDate,
        order: nextOrder,
        pinned: nextPinned,
      };
      const nextTargetTasks = getSortedTasks(
        settings.taskInsertPosition === "top"
          ? [movedTask, ...targetTasks]
          : [...targetTasks, movedTask],
        settings,
      );
      const db = getDbInstance();
      const batch = writeBatch(db);
      batch.update(doc(db, "taskLists", sourceTaskListId), {
        [`tasks.${taskId}`]: deleteField(),
        updatedAt: now,
      });
      batch.update(doc(db, "taskLists", targetTaskListId), {
        ...buildTaskUpdateData({
          previousTasks: targetTasks,
          tasks: nextTargetTasks,
        }),
        history: buildHistory(targetTaskList, nextText),
        updatedAt: now,
      });
      return { committed: batch.commit() };
    },
  );
}

async function deleteCompletedTasks(
  taskListId: string,
  settings: ResolvedTaskSettings,
) {
  await enqueueTaskListMutation(taskListId, async () => {
    const taskList = await getTaskListData(taskListId);
    const tasks = getOrderedTasks(taskList);
    const completedTasks = tasks.filter((task) => task.completed);
    const remainingTasks = getSortedTasks(
      tasks.filter((task) => !task.completed),
      settings,
    );
    const nextData: Record<string, unknown> = {
      ...buildTaskUpdateData({
        previousTasks: tasks,
        tasks: remainingTasks,
        deletedTaskIds: completedTasks.map((task) => task.id),
      }),
      updatedAt: Date.now(),
    };
    return {
      committed: updateDoc(
        doc(getDbInstance(), "taskLists", taskListId),
        nextData,
      ),
    };
  });
}

async function sortTasks(taskListId: string) {
  await enqueueTaskListMutation(taskListId, async () => {
    const taskList = await getTaskListData(taskListId);
    const tasks = getOrderedTasks(taskList);
    const sortedTasks = getAutoSortedTasks(tasks);
    return {
      committed: updateDoc(doc(getDbInstance(), "taskLists", taskListId), {
        ...buildTaskUpdateData({ previousTasks: tasks, tasks: sortedTasks }),
        updatedAt: Date.now(),
      }),
    };
  });
}

async function updateTasksOrder(
  taskListId: string,
  orderedTaskIds: string[],
  autoSort: boolean,
) {
  await enqueueTaskListMutation(taskListId, async () => {
    const taskList = await getTaskListData(taskListId);
    const tasks = autoSort
      ? getOrderedTasks(taskList, true)
      : getOrderedTasks(taskList);
    const nextTasks = reorderTasksByIds(tasks, orderedTaskIds, autoSort);
    if (!nextTasks) return;
    return {
      committed: updateDoc(doc(getDbInstance(), "taskLists", taskListId), {
        ...buildTaskUpdateData({ previousTasks: tasks, tasks: nextTasks }),
        updatedAt: Date.now(),
      }),
    };
  });
}

type ApiTokenStore = { id: string; name: string; createdAt: number };

const API_TOKEN_NAME_MAX_LENGTH = 50;
const API_TOKEN_ID_PATTERN = /^[0-9a-f]{64}$/;
const MCP_ENDPOINT_URL = import.meta.env.DEV
  ? "http://127.0.0.1:5001/lightlist-dev/asia-northeast1/mcp"
  : "https://lightlist.app/mcp";

type McpClientExample = {
  id: string;
  name: string;
  location: string | null;
  snippet: string;
};

const buildMcpClientExamples = (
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

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

const truncateApiTokenName = (name: string): string => {
  let result = "";
  for (const char of name.trim()) {
    if (result.length + char.length > API_TOKEN_NAME_MAX_LENGTH) break;
    result += char;
  }
  return result;
};

async function fetchApiTokens(): Promise<ApiTokenStore[]> {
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

async function createApiToken(
  name: string,
): Promise<{ token: string; apiToken: ApiTokenStore }> {
  const uid = requireCurrentUserId();
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = `ll_${btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")}`;
  const id = toHex(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
  );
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

async function deleteApiToken(id: string) {
  await deleteDoc(doc(getDbInstance(), "apiTokens", id));
}

const MAX_SHARE_CODE_ATTEMPTS = 10;

async function fetchTaskListIdByShareCode(shareCode: string) {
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
    if (isCodedError(error) && error.code === "permission-denied") return null;
    throw error;
  }
}

async function addSharedTaskListToOrder(taskListId: string, shareCode: string) {
  const uid = requireCurrentUserId();
  const normalizedCode = normalizeShareCode(shareCode);
  if (!normalizedCode) throw new Error("Invalid share code");
  if (!isSafeId(taskListId)) throw new Error("Invalid task list ID");
  await enqueueTaskListMutations(
    [taskListId, `taskListOrder:${uid}`],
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
        ? assertTaskListOrderStore(taskListOrderSnapshot.data(), uid)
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
      const nextOrder =
        Math.max(
          0,
          ...(taskListOrder ? getOrderedTaskListOrders(taskListOrder) : []),
        ) + 1;
      const now = Date.now();
      const batch = writeBatch(db);
      batch.set(
        taskListOrderRef,
        {
          [taskListId]: { order: nextOrder },
          updatedAt: now,
          ...(taskListOrder ? {} : { createdAt: now }),
        },
        { merge: true },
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

async function removeShareCode(taskListId: string) {
  await enqueueTaskListMutation(
    taskListId,
    async () => {
      const db = getDbInstance();
      const snapshot = await getDocFromServer(doc(db, "taskLists", taskListId));
      const taskList = assertTaskListStore(snapshot.data(), taskListId);
      if (!taskList.shareCode) return;
      const normalizedCode = normalizeShareCode(taskList.shareCode);
      const batch = writeBatch(db);
      if (normalizedCode) {
        batch.delete(doc(db, "shareCodes", normalizedCode));
      }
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

async function generateShareCode(taskListId: string): Promise<string> {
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
              if (isCodedError(error) && error.code === "permission-denied") {
                return true;
              }
              throw error;
            },
          );
          if (shareCodeExists) continue;
          const snapshot = await getDocFromServer(
            doc(db, "taskLists", taskListId),
          );
          const taskList = assertTaskListStore(snapshot.data(), taskListId);
          const batch = writeBatch(db);
          if (taskList.shareCode) {
            const previousShareCode = normalizeShareCode(taskList.shareCode);
            if (previousShareCode) {
              batch.delete(doc(db, "shareCodes", previousShareCode));
            }
          }
          batch.set(shareCodeRef, {
            taskListId,
            createdAt: Date.now(),
          });
          batch.update(doc(db, "taskLists", taskListId), {
            shareCode: nextShareCode,
            updatedAt: Date.now(),
          });
          await batch.commit();
          return {
            committed: Promise.resolve(),
            result: nextShareCode,
          };
        } catch (error) {
          if (isAbortError(error) && attempt + 1 < MAX_SHARE_CODE_ATTEMPTS) {
            continue;
          }
          throw error;
        }
      }
      throw new Error("Failed to generate share code");
    },
  );
  if (!shareCode) throw new Error("Failed to generate share code");
  return shareCode;
}

const PENDING_WRITES_CHECK_MS = 1000;

function updateSettings(settings: Partial<Settings>): Promise<void> {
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

async function hasPendingWrites(): Promise<boolean> {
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

type AppIconName =
  | "menu"
  | "edit"
  | "share"
  | "calendar-today"
  | "push-pin"
  | "drag-indicator"
  | "settings"
  | "close"
  | "send"
  | "sort"
  | "delete"
  | "arrow-back"
  | "alert-circle"
  | "check"
  | "add"
  | "link"
  | "chevron-right"
  | "notifications";

const ICON_PATHS: Record<AppIconName, string | string[]> = {
  menu: "M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z",
  edit: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM5.92 19H5v-.92l9.06-9.06.92.92L5.92 19zM20.71 5.63l-2.34-2.34c-.2-.2-.45-.29-.71-.29s-.51.1-.7.29l-1.83 1.83 3.75 3.75 1.83-1.83c.39-.39.39-1.02 0-1.41z",
  share:
    "M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92c0-1.61-1.31-2.92-2.92-2.92zM18 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM6 13c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm12 7.02c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z",
  "calendar-today":
    "M20 3h-1V1h-2v2H7V1H5v2H4c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 18H4V8h16v13z",
  "push-pin": "M16 9V4l1-1V2H7v1l1 1v5l-2 2v2h5.2v7h1.6v-7H18v-2l-2-2z",
  "drag-indicator":
    "M11 18c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2zm-2-8c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm6 4c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z",
  settings:
    "M19.43 12.98c.04-.32.07-.64.07-.98 0-.34-.03-.66-.07-.98l2.11-1.65c.19-.15.24-.42.12-.64l-2-3.46c-.09-.16-.26-.25-.44-.25-.06 0-.12.01-.17.03l-2.49 1c-.52-.4-1.08-.73-1.69-.98l-.38-2.65C14.46 2.18 14.25 2 14 2h-4c-.25 0-.46.18-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1c-.06-.02-.12-.03-.18-.03-.17 0-.34.09-.43.25l-2 3.46c-.13.22-.07.49.12.64l2.11 1.65c-.04.32-.07.65-.07.98 0 .33.03.66.07.98l-2.11 1.65c-.19.15-.24.42-.12.64l2 3.46c.09.16.26.25.44.25.06 0 .12-.01.17-.03l2.49-1c.52.4 1.08.73 1.69.98l.38 2.65c.03.24.24.42.49.42h4c.25 0 .46-.18.49-.42l.38-2.65c.61-.25 1.17-.59 1.69-.98l2.49 1c.06.02.12.03.18.03.17 0 .34-.09.43-.25l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.65zm-1.98-1.71c.04.31.05.52.05.73 0 .21-.02.43-.05.73l-.14 1.13.89.7 1.08.84-.7 1.21-1.27-.51-1.04-.42-.9.68c-.43.32-.84.56-1.25.73l-1.06.43-.16 1.13-.2 1.35h-1.4l-.19-1.35-.16-1.13-1.06-.43c-.43-.18-.83-.41-1.23-.71l-.91-.7-1.06.43-1.27.51-.7-1.21 1.08-.84.89-.7-.14-1.13c-.03-.31-.05-.54-.05-.74s.02-.43.05-.73l.14-1.13-.89-.7-1.08-.84.7-1.21 1.27.51 1.04.42.9-.68c.43-.32.84-.56 1.25-.73l1.06-.43.16-1.13.2-1.35h1.39l.19 1.35.16 1.13 1.06.43c.43.18.83.41 1.23.71l.91.7 1.06-.43 1.27-.51.7 1.21-1.07.85-.89.7.14 1.13zM12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm0 6c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z",
  close:
    "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
  send: "M2.01 21L23 12 2.01 3 2 10l15 2-15 2z",
  sort: "M3 18h6v-2H3v2zM3 6v2h18V6H3zm0 7h12v-2H3v2z",
  delete:
    "M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1zM18 7H6v12c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7z",
  "arrow-back": "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  "alert-circle":
    "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z",
  check: "M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
  add: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
  link: "M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z",
  "chevron-right": "M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
  notifications:
    "M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2zm-2 1H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6z",
};

type AlertVariant = "error" | "success";

interface AlertProps {
  children: ReactNode;
  variant: AlertVariant;
  className?: string;
}

const ALERT_VARIANT_CLASSES: Record<AlertVariant, string> = {
  success:
    "ll-border-emerald-200 ll-bg-emerald-50 ll-text-emerald-900 ll-dark-border-emerald-900-40 ll-dark-bg-emerald-900-20 ll-dark-text-emerald-100",
  error:
    "ll-border-red-200 ll-bg-red-50 ll-text-red-900 ll-dark-border-red-900-40 ll-dark-bg-red-900-20 ll-dark-text-red-100",
};

function Alert({ children, variant, className }: AlertProps) {
  const isError = variant === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={clsx(
        "ll-rounded-xl ll-border ll-px-3 ll-py-2 ll-text-sm",
        ALERT_VARIANT_CLASSES[variant],
        className,
      )}
    >
      {children}
    </div>
  );
}

const AppIcon = ({
  name,
  size = 24,
  color = "currentColor",
  ...props
}: SVGProps<SVGSVGElement> & {
  name: AppIconName;
  size?: string | number;
  color?: string;
}) => {
  const paths = ICON_PATHS[name];
  const isArray = Array.isArray(paths);
  const isRtl = document.documentElement.dir.toLowerCase() === "rtl";
  const shouldMirrorArrow =
    (name === "arrow-back" || name === "chevron-right") && isRtl;
  const style = props.style as SVGProps<SVGSVGElement>["style"];

  return (
    <svg
      viewBox="0 0 24 24"
      fill={color}
      width={size}
      height={size}
      {...props}
      style={{
        display: "inline-block",
        verticalAlign: "middle",
        ...(shouldMirrorArrow ? { transform: "scaleX(-1)" } : {}),
        ...style,
      }}
    >
      {isArray ? (
        paths.map((path, index) => <path key={index} d={path} />)
      ) : (
        <path d={paths} />
      )}
    </svg>
  );
};

function Spinner({
  className,
  fullPage,
}: {
  className?: string;
  fullPage?: boolean;
}) {
  const { t } = useTranslation();
  const content = (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={clsx("ll-flex ll-items-center ll-justify-center", className)}
    >
      <div className="ll-animate-pulse">
        <img
          src="/brand/logo.svg"
          alt=""
          aria-hidden="true"
          className="ll-block ll-h-14 ll-w-auto"
        />
      </div>
      <span className="ll-sr-only">{t("common.loading")}</span>
    </div>
  );

  if (fullPage) {
    return (
      <div className="ll-flex ll-h-dvh ll-w-full ll-items-center ll-justify-center ll-bg-gray-50 ll-dark-bg-gray-950">
        {content}
      </div>
    );
  }

  return content;
}

type ColorOption = {
  value: string | null;
  label?: string;
  shortLabel?: string;
  preview?: string;
};

function ColorPicker({
  colors,
  selectedColor,
  onSelect,
  ariaLabelPrefix,
}: {
  colors: readonly ColorOption[];
  selectedColor: string | null;
  onSelect: (color: string | null) => void;
  ariaLabelPrefix: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="ll-flex ll-flex-wrap ll-gap-1">
      {colors.map((color) => {
        const isSelected = selectedColor === color.value;
        const colorNameKey: ColorNameKey | undefined =
          color.value === null
            ? "taskList.backgroundNoneShort"
            : COLOR_NAME_KEYS[color.value];
        const ariaLabel =
          color.label ??
          (colorNameKey
            ? `${ariaLabelPrefix}: ${t(colorNameKey)}`
            : `${ariaLabelPrefix} ${color.value ?? ""}`.trim());
        const previewColor =
          color.preview ?? color.value ?? "var(--tasklist-theme-bg)";

        return (
          <button
            key={color.value ?? "none"}
            type="button"
            aria-pressed={isSelected}
            aria-label={ariaLabel}
            title={color.label}
            onClick={() => onSelect(color.value)}
            className="ll-color-swatch"
          >
            <span
              aria-hidden="true"
              className="ll-color-swatch-dot"
              data-empty={color.value === null ? "true" : undefined}
              style={{ backgroundColor: previewColor }}
            >
              {color.shortLabel ?? ""}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function TaskListFields({
  name,
  onNameChange,
  background,
  onBackgroundChange,
}: {
  name: string;
  onNameChange: (name: string) => void;
  background: string | null;
  onBackgroundChange: (color: string | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <label className="ll-flex ll-flex-col ll-gap-2">
        <span className="ll-field-label">{t("app.taskListName")}</span>
        <input
          type="text"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          placeholder={t("app.taskListNamePlaceholder")}
          className="ll-field"
        />
      </label>
      <div className="ll-flex ll-flex-col ll-gap-1">
        <span className="ll-field-label">{t("taskList.selectColor")}</span>
        <ColorPicker
          colors={COLORS}
          selectedColor={background}
          onSelect={onBackgroundChange}
          ariaLabelPrefix={t("taskList.selectColor")}
        />
      </div>
    </>
  );
}

const openDialogClosers: { current: () => void }[] = [];
let isDialogHistoryTraversing = false;
let isDialogHistorySyncScheduled = false;

const getDialogHistoryDepth = (state: unknown): number => {
  const depth = isRecord(state) ? state.lightlistSheetDepth : undefined;
  return typeof depth === "number" && Number.isInteger(depth) && depth > 0
    ? depth
    : 0;
};

const syncDialogHistory = () => {
  isDialogHistorySyncScheduled = false;
  if (isDialogHistoryTraversing) return;
  const currentDepth = getDialogHistoryDepth(window.history.state);
  if (currentDepth > openDialogClosers.length) {
    isDialogHistoryTraversing = true;
    window.history.go(openDialogClosers.length - currentDepth);
    return;
  }
  for (
    let depth = currentDepth + 1;
    depth <= openDialogClosers.length;
    depth += 1
  ) {
    window.history.pushState(
      {
        ...(isRecord(window.history.state) ? window.history.state : {}),
        lightlistSheetDepth: depth,
      },
      "",
      window.location.href,
    );
  }
};

const scheduleDialogHistorySync = () => {
  if (isDialogHistorySyncScheduled) return;
  isDialogHistorySyncScheduled = true;
  queueMicrotask(syncDialogHistory);
};

window.addEventListener("popstate", () => {
  isDialogHistoryTraversing = false;
  openDialogClosers
    .slice(getDialogHistoryDepth(window.history.state))
    .reverse()
    .forEach((closer) => closer.current());
});

function useRetainedWhileClosing<T>(value: T | null): T | null {
  const [retained, setRetained] = useState(value);
  if (value !== null && value !== retained) {
    setRetained(value);
  }
  return value ?? retained;
}

function Dialog({
  open = false,
  onOpenChange,
  ...props
}: ComponentProps<typeof DialogPrimitive.Root>) {
  const closerRef = useRef(() => onOpenChange?.(false));
  useLayoutEffect(() => {
    closerRef.current = () => onOpenChange?.(false);
  });
  useEffect(() => {
    if (!open) return;
    const closer = closerRef;
    openDialogClosers.push(closer);
    scheduleDialogHistorySync();
    return () => {
      openDialogClosers.splice(openDialogClosers.indexOf(closer), 1);
      scheduleDialogHistorySync();
    };
  }, [open]);
  return (
    <DialogPrimitive.Root {...props} open={open} onOpenChange={onOpenChange} />
  );
}
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;

function DialogOverlay({
  className,
  ref,
  ...rest
}: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      {...rest}
      ref={ref}
      className={clsx(
        "ll-anim-overlay ll-fixed ll-inset-0 ll-z-1200 ll-bg-black-40 ll-backdrop-blur-sm",
        className,
      )}
    />
  );
}

type DialogPanelProps = ComponentProps<typeof DialogPrimitive.Content> & {
  title: ReactNode;
  description?: ReactNode;
};

function DialogContent({
  children,
  title,
  description,
  className,
  ref,
  ...props
}: DialogPanelProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Close asChild>
        <DialogOverlay />
      </DialogPrimitive.Close>
      <DialogPrimitive.Content
        {...props}
        ref={ref}
        className={clsx(
          "ll-anim-dialog ll-dialog-panel ll-fixed ll-left-half ll-top-half ll-z-1300 ll-translate-x-neg-half ll-translate-y-neg-half ll-bg-dialog ll-outline-none ll-p-6 ll-text-dialog-fg ll-shadow-2xl",
          className,
        )}
      >
        <div className="ll-flex ll-flex-col ll-gap-2">
          <DialogPrimitive.Title className="ll-m-0 ll-text-lg ll-font-semibold">
            {title}
          </DialogPrimitive.Title>
          {description !== undefined ? (
            <DialogPrimitive.Description className="ll-m-0 ll-text-sm ll-text-dialog-muted">
              {description}
            </DialogPrimitive.Description>
          ) : null}
        </div>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function ActionSheetContent({
  children,
  title,
  description,
  className,
  ref,
  ...props
}: DialogPanelProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Close asChild>
        <DialogOverlay />
      </DialogPrimitive.Close>
      <DialogPrimitive.Content
        {...props}
        ref={ref}
        className={clsx(
          "ll-anim-sheet ll-sheet-panel ll-fixed ll-inset-x-0 ll-bottom-0 ll-z-1300 ll-flex ll-max-h-sheet ll-w-full ll-translate-x-0 ll-translate-y-0 ll-flex-col ll-overflow-hidden ll-rounded-t-28px ll-bg-white-b ll-outline-none ll-px-4 ll-safe-pb-6 ll-pt-3 ll-text-gray-900 ll-shadow-2xl ll-sm-left-half ll-sm-top-half ll-sm-translate-x-neg-half ll-sm-translate-y-neg-half ll-dark-bg-gray-900b ll-dark-text-gray-50",
          className,
        )}
      >
        <DialogPrimitive.Title className="ll-sr-only">
          {title}
        </DialogPrimitive.Title>
        {description !== undefined ? (
          <DialogPrimitive.Description className="ll-sr-only">
            {description}
          </DialogPrimitive.Description>
        ) : null}
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function DialogFooter({
  children,
  start,
}: {
  children: ReactNode;
  start?: ReactNode;
}) {
  return (
    <div className="ll-mt-6 ll-flex ll-flex-wrap ll-items-center ll-justify-end ll-gap-2">
      {start ? <div className="ll-dialog-footer-start">{start}</div> : null}
      {children}
    </div>
  );
}

const BUTTON_PRIMARY_CLASS = "ll-pressable ll-btn ll-btn-primary";
const BUTTON_SECONDARY_CLASS = "ll-pressable ll-btn ll-btn-secondary";
const BUTTON_GHOST_CLASS = "ll-pressable ll-btn ll-btn-ghost";
const BUTTON_TONAL_CLASS = "ll-pressable ll-btn ll-btn-tonal";
const BUTTON_DANGER_CLASS = "ll-pressable ll-btn ll-btn-danger";
const BUTTON_DESTRUCTIVE_CLASS = "ll-pressable ll-btn ll-btn-destructive";
const ICON_BUTTON_CLASS = "ll-pressable ll-icon-btn";

type SettingsViewProps = {
  onBack?: () => void;
  showBackButton?: boolean;
  onOpenLicenses?: () => void;
};

type SelectRowProps = {
  disabled: boolean;
  id: string;
  label: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  value: string;
};

type SettingsSectionProps = {
  children: ReactNode;
};

function BackButton({ onBack }: { onBack?: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onBack}
      title={t("common.back")}
      aria-label={t("common.back")}
      className={clsx(ICON_BUTTON_CLASS, "ll-page-header-back")}
    >
      <AppIcon name="arrow-back" aria-hidden="true" focusable="false" />
    </button>
  );
}

type LicenseEntry = {
  id?: string;
  license: string;
  licenseText?: string;
  name: string;
  repository?: string;
  source?: string;
  text?: string;
  version?: string;
};

type LicensePayload = {
  bundledLicenses: LicenseEntry[];
  openSourceLicenses: LicenseEntry[];
};

type ConfirmDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  additionalInfo?: string;
  confirmText: string;
  cancelText: string;
  isDestructive?: boolean;
  disabled?: boolean;
};

function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  additionalInfo,
  confirmText,
  cancelText,
  isDestructive = false,
  disabled = false,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open: boolean) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent title={title} description={message}>
        {additionalInfo ? (
          <p className="ll-mt-2 ll-text-sm ll-text-gray-600 ll-dark-text-gray-300">
            {additionalInfo}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <button
              type="button"
              onClick={onClose}
              disabled={disabled}
              className={BUTTON_SECONDARY_CLASS}
            >
              {cancelText}
            </button>
          </DialogClose>
          <button
            type="button"
            onClick={onConfirm}
            disabled={disabled}
            className={
              isDestructive ? BUTTON_DESTRUCTIVE_CLASS : BUTTON_PRIMARY_CLASS
            }
          >
            {confirmText}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ApiTokensDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const isOnline = useIsOnline();
  const [apiTokens, setApiTokens] = useState<ApiTokenStore[] | null>(null);
  const [name, setName] = useState("");
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<
    "create" | "delete" | null
  >(null);
  const [deleteTarget, setDeleteTarget] = useState<ApiTokenStore | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [i18n.language],
  );
  const clientExamples = createdToken
    ? buildMcpClientExamples(MCP_ENDPOINT_URL, createdToken)
    : [];

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetchApiTokens().then(
      (tokens) => {
        if (!cancelled) setApiTokens(tokens);
      },
      (err: unknown) => {
        if (cancelled) return;
        setApiTokens([]);
        setError(resolveErrorMessage(err, t, "auth.error.general"));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [open, t]);

  useEffect(() => {
    if (!copiedField) return;
    const timeout = window.setTimeout(() => setCopiedField(null), 2000);
    return () => window.clearTimeout(timeout);
  }, [copiedField]);

  const displayName = (apiToken: ApiTokenStore) =>
    apiToken.name || dateFormatter.format(apiToken.createdAt);

  const copy = async (field: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
    } catch {
      setError(t("common.error"));
    }
  };

  const handleCreate = async () => {
    if (pendingAction || !isOnline) return;
    setPendingAction("create");
    setError(null);
    try {
      const { token, apiToken } = await createApiToken(name);
      setCreatedToken(token);
      setCopiedField(null);
      setName("");
      setApiTokens((current) => [apiToken, ...(current ?? [])]);
    } catch (err) {
      setError(resolveErrorMessage(err, t, "auth.error.general"));
    } finally {
      setPendingAction(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || pendingAction || !isOnline) return;
    const target = deleteTarget;
    setPendingAction("delete");
    setError(null);
    try {
      await deleteApiToken(target.id);
      setApiTokens(
        (current) => current?.filter((item) => item.id !== target.id) ?? null,
      );
      setDeleteTarget(null);
    } catch (err) {
      setError(resolveErrorMessage(err, t, "auth.error.general"));
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("settings.apiTokens.title")}
        description={t("settings.apiTokens.description")}
      >
        <div className="ll-mt-4 ll-flex ll-flex-col ll-gap-4">
          {error ? <Alert variant="error">{error}</Alert> : null}
          {createdToken ? (
            <div className="ll-flex ll-flex-col ll-gap-3">
              <p role="status" className="ll-m-0 ll-text-sm ll-muted-text">
                {t("settings.apiTokens.createdNotice")}
              </p>
              <label className="ll-flex ll-flex-col ll-gap-2">
                <span className="ll-field-label">
                  {t("settings.apiTokens.tokenLabel")}
                </span>
                <div className="ll-flex ll-gap-2">
                  <input
                    type="text"
                    value={createdToken}
                    readOnly
                    className="ll-field ll-font-mono ll-min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => void copy("token", createdToken)}
                    className={BUTTON_SECONDARY_CLASS}
                  >
                    {copiedField === "token"
                      ? t("common.copied")
                      : t("common.copy")}
                  </button>
                </div>
              </label>
              <div className="ll-flex ll-flex-col ll-gap-2">
                <span className="ll-field-label">
                  {t("settings.apiTokens.setupLabel")}
                </span>
                <div className="ll-flex ll-flex-col">
                  {clientExamples.map((example) => (
                    <details
                      key={example.id}
                      className="ll-disclosure ll-border-t ll-border-gray-300 ll-dark-border-gray-700"
                    >
                      <summary className="ll-flex ll-cursor-pointer ll-list-none ll-items-center ll-justify-between ll-gap-3 ll-py-3">
                        <span className="ll-min-w-0">
                          <span className="ll-block ll-text-sm ll-font-semibold">
                            {example.name}
                          </span>
                          {example.location ? (
                            <span className="ll-block ll-break-all ll-font-mono ll-text-xs ll-muted-text">
                              {example.location}
                            </span>
                          ) : null}
                        </span>
                        <AppIcon
                          name="chevron-right"
                          size={20}
                          className="ll-disclosure-chevron ll-muted-icon"
                          aria-hidden="true"
                          focusable="false"
                        />
                      </summary>
                      <div className="ll-flex ll-gap-2 ll-pb-3">
                        <textarea
                          value={example.snippet}
                          readOnly
                          rows={Math.max(3, example.snippet.split("\n").length)}
                          aria-label={example.name}
                          className="ll-field ll-font-mono ll-min-w-0 ll-text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void copy(example.id, example.snippet)}
                          className={BUTTON_SECONDARY_CLASS}
                        >
                          {copiedField === example.id
                            ? t("common.copied")
                            : t("common.copy")}
                        </button>
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
          <label className="ll-flex ll-flex-col ll-gap-2">
            <span className="ll-field-label">
              {t("settings.apiTokens.endpointLabel")}
            </span>
            <input
              type="text"
              value={MCP_ENDPOINT_URL}
              readOnly
              className="ll-field ll-font-mono ll-min-w-0"
            />
          </label>
          <div className="ll-flex ll-flex-col ll-gap-2">
            <label htmlFor="api-token-name" className="ll-field-label">
              {t("settings.apiTokens.nameLabel")}
            </label>
            <div className="ll-flex ll-gap-2">
              <input
                id="api-token-name"
                type="text"
                value={name}
                maxLength={API_TOKEN_NAME_MAX_LENGTH}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("settings.apiTokens.namePlaceholder")}
                disabled={pendingAction !== null}
                className="ll-field ll-min-w-0"
              />
              <button
                type="button"
                onClick={() => void handleCreate()}
                disabled={pendingAction !== null || !isOnline}
                className={BUTTON_PRIMARY_CLASS}
              >
                {pendingAction === "create"
                  ? t("settings.apiTokens.creating")
                  : t("settings.apiTokens.create")}
              </button>
            </div>
            {isOnline ? null : <ConnectionRequiredNote className="" />}
          </div>
          <div className="ll-flex ll-flex-col">
            <h3 className="ll-settings-heading">
              {t("settings.apiTokens.listTitle")}
            </h3>
            {apiTokens === null ? (
              <p className="ll-m-0 ll-text-sm ll-muted-text">
                {t("common.loading")}
              </p>
            ) : apiTokens.length === 0 ? (
              <p className="ll-m-0 ll-text-sm ll-muted-text">
                {t("settings.apiTokens.empty")}
              </p>
            ) : (
              <ul className="ll-m-0 ll-flex ll-list-none ll-flex-col ll-p-0">
                {apiTokens.map((apiToken) => (
                  <li key={apiToken.id} className="ll-settings-row">
                    <span className="ll-flex ll-min-w-0 ll-flex-1 ll-flex-col">
                      <span className="ll-break-all">
                        {displayName(apiToken)}
                      </span>
                      <span className="ll-text-xs ll-muted-text">
                        {t("settings.apiTokens.createdAt", {
                          date: dateFormatter.format(apiToken.createdAt),
                        })}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(apiToken)}
                      disabled={pendingAction !== null || !isOnline}
                      className={BUTTON_DANGER_CLASS}
                    >
                      {t("settings.apiTokens.delete")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <button type="button" className={BUTTON_SECONDARY_CLASS}>
              {t("common.close")}
            </button>
          </DialogClose>
        </DialogFooter>
        <ConfirmDialog
          isOpen={deleteTarget !== null}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void handleDelete()}
          title={t("settings.apiTokens.deleteTitle")}
          message={t("settings.apiTokens.deleteMessage", {
            name: deleteTarget ? displayName(deleteTarget) : "",
          })}
          confirmText={
            pendingAction === "delete"
              ? t("common.deleting")
              : t("settings.apiTokens.delete")
          }
          cancelText={t("common.cancel")}
          isDestructive
          disabled={pendingAction !== null || !isOnline}
        />
      </DialogContent>
    </Dialog>
  );
}

function SettingsSection({ children }: SettingsSectionProps) {
  return (
    <section className="ll-rounded-xl ll-bg-white-b ll-px-4 ll-py-3 ll-dark-bg-gray-900b">
      {children}
    </section>
  );
}

function SelectRow({
  disabled,
  id,
  label,
  onChange,
  options,
  value,
}: SelectRowProps) {
  return (
    <label
      htmlFor={id}
      className={`ll-settings-row ll-transition ll-focus-within-outline-1 ll-focus-within-outline-2 ll-focus-within-outline-offset-2 ll-focus-within-outline-gray-300 ll-dark-focus-within-outline-gray-700 ${
        disabled ? "ll-opacity-50" : ""
      }`}
    >
      <span className="ll-min-w-0 ll-flex-1">{label}</span>
      <span className="ll-settings-select-wrap">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="ll-settings-select ll-text-sm ll-text-gray-900 ll-dark-text-gray-50"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}

function SettingsView({
  onBack,
  showBackButton = false,
  onOpenLicenses,
}: SettingsViewProps) {
  const { t } = useTranslation();
  const { authStatus, user } = useSessionState();
  const { settings, settingsStatus, setOptimisticAutoSort } =
    useSettingsState();
  const isOnline = useIsOnline();
  const [checkingPendingWrites, setCheckingPendingWrites] = useState(false);
  const [hasUnsyncedChanges, setHasUnsyncedChanges] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    "signOut" | "deleteAccount" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showEmailChangeForm, setShowEmailChangeForm] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailChangeError, setEmailChangeError] = useState<string | null>(null);
  const [emailChangeSuccess, setEmailChangeSuccess] = useState(false);
  const [isChangingEmail, setIsChangingEmail] = useState(false);
  const [isUpdatingNotifications, setIsUpdatingNotifications] = useState(false);
  const [showApiTokens, setShowApiTokens] = useState(false);
  const [apiTokensDialogKey, setApiTokensDialogKey] = useState(0);

  const updateSetting = (
    next: {
      theme?: Theme;
      language?: Language;
      taskInsertPosition?: TaskInsertPosition;
      autoSort?: boolean;
      notifySharedListUpdates?: boolean;
      hapticsEnabled?: boolean;
      startupView?: StartupView;
    },
    onFailure?: () => void,
  ): boolean => {
    setError(null);
    try {
      const committed = updateSettings(next);
      if (onFailure) void committed.catch(onFailure);
      return true;
    } catch (err) {
      setError(resolveErrorMessage(err, t, "auth.error.general"));
      return false;
    }
  };

  const handleThemeChange = (theme: Theme) => {
    if (updateSetting({ theme })) {
      logAppEvent("settings_theme_change", { theme });
    }
  };

  const handleLanguageChange = (language: Language) => {
    if (updateSetting({ language })) {
      logAppEvent("settings_language_change", { language });
    }
  };

  const handleTaskInsertPositionChange = (
    taskInsertPosition: TaskInsertPosition,
  ) => {
    if (updateSetting({ taskInsertPosition })) {
      logAppEvent("settings_task_insert_position_change", {
        position: taskInsertPosition,
      });
    }
  };

  const handleAutoSortChange = (autoSort: boolean) => {
    const previousAutoSort = settings?.autoSort ?? true;
    setOptimisticAutoSort(autoSort);
    if (
      updateSetting({ autoSort }, () => setOptimisticAutoSort(previousAutoSort))
    ) {
      logAppEvent("settings_auto_sort_change", { enabled: autoSort });
    } else {
      setOptimisticAutoSort(previousAutoSort);
    }
  };

  const handleHapticsChange = (enabled: boolean) => {
    if (updateSetting({ hapticsEnabled: enabled })) {
      logAppEvent("settings_haptics_change", { enabled });
    }
  };

  const handleNotificationsChange = async (
    key: NotificationSettingKey,
    enabled: boolean,
  ) => {
    const uid = user?.uid;
    if (!uid || isUpdatingNotifications) return;
    setIsUpdatingNotifications(true);
    setError(null);
    try {
      await setNotificationSetting(uid, key, enabled, settings);
      logAppEvent(
        key === "notifyReminders"
          ? "settings_reminder_notifications_change"
          : "settings_shared_notifications_change",
        { enabled },
      );
    } catch (err) {
      setError(resolveNotificationError(err, t));
    } finally {
      setIsUpdatingNotifications(false);
    }
  };

  const handleStartupViewChange = (startupView: StartupView) => {
    if (updateSetting({ startupView })) {
      logAppEvent("settings_startup_view_change", { view: startupView });
    }
  };

  const handleSignOutRequest = async () => {
    if (pendingAction || checkingPendingWrites) return;
    setCheckingPendingWrites(true);
    setHasUnsyncedChanges(await hasPendingWrites());
    setCheckingPendingWrites(false);
    setShowSignOutConfirm(true);
  };

  const handleSignOut = async () => {
    if (pendingAction) {
      return;
    }

    setPendingAction("signOut");
    setError(null);

    try {
      await signOut(settings?.notificationToken !== undefined);
      logAppEvent("sign_out");
      window.location.assign("/");
    } catch (err) {
      setError(resolveErrorMessage(err, t, "auth.error.general"));
      setPendingAction(null);
    }
  };

  const handleDeleteAccount = async () => {
    if (pendingAction) {
      return;
    }

    setPendingAction("deleteAccount");
    setError(null);

    try {
      setDeleteError(null);
      await deleteAccount(deletePassword);
      setDeletePassword("");
      setShowDeleteConfirm(false);
      logAppEvent("delete_account");
      window.location.assign("/");
    } catch (err) {
      setDeleteError(resolveErrorMessage(err, t, "auth.error.general"));
      setPendingAction(null);
    }
  };

  const handleEmailChangeSubmit = async () => {
    if (isChangingEmail) return;
    const errors = validateEmailChangeForm({ newEmail }, t);
    if (errors.email) {
      setEmailChangeError(errors.email);
      return;
    }
    setEmailChangeError(null);
    setIsChangingEmail(true);
    try {
      await sendEmailChangeVerification(newEmail.trim());
      setEmailChangeSuccess(true);
      setNewEmail("");
      logAppEvent("email_change_requested");
    } catch (err) {
      setEmailChangeError(resolveErrorMessage(err, t, "auth.error.general"));
    } finally {
      setIsChangingEmail(false);
    }
  };

  const handleEmailChangeClose = () => {
    setShowEmailChangeForm(false);
    setNewEmail("");
    setEmailChangeError(null);
    setEmailChangeSuccess(false);
  };

  if (authStatus === "unauthenticated") {
    return <Spinner fullPage />;
  }

  const isLoading =
    authStatus === "loading" ||
    settingsStatus === "loading" ||
    (!user && settingsStatus !== "error") ||
    (!settings && settingsStatus !== "error");
  const actionsDisabled =
    isLoading || pendingAction !== null || isChangingEmail;
  const settingsDisabled = isLoading || actionsDisabled;
  const signOutLabel =
    pendingAction === "signOut"
      ? t("settings.signingOut")
      : t("settings.danger.signOut");
  const deleteAccountLabel =
    pendingAction === "deleteAccount"
      ? t("settings.deletingAccount")
      : t("settings.danger.deleteAccount");
  const languageOptions = SUPPORTED_LANGUAGES.map((language) => ({
    value: language,
    label: LANGUAGE_DISPLAY_NAMES[language],
  }));
  const themeOptions = [
    { value: "system", label: t("settings.theme.system") },
    { value: "light", label: t("settings.theme.light") },
    { value: "dark", label: t("settings.theme.dark") },
  ] as const;
  const taskInsertPositionOptions = [
    { value: "top", label: t("settings.taskInsertPosition.top") },
    { value: "bottom", label: t("settings.taskInsertPosition.bottom") },
  ] as const;
  const startupViewOptions = [
    { value: "taskList", label: t("settings.startupView.taskList") },
    { value: "calendar", label: t("settings.startupView.calendar") },
    { value: "taskLists", label: t("settings.startupView.taskLists") },
  ] as const;

  const skeletonSelect = (
    <div className="ll-h-5 ll-w-32 ll-animate-pulse ll-rounded ll-bg-gray-300 ll-dark-bg-gray-700" />
  );

  return (
    <div className="ll-min-h-full ll-w-full ll-bg-gray-50 ll-text-gray-900 ll-dark-bg-gray-950 ll-dark-text-gray-50">
      {showBackButton ? (
        <AppHeader
          backLabel={t("common.back")}
          onBack={() => onBack?.()}
          title={t("settings.title")}
        />
      ) : null}
      <div
        className={clsx(
          "ll-page-container ll-flex ll-flex-col ll-gap-4",
          showBackButton && "ll-page-container-compact",
        )}
      >
        {showBackButton ? null : (
          <header className="ll-page-header">
            <h1 className="ll-page-title">{t("settings.title")}</h1>
          </header>
        )}

        {error && <Alert variant="error">{error}</Alert>}

        {settingsStatus === "error" ? (
          <Alert variant="error">{t("auth.error.general")}</Alert>
        ) : (
          <>
            <SettingsSection>
              <div className="ll-flex ll-flex-col">
                <h2 className="ll-settings-heading">
                  {t("settings.userInfo.title")}
                </h2>
                <div className="ll-flex ll-flex-col">
                  <div className="ll-settings-row">
                    {user ? (
                      <p className="ll-m-0 ll-min-w-0 ll-break-all">
                        {user.email}
                      </p>
                    ) : (
                      <div className="ll-h-5 ll-w-48 ll-animate-pulse ll-rounded ll-bg-gray-300 ll-dark-bg-gray-700" />
                    )}
                  </div>
                  <div className="ll-border-t ll-border-gray-300 ll-dark-border-gray-700" />
                  {!showEmailChangeForm && (
                    <button
                      type="button"
                      onClick={() => setShowEmailChangeForm(true)}
                      disabled={actionsDisabled || !isOnline}
                      className="ll-settings-row"
                    >
                      {t("settings.emailChange.title")}
                      <AppIcon
                        name="chevron-right"
                        size={20}
                        className="ll-muted-icon"
                        aria-hidden="true"
                        focusable="false"
                      />
                    </button>
                  )}
                  {!isOnline && <ConnectionRequiredNote />}
                  {showEmailChangeForm && (
                    <div className="ll-flex ll-flex-col ll-gap-3 ll-pb-3 ll-pt-1">
                      {emailChangeSuccess ? (
                        <Alert variant="success">
                          {t("settings.emailChange.successMessage")}
                        </Alert>
                      ) : (
                        <>
                          {emailChangeError && (
                            <Alert variant="error">{emailChangeError}</Alert>
                          )}
                          <div>
                            <label
                              htmlFor="new-email"
                              className="ll-field-label ll-mb-1 ll-block"
                            >
                              {t("settings.emailChange.newEmailLabel")}
                            </label>
                            <input
                              id="new-email"
                              type="email"
                              value={newEmail}
                              onChange={(e) => setNewEmail(e.target.value)}
                              disabled={isChangingEmail}
                              placeholder={t(
                                "settings.emailChange.newEmailPlaceholder",
                              )}
                              className="ll-field"
                            />
                          </div>
                          <div className="ll-flex ll-justify-end ll-gap-2">
                            <button
                              type="button"
                              onClick={handleEmailChangeClose}
                              disabled={isChangingEmail}
                              className={BUTTON_SECONDARY_CLASS}
                            >
                              {t("common.cancel")}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleEmailChangeSubmit()}
                              disabled={
                                isChangingEmail || !newEmail.trim() || !isOnline
                              }
                              className={BUTTON_PRIMARY_CLASS}
                            >
                              {isChangingEmail
                                ? t("settings.emailChange.submitting")
                                : t("settings.emailChange.submitButton")}
                            </button>
                          </div>
                        </>
                      )}
                      {emailChangeSuccess && (
                        <button
                          type="button"
                          onClick={handleEmailChangeClose}
                          className="ll-text-xs ll-text-gray-600 ll-underline ll-hover-text-gray-900 ll-dark-text-gray-300 ll-dark-hover-text-gray-50"
                        >
                          {t("common.close")}
                        </button>
                      )}
                    </div>
                  )}
                  <div className="ll-border-t ll-border-gray-300 ll-dark-border-gray-700" />
                  <button
                    type="button"
                    onClick={() => {
                      setApiTokensDialogKey((key) => key + 1);
                      setShowApiTokens(true);
                    }}
                    disabled={actionsDisabled}
                    className="ll-settings-row"
                  >
                    {t("settings.apiTokens.title")}
                    <AppIcon
                      name="chevron-right"
                      size={20}
                      className="ll-muted-icon"
                      aria-hidden="true"
                      focusable="false"
                    />
                  </button>
                  <ApiTokensDialog
                    key={apiTokensDialogKey}
                    open={showApiTokens}
                    onOpenChange={setShowApiTokens}
                  />
                </div>
              </div>
            </SettingsSection>

            <SettingsSection>
              <fieldset className="ll-flex ll-flex-col ll-gap-0">
                <legend className="ll-settings-heading">
                  {t("settings.preferences.title")}
                </legend>
                <div className="ll-divide-y ll-divide-gray-300 ll-dark-divide-gray-700">
                  {settings ? (
                    <>
                      <SelectRow
                        id="settings-language"
                        label={t("settings.language.title")}
                        value={settings.language}
                        disabled={settingsDisabled}
                        options={[...languageOptions]}
                        onChange={(next) =>
                          void handleLanguageChange(next as Language)
                        }
                      />
                      <SelectRow
                        id="settings-theme"
                        label={t("settings.theme.title")}
                        value={settings.theme}
                        disabled={settingsDisabled}
                        options={[...themeOptions]}
                        onChange={(next) =>
                          void handleThemeChange(next as Theme)
                        }
                      />
                      <SelectRow
                        id="settings-startup-view"
                        label={t("settings.startupView.title")}
                        value={settings.startupView}
                        disabled={settingsDisabled}
                        options={[...startupViewOptions]}
                        onChange={(next) =>
                          void handleStartupViewChange(next as StartupView)
                        }
                      />
                      <SelectRow
                        id="settings-task-insert-position"
                        label={t("settings.taskInsertPosition.title")}
                        value={settings.taskInsertPosition}
                        disabled={settingsDisabled}
                        options={[...taskInsertPositionOptions]}
                        onChange={(next) =>
                          void handleTaskInsertPositionChange(
                            next as TaskInsertPosition,
                          )
                        }
                      />
                    </>
                  ) : (
                    [
                      ["language", t("settings.language.title")],
                      ["theme", t("settings.theme.title")],
                      ["startupView", t("settings.startupView.title")],
                      [
                        "taskInsertPosition",
                        t("settings.taskInsertPosition.title"),
                      ],
                    ].map(([key, label]) => (
                      <div key={key} className="ll-settings-row">
                        <span>{label}</span>
                        {skeletonSelect}
                      </div>
                    ))
                  )}
                </div>
                <label
                  className={`ll-flex ll-cursor-pointer ll-items-center ll-justify-between ll-gap-4 ll-border-t ll-border-gray-300 ll-py-3 ll-transition ll-focus-within-outline-1 ll-focus-within-outline-2 ll-focus-within-outline-offset-2 ll-focus-within-outline-gray-300 ll-dark-border-gray-700 ll-dark-focus-within-outline-gray-700 ${
                    settingsDisabled ? "ll-opacity-50" : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    name="autoSort"
                    role="switch"
                    aria-checked={settings?.autoSort ?? true}
                    checked={settings?.autoSort ?? true}
                    onChange={(event) =>
                      void handleAutoSortChange(event.target.checked)
                    }
                    disabled={settingsDisabled}
                    className="ll-peer ll-sr-only"
                  />
                  <span className="ll-flex ll-flex-col ll-gap-0x5">
                    <span className="ll-text-sm ll-font-medium ll-text-gray-900 ll-dark-text-gray-50">
                      {t("settings.autoSort.title")}
                    </span>
                    <span className="ll-text-xs ll-text-gray-600 ll-dark-text-gray-300">
                      {t("settings.autoSort.enable")}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`ll-settings-toggle ll-relative ll-inline-flex ll-h-7 ll-w-12 ll-items-center ll-rounded-full ll-border ${
                      settings?.autoSort
                        ? "ll-border-gray-900 ll-bg-gray-900 ll-dark-border-gray-50 ll-dark-bg-gray-50"
                        : "ll-border-gray-300 ll-bg-gray-300 ll-dark-border-gray-700 ll-dark-bg-gray-900"
                    }`}
                  >
                    <span
                      data-checked={settings?.autoSort ? "true" : "false"}
                      className="ll-settings-toggle-thumb ll-inline-block ll-h-5 ll-w-5 ll-rounded-full ll-bg-white-b ll-shadow-sm ll-dark-bg-gray-950"
                    />
                  </span>
                </label>
                {supportsHaptics() ? (
                  <label
                    className={`ll-flex ll-cursor-pointer ll-items-center ll-justify-between ll-gap-4 ll-border-t ll-border-gray-300 ll-py-3 ll-transition ll-focus-within-outline-1 ll-focus-within-outline-2 ll-focus-within-outline-offset-2 ll-focus-within-outline-gray-300 ll-dark-border-gray-700 ll-dark-focus-within-outline-gray-700 ${
                      settingsDisabled ? "ll-opacity-50" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      name="hapticsEnabled"
                      role="switch"
                      aria-checked={settings?.hapticsEnabled ?? false}
                      checked={settings?.hapticsEnabled ?? false}
                      onChange={(event) =>
                        handleHapticsChange(event.target.checked)
                      }
                      disabled={settingsDisabled}
                      className="ll-peer ll-sr-only"
                    />
                    <span className="ll-flex ll-flex-col ll-gap-0x5">
                      <span className="ll-text-sm ll-font-medium ll-text-gray-900 ll-dark-text-gray-50">
                        {t("settings.haptics.title")}
                      </span>
                      <span className="ll-text-xs ll-text-gray-600 ll-dark-text-gray-300">
                        {t("settings.haptics.enable")}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={`ll-settings-toggle ll-relative ll-inline-flex ll-h-7 ll-w-12 ll-items-center ll-rounded-full ll-border ${
                        settings?.hapticsEnabled
                          ? "ll-border-gray-900 ll-bg-gray-900 ll-dark-border-gray-50 ll-dark-bg-gray-50"
                          : "ll-border-gray-300 ll-bg-gray-300 ll-dark-border-gray-700 ll-dark-bg-gray-900"
                      }`}
                    >
                      <span
                        data-checked={
                          settings?.hapticsEnabled ? "true" : "false"
                        }
                        className="ll-settings-toggle-thumb ll-inline-block ll-h-5 ll-w-5 ll-rounded-full ll-bg-white-b ll-shadow-sm ll-dark-bg-gray-950"
                      />
                    </span>
                  </label>
                ) : null}
                <label
                  className={`ll-flex ll-cursor-pointer ll-items-center ll-justify-between ll-gap-4 ll-border-t ll-border-gray-300 ll-py-3 ll-transition ll-dark-border-gray-700 ${
                    settingsDisabled || !isOnline || isUpdatingNotifications
                      ? "ll-opacity-50"
                      : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    name="notifySharedListUpdates"
                    role="switch"
                    aria-checked={settings?.notifySharedListUpdates ?? false}
                    checked={settings?.notifySharedListUpdates ?? false}
                    onChange={(event) =>
                      void handleNotificationsChange(
                        "notifySharedListUpdates",
                        event.target.checked,
                      )
                    }
                    disabled={
                      settingsDisabled || !isOnline || isUpdatingNotifications
                    }
                    className="ll-peer ll-sr-only"
                  />
                  <span className="ll-flex ll-flex-col ll-gap-0x5">
                    <span className="ll-text-sm ll-font-medium ll-text-gray-900 ll-dark-text-gray-50">
                      {t("settings.notifications.title")}
                    </span>
                    <span className="ll-text-xs ll-text-gray-600 ll-dark-text-gray-300">
                      {t("settings.notifications.enable")}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`ll-settings-toggle ll-relative ll-inline-flex ll-h-7 ll-w-12 ll-items-center ll-rounded-full ll-border ${
                      settings?.notifySharedListUpdates
                        ? "ll-border-gray-900 ll-bg-gray-900 ll-dark-border-gray-50 ll-dark-bg-gray-50"
                        : "ll-border-gray-300 ll-bg-gray-300 ll-dark-border-gray-700 ll-dark-bg-gray-900"
                    }`}
                  >
                    <span
                      data-checked={
                        settings?.notifySharedListUpdates ? "true" : "false"
                      }
                      className="ll-settings-toggle-thumb ll-inline-block ll-h-5 ll-w-5 ll-rounded-full ll-bg-white-b ll-shadow-sm ll-dark-bg-gray-950"
                    />
                  </span>
                </label>
                <label
                  className={`ll-flex ll-cursor-pointer ll-items-center ll-justify-between ll-gap-4 ll-border-t ll-border-gray-300 ll-py-3 ll-transition ll-dark-border-gray-700 ${
                    settingsDisabled || !isOnline || isUpdatingNotifications
                      ? "ll-opacity-50"
                      : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    name="notifyReminders"
                    role="switch"
                    aria-checked={settings?.notifyReminders ?? false}
                    checked={settings?.notifyReminders ?? false}
                    onChange={(event) =>
                      void handleNotificationsChange(
                        "notifyReminders",
                        event.target.checked,
                      )
                    }
                    disabled={
                      settingsDisabled || !isOnline || isUpdatingNotifications
                    }
                    className="ll-peer ll-sr-only"
                  />
                  <span className="ll-flex ll-flex-col ll-gap-0x5">
                    <span className="ll-text-sm ll-font-medium ll-text-gray-900 ll-dark-text-gray-50">
                      {t("settings.reminderNotifications.title")}
                    </span>
                    <span className="ll-text-xs ll-text-gray-600 ll-dark-text-gray-300">
                      {t("settings.reminderNotifications.enable")}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`ll-settings-toggle ll-relative ll-inline-flex ll-h-7 ll-w-12 ll-items-center ll-rounded-full ll-border ${
                      settings?.notifyReminders
                        ? "ll-border-gray-900 ll-bg-gray-900 ll-dark-border-gray-50 ll-dark-bg-gray-50"
                        : "ll-border-gray-300 ll-bg-gray-300 ll-dark-border-gray-700 ll-dark-bg-gray-900"
                    }`}
                  >
                    <span
                      data-checked={
                        settings?.notifyReminders ? "true" : "false"
                      }
                      className="ll-settings-toggle-thumb ll-inline-block ll-h-5 ll-w-5 ll-rounded-full ll-bg-white-b ll-shadow-sm ll-dark-bg-gray-950"
                    />
                  </span>
                </label>
                {!isOnline && <ConnectionRequiredNote />}
              </fieldset>
            </SettingsSection>

            <SettingsSection>
              <div className="ll-flex ll-flex-col">
                <h2 className="ll-settings-heading">
                  {t("settings.legal.title")}
                </h2>
                {(["openSource", "bundledAssets"] as const).map(
                  (key, index) => (
                    <Fragment key={key}>
                      {index > 0 ? (
                        <div className="ll-border-t ll-border-gray-300 ll-dark-border-gray-700" />
                      ) : null}
                      <button
                        type="button"
                        onClick={onOpenLicenses}
                        disabled={!onOpenLicenses}
                        className="ll-settings-row"
                      >
                        {t(`settings.licenses.${key}`)}
                        <AppIcon
                          name="chevron-right"
                          size={20}
                          className="ll-muted-icon"
                          aria-hidden="true"
                          focusable="false"
                        />
                      </button>
                    </Fragment>
                  ),
                )}
              </div>
            </SettingsSection>

            <SettingsSection>
              <div className="ll-flex ll-flex-col">
                <h2 className="ll-settings-heading">
                  {t("settings.actions.title")}
                </h2>
                <div className="ll-flex ll-flex-col">
                  <button
                    type="button"
                    onClick={() => void handleSignOutRequest()}
                    disabled={actionsDisabled || checkingPendingWrites}
                    className="ll-settings-row"
                  >
                    {signOutLabel}
                  </button>
                  <div className="ll-border-t ll-border-gray-300 ll-dark-border-gray-700" />
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={actionsDisabled || !isOnline}
                    className="ll-settings-row ll-settings-row-danger"
                  >
                    {deleteAccountLabel}
                  </button>
                  {!isOnline && <ConnectionRequiredNote />}
                </div>
              </div>
            </SettingsSection>
          </>
        )}

        <ConfirmDialog
          isOpen={showSignOutConfirm}
          onClose={() => setShowSignOutConfirm(false)}
          onConfirm={() => {
            setShowSignOutConfirm(false);
            void handleSignOut();
          }}
          title={t("auth.signOutConfirm.title")}
          message={t(
            hasUnsyncedChanges
              ? "auth.signOutConfirm.unsyncedMessage"
              : "auth.signOutConfirm.message",
          )}
          confirmText={t("auth.button.signOut")}
          cancelText={t("auth.button.cancel")}
          disabled={actionsDisabled}
        />

        <Dialog
          open={showDeleteConfirm}
          onOpenChange={(open) => {
            if (pendingAction) return;
            setShowDeleteConfirm(open);
            setDeletePassword("");
            setDeleteError(null);
          }}
        >
          <DialogContent
            title={t("auth.deleteAccountConfirm.title")}
            description={t("auth.deleteAccountConfirm.message")}
          >
            <form
              className="ll-space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void handleDeleteAccount();
              }}
            >
              <FormInput
                id="delete-password"
                label={t("auth.form.password")}
                type="password"
                value={deletePassword}
                onChange={setDeletePassword}
                disabled={Boolean(pendingAction)}
                placeholder={t("auth.form.password")}
                autoComplete="current-password"
                error={deleteError ?? undefined}
              />
              <DialogFooter>
                <DialogClose asChild>
                  <button
                    type="button"
                    disabled={Boolean(pendingAction)}
                    className={BUTTON_SECONDARY_CLASS}
                  >
                    {t("common.cancel")}
                  </button>
                </DialogClose>
                <button
                  type="submit"
                  disabled={
                    !deletePassword || Boolean(pendingAction) || !isOnline
                  }
                  className={BUTTON_DESTRUCTIVE_CLASS}
                >
                  {pendingAction === "deleteAccount"
                    ? t("settings.deletingAccount")
                    : t("auth.button.delete")}
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

type LicensesViewProps = {
  onBack?: () => void;
  showBackButton?: boolean;
  compact?: boolean;
};

function LicenseCard({ entry }: { entry: LicenseEntry }) {
  const sourceUrl = entry.repository ?? entry.source;

  return (
    <details className="ll-license-card ll-py-3">
      <summary className="ll-cursor-pointer ll-list-none">
        <div className="ll-flex ll-items-start ll-justify-between ll-gap-3">
          <div className="ll-min-w-0">
            <p className="ll-text-sm ll-font-semibold ll-text-gray-900 ll-dark-text-gray-50">
              {entry.name}
            </p>
            <p className="ll-mt-1 ll-text-xs ll-text-gray-600 ll-dark-text-gray-300">
              {[entry.version, entry.license].filter(Boolean).join(" / ")}
            </p>
          </div>
          <AppIcon
            name="chevron-right"
            size={20}
            className="ll-license-chevron ll-muted-icon"
            aria-hidden="true"
            focusable="false"
          />
        </div>
      </summary>
      {sourceUrl ? (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="ll-mt-3 ll-inline-flex ll-text-xs ll-text-gray-600 ll-underline ll-hover-text-gray-900 ll-dark-text-gray-300 ll-dark-hover-text-gray-50"
        >
          {sourceUrl}
        </a>
      ) : null}
      <pre className="ll-mt-3 ll-overflow-x-auto ll-whitespace-pre-wrap ll-break-words ll-rounded-lg ll-bg-gray-50 ll-p-3 ll-text-xs ll-leading-5 ll-text-gray-900 ll-dark-bg-gray-950 ll-dark-text-gray-50">
        {entry.licenseText ?? entry.text ?? ""}
      </pre>
    </details>
  );
}

function LicensesView({
  onBack,
  showBackButton = false,
  compact = false,
}: LicensesViewProps) {
  const { t } = useTranslation();
  const [payload, setPayload] = useState<LicensePayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const response = await fetch(
          `${import.meta.env.BASE_URL}licenses/licenses.json`,
        );
        if (!response.ok) {
          throw new Error("Failed to load licenses");
        }
        const nextPayload = (await response.json()) as LicensePayload;
        if (!cancelled) {
          setPayload(nextPayload);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError(t("settings.licenses.loadError"));
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [t]);

  return (
    <div className="ll-min-h-full ll-w-full ll-bg-gray-50 ll-text-gray-900 ll-dark-bg-gray-950 ll-dark-text-gray-50">
      {compact ? (
        <AppHeader
          backLabel={t("common.back")}
          onBack={() => onBack?.()}
          title={t("settings.licenses.title")}
        />
      ) : null}
      <div
        className={clsx(
          "ll-page-container ll-flex ll-flex-col ll-gap-4",
          compact && "ll-page-container-compact",
        )}
      >
        {compact ? null : (
          <header className="ll-page-header">
            {showBackButton ? <BackButton onBack={onBack} /> : null}
            <h1 className="ll-page-title">{t("settings.licenses.title")}</h1>
          </header>
        )}

        {error ? <Alert variant="error">{error}</Alert> : null}

        {!payload && !error ? <Spinner /> : null}

        {payload ? (
          <>
            <SettingsSection>
              <div className="ll-flex ll-flex-col">
                <h2 className="ll-settings-heading">
                  {t("settings.licenses.openSource")}
                </h2>
                <div className="ll-flex ll-flex-col ll-divide-y ll-divide-gray-300 ll-dark-divide-gray-700">
                  {payload.openSourceLicenses.map((entry) => (
                    <LicenseCard
                      key={`${entry.name}-${entry.version ?? ""}`}
                      entry={entry}
                    />
                  ))}
                </div>
              </div>
            </SettingsSection>

            <SettingsSection>
              <div className="ll-flex ll-flex-col">
                <h2 className="ll-settings-heading">
                  {t("settings.licenses.bundledAssets")}
                </h2>
                <div className="ll-flex ll-flex-col ll-divide-y ll-divide-gray-300 ll-dark-divide-gray-700">
                  {payload.bundledLicenses.map((entry) => (
                    <LicenseCard key={entry.id ?? entry.name} entry={entry} />
                  ))}
                </div>
              </div>
            </SettingsSection>
          </>
        ) : null}
      </div>
    </div>
  );
}

function useDocumentTitle(pageTitle: string | null | undefined) {
  const { t } = useTranslation();

  useEffect(() => {
    const appTitle = t("title");
    document.title = pageTitle ? `${pageTitle} - ${appTitle}` : appTitle;
  }, [pageTitle, t]);
}

// pages/404.tsx
function NotFoundPage() {
  const { t } = useTranslation();
  useDocumentTitle(t("pages.notFound.title"));

  return (
    <ErrorPageContent
      title={t("pages.notFound.title")}
      description={t("pages.notFound.description")}
      actionLabel={t("pages.notFound.backHome")}
      href="/"
    />
  );
}

// pages/500.tsx
function ServerErrorPage() {
  const { t } = useTranslation();
  useDocumentTitle(t("pages.serverError.title"));

  return (
    <ErrorPageContent
      title={t("pages.serverError.title")}
      description={t("pages.serverError.description")}
      destructive
      actionLabel={t("pages.serverError.backHome")}
      href="/"
    />
  );
}

// pages/app.tsx
const COLORS: readonly ColorOption[] = [
  {
    value: null,
    preview: "var(--tasklist-theme-bg)",
  },
  { value: "#F87171" },
  { value: "#FBBF24" },
  { value: "#34D399" },
  { value: "#38BDF8" },
  { value: "#818CF8" },
  { value: "#A78BFA" },
];

type ColorNameKey =
  | "taskList.colorRed"
  | "taskList.colorYellow"
  | "taskList.colorGreen"
  | "taskList.colorBlue"
  | "taskList.colorIndigo"
  | "taskList.colorPurple"
  | "taskList.backgroundNoneShort";

const COLOR_NAME_KEYS: Partial<Record<string, ColorNameKey>> = {
  "#F87171": "taskList.colorRed",
  "#FBBF24": "taskList.colorYellow",
  "#34D399": "taskList.colorGreen",
  "#38BDF8": "taskList.colorBlue",
  "#818CF8": "taskList.colorIndigo",
  "#A78BFA": "taskList.colorPurple",
};

const resolveTaskListBackground = (background: string | null): string =>
  background ?? "var(--tasklist-theme-bg)";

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

const formatMonthKey = (date: Date): string => formatDate(date).slice(0, 7);

const getStringId = (id: UniqueIdentifier): string | null =>
  typeof id === "string" ? id : null;

type AppView =
  "taskLists" | "detail" | "settings" | "licenses" | "calendar" | "reminders";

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

type OptimisticDatedTaskOverride = {
  revision: number;
  task: DatedTask | null;
};

const TASK_LISTS_ROUTE = "/task-lists";
const SETTINGS_ROUTE = "/settings";
const SETTINGS_LICENSES_ROUTE = "/settings/licenses";
const CALENDAR_ROUTE = "/calendar";
const REMINDERS_ROUTE = "/reminders";

type KnownAppHashRoute =
  | { view: "taskLists" | "settings" | "licenses" | "calendar" | "reminders" }
  | { view: "detail"; taskListId: string };
type AppHashRoute = KnownAppHashRoute | { view: "unknown" };

const parseAppHashRoute = (hash: string): AppHashRoute => {
  const normalizedHash = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!normalizedHash) return { view: "unknown" };
  if (normalizedHash === TASK_LISTS_ROUTE) return { view: "taskLists" };
  if (normalizedHash === SETTINGS_LICENSES_ROUTE) return { view: "licenses" };
  if (normalizedHash === SETTINGS_ROUTE) return { view: "settings" };
  if (normalizedHash === CALENDAR_ROUTE) return { view: "calendar" };
  if (normalizedHash === REMINDERS_ROUTE) return { view: "reminders" };

  const detailPrefix = `${TASK_LISTS_ROUTE}/`;
  if (normalizedHash.startsWith(detailPrefix)) {
    const encodedTaskListId = normalizedHash.slice(detailPrefix.length);
    if (!encodedTaskListId) return { view: "unknown" };

    try {
      const taskListId = decodeURIComponent(encodedTaskListId);
      return isSafeId(taskListId)
        ? { view: "detail", taskListId }
        : { view: "unknown" };
    } catch {
      return { view: "unknown" };
    }
  }

  return { view: "unknown" };
};

type AppHeaderProps = {
  backLabel: string;
  onBack: () => void;
  title?: string;
  center?: ReactNode;
};

function AppHeader({ backLabel, onBack, title, center }: AppHeaderProps) {
  return (
    <header className="ll-app-header">
      <button
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        title={backLabel}
        className={ICON_BUTTON_CLASS}
      >
        <AppIcon name="arrow-back" aria-hidden="true" focusable="false" />
      </button>
      {title ? <h1 className="ll-app-header-title">{title}</h1> : null}
      {center ? <div className="ll-app-header-center">{center}</div> : null}
    </header>
  );
}

function DrawerHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx("ll-flex ll-flex-col ll-gap-3 ll-text-start", className)}
      {...props}
    />
  );
}

type CarouselDirection = "ltr" | "rtl";
type RtlScrollMode = "positive-ascending" | "positive-descending" | "negative";

let rtlScrollModeCache: RtlScrollMode | null = null;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const detectRtlScrollMode = (): RtlScrollMode => {
  if (rtlScrollModeCache) return rtlScrollModeCache;

  const container = document.createElement("div");
  const child = document.createElement("div");
  container.dir = "rtl";
  container.style.width = "4px";
  container.style.height = "1px";
  container.style.overflow = "scroll";
  container.style.position = "absolute";
  container.style.top = "-9999px";
  child.style.width = "8px";
  child.style.height = "1px";
  container.appendChild(child);
  document.body.appendChild(container);

  const initial = container.scrollLeft;
  if (initial > 0) {
    rtlScrollModeCache = "positive-descending";
    document.body.removeChild(container);
    return rtlScrollModeCache;
  }

  container.scrollLeft = 1;
  rtlScrollModeCache =
    container.scrollLeft === 0 ? "negative" : "positive-ascending";
  document.body.removeChild(container);
  return rtlScrollModeCache;
};

const getInlineOffsetFromScrollLeft = (
  scrollLeft: number,
  maxOffset: number,
  direction: CarouselDirection,
): number => {
  if (direction === "ltr") return clamp(scrollLeft, 0, maxOffset);
  const mode = detectRtlScrollMode();
  if (mode === "negative") return clamp(-scrollLeft, 0, maxOffset);
  if (mode === "positive-descending") {
    return clamp(maxOffset - scrollLeft, 0, maxOffset);
  }
  return clamp(scrollLeft, 0, maxOffset);
};

const getScrollLeftFromInlineOffset = (
  inlineOffset: number,
  maxOffset: number,
  direction: CarouselDirection,
): number => {
  const clamped = clamp(inlineOffset, 0, maxOffset);
  if (direction === "ltr") return clamped;
  const mode = detectRtlScrollMode();
  if (mode === "negative") return -clamped;
  if (mode === "positive-descending") return maxOffset - clamped;
  return clamped;
};

function Carousel({
  children,
  index,
  onIndexChange,
  direction = "ltr",
  className,
  showIndicators = true,
  indicatorPosition = "bottom",
  ariaLabel,
  getIndicatorLabel,
  scrollEnabled = true,
  indicatorInFlow = false,
  fitContent = false,
  indicatorBackground,
  indicatorOnColoredBackground = false,
  onScrollStart,
  onScrollEnd,
}: {
  children: React.ReactNode;
  index: number;
  onIndexChange: (index: number) => void;
  direction?: CarouselDirection;
  className?: string;
  showIndicators?: boolean;
  indicatorPosition?: "top" | "bottom";
  ariaLabel?: string;
  getIndicatorLabel?: (index: number, total: number) => string;
  scrollEnabled?: boolean;
  indicatorInFlow?: boolean;
  fitContent?: boolean;
  indicatorBackground?: string | null;
  indicatorOnColoredBackground?: boolean;
  onScrollStart?: () => void;
  onScrollEnd?: (index: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const isScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentIndexRef = useRef(0);
  const skipSmoothSyncRef = useRef(false);
  const count = Children.count(children);
  const currentIndex =
    count === 0 ? 0 : Math.max(0, Math.min(index, count - 1));
  currentIndexRef.current = currentIndex;

  const setIndicatorProgress = useCallback(
    (progress: number) => {
      const indicator = indicatorRef.current;
      if (!indicator) return;
      const clamped = clamp(progress, 0, Math.max(0, count - 1));
      const base = Math.floor(clamped);
      const fraction = clamped - base;
      indicator.style.setProperty(
        "--ll-indicator-start",
        String(base + Math.max(0, fraction * 2 - 1)),
      );
      indicator.style.setProperty(
        "--ll-indicator-end",
        String(base + Math.min(1, fraction * 2)),
      );
    },
    [count],
  );

  useLayoutEffect(() => {
    if (!isScrollingRef.current) setIndicatorProgress(currentIndex);
  }, [currentIndex, setIndicatorProgress]);

  useEffect(() => {
    if (count === 0 || index === currentIndex) return;
    onIndexChange(currentIndex);
  }, [count, currentIndex, index, onIndexChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || count === 0) return;

    const maxOffset = Math.max(
      0,
      container.scrollWidth - container.clientWidth,
    );
    const targetInlineOffset = currentIndex * container.clientWidth;
    const targetScrollLeft = getScrollLeftFromInlineOffset(
      targetInlineOffset,
      maxOffset,
      direction,
    );
    if (!isScrollingRef.current) {
      if (Math.abs(container.scrollLeft - targetScrollLeft) > 2) {
        container.scrollTo({
          left: targetScrollLeft,
          behavior:
            skipSmoothSyncRef.current ||
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "instant"
              : "smooth",
        });
      }
      skipSmoothSyncRef.current = false;
    }
  }, [count, currentIndex, direction]);

  useEffect(() => {
    skipSmoothSyncRef.current = true;
  }, [direction]);

  useEffect(
    () => () => {
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    },
    [],
  );

  const handleScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    if (container.clientWidth > 0) {
      setIndicatorProgress(
        getInlineOffsetFromScrollLeft(
          container.scrollLeft,
          Math.max(0, container.scrollWidth - container.clientWidth),
          direction,
        ) / container.clientWidth,
      );
    }
    if (!isScrollingRef.current) {
      onScrollStart?.();
    }
    isScrollingRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isScrollingRef.current = false;
      if (container.clientWidth === 0 || count === 0) return;
      const maxOffset = Math.max(
        0,
        container.scrollWidth - container.clientWidth,
      );
      const inlineOffset = getInlineOffsetFromScrollLeft(
        container.scrollLeft,
        maxOffset,
        direction,
      );
      const nextIndex = Math.round(inlineOffset / container.clientWidth);
      const clampedIndex = Math.max(0, Math.min(nextIndex, count - 1));
      onScrollEnd?.(clampedIndex);
      if (clampedIndex !== currentIndexRef.current) {
        skipSmoothSyncRef.current = true;
        onIndexChange(clampedIndex);
      }
    }, 150);
  }, [
    count,
    direction,
    onIndexChange,
    onScrollEnd,
    onScrollStart,
    setIndicatorProgress,
  ]);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      className={clsx(
        "ll-relative ll-w-full",
        fitContent ? "ll-flex ll-flex-col" : "ll-overflow-hidden",
        className,
      )}
      style={
        fitContent
          ? { backgroundColor: indicatorBackground ?? "transparent" }
          : undefined
      }
    >
      {showIndicators && count > 0 ? (
        <nav
          aria-label={ariaLabel}
          data-colored-background={
            indicatorOnColoredBackground ? "true" : undefined
          }
          className={clsx(
            indicatorInFlow
              ? "ll-flex ll-justify-center ll-gap-0x5"
              : fitContent
                ? "ll-carousel-indicator-sticky"
                : "ll-pointer-events-none ll-absolute ll-left-0 ll-right-0 ll-z-30 ll-flex ll-justify-center ll-gap-0x5",
            indicatorInFlow
              ? indicatorPosition === "top"
                ? "ll-mb-2"
                : "ll-mt-2"
              : indicatorPosition === "top"
                ? "ll-top-14"
                : "ll-bottom-4",
          )}
          style={
            fitContent
              ? { backgroundColor: indicatorBackground ?? "transparent" }
              : undefined
          }
        >
          <div ref={indicatorRef} className="ll-carousel-dots">
            <span aria-hidden="true" className="ll-carousel-indicator-active" />
            {Array.from({ length: count }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (idx === currentIndexRef.current) return;
                  skipSmoothSyncRef.current = false;
                  onIndexChange(idx);
                }}
                className={clsx(
                  "ll-carousel-indicator ll-inline-flex ll-items-center ll-justify-center ll-rounded-full ll-p-2",
                  !indicatorInFlow && "ll-pointer-events-auto",
                  "ll-hover-bg-gray-900-10 ll-dark-hover-bg-gray-50-10",
                )}
                aria-label={getIndicatorLabel?.(idx, count) ?? `${idx + 1}`}
                aria-current={idx === currentIndex ? "true" : undefined}
              >
                <span className="ll-carousel-indicator-dot ll-carousel-indicator-dot-inactive ll-h-2 ll-w-2 ll-rounded-full" />
              </button>
            ))}
          </div>
        </nav>
      ) : null}
      <div
        ref={containerRef}
        onScroll={scrollEnabled ? handleScroll : undefined}
        className={clsx(
          "ll-relative ll-flex ll-w-full ll-snap-x ll-snap-mandatory no-scrollbar ll-scroll-smooth",
          fitContent ? "ll-flex-1" : "ll-h-full",
          scrollEnabled
            ? "ll-overflow-x-auto ll-overflow-y-hidden"
            : "ll-overflow-hidden",
        )}
        style={{
          scrollbarWidth: "none",
          msOverflowStyle: "none",
          direction,
        }}
      >
        {Children.map(children, (child, idx) => (
          <div
            key={isValidElement(child) && child.key !== null ? child.key : idx}
            role="group"
            aria-roledescription="slide"
            aria-label={getIndicatorLabel?.(idx, count) ?? `${idx + 1}`}
            className={clsx(
              "ll-w-full ll-shrink-0 ll-snap-start ll-snap-always",
              !fitContent && "ll-h-full",
            )}
            aria-hidden={idx !== currentIndex}
            inert={idx !== currentIndex}
          >
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}

const moveItemBeforeTarget = <T extends { id: string }>(
  items: T[],
  draggedId: string,
  targetId: string,
): T[] | null => {
  const oldIndex = items.findIndex((item) => item.id === draggedId);
  const newIndex = items.findIndex((item) => item.id === targetId);
  if (oldIndex === -1 || newIndex === -1) return null;
  const result = items.slice();
  const [removed] = result.splice(oldIndex, 1);
  result.splice(newIndex, 0, removed);
  return result;
};

const reconcileOptimisticItems = <T extends { id: string }>(
  optimisticItems: T[],
  latestItems: T[],
): T[] | null => {
  if (optimisticItems.length !== latestItems.length) return null;

  const latestItemsById = new Map(
    latestItems.map((item) => [item.id, item] as const),
  );
  const mergedItems = optimisticItems.map((item) =>
    latestItemsById.get(item.id),
  );
  if (mergedItems.some((item) => item === undefined)) return null;

  const nextItems = mergedItems as T[];
  return nextItems.every((item, index) => item.id === latestItems[index]?.id)
    ? null
    : nextItems;
};
const useOptimisticReorder = <T extends { id: string }>(
  initialItems: T[],
  onReorder: (
    draggedId: string,
    targetId: string,
    nextItems: T[],
  ) => Promise<void>,
) => {
  const [optimisticItems, setOptimisticItems] = useState<T[] | null>(null);
  const items = optimisticItems ?? initialItems;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const revisionRef = useRef(0);

  useEffect(() => {
    if (!optimisticItems) return;

    const nextOptimisticItems = reconcileOptimisticItems(
      optimisticItems,
      initialItems,
    );
    if (nextOptimisticItems === null) {
      setOptimisticItems(null);
      return;
    }
    if (
      nextOptimisticItems.some((item, index) => item !== optimisticItems[index])
    ) {
      setOptimisticItems(nextOptimisticItems);
    }
  }, [initialItems, optimisticItems]);

  const reorder = useCallback(
    async (draggedId: string, targetId: string) => {
      if (!draggedId || !targetId || draggedId === targetId) return;
      const sourceItems = itemsRef.current;
      const nextItems =
        moveItemBeforeTarget(sourceItems, draggedId, targetId) ?? sourceItems;
      const revision = revisionRef.current + 1;
      revisionRef.current = revision;
      itemsRef.current = nextItems;
      setOptimisticItems(nextItems);
      try {
        await onReorder(draggedId, targetId, nextItems);
        if (revisionRef.current === revision) {
          setTimeout(() => {
            if (revisionRef.current === revision) {
              setOptimisticItems(null);
            }
          }, 0);
        }
      } catch (error) {
        if (revisionRef.current === revision) {
          setOptimisticItems(null);
        }
        throw error;
      }
    },
    [onReorder],
  );

  return { items, reorder };
};

type DateFnsLocaleLoader = () => Promise<Locale>;
const DATE_FNS_LOCALE_LOADERS: Record<
  Exclude<Language, "en">,
  DateFnsLocaleLoader
> = {
  ja: () => import("date-fns/locale/ja").then((module) => module.ja),
  es: () => import("date-fns/locale/es").then((module) => module.es),
  de: () => import("date-fns/locale/de").then((module) => module.de),
  fr: () => import("date-fns/locale/fr").then((module) => module.fr),
  ko: () => import("date-fns/locale/ko").then((module) => module.ko),
  "zh-CN": () => import("date-fns/locale/zh-CN").then((module) => module.zhCN),
  hi: () => import("date-fns/locale/hi").then((module) => module.hi),
  ar: () => import("date-fns/locale/ar").then((module) => module.ar),
  "pt-BR": () => import("date-fns/locale/pt-BR").then((module) => module.ptBR),
  id: () => import("date-fns/locale/id").then((module) => module.id),
};
const dateFnsLocaleCache = new Map<Language, Locale>();

const WEEK_STARTS_ON: Record<Language, 0 | 1 | 6> = {
  ja: 0,
  en: 0,
  es: 1,
  de: 1,
  fr: 1,
  ko: 0,
  "zh-CN": 1,
  hi: 0,
  ar: 6,
  "pt-BR": 0,
  id: 1,
};

function useDateFnsLocale(language: Language): Locale | undefined {
  const [locale, setLocale] = useState<Locale | undefined>(() =>
    dateFnsLocaleCache.get(language),
  );

  useEffect(() => {
    let cancelled = false;
    if (language === "en") {
      setLocale(undefined);
      return;
    }
    const cachedLocale = dateFnsLocaleCache.get(language);
    if (cachedLocale) {
      setLocale(cachedLocale);
      return;
    }

    setLocale(undefined);
    DATE_FNS_LOCALE_LOADERS[language]()
      .then((loadedLocale) => {
        dateFnsLocaleCache.set(language, loadedLocale);
        if (!cancelled) {
          setLocale(loadedLocale);
        }
      })
      .catch((error) => {
        logException("date_fns_locale_load", error);
      });

    return () => {
      cancelled = true;
    };
  }, [language]);

  return locale;
}

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  locale,
  dotLabel,
  ...props
}: ComponentProps<typeof DayPicker> & { dotLabel?: string }) {
  const { t, i18n } = useTranslation();
  const language = normalizeLanguage(i18n.language);
  const loadedLocale = useDateFnsLocale(language);
  const resolvedLocale = locale ?? loadedLocale;
  const dotColorsByDate = useContext(CalendarDotColorsContext);

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      navLayout="around"
      className={clsx("ll-w-full", className)}
      locale={resolvedLocale}
      weekStartsOn={WEEK_STARTS_ON[language]}
      labels={{
        labelPrevious: () => t("app.calendarPreviousMonth"),
        labelNext: () => t("app.calendarNextMonth"),
        labelDayButton: (date, modifiers, _options, dateLib) => {
          const parts = [
            dateLib ? dateLib.format(date, "PPPP") : String(date.getDate()),
          ];
          if (modifiers.today) parts.push(t("a11y.today"));
          if (
            dotLabel &&
            (dotColorsByDate[formatDate(date)] ?? []).length > 0
          ) {
            parts.push(dotLabel);
          }
          if (modifiers.selected) parts.push(t("common.selected"));
          return parts.join(", ");
        },
      }}
      classNames={{
        months: "ll-flex ll-w-full ll-flex-col",
        month: "ll-calendar-month ll-w-full",
        month_caption: "ll-flex ll-h-11 ll-items-center ll-justify-center",
        caption_label: "ll-font-semibold",
        button_previous: "ll-pressable ll-calendar-nav-button",
        button_next: "ll-pressable ll-calendar-nav-button",
        chevron: "ll-calendar-chevron",
        month_grid: "ll-w-full",
        weekdays: "ll-flex",
        weekday:
          "ll-flex-1 ll-text-xs ll-font-medium ll-text-gray-600 ll-dark-text-gray-300",
        week: "ll-mt-1 ll-flex ll-w-full",
        day: "ll-calendar-cell ll-relative ll-flex ll-h-12 ll-flex-1 ll-items-center ll-justify-center ll-p-0 ll-text-center ll-text-sm",
        day_button:
          "ll-calendar-day ll-h-10 ll-w-10 ll-rounded-full ll-p-0 ll-font-medium",
        selected: "",
        today: "",
        outside: "",
        disabled: "ll-opacity-50",
        hidden: "ll-invisible",
        ...classNames,
      }}
      {...props}
    />
  );
}

const parseTaskDateValue = (value: string | undefined): Date | undefined => {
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

const taskDateFormatterCache = new Map<string, Intl.DateTimeFormat>();

const getTaskDateFormatter = (language: string): Intl.DateTimeFormat => {
  const cachedFormatter = taskDateFormatterCache.get(language);
  if (cachedFormatter) return cachedFormatter;
  const formatter = new Intl.DateTimeFormat(language, {
    month: "short",
    day: "numeric",
    weekday: "short",
  });
  taskDateFormatterCache.set(language, formatter);
  return formatter;
};

const getMillisecondsUntilNextDay = (now: Date): number => {
  const nextDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  );
  return nextDay.getTime() - now.getTime();
};

function useToday(): Date {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const timeoutId = window.setTimeout(
      () => setToday(new Date()),
      getMillisecondsUntilNextDay(today) + 1000,
    );
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      const now = new Date();
      if (formatDate(now) !== formatDate(today)) setToday(now);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [today]);

  return today;
}

function TodayDate() {
  const { i18n } = useTranslation();
  const today = useToday();

  return (
    <time dateTime={formatDate(today)} className="ll-today-date ll-muted-text">
      {getTaskDateFormatter(i18n.language).format(today)}
    </time>
  );
}

function TaskItemComponent({
  task,
  index,
  canEdit,
  isEditing,
  editingText,
  animateEnter,
  isExiting,
  onEditingTextChange,
  onEditStart,
  onEditEnd,
  onToggle,
  onOpenTaskActions,
  onDragInteractionChange,
}: {
  task: Task;
  index: number;
  canEdit: boolean;
  isEditing: boolean;
  editingText: string;
  animateEnter: boolean;
  isExiting: boolean;
  onEditingTextChange: (text: string) => void;
  onEditStart: (task: Task) => void;
  onEditEnd: (task: Task, text?: string) => void;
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
    transition: "opacity 180ms ease",
    opacity: isDragging ? 0.8 : 1,
  };
  const [isHandlePointerDown, setIsHandlePointerDown] = useState(false);
  const animateEnterRef = useRef(animateEnter);
  const actionButtonRef = useRef<HTMLButtonElement | null>(null);
  const editInputRef = useRef<HTMLTextAreaElement | null>(null);
  const taskTextId = `task-item-text-${task.id}`;
  const selectedDate = parseTaskDateValue(task.date);
  const setDateLabel = t("pages.tasklist.setDate");
  const dateDisplayValue = selectedDate
    ? getTaskDateFormatter(i18n.language).format(selectedDate)
    : null;
  const dateTitle = dateDisplayValue
    ? `${setDateLabel}: ${dateDisplayValue}`
    : setDateLabel;
  const taskActionLabel = task.pinned
    ? t("pages.tasklist.unpinTask")
    : dateTitle;
  const taskAriaLabelFallback = dateDisplayValue ?? t("pages.tasklist.noDate");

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
    if (!isEditing) return;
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
        "ll-task-row ll-flex ll-items-center ll-gap-0",
        dateDisplayValue ? "ll-task-row-with-date" : null,
        animateEnterRef.current && "ll-anim-task-enter",
        isExiting && "ll-anim-task-exit",
      )}
    >
      {canEdit ? (
        <button
          ref={handleRef}
          title={t("pages.tasklist.dragHint")}
          aria-label={t("pages.tasklist.dragHint")}
          type="button"
          onPointerDown={(event) => {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            setIsHandlePointerDown(true);
          }}
          className="ll-task-row-handle ll-muted-icon ll-flex ll-h-12 ll-w-12 ll-shrink-0 ll-touch-none ll-items-center ll-justify-center ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2"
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
          aria-labelledby={task.text.trim() ? taskTextId : undefined}
          aria-label={task.text.trim() ? undefined : taskAriaLabelFallback}
          className="ll-peer ll-absolute ll-inset-0 ll-z-10 ll-h-full ll-w-full ll-cursor-pointer ll-opacity-0"
        />
        <div
          data-completed={task.completed ? "true" : "false"}
          className="ll-check-circle ll-task-completion-circle ll-flex ll-h-5 ll-w-5 ll-items-center ll-justify-center ll-rounded-full ll-border ll-bg-transparent ll-peer-checked-bg-gray-300 ll-peer-focus-visible-ring-2 ll-peer-focus-visible-ring-gray-600 ll-dark-peer-checked-bg-gray-700"
        />
      </div>
      <div
        className={clsx(
          "ll-task-row-content ll-flex ll-min-w-0 ll-flex-1 ll-flex-col",
          !dateDisplayValue && "ll-justify-center",
          dateDisplayValue && "ll-task-row-content-with-date",
        )}
      >
        {dateDisplayValue ? (
          <div className="ll-task-row-date ll-muted-text ll-flex ll-h-5 ll-items-center ll-text-start ll-text-xs ll-leading-none">
            {dateDisplayValue}
          </div>
        ) : null}
        {isEditing && canEdit ? (
          <textarea
            ref={editInputRef}
            id={taskTextId}
            rows={1}
            enterKeyHint="done"
            value={editingText}
            onChange={(event) =>
              onEditingTextChange(event.target.value.replace(/\r?\n/g, " "))
            }
            onBlur={() => onEditEnd(task)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter") {
                event.preventDefault();
                onEditEnd(task);
              }
              if (event.key === "Escape") onEditEnd(task, task.text);
            }}
            autoFocus
            className={clsx(
              "ll-task-row-edit ll-task-text-wrap ll-min-w-0 ll-w-full ll-bg-transparent ll-leading-7 ll-focus-outline-none",
              task.completed
                ? "ll-muted-text ll-font-medium ll-line-through"
                : "ll-text-gray-900 ll-dark-text-gray-50",
              !task.completed &&
                (task.pinned ? "ll-font-bold" : "ll-font-medium"),
            )}
          />
        ) : (
          <button
            id={taskTextId}
            type="button"
            data-completed={task.completed ? "true" : undefined}
            data-task-text=""
            aria-label={task.text.trim() ? undefined : taskAriaLabelFallback}
            onClick={canEdit ? () => onEditStart(task) : undefined}
            className={
              task.completed
                ? clsx(
                    "ll-task-row-text ll-task-text-wrap ll-flex ll-min-h-12 ll-min-w-0 ll-w-full ll-items-center ll-border-0 ll-bg-transparent ll-p-0 ll-text-start ll-font-medium ll-leading-7 ll-muted-text",
                    canEdit &&
                      "ll-cursor-pointer ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-focus-visible-outline-gray-300",
                  )
                : clsx(
                    "ll-task-row-text ll-task-text-wrap ll-flex ll-min-h-12 ll-min-w-0 ll-w-full ll-items-center ll-border-0 ll-bg-transparent ll-p-0 ll-text-start ll-leading-7 ll-text-gray-900 ll-dark-text-gray-50",
                    canEdit &&
                      "ll-cursor-pointer ll-underline-offset-4 ll-hover-underline ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-focus-visible-outline-gray-300",
                    task.pinned ? "ll-font-bold" : "ll-font-medium",
                  )
            }
          >
            <span className="ll-min-w-0">
              <span className="ll-task-strike">{task.text}</span>
            </span>
          </button>
        )}
      </div>
      {canEdit ? (
        <button
          ref={actionButtonRef}
          type="button"
          aria-label={taskActionLabel}
          title={taskActionLabel}
          onClick={() => onOpenTaskActions?.(task, actionButtonRef.current)}
          className="ll-pressable ll-icon-btn ll-muted-icon ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-focus-visible-outline-gray-300"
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

const TaskItem = memo(TaskItemComponent);

function TaskStateNotice({
  icon,
  titleKey,
  hintKey,
}: {
  icon: AppIconName;
  titleKey:
    | "pages.tasklist.noTasks"
    | "pages.tasklist.allCompleted"
    | "app.emptyState"
    | "app.calendarNoDatedTasks";
  hintKey?:
    | "pages.tasklist.noTasksHint"
    | "pages.tasklist.allCompletedHint"
    | "app.emptyStateHint"
    | "app.calendarEmptyHint";
}) {
  const { t } = useTranslation();
  return (
    <div className="ll-task-state ll-muted-text" role="status">
      <span className="ll-task-state-icon" aria-hidden="true">
        <AppIcon name={icon} size={24} focusable="false" />
      </span>
      <p className="ll-task-state-title">{t(titleKey)}</p>
      {hintKey ? <p className="ll-task-state-hint">{t(hintKey)}</p> : null}
    </div>
  );
}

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
        onActivate?.(taskList.id);
        setOpen(nextOpen);
        if (nextOpen) {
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
      <DialogContent title={t("taskList.editTitle")}>
        <form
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
          <div className="ll-mt-5 ll-flex ll-flex-col ll-gap-5">
            {error ? <Alert variant="error">{error}</Alert> : null}
            <TaskListFields
              name={name}
              onNameChange={setName}
              background={background}
              onBackgroundChange={setBackground}
            />
          </div>
          <DialogFooter
            start={
              canDelete ? (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  disabled={deleting}
                  className={BUTTON_DANGER_CLASS}
                >
                  {deleting ? t("common.deleting") : t("taskList.deleteList")}
                </button>
              ) : null
            }
          >
            <DialogClose asChild>
              <button type="button" className={BUTTON_SECONDARY_CLASS}>
                {t("common.cancel")}
              </button>
            </DialogClose>
            <button
              type="submit"
              disabled={!name.trim() || saving || deleting}
              className={BUTTON_PRIMARY_CLASS}
            >
              {t("taskList.save")}
            </button>
          </DialogFooter>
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
      </DialogContent>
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
  const copySuccess = copiedRequest > 0;
  const [generating, setGenerating] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOnline = useIsOnline();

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
        onActivate?.(taskList.id);
        setOpen(nextOpen);
        if (nextOpen) {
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
      <DialogContent
        title={t("taskList.shareTitle")}
        description={t("taskList.shareDescription")}
      >
        {error ? (
          <Alert variant="error" className="ll-mt-4">
            {error}
          </Alert>
        ) : null}
        {shareCode ? (
          <div className="ll-mt-5 ll-flex ll-flex-col ll-items-center ll-gap-2">
            <span className="ll-field-label">{t("taskList.shareQrCode")}</span>
            <QRCodeSVG
              value={`${window.location.origin}/sharecodes/?code=${shareCode}`}
              size={192}
              marginSize={4}
              bgColor="#FFFFFF"
              fgColor="#111827"
              title={t("taskList.shareQrCode")}
              className="ll-block ll-rounded-lg ll-bg-white ll-p-3"
            />
          </div>
        ) : null}
        {shareCode ? (
          <label className="ll-mt-5 ll-flex ll-flex-col ll-gap-2">
            <span className="ll-field-label">{t("taskList.shareCode")}</span>
            <div className="ll-flex ll-gap-2">
              <input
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
                    await navigator.clipboard.writeText(
                      `${window.location.origin}/sharecodes/?code=${shareCode}`,
                    );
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
                {copySuccess ? t("common.copied") : t("common.copy")}
              </button>
            </div>
          </label>
        ) : null}
        {isOnline ? null : <ConnectionRequiredNote className="ll-mt-4" />}
        <DialogFooter
          start={
            shareCode ? (
              <button
                type="button"
                onClick={() => {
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
                    .finally(() => setRemoving(false));
                }}
                disabled={removing || !isOnline}
                className={BUTTON_DANGER_CLASS}
              >
                {removing ? t("common.deleting") : t("taskList.removeShare")}
              </button>
            ) : null
          }
        >
          <DialogClose asChild>
            <button type="button" className={BUTTON_SECONDARY_CLASS}>
              {t("common.close")}
            </button>
          </DialogClose>
          {shareCode ? null : (
            <button
              type="button"
              onClick={() => {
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
                  .finally(() => setGenerating(false));
              }}
              disabled={generating || !isOnline}
              className={BUTTON_PRIMARY_CLASS}
            >
              {generating ? t("common.loading") : t("taskList.generateShare")}
            </button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TaskListCard({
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
  const [taskError, setTaskError] = useState<string | null>(null);
  const uid = useUser()?.uid ?? null;
  const { taskLists } = useTaskListIndexState();
  const {
    error: reminderNotificationError,
    notificationsEnabled,
    enableNotifications,
  } = useReminderNotifications(uid);
  const [reminderDraft, setReminderDraft] = useState<Pick<
    ReminderValues,
    "text" | "date"
  > | null>(null);
  const shownReminderDraft = useRetainedWhileClosing(reminderDraft);
  const [pendingTasks, setPendingTasks] = useState<Task[] | null>(null);
  const pendingTasksRef = useRef<Task[] | null>(null);
  const baseTasks = useMemo(
    () => pendingTasks ?? getDisplayOrderedTaskArray(taskList.tasks, autoSort),
    [autoSort, pendingTasks, taskList.tasks],
  );
  const taskListTasksRef = useRef(taskList.tasks);
  taskListTasksRef.current = taskList.tasks;
  const { items: orderedTasks, reorder: reorderTask } = useOptimisticReorder(
    baseTasks,
    (_draggedId, _targetId, nextItems) =>
      updateTasksOrder(
        taskList.id,
        nextItems.map((task) => task.id),
        autoSort,
      ).then(() => waitForTaskListMutations([taskList.id])),
  );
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
    (nextTasks: Task[]): Task[] => {
      const normalizedTasks = nextTasks
        .filter(hasTaskContent)
        .map((task, index) => ({
          id: task.id,
          text: task.text,
          completed: task.completed,
          date: task.date,
          order: index + 1,
          pinned: task.pinned,
        }));
      const sortedTasks = autoSort
        ? getAutoSortedTasks(normalizedTasks)
        : normalizedTasks;
      return sortedTasks.map((task) => ({
        id: task.id,
        text: task.text,
        completed: task.completed,
        date: task.date,
        pinned: task.pinned,
      }));
    },
    [autoSort],
  );

  useEffect(() => {
    if (!pendingTasks) return;
    if (taskListMutationQueues.has(taskList.id)) return;
    if (areTasksEqual(pendingTasks, normalizePendingTasks(taskList.tasks))) {
      pendingTasksRef.current = null;
      setPendingTasks(null);
    }
  }, [normalizePendingTasks, pendingTasks, taskList.id, taskList.tasks]);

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
    (buildNextTasks: (currentTasks: Task[]) => Task[]) => {
      const current = pendingTasksRef.current ?? taskListTasksRef.current;
      const nextTasks = normalizePendingTasks(buildNextTasks(current));
      pendingTasksRef.current = nextTasks;
      setPendingTasks(nextTasks);
    },
    [normalizePendingTasks],
  );

  const runTaskMutation = useCallback(
    async ({
      buildNextTasks,
      commit,
      onSuccess,
      onError,
    }: {
      buildNextTasks: (currentTasks: Task[]) => Task[];
      commit: () => Promise<void>;
      onSuccess?: () => void;
      onError?: (error: unknown) => void;
    }) => {
      setTaskError(null);
      applyPendingTasks(buildNextTasks);
      try {
        await commit();
        onSuccess?.();
      } catch (error) {
        if (!taskListMutationQueues.has(taskList.id)) {
          pendingTasksRef.current = null;
          setPendingTasks(null);
        }
        onError?.(error);
      } finally {
        void waitForTaskListMutations([taskList.id]).then(() => {
          if (taskListMutationQueues.has(taskList.id)) return;
          setTimeout(() => {
            if (!taskListMutationQueues.has(taskList.id)) {
              pendingTasksRef.current = null;
              setPendingTasks(null);
            }
          }, 0);
        });
      }
    },
    [applyPendingTasks, taskList.id],
  );

  const runTaskMutationRef = useRef(runTaskMutation);
  runTaskMutationRef.current = runTaskMutation;

  const historyOptions = useMemo(() => {
    const input = deferredNewTaskText.trim();
    if (
      !taskList.history ||
      taskList.history.length === 0 ||
      input.length < 2
    ) {
      return [];
    }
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

  const completedTaskCount = tasks.reduce(
    (count, task) => count + (task.completed ? 1 : 0),
    0,
  );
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
      activeTaskActionTaskId === null || activeTaskActionTaskId === undefined
        ? null
        : (tasks.find((task) => task.id === activeTaskActionTaskId) ?? null),
    [activeTaskActionTaskId, tasks],
  );
  const shownTaskActionTask = useRetainedWhileClosing(activeTaskActionTask);
  useEffect(() => {
    const previousTaskActionTaskId = previousTaskActionTaskIdRef.current;
    previousTaskActionTaskIdRef.current = activeTaskActionTaskId ?? null;
    if (
      previousTaskActionTaskId !== null &&
      (activeTaskActionTaskId === null || activeTaskActionTaskId === undefined)
    ) {
      window.requestAnimationFrame(() => {
        taskActionTriggerRef.current?.focus();
        taskActionTriggerRef.current = null;
      });
    }
  }, [activeTaskActionTaskId]);

  const taskDndAccessibility = useMemo(
    () =>
      buildDndAccessibility(
        t,
        (id) => tasks.find((task) => task.id === id)?.text ?? "",
        () => tasks.map((task) => task.id),
      ),
    [t, tasks],
  );

  const addNewTask = (textToAdd: string, textOnError: string) => {
    const parsed = resolveTaskInput(
      textToAdd,
      normalizeLanguage(i18n.language),
    );
    const optimisticTask = {
      id: crypto.randomUUID(),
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
      onError: (error) => {
        setTaskError(resolveErrorMessage(error, t, "common.error"));
      },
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
        onError: (error) => {
          setTaskError(resolveErrorMessage(error, t, "common.error"));
        },
      })
      .finally(() => {
        setDeleteCompletedPending(false);
        setExitingTaskIds(null);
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
          setEditingTaskId(null);
          const fields = ["text", "date"];
          if (resolved.pinnedChanged) fields.push("pinned");
          logAppEvent("task_update", { fields: fields.join(",") });
        },
        onError: (error) => {
          setTaskError(resolveErrorMessage(error, t, "common.error"));
        },
      });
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
        onError: (error) => {
          setTaskError(resolveErrorMessage(error, t, "common.error"));
        },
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
        "ll-min-h-full",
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
                    <CommandPrimitive
                      shouldFilter={false}
                      value={historyOptions[historyHighlightIndex] ?? ""}
                      className="ll-bg-transparent"
                    >
                      <input
                        ref={newTaskInputRef}
                        type="text"
                        aria-label={t("pages.tasklist.addTaskPlaceholder")}
                        role="combobox"
                        aria-autocomplete="list"
                        aria-haspopup="listbox"
                        aria-controls={
                          historyOptions.length > 0 ? historyListId : undefined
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
                          if (event.nativeEvent.isComposing) return;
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
                        className="ll-add-task-input ll-w-full ll-rounded-14px ll-border ll-border-gray-300 ll-bg-white-92 ll-px-3x5 ll-py-2x5 ll-text-gray-900 ll-shadow-sm ll-focus-border-gray-600 ll-focus-outline-none ll-focus-ring-2 ll-focus-ring-gray-300 ll-disabled-cursor-not-allowed ll-disabled-opacity-60 ll-dark-border-gray-700 ll-dark-bg-gray-900-92 ll-dark-text-gray-50 ll-dark-focus-border-gray-300 ll-dark-focus-ring-gray-700"
                      />
                      {historyOpen && historyOptions.length > 0 ? (
                        <CommandPrimitive.List
                          id={historyListId}
                          label={t("a11y.suggestions")}
                          className="ll-anim-pop ll-absolute ll-left-0 ll-right-0 ll-top-full ll-z-50 ll-mt-1 ll-rounded-xl ll-border ll-border-gray-300 ll-bg-white-b ll-p-1 ll-shadow-lg ll-dark-border-gray-700 ll-dark-bg-gray-900b"
                        >
                          {historyOptions.map((text, index) => (
                            <CommandPrimitive.Item
                              key={text}
                              value={text}
                              aria-selected={index === historyHighlightIndex}
                              data-selected={
                                index === historyHighlightIndex ? "" : undefined
                              }
                              onMouseDown={(
                                event: MouseEvent<HTMLDivElement>,
                              ) => event.preventDefault()}
                              onSelect={() => {
                                const previousText = newTaskText;
                                addNewTask(text, previousText);
                              }}
                              className={clsx(
                                "ll-cursor-pointer ll-rounded-lg ll-px-3 ll-py-2 ll-text-sm ll-outline-none",
                                index === historyHighlightIndex &&
                                  "ll-bg-gray-50 ll-dark-bg-gray-950",
                              )}
                            >
                              {text}
                            </CommandPrimitive.Item>
                          ))}
                        </CommandPrimitive.List>
                      ) : null}
                    </CommandPrimitive>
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
                      disabled={tasks.length < 2}
                      onClick={() => {
                        void runTaskMutation({
                          buildNextTasks: (currentTasks) => {
                            if (autoSort) return currentTasks;
                            const asStore = currentTasks.map((task, index) => ({
                              ...task,
                              order: (index + 1) * 1.0,
                            }));
                            const sorted = getAutoSortedTasks(asStore);
                            return sorted.map(
                              ({ id, text, completed, date, pinned }) => ({
                                id,
                                text,
                                completed,
                                date,
                                pinned,
                              }),
                            );
                          },
                          commit: () => sortTasks(taskList.id),
                          onSuccess: () => logAppEvent("task_sort"),
                          onError: (error) => {
                            setTaskError(
                              resolveErrorMessage(error, t, "common.error"),
                            );
                          },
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
            plugins={(defaults) => [...defaults, taskDndAccessibility]}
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
              setTaskError(null);
              try {
                await reorderTask(draggedTaskId, targetTaskId);
                triggerHaptic("selection");
                logAppEvent("task_reorder");
              } catch (error) {
                setTaskError(resolveErrorMessage(error, t, "common.error"));
              }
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
                    key={task.id}
                    task={task}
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
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      const draft = {
                        text: shownTaskActionTask.text.trim(),
                        date: shownTaskActionTask.date,
                      };
                      onCloseTaskAction?.(() => setReminderDraft(draft));
                    }}
                    className={clsx(
                      BUTTON_GHOST_CLASS,
                      "ll-sheet-start-action",
                    )}
                  >
                    <AppIcon
                      name="notifications"
                      size={18}
                      aria-hidden="true"
                      focusable="false"
                    />
                    {t("reminders.add")}
                  </button>
                </div>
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
            reminder={null}
            draft={shownReminderDraft}
            language={resolvedTaskSettings.language}
            taskLists={taskLists}
            onSubmit={(values) => {
              writeReminder(uid, null, values);
              logAppEvent("reminder_create", { repeat: values.repeat.freq });
              setReminderDraft(null);
              if (!notificationsEnabled) void enableNotifications();
            }}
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

const toAppUrl = (route: KnownAppHashRoute): string => {
  const baseUrl = `${window.location.pathname}${window.location.search}`;
  if (route.view === "detail") {
    return `${baseUrl}#${TASK_LISTS_ROUTE}/${encodeURIComponent(route.taskListId)}`;
  }
  if (route.view === "licenses") {
    return `${baseUrl}#${SETTINGS_LICENSES_ROUTE}`;
  }
  if (route.view === "settings") {
    return `${baseUrl}#${SETTINGS_ROUTE}`;
  }
  if (route.view === "calendar") {
    return `${baseUrl}#${CALENDAR_ROUTE}`;
  }
  if (route.view === "reminders") {
    return `${baseUrl}#${REMINDERS_ROUTE}`;
  }
  return `${baseUrl}#${TASK_LISTS_ROUTE}`;
};

const buildAppHistoryState = (
  route: KnownAppHashRoute,
  currentState: unknown,
  taskAction: {
    taskListId: string;
    taskId: string;
  } | null = null,
  historyDepth = currentState &&
  typeof currentState === "object" &&
  typeof (currentState as Record<string, unknown>).lightlistAppHistoryDepth ===
    "number"
    ? (currentState as Record<string, unknown>).lightlistAppHistoryDepth
    : 0,
): Record<string, unknown> => ({
  ...(currentState && typeof currentState === "object"
    ? (currentState as Record<string, unknown>)
    : {}),
  lightlistMobileStackInitialized: true,
  lightlistSheetDepth: 0,
  lightlistAppView: route.view,
  lightlistAppHistoryDepth: historyDepth,
  lightlistTaskListId: route.view === "detail" ? route.taskListId : null,
  lightlistTaskActionTaskListId: taskAction?.taskListId ?? null,
  lightlistTaskActionTaskId: taskAction?.taskId ?? null,
});

const readTaskActionHistoryState = (
  state: unknown,
): {
  taskListId: string;
  taskId: string;
} | null => {
  if (!state || typeof state !== "object") {
    return null;
  }
  const record = state as Record<string, unknown>;
  const taskListId = record.lightlistTaskActionTaskListId;
  const taskId = record.lightlistTaskActionTaskId;
  if (typeof taskListId !== "string" || typeof taskId !== "string") {
    return null;
  }
  if (taskListId.length === 0 || taskId.length === 0) {
    return null;
  }
  return { taskListId, taskId };
};

const isInitializedAppHistoryState = (state: unknown): boolean =>
  Boolean(
    state &&
    typeof state === "object" &&
    (state as Record<string, unknown>).lightlistMobileStackInitialized === true,
  );

const getAppHistoryDepth = (state: unknown): number => {
  if (!isInitializedAppHistoryState(state) || typeof state !== "object") {
    return 0;
  }
  const depth = (state as Record<string, unknown>).lightlistAppHistoryDepth;
  return typeof depth === "number" && Number.isInteger(depth) && depth >= 0
    ? depth
    : 0;
};

const getCurrentHistoryState = (): Record<string, unknown> | null =>
  window.history.state && typeof window.history.state === "object"
    ? (window.history.state as Record<string, unknown>)
    : null;

const replaceHistoryForRoute = (route: KnownAppHashRoute): void => {
  window.history.replaceState(
    buildAppHistoryState(route, null, null, 0),
    "",
    toAppUrl(route),
  );
};

const pushHistoryForRoute = (route: KnownAppHashRoute): void => {
  window.history.pushState(
    buildAppHistoryState(
      route,
      getCurrentHistoryState(),
      null,
      getAppHistoryDepth(window.history.state) + 1,
    ),
    "",
    toAppUrl(route),
  );
};

const getHistoryStackForRoute = (route: AppHashRoute): KnownAppHashRoute[] => {
  switch (route.view) {
    case "settings":
      return [{ view: "taskLists" }, { view: "settings" }];
    case "licenses":
      return [
        { view: "taskLists" },
        { view: "settings" },
        { view: "licenses" },
      ];
    case "calendar":
      return [{ view: "taskLists" }, { view: "calendar" }];
    case "reminders":
      return [{ view: "taskLists" }, { view: "reminders" }];
    case "detail":
      return [{ view: "taskLists" }, route];
    case "taskLists":
    case "unknown":
    default:
      return [{ view: "taskLists" }];
  }
};

const applyHistoryStack = (stack: readonly KnownAppHashRoute[]): void => {
  const [firstRoute, ...restRoutes] = stack;
  replaceHistoryForRoute(firstRoute);
  restRoutes.forEach((route) => {
    pushHistoryForRoute(route);
  });
};

const initializeAppHistory = (
  route: AppHashRoute,
): {
  currentView: AppView;
  selectedTaskListId: string | null;
  activeTaskAction: { taskListId: string; taskId: string } | null;
  pendingInitialTaskListRoute: boolean;
} => {
  const stack = getHistoryStackForRoute(route);
  applyHistoryStack(stack);
  const currentRoute = stack[stack.length - 1];
  const pendingInitialTaskListRoute = route.view === "unknown";
  return {
    currentView: pendingInitialTaskListRoute ? "detail" : currentRoute.view,
    selectedTaskListId:
      currentRoute.view === "detail" ? currentRoute.taskListId : null,
    activeTaskAction:
      currentRoute.view === "detail"
        ? readTaskActionHistoryState(window.history.state)
        : null,
    pendingInitialTaskListRoute,
  };
};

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
        transition: "opacity 180ms ease",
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
          <span
            aria-hidden="true"
            className="ll-list-dot"
            data-empty={taskList.background ? undefined : "true"}
            style={
              taskList.background
                ? { backgroundColor: taskList.background }
                : undefined
            }
          />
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

type CalendarTaskItemProps = {
  task: DatedTask;
  onOpenTaskList: (taskListId: string) => void;
  onSelectDate: (date: Date) => void;
  onToggleComplete: () => void;
  onOpenActions: () => void;
  itemRef: (element: HTMLDivElement | null) => void;
  isHighlighted: boolean;
  isExiting: boolean;
};

function CalendarTaskItem({
  task,
  onOpenTaskList,
  onSelectDate,
  onToggleComplete,
  onOpenActions,
  itemRef,
  isHighlighted,
  isExiting,
}: CalendarTaskItemProps) {
  const { t, i18n } = useTranslation();
  const language = normalizeLanguage(i18n.language);
  const dateDisplayValue = useMemo(() => {
    if (!task.dateValue) return null;
    return getTaskDateFormatter(language).format(task.dateValue);
  }, [language, task.dateValue]);
  const taskLabelFallback = dateDisplayValue ?? t("pages.tasklist.noDate");

  return (
    <div
      ref={itemRef}
      data-highlighted={isHighlighted ? "true" : undefined}
      className={clsx("ll-calendar-task-row", isExiting && "ll-anim-task-exit")}
    >
      <div className="ll-calendar-task-meta">
        <span className="ll-muted-text ll-flex ll-min-w-0 ll-flex-1 ll-items-center ll-gap-1">
          {task.dateValue && dateDisplayValue ? (
            <button
              type="button"
              onClick={() => {
                if (task.dateValue) onSelectDate(task.dateValue);
              }}
              className="ll-rounded-md ll-text-xs ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-text-gray-300 ll-dark-focus-visible-outline-gray-300"
            >
              {dateDisplayValue}
            </button>
          ) : null}
          {task.task.pinned ? (
            <AppIcon
              name="push-pin"
              size={14}
              aria-hidden="true"
              focusable="false"
            />
          ) : null}
        </span>
        <button
          type="button"
          onClick={() => onOpenTaskList(task.taskListId)}
          className="ll-calendar-task-list-meta ll-inline-flex ll-min-w-0 ll-items-center ll-justify-end ll-gap-1x5 ll-rounded-md ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-focus-visible-outline-gray-300"
        >
          <span
            aria-hidden="true"
            className="ll-list-dot"
            data-empty={task.taskListBackground ? undefined : "true"}
            style={
              task.taskListBackground
                ? { backgroundColor: task.taskListBackground }
                : undefined
            }
          />
          <span className="ll-min-w-0 ll-truncate ll-text-xs ll-font-medium ll-text-gray-900 ll-dark-text-gray-50">
            {task.taskListName}
          </span>
        </button>
      </div>
      <div className="ll-calendar-task-content">
        <div className="ll-calendar-task-check ll-relative ll-flex ll-h-12 ll-w-12 ll-justify-center">
          <input
            type="checkbox"
            checked={task.task.completed}
            onChange={onToggleComplete}
            aria-label={
              task.task.text.trim() ? task.task.text : taskLabelFallback
            }
            className="ll-peer ll-absolute ll-inset-0 ll-z-10 ll-h-full ll-w-full ll-cursor-pointer ll-opacity-0"
          />
          <div
            data-completed={task.task.completed ? "true" : "false"}
            className="ll-check-circle ll-task-completion-circle ll-flex ll-h-5 ll-w-5 ll-items-center ll-justify-center ll-rounded-full ll-border ll-bg-transparent ll-peer-checked-bg-gray-300 ll-peer-focus-visible-ring-2 ll-peer-focus-visible-ring-gray-600 ll-dark-peer-checked-bg-gray-700"
          />
        </div>
        {task.dateValue ? (
          <button
            type="button"
            data-completed={task.task.completed ? "true" : undefined}
            aria-label={task.task.text.trim() ? undefined : taskLabelFallback}
            onClick={() => {
              const dateValue = task.dateValue;
              if (dateValue) onSelectDate(dateValue);
            }}
            className={clsx(
              "ll-calendar-task-text ll-task-text-wrap ll-flex ll-min-h-12 ll-rounded-md ll-text-start ll-font-medium ll-leading-6 ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-focus-visible-outline-gray-300",
              task.task.completed
                ? "ll-muted-text"
                : "ll-text-gray-900 ll-dark-text-gray-50",
            )}
          >
            <span className="ll-min-w-0">
              <span className="ll-task-strike">{task.task.text}</span>
            </span>
          </button>
        ) : (
          <div
            data-completed={task.task.completed ? "true" : undefined}
            className={clsx(
              "ll-calendar-task-text ll-task-text-wrap ll-flex ll-min-h-12 ll-rounded-md ll-text-start ll-font-medium ll-leading-6",
              task.task.completed
                ? "ll-muted-text"
                : "ll-text-gray-900 ll-dark-text-gray-50",
            )}
          >
            <span className="ll-min-w-0">
              <span className="ll-task-strike">{task.task.text}</span>
            </span>
          </div>
        )}
        <button
          type="button"
          aria-label={`${t("a11y.editTask")}: ${
            task.task.text.trim() ? task.task.text : taskLabelFallback
          }`}
          title={t("a11y.editTask")}
          onClick={onOpenActions}
          className="ll-calendar-task-edit ll-pressable ll-muted-icon ll-flex ll-h-12 ll-w-12 ll-justify-center ll-rounded-lg ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-focus-visible-outline-gray-300"
        >
          <AppIcon name="edit" size={20} aria-hidden="true" focusable="false" />
        </button>
      </div>
    </div>
  );
}

const CalendarDotColorsContext = createContext<
  Record<string, Array<string | null>>
>({});

function CalendarDotDayButton(props: DayButtonProps) {
  const dotColorsByDate = useContext(CalendarDotColorsContext);
  const dateKey = formatDate(props.day.date);
  const colors = dotColorsByDate[dateKey] ?? [];
  return (
    <DayPickerDayButton {...props}>
      <span className="ll-relative ll-flex ll-h-full ll-w-full ll-items-center ll-justify-center">
        <span className={clsx(colors.length > 0 && "ll-pb-2")}>
          {props.day.date.getDate()}
        </span>
        {colors.length > 0 ? (
          <span className="ll-pointer-events-none ll-absolute ll-bottom-1 ll-left-half ll-flex ll-translate-x-neg-half ll-gap-0x5">
            {colors.map((color, index) => (
              <span
                key={`${dateKey}-${color}-${index}`}
                className={clsx(
                  "ll-h-1x5 ll-w-1x5 ll-rounded-full",
                  color === null &&
                    "ll-border ll-border-gray-400 ll-dark-border-gray-500",
                )}
                style={color !== null ? { backgroundColor: color } : undefined}
              />
            ))}
          </span>
        ) : null}
      </span>
    </DayPickerDayButton>
  );
}

const CALENDAR_DOT_COMPONENTS = { DayButton: CalendarDotDayButton };

type CalendarScreenProps = {
  showCompactHeaderOffset?: boolean;
  isLoading: boolean;
  hasLoadError: boolean;
  taskLists: TaskList[];
  taskSettings: ResolvedTaskSettings;
  defaultTaskListId: string | null;
  onSelectTaskList: (taskListId: string) => void;
};

type TaskSheetSubmitValues = {
  taskListId: string;
  text: string;
  pinned: boolean;
  date: string;
};

function TaskSheetHeader({
  title,
  closeDisabled = false,
}: {
  title: string;
  closeDisabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="ll-flex ll-min-h-11 ll-items-center ll-justify-between ll-gap-3">
      <span className="ll-min-w-0 ll-truncate ll-font-semibold">{title}</span>
      <DialogPrimitive.Close asChild>
        <button
          type="button"
          disabled={closeDisabled}
          className={clsx(BUTTON_GHOST_CLASS, "ll-sheet-end-action")}
        >
          {t("common.close")}
        </button>
      </DialogPrimitive.Close>
    </div>
  );
}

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
      aria-pressed={pinned}
      disabled={disabled}
      onClick={onToggle}
      className="ll-pressable ll-btn ll-pin-toggle"
    >
      <AppIcon name="push-pin" size={18} aria-hidden="true" focusable="false" />
      {pinned ? t("pages.tasklist.unpinTask") : t("pages.tasklist.pinTask")}
    </button>
  );
}

function TaskSheetContent({
  mode,
  taskLists,
  initialTaskListId,
  initialText,
  initialPinned,
  initialDate,
  submitting,
  error,
  onSubmit,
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
}) {
  const { t } = useTranslation();
  const [taskListId, setTaskListId] = useState(initialTaskListId);
  const [text, setText] = useState(initialText);
  const [pinned, setPinned] = useState(initialPinned);
  const [date, setDate] = useState<Date | null>(initialDate);
  const title = mode === "add" ? t("a11y.addTask") : t("a11y.editTask");

  return (
    <ActionSheetContent title={title}>
      <form
        className="ll-flex ll-min-h-0 ll-flex-1 ll-flex-col ll-gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const textToSubmit = text.trim();
          if (
            (mode === "add" && !textToSubmit && !pinned && !date) ||
            !taskListId ||
            submitting
          ) {
            return;
          }
          onSubmit({
            taskListId,
            text: textToSubmit,
            pinned,
            date: date ? formatDate(date) : "",
          });
        }}
      >
        <TaskSheetHeader title={title} closeDisabled={submitting} />
        <div className="ll-min-h-0 ll-overflow-y-auto">
          <div className="ll-flex ll-flex-col ll-gap-3">
            {error ? <Alert variant="error">{error}</Alert> : null}
            <label className="ll-select-wrap">
              <span className="ll-sr-only">{t("app.drawerTitle")}</span>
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
          </div>
        </div>
        <button
          type="submit"
          disabled={
            (mode === "add" && !text.trim() && !pinned && !date) ||
            !taskListId ||
            submitting
          }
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

function CalendarScreen({
  showCompactHeaderOffset = false,
  isLoading,
  hasLoadError,
  taskLists,
  taskSettings,
  defaultTaskListId,
  onSelectTaskList,
}: CalendarScreenProps) {
  const { t, i18n } = useTranslation();
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<
    Date | undefined
  >(undefined);
  const [displayedMonth, setDisplayedMonth] = useState<Date>(() => new Date());
  const [taskSheet, setTaskSheet] = useState<
    { mode: "add"; date: Date } | { mode: "edit"; task: DatedTask } | null
  >(null);
  const shownTaskSheet = useRetainedWhileClosing(taskSheet);
  const [taskSheetSaving, setTaskSheetSaving] = useState(false);
  const [taskSheetError, setTaskSheetError] = useState<string | null>(null);
  const [optimisticDatedTasks, setOptimisticDatedTasks] = useState<DatedTask[]>(
    [],
  );
  useEffect(() => {
    // サーバーが書き込みを拒否した場合、listener が追いつくまで待って楽観タスクを回収する
    const handleSyncFailure = () => {
      window.setTimeout(() => {
        setOptimisticDatedTasks((current) =>
          current.length === 0 ? current : [],
        );
      }, 1500);
    };
    syncFailureListeners.add(handleSyncFailure);
    return () => {
      syncFailureListeners.delete(handleSyncFailure);
    };
  }, []);
  const [optimisticDatedTaskOverrides, setOptimisticDatedTaskOverrides] =
    useState<Record<string, OptimisticDatedTaskOverride>>({});
  const [exitingCalendarTaskIds, setExitingCalendarTaskIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [updateError, setUpdateError] = useState<string | null>(null);
  const taskScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const calendarAsideRef = useRef<HTMLDivElement | null>(null);
  const datedTaskRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const optimisticDatedTaskRevisionRef = useRef(0);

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
      const taskId = crypto.randomUUID();
      const dateValue = parseTaskDateValue(input.date) ?? null;
      const optimisticTask: DatedTask = {
        taskListId: targetTaskList.id,
        taskListName: targetTaskList.name,
        taskListBackground: targetTaskList.background,
        task: {
          id: taskId,
          text: input.text,
          completed: false,
          date: dateValue ? input.date : "",
          pinned: input.pinned,
        },
        dateValue,
        dateKey: dateValue ? input.date : "",
        taskListIndex: taskLists.findIndex(
          (taskList) => taskList.id === targetTaskList.id,
        ),
        taskIndex:
          taskSettings.taskInsertPosition === "top"
            ? -1
            : targetTaskList.tasks.length,
      };
      setOptimisticDatedTasks((current) => [...current, optimisticTask]);
      void addTask(targetTaskList.id, values.text, taskSettings, {
        taskId,
        date: input.date,
        pinned: input.pinned,
      })
        .then(() => {
          logAppEvent("task_add", { has_date: Boolean(input.date) });
          setTaskSheet(null);
        })
        .catch((error) => {
          setOptimisticDatedTasks((current) =>
            current.filter((task) => task.task.id !== taskId),
          );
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
    triggerHaptic("light");
    const sourceTaskId = getDatedTaskId(editedTask);
    const targetTaskId =
      targetTaskList && isMove
        ? `${targetTaskList.id}:${editedTask.task.id}`
        : null;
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
    if (targetTaskList && isMove && shouldKeepTask && targetTaskId) {
      optimisticOverrides[targetTaskId] = {
        revision,
        task: {
          taskListId: targetTaskList.id,
          taskListName: targetTaskList.name,
          taskListBackground: targetTaskList.background,
          task: nextTask,
          dateValue: nextDateValue,
          dateKey: nextTask.date,
          taskListIndex: taskLists.findIndex(
            (taskList) => taskList.id === targetTaskList.id,
          ),
          taskIndex:
            taskSettings.taskInsertPosition === "top"
              ? -1
              : targetTaskList.tasks.length,
        },
      };
    }
    const optimisticOverrideIds = Object.keys(optimisticOverrides);
    setOptimisticDatedTaskOverrides((current) => ({
      ...current,
      ...optimisticOverrides,
    }));
    logAppEvent("task_update", {
      fields: isMove ? "text,date,pinned,taskList" : "text,date,pinned",
    });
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
    const loadedTaskIds = new Set(
      taskLists.flatMap((taskList) =>
        taskList.tasks.map((task) => `${taskList.id}:${task.id}`),
      ),
    );
    setOptimisticDatedTasks((current) =>
      current.filter(
        (task) => !loadedTaskIds.has(`${task.taskListId}:${task.task.id}`),
      ),
    );
  }, [taskLists]);

  const datedTasks = useMemo<DatedTask[]>(() => {
    const flattened: DatedTask[] = [];
    for (const [taskListIndex, taskList] of taskLists.entries()) {
      const orderedTasks = getDisplayOrderedTaskArray(
        taskList.tasks,
        taskSettings.autoSort,
      );
      for (const [taskIndex, task] of orderedTasks.entries()) {
        if (task.completed) continue;
        const parsedDate = parseTaskDateValue(task.date);
        flattened.push({
          taskListId: taskList.id,
          taskListName: taskList.name,
          taskListBackground: taskList.background,
          task,
          dateValue: parsedDate ?? null,
          dateKey: parsedDate ? formatDate(parsedDate) : "",
          taskListIndex,
          taskIndex,
        });
      }
    }
    const loadedTaskIds = new Set(
      flattened.map((task) => `${task.taskListId}:${task.task.id}`),
    );
    for (const task of optimisticDatedTasks) {
      if (!loadedTaskIds.has(`${task.taskListId}:${task.task.id}`)) {
        flattened.push(task);
      }
    }
    for (const [taskId, { task: override }] of Object.entries(
      optimisticDatedTaskOverrides,
    )) {
      const existingIndex = flattened.findIndex(
        (task) => getDatedTaskId(task) === taskId,
      );
      if (existingIndex >= 0) {
        flattened.splice(existingIndex, 1);
      }
      if (override) {
        flattened.push(override);
      }
    }
    flattened.sort((left, right) => {
      const byPinned =
        Number(right.task.pinned ?? false) - Number(left.task.pinned ?? false);
      if (byPinned !== 0) return byPinned;
      const leftDateKey = left.dateKey === "" ? "9999-12-31" : left.dateKey;
      const rightDateKey = right.dateKey === "" ? "9999-12-31" : right.dateKey;
      if (leftDateKey !== rightDateKey) {
        return leftDateKey < rightDateKey ? -1 : 1;
      }
      const byTaskList = left.taskListIndex - right.taskListIndex;
      if (byTaskList !== 0) return byTaskList;
      return left.taskIndex - right.taskIndex;
    });
    return flattened;
  }, [
    optimisticDatedTaskOverrides,
    optimisticDatedTasks,
    taskLists,
    taskSettings.autoSort,
  ]);

  const datedTasksByMonth = useMemo<Record<string, DatedTask[]>>(() => {
    const map: Record<string, DatedTask[]> = {};
    for (const task of datedTasks) {
      if (!task.dateValue) continue;
      const monthKey = formatMonthKey(task.dateValue);
      if (!map[monthKey]) {
        map[monthKey] = [];
      }
      map[monthKey].push(task);
    }
    return map;
  }, [datedTasks]);

  const monthTaskDates = useMemo<Record<string, Date[]>>(() => {
    const map: Record<string, Date[]> = {};
    for (const [monthKey, tasks] of Object.entries(datedTasksByMonth)) {
      const dateSet = new Set(tasks.map((task) => task.dateKey));
      map[monthKey] = Array.from(dateSet).flatMap(
        (dateKey) => parseTaskDateValue(dateKey) ?? [],
      );
    }
    return map;
  }, [datedTasksByMonth]);

  const monthDateDotColors = useMemo<
    Record<string, Record<string, Array<string | null>>>
  >(() => {
    const map: Record<string, Record<string, Array<string | null>>> = {};
    for (const [monthKey, tasks] of Object.entries(datedTasksByMonth)) {
      const monthDotColors: Record<string, Array<string | null>> = {};
      for (const task of tasks) {
        if (!monthDotColors[task.dateKey]) {
          monthDotColors[task.dateKey] = [];
        }
        if (!monthDotColors[task.dateKey].includes(task.taskListBackground)) {
          if (monthDotColors[task.dateKey].length < 3) {
            monthDotColors[task.dateKey].push(task.taskListBackground);
          }
        }
      }
      map[monthKey] = monthDotColors;
    }
    return map;
  }, [datedTasksByMonth]);

  const selectedCalendarDateKey = useMemo(
    () => (selectedCalendarDate ? formatDate(selectedCalendarDate) : null),
    [selectedCalendarDate],
  );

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
    const targetTask = tasksInMonth.find((task) => task.dateKey === dateKey);
    if (!targetTask) return;
    const targetElement = datedTaskRefs.current[getDatedTaskId(targetTask)];
    if (!targetElement) return;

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
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    });
  };

  const displayedMonthKey = formatMonthKey(displayedMonth);
  const visibleDatedTasks = useMemo(
    () =>
      datedTasks.filter(
        (task) =>
          task.dateKey === "" || task.dateKey.startsWith(displayedMonthKey),
      ),
    [datedTasks, displayedMonthKey],
  );
  const calendarTaskDates = monthTaskDates[displayedMonthKey] ?? [];
  const dateDotColors = monthDateDotColors[displayedMonthKey] ?? {};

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
            <header className="ll-page-header ll-mb-2">
              <h1 className="ll-page-title">{t("app.calendar")}</h1>
            </header>
          )}
          <div className="ll-calendar-layout">
            <div
              ref={calendarAsideRef}
              className="ll-calendar-layout-aside ll-w-full"
            >
              <CalendarDotColorsContext.Provider value={dateDotColors}>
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
                  modifiers={{ hasTask: calendarTaskDates }}
                  components={CALENDAR_DOT_COMPONENTS}
                  dotLabel={t("a11y.hasTasks")}
                />
              </CalendarDotColorsContext.Provider>
              <button
                type="button"
                onClick={() => {
                  setTaskSheet({
                    mode: "add",
                    date: selectedCalendarDate ?? new Date(),
                  });
                  setTaskSheetError(null);
                }}
                className={clsx(BUTTON_PRIMARY_CLASS, "ll-mt-2 ll-w-full")}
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
            <div className="ll-calendar-task-list">
              {updateError ? (
                <div className="ll-p-4">
                  <Alert variant="error">{updateError}</Alert>
                </div>
              ) : null}
              {visibleDatedTasks.length > 0 ? (
                visibleDatedTasks.map((task, index) => {
                  const taskId = getDatedTaskId(task);
                  const startsUndatedGroup =
                    !task.dateValue &&
                    (index === 0 ||
                      Boolean(visibleDatedTasks[index - 1]?.dateValue));
                  return (
                    <Fragment key={taskId}>
                      {startsUndatedGroup ? (
                        <p className="ll-calendar-group-label">
                          {t("pages.tasklist.noDate")}
                        </p>
                      ) : null}
                      <CalendarTaskItem
                        task={task}
                        onOpenTaskList={onSelectTaskList}
                        onSelectDate={(date) =>
                          handleSelectCalendarDate(date, visibleDatedTasks)
                        }
                        onToggleComplete={() => completeTask(task)}
                        onOpenActions={() => {
                          setTaskSheet({ mode: "edit", task });
                          setTaskSheetError(null);
                        }}
                        isHighlighted={selectedCalendarDateKey === task.dateKey}
                        isExiting={exitingCalendarTaskIds.has(taskId)}
                        itemRef={(element) => {
                          datedTaskRefs.current[taskId] = element;
                        }}
                      />
                    </Fragment>
                  );
                })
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
            key={
              shownTaskSheet.mode === "add"
                ? "add"
                : getDatedTaskId(shownTaskSheet.task)
            }
            mode={shownTaskSheet.mode}
            taskLists={taskLists}
            initialTaskListId={
              shownTaskSheet.mode === "add"
                ? (defaultTaskListId ?? taskLists[0]?.id ?? "")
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
          />
        ) : null}
      </Dialog>
    </section>
  );
}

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
  enabled: boolean;
  createdAt: number;
};

type ReminderValues = Pick<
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

const REMINDER_TEXT_MAX_LENGTH = 200;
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
    (freq !== "none" &&
      freq !== "daily" &&
      freq !== "weekly" &&
      freq !== "monthly" &&
      freq !== "yearly") ||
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

const getReminderWeekdayLabel = (
  language: Language,
  weekday: number,
  width: "short" | "long",
): string =>
  new Intl.DateTimeFormat(language, { weekday: width }).format(
    new Date(2024, 0, weekday),
  );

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
    date: new Intl.DateTimeFormat(language, {
      month: "long",
      day: "numeric",
    }).format(date),
  });
};

const toDayNumber = (date: Date): number =>
  Math.round(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000,
  );

const isReminderOccurrence = (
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
      isAuthLoading: () => false,
      onFailure: () => setState((current) => ({ ...current, status: "error" })),
      subscribe: (onError) =>
        onSnapshot(
          query(
            collection(getDbInstance(), "reminders"),
            where("ownerUid", "==", uid),
          ),
          { includeMetadataChanges: true },
          (snapshot) => {
            const reminders = snapshot.docs
              .map((reminderDoc) =>
                assertReminderStore(reminderDoc.id, reminderDoc.data()),
              )
              .filter((reminder): reminder is Reminder => reminder !== null)
              .sort(
                (left, right) =>
                  left.time.localeCompare(right.time) ||
                  left.createdAt - right.createdAt,
              );
            setState({ status: "ready", reminders });
            if (
              !snapshot.metadata.fromCache &&
              !snapshot.metadata.hasPendingWrites
            ) {
              listener.markHealthy();
            }
          },
          onError,
        ),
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
}: {
  label: string;
  value: Value;
  options: { value: Value; label: string }[];
  onChange: (value: Value) => void;
}) {
  return (
    <label className="ll-select-wrap ll-min-w-0 ll-flex-1">
      <span className="ll-sr-only">{label}</span>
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

function ReminderSheetContent({
  reminder,
  draft,
  language,
  taskLists,
  onSubmit,
  onDelete,
}: {
  reminder: Reminder | null;
  draft?: Pick<ReminderValues, "text" | "date">;
  language: Language;
  taskLists: TaskList[];
  onSubmit: (values: ReminderValues) => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const initialDate =
    parseTaskDateValue(reminder?.date ?? draft?.date) ?? new Date();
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
    reminder?.text ?? draft?.text.slice(0, REMINDER_TEXT_MAX_LENGTH) ?? "",
  );
  const [time, setTime] = useState(reminder?.time ?? "09:00");
  const [date, setDate] = useState<Date>(initialDate);
  const [showsCalendar, setShowsCalendar] = useState(false);
  const [displayedMonth, setDisplayedMonth] = useState<Date>(initialDate);
  const [preset, setPreset] = useState<RepeatPreset>(initialPreset);
  const [customFreq, setCustomFreq] = useState<CustomRepeatFreq>(
    initialCustom.freq === "none" ? "weekly" : initialCustom.freq,
  );
  const [interval, setRepeatInterval] = useState(initialCustom.interval);
  const [weekdays, setWeekdays] = useState(initialCustom.weekdays);
  const [monthlyBy, setMonthlyBy] = useState(initialCustom.monthlyBy);
  const [taskListId, setTaskListId] = useState(
    taskLists.find((taskList) => taskList.id === reminder?.taskListId)?.id ??
      "",
  );
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const title = reminder ? t("reminders.edit") : t("reminders.add");
  const repeat: ReminderRepeat =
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
      : getPresetRepeat(preset, date);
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
          if (canSubmit) onSubmit(values);
        }}
      >
        <TaskSheetHeader title={title} />
        <div className="ll-min-h-0 ll-overflow-y-auto">
          <div className="ll-flex ll-flex-col ll-gap-3">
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
                  <div className="ll-reminder-weekdays">
                    {getReminderWeekdayOrder(language).map((weekday) => (
                      <button
                        key={weekday}
                        type="button"
                        aria-pressed={weekdays.includes(weekday)}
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
              type="button"
              aria-expanded={showsCalendar}
              aria-label={`${dateLabel}, ${getTaskDateFormatter(language).format(date)}`}
              onClick={() => {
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
                  value={getReminderOccurrenceDots(
                    date,
                    repeat,
                    displayedMonth,
                  )}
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
                    }}
                  />
                </CalendarDotColorsContext.Provider>
              </div>
            ) : null}
            <div className="ll-flex ll-flex-col ll-gap-1">
              <span className="ll-field-label" aria-hidden="true">
                {t("reminders.addToTaskList")}
              </span>
              <ReminderSelect
                label={t("reminders.addToTaskList")}
                value={taskListId}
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
                  className={clsx(BUTTON_GHOST_CLASS, "ll-sheet-start-action")}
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
          onDelete?.();
        }}
        title={t("reminders.deleteConfirm.title")}
        message={t("reminders.deleteConfirm.message")}
        confirmText={t("reminders.delete")}
        cancelText={t("common.cancel")}
        isDestructive={true}
      />
    </ActionSheetContent>
  );
}

function useReminderNotifications(uid: string | null) {
  const { t } = useTranslation();
  const { settings } = useSettingsState();
  const [error, setError] = useState<string | null>(null);
  const [isEnablingNotifications, setIsEnablingNotifications] = useState(false);
  const notificationsEnabled = settings?.notifyReminders ?? false;

  const enableNotifications = async () => {
    if (!uid || isEnablingNotifications) return;
    setIsEnablingNotifications(true);
    setError(null);
    try {
      await setNotificationSetting(uid, "notifyReminders", true, settings);
    } catch (err) {
      setError(resolveNotificationError(err, t));
    } finally {
      setIsEnablingNotifications(false);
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

function RemindersView({ onBack }: { onBack?: () => void }) {
  const { t, i18n } = useTranslation();
  const { user } = useSessionState();
  const { taskLists } = useTaskListIndexState();
  const uid = user?.uid ?? null;
  const { status, reminders } = useReminders(uid);
  const language = normalizeLanguage(i18n.language);
  const [sheet, setSheet] = useState<{ reminder: Reminder | null } | null>(
    null,
  );
  const shownSheet = useRetainedWhileClosing(sheet);
  const {
    settings,
    error,
    isEnablingNotifications,
    notificationsEnabled,
    enableNotifications,
  } = useReminderNotifications(uid);

  const describeReminder = (reminder: Reminder): string => {
    const date = parseTaskDateValue(reminder.date) ?? new Date();
    const schedule =
      reminder.repeat.freq === "none"
        ? getTaskDateFormatter(language).format(date)
        : describeRepeat(reminder.repeat, date, language, t);
    const taskListName = taskLists.find(
      (taskList) => taskList.id === reminder.taskListId,
    )?.name;
    const state = isPastReminder(reminder)
      ? t("reminders.ended")
      : reminder.enabled
        ? null
        : t("reminders.paused");
    return [reminder.time, schedule, taskListName, state]
      .filter(Boolean)
      .join(" · ");
  };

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
          <div className="ll-flex ll-flex-wrap ll-items-center ll-justify-between ll-gap-2 ll-rounded-xl ll-bg-white-b ll-px-4 ll-py-3 ll-dark-bg-gray-900b">
            <p className="ll-m-0 ll-text-sm">
              {t("reminders.notificationsOff")}
            </p>
            <button
              type="button"
              disabled={isEnablingNotifications}
              onClick={() => void enableNotifications()}
              className={BUTTON_TONAL_CLASS}
            >
              {t("reminders.enableNotifications")}
            </button>
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => setSheet({ reminder: null })}
          className={clsx(BUTTON_PRIMARY_CLASS, "ll-w-full")}
        >
          <AppIcon name="add" size={20} aria-hidden="true" focusable="false" />
          {t("reminders.add")}
        </button>
        {status === "error" ? (
          <Alert variant="error">{t("auth.error.general")}</Alert>
        ) : status !== "ready" ? (
          <Spinner />
        ) : reminders.length === 0 ? (
          <div className="ll-task-state ll-muted-text" role="status">
            <span className="ll-task-state-icon" aria-hidden="true">
              <AppIcon name="notifications" size={24} focusable="false" />
            </span>
            <p className="ll-task-state-title">{t("reminders.empty")}</p>
            <p className="ll-task-state-hint">{t("reminders.emptyHint")}</p>
          </div>
        ) : (
          <SettingsSection>
            <ul className="ll-m-0 ll-flex ll-list-none ll-flex-col ll-divide-y ll-divide-gray-300 ll-p-0 ll-dark-divide-gray-700">
              {reminders.map((reminder) => {
                const isPast = isPastReminder(reminder);
                const isOn = reminder.enabled && !isPast;
                return (
                  <li
                    key={reminder.id}
                    className="ll-flex ll-items-center ll-gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => setSheet({ reminder })}
                      className="ll-settings-row ll-min-w-0 ll-flex-1"
                    >
                      <span className="ll-flex ll-min-w-0 ll-flex-col ll-items-start ll-gap-0x5 ll-py-3 ll-text-start">
                        <span className="ll-task-text-wrap ll-font-medium">
                          {reminder.text}
                        </span>
                        <span className="ll-text-xs ll-muted-text">
                          {describeReminder(reminder)}
                        </span>
                      </span>
                    </button>
                    <label
                      className={clsx(
                        "ll-flex ll-shrink-0 ll-cursor-pointer ll-items-center",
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
                            updateDoc(
                              doc(getDbInstance(), "reminders", reminder.id),
                              {
                                enabled: event.target.checked,
                                updatedAt: Date.now(),
                              },
                            ),
                          );
                          logAppEvent("reminder_toggle", {
                            enabled: event.target.checked,
                          });
                        }}
                        className="ll-peer ll-sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`ll-settings-toggle ll-relative ll-inline-flex ll-h-7 ll-w-12 ll-items-center ll-rounded-full ll-border ${
                          isOn
                            ? "ll-border-gray-900 ll-bg-gray-900 ll-dark-border-gray-50 ll-dark-bg-gray-50"
                            : "ll-border-gray-300 ll-bg-gray-300 ll-dark-border-gray-700 ll-dark-bg-gray-900"
                        }`}
                      >
                        <span
                          data-checked={isOn ? "true" : "false"}
                          className="ll-settings-toggle-thumb ll-inline-block ll-h-5 ll-w-5 ll-rounded-full ll-bg-white-b ll-shadow-sm ll-dark-bg-gray-950"
                        />
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </SettingsSection>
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
            key={shownSheet.reminder?.id ?? "new"}
            reminder={shownSheet.reminder}
            language={language}
            taskLists={taskLists}
            onSubmit={(values) => {
              writeReminder(uid, shownSheet.reminder, values);
              logAppEvent(
                shownSheet.reminder ? "reminder_update" : "reminder_create",
                { repeat: values.repeat.freq },
              );
              setSheet(null);
              if (!notificationsEnabled) void enableNotifications();
            }}
            onDelete={() => {
              if (shownSheet.reminder) {
                trackCommit(
                  deleteDoc(
                    doc(getDbInstance(), "reminders", shownSheet.reminder.id),
                  ),
                );
                logAppEvent("reminder_delete");
              }
              setSheet(null);
            }}
          />
        ) : null}
      </Dialog>
    </div>
  );
}

type CalendarEntryButtonProps = {
  onOpen: () => void;
  isActive: boolean;
};

function CalendarEntryButton({ onOpen, isActive }: CalendarEntryButtonProps) {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={isActive ? "page" : undefined}
      className="ll-nav-row"
    >
      <span className="ll-sidebar-icon-slot">
        <AppIcon
          name="calendar-today"
          size={20}
          aria-hidden="true"
          focusable="false"
        />
      </span>
      <span className="ll-min-w-0 ll-flex-1 ll-truncate">
        {t("app.calendar")}
      </span>
      <TodayDate />
    </button>
  );
}

type SidebarProps = {
  hasTaskLists: boolean;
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
  onCloseDrawer: () => void;
  onOpenSettings: () => void;
  onCreateList: (name: string, background: string | null) => Promise<string>;
  onJoinList: (code: string) => Promise<void>;
};

function TaskListSidebarPanel({
  hasTaskLists,
  calendarActive,
  remindersActive,
  settingsActive,
  taskLists,
  onOpenCalendar,
  onOpenReminders,
  onReorderTaskList,
  selectedTaskListId,
  onSelectTaskList,
  onCloseDrawer,
  onOpenSettings,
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

  const taskListDndAccessibility = useMemo(
    () =>
      buildDndAccessibility(
        t,
        (id) => taskLists.find((taskList) => taskList.id === id)?.name ?? "",
        () => taskLists.map((taskList) => taskList.id),
      ),
    [t, taskLists],
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    if (event.canceled) return;
    const { source } = event.operation;
    if (!isSortable(source) || source.initialIndex === source.index) return;
    const draggedId = getStringId(source.id);
    const targetId = taskLists[source.index]?.id ?? null;
    if (draggedId && targetId) {
      await onReorderTaskList(draggedId, targetId);
      triggerHaptic("selection");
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
    <div className="ll-flex ll-h-full ll-flex-col ll-gap-3">
      <DrawerHeader>
        <h2 id="drawer-task-lists-title" className="ll-sr-only">
          {t("app.drawerTitle")}
        </h2>
        <div className="ll-sidebar-header">
          <span className="ll-sidebar-brand">
            <img
              src="/brand/logo.svg"
              alt=""
              aria-hidden="true"
              className="ll-sidebar-brand-logo"
            />
            {t("title")}
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            title={t("settings.title")}
            aria-label={t("settings.title")}
            aria-current={settingsActive ? "page" : undefined}
            data-vaul-no-drag
            className={clsx(ICON_BUTTON_CLASS, "ll-sidebar-settings")}
          >
            <AppIcon
              name="settings"
              size={22}
              aria-hidden="true"
              focusable="false"
            />
          </button>
        </div>
      </DrawerHeader>

      <nav aria-label={t("app.calendar")}>
        <CalendarEntryButton
          onOpen={onOpenCalendar}
          isActive={calendarActive}
        />
        <button
          type="button"
          onClick={onOpenReminders}
          aria-current={remindersActive ? "page" : undefined}
          className="ll-nav-row"
        >
          <span className="ll-sidebar-icon-slot">
            <AppIcon
              name="notifications"
              size={20}
              aria-hidden="true"
              focusable="false"
            />
          </span>
          <span className="ll-min-w-0 ll-flex-1 ll-truncate">
            {t("reminders.title")}
          </span>
        </button>
      </nav>

      <div className="ll-flex ll-min-h-0 ll-flex-1 ll-flex-col ll-overflow-y-auto">
        <p className="ll-sidebar-section-label">{t("app.drawerTitle")}</p>
        {hasTaskLists ? (
          <DragDropProvider
            sensors={SORTABLE_SENSORS}
            modifiers={SORTABLE_MODIFIERS}
            plugins={(defaults) => [...defaults, taskListDndAccessibility]}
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
                  onSelect={(taskListId) => {
                    onSelectTaskList(taskListId);
                    onCloseDrawer();
                  }}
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
        ) : (
          <TaskStateNotice
            icon="menu"
            titleKey="app.emptyState"
            hintKey="app.emptyStateHint"
          />
        )}

        <div className="ll-mt-3 ll-grid ll-grid-cols-2 ll-gap-2">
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
            <DialogContent title={t("app.createTaskList")}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleCreateList();
                }}
              >
                <div className="ll-mt-5 ll-flex ll-flex-col ll-gap-5">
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
                <DialogFooter>
                  <DialogClose asChild>
                    <button type="button" className={BUTTON_SECONDARY_CLASS}>
                      {t("app.cancel")}
                    </button>
                  </DialogClose>
                  <button
                    type="submit"
                    disabled={!createListInput.trim() || creatingList}
                    className={BUTTON_PRIMARY_CLASS}
                  >
                    {t("app.create")}
                  </button>
                </DialogFooter>
              </form>
            </DialogContent>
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
            <DialogContent
              title={t("app.joinListTitle")}
              description={t("app.joinListDescription")}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleJoinList();
                }}
              >
                <div className="ll-mt-5 ll-flex ll-flex-col ll-gap-5">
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
                <DialogFooter>
                  <DialogClose asChild>
                    <button
                      type="button"
                      disabled={joiningList}
                      className={BUTTON_SECONDARY_CLASS}
                    >
                      {t("app.cancel")}
                    </button>
                  </DialogClose>
                  <button
                    type="submit"
                    disabled={!joinListInput.trim() || joiningList || !isOnline}
                    className={BUTTON_PRIMARY_CLASS}
                  >
                    {joiningList ? t("app.joining") : t("app.join")}
                  </button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  );
}

function AppShellPage() {
  const { t, i18n } = useTranslation();
  const { authStatus, activeUid, isStartupSnapshotActive } = useSessionState();
  const isSessionActive =
    authStatus === "authenticated" ||
    (authStatus === "loading" && activeUid !== null);
  const user = useUser();
  const { settings, settingsStatus } = useSettingsState();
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
      window.location.replace("/");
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
    const updateLayout = () => {
      setIsWideLayout(window.innerWidth >= 1024);
    };

    updateLayout();
    window.addEventListener("resize", updateLayout);
    return () => {
      window.removeEventListener("resize", updateLayout);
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
    setActiveTaskAction(initializedState.activeTaskAction);
    setPendingInitialTaskListRoute(
      initializedState.pendingInitialTaskListRoute,
    );
  }, [isSessionActive]);

  const isSessionPending = !isSessionActive && authStatus === "loading";
  const isTaskListsHydrating =
    taskListOrderStatus !== "ready" ||
    (stateTaskLists.length === 0 && taskListDocsStatus === "loading");
  const hasResolvedTaskLists = !isTaskListsHydrating;
  const hasTaskLists = taskLists.length > 0;
  const selectedTaskList = taskLists.find(
    (taskList) => taskList.id === selectedTaskListId,
  );
  const firstTaskListId = taskLists[0]?.id ?? null;
  useDocumentTitle(
    currentView === "detail"
      ? selectedTaskList?.name
      : currentView === "settings"
        ? t("settings.title")
        : currentView === "licenses"
          ? t("settings.licenses.title")
          : currentView === "calendar"
            ? t("app.calendar")
            : currentView === "reminders"
              ? t("reminders.title")
              : t("app.drawerTitle"),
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
      className="ll-flex ll-flex-col ll-gap-3 ll-p-2"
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
  const openReminders = useCallback(
    (mode: "push" | "replace" = "replace") =>
      setViewState({ view: "reminders" }, isWideLayout ? "replace" : mode),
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
        openReminders("push");
      }
    };
    navigator.serviceWorker.addEventListener("message", handleMessage);
    return () =>
      navigator.serviceWorker.removeEventListener("message", handleMessage);
  }, [openReminders]);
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
  const openSettings = (mode: "push" | "replace" = "replace") =>
    setViewState({ view: "settings" }, isWideLayout ? "replace" : mode);
  const openLicenses = (mode: "push" | "replace" = "replace") =>
    setViewState({ view: "licenses" }, isWideLayout ? "replace" : mode);
  const openCalendar = useCallback(
    (mode: "push" | "replace" = "replace") =>
      setViewState({ view: "calendar" }, isWideLayout ? "replace" : mode),
    [isWideLayout, setViewState],
  );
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
      (currentView === "detail" ||
        currentView === "settings" ||
        currentView === "licenses" ||
        currentView === "calendar" ||
        currentView === "reminders")
    ) {
      window.history.back();
      return;
    }

    showTaskListsRoot();
  };

  useEffect(() => {
    if (!pendingInitialTaskListRoute) return;
    if (notificationTaskListRouteHandledRef.current) return;
    if (settingsStatus === "idle" || settingsStatus === "loading") return;

    const startupView = settings?.startupView ?? "taskList";
    if (startupView === "calendar") {
      previousViewRef.current = "calendar";
      openCalendar("push");
      return;
    }
    if (startupView === "taskLists") {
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
    pendingInitialTaskListRoute,
    selectedTaskListId,
    settings,
    settingsStatus,
    taskLists,
    openCalendar,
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

  useEffect(() => {
    if (activeTaskAction === null) {
      return;
    }
    const taskList = taskLists.find(
      (candidate) => candidate.id === activeTaskAction.taskListId,
    );
    if (!taskList) {
      setActiveTaskAction(null);
      return;
    }
    if (!taskList.tasks.some((task) => task.id === activeTaskAction.taskId)) {
      setActiveTaskAction(null);
      return;
    }
    if (currentView !== "detail" || selectedTaskListId !== taskList.id) {
      setActiveTaskAction(null);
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

    openTaskList(firstTaskListId);
  }, [
    awaitingTaskListId,
    currentView,
    firstTaskListId,
    hasResolvedTaskLists,
    hasTaskLists,
    openTaskList,
    selectedTaskList,
    selectedTaskListId,
    showTaskListsRoot,
  ]);

  const drawerPanel = (
    <TaskListSidebarPanel
      hasTaskLists={!isTaskListsHydrating && hasTaskLists}
      calendarActive={isWideLayout && currentView === "calendar"}
      remindersActive={isWideLayout && currentView === "reminders"}
      settingsActive={
        isWideLayout &&
        (currentView === "settings" || currentView === "licenses")
      }
      taskLists={taskLists}
      onOpenCalendar={() => openCalendar("push")}
      onOpenReminders={() => openReminders("push")}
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
      onCloseDrawer={() => {}}
      onOpenSettings={() => openSettings("push")}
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
  const isDetailOnColoredBackground =
    isSessionPending || (!hasStartupError && isTaskListsHydrating)
      ? isSkeletonOnColoredBackground
      : !hasStartupError &&
        Boolean(taskLists[selectedTaskListIndex]?.background);
  const systemBarBackground =
    isWideLayout || currentView !== "detail" || !isDetailOnColoredBackground
      ? null
      : isSessionPending || (!hasStartupError && isTaskListsHydrating)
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
          onScrollStart={() => {
            setIsCarouselScrolling(true);
            moveNewTaskFocusOnCarouselScrollRef.current =
              focusedNewTaskListId === selectedTaskListId;
          }}
          onScrollEnd={(index) => {
            setIsCarouselScrolling(false);
            const taskList = taskLists[index];
            if (moveNewTaskFocusOnCarouselScrollRef.current && taskList) {
              setFocusedNewTaskListId(taskList.id);
            }
            moveNewTaskFocusOnCarouselScrollRef.current = false;
          }}
          onIndexChange={(index) => {
            const taskList = taskLists[index];
            if (taskList) {
              openTaskList(taskList.id);
            }
          }}
          showIndicators={!isWideLayout}
          indicatorPosition="top"
          ariaLabel={t("app.taskListLocator.label")}
          getIndicatorLabel={(index, total) => {
            const taskList = taskLists[index];
            const position = t("a11y.listPosition", {
              index: index + 1,
              total,
            });
            return taskList ? `${taskList.name}, ${position}` : position;
          }}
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
                  onNewTaskInputFocusChange={(taskListId, isFocused) => {
                    setFocusedNewTaskListId((currentTaskListId) =>
                      isFocused
                        ? taskListId
                        : currentTaskListId === taskListId
                          ? null
                          : currentTaskListId,
                    );
                  }}
                  onActivate={openTaskList}
                  onSortingChange={setIsTaskSorting}
                  onDragInteractionChange={setIsTaskDragInteracting}
                  activeTaskActionTaskId={
                    !isStartupSnapshotActive &&
                    activeTaskAction?.taskListId === taskList.id
                      ? activeTaskAction.taskId
                      : null
                  }
                  onOpenTaskAction={openTaskAction}
                  onCloseTaskAction={closeTaskAction}
                  onDeleted={() => {
                    const remainingLists = stateTaskLists.filter(
                      (currentTaskList) =>
                        currentTaskList.id !== selectedTaskListId,
                    );
                    const nextTaskListId = remainingLists[0]?.id ?? null;
                    if (nextTaskListId) {
                      openTaskList(nextTaskListId);
                      return;
                    }

                    setSelectedTaskListId(null);
                    showTaskListsRoot();
                  }}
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
      isLoading={isSessionPending || isTaskListsHydrating}
      hasLoadError={hasStartupError}
      taskLists={taskLists}
      taskSettings={{
        autoSort: settings?.autoSort ?? true,
        language: normalizeLanguage(i18n.language),
        taskInsertPosition: settings?.taskInsertPosition ?? "top",
      }}
      defaultTaskListId={selectedTaskListId}
      onSelectTaskList={(taskListId) =>
        openTaskList(taskListId, isWideLayout ? "replace" : "push")
      }
    />
  );

  const taskListsRootContent = (
    <div className="ll-h-full ll-overflow-y-auto ll-bg-white-b ll-p-4 ll-safe-pb-4 ll-dark-bg-gray-900b">
      <h1 className="ll-sr-only">{t("app.drawerTitle")}</h1>
      {error ? <Alert variant="error">{error}</Alert> : null}
      {isSessionPending || isTaskListsHydrating
        ? taskListsPanelSkeleton
        : drawerPanel}
    </div>
  );

  if (authStatus === "unauthenticated") {
    return <Spinner fullPage />;
  }

  return (
    <div
      inert={isStartupSnapshotActive}
      className="ll-h-full ll-min-h-full ll-w-full ll-overflow-hidden ll-text-gray-900 ll-dark-text-gray-50"
    >
      <div
        className={clsx(
          "ll-flex ll-h-full",
          isWideLayout
            ? isRtl
              ? "ll-flex-row-reverse ll-items-start"
              : "ll-flex-row ll-items-start"
            : "ll-flex-col",
        )}
      >
        {isWideLayout ? (
          <aside className="ll-sticky ll-top-0 ll-w-360px ll-max-w-420px ll-shrink-0b ll-self-stretch">
            <div className="ll-flex ll-h-full ll-flex-col ll-overflow-y-auto ll-bg-white-b ll-p-4 ll-safe-pb-4 ll-dark-bg-gray-900b">
              {error ? (
                <Alert variant="error" className="ll-mb-3">
                  {error}
                </Alert>
              ) : null}
              {isSessionPending || isTaskListsHydrating
                ? taskListsPanelSkeleton
                : drawerPanel}
            </div>
          </aside>
        ) : null}

        <main
          id="main-content"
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
                  <SettingsView
                    showBackButton={false}
                    onOpenLicenses={() => openLicenses("replace")}
                  />
                </div>
              ) : currentView === "licenses" ? (
                <div className="ll-h-full ll-overflow-y-auto">
                  <LicensesView
                    onBack={() => openSettings("replace")}
                    showBackButton={true}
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
                    showBackButton={true}
                    onOpenLicenses={() => openLicenses("push")}
                  />
                </div>,
                "ll-bg-gray-50 ll-dark-bg-gray-950",
              )}
              {renderCompactPanel(
                "licenses",
                <div className="ll-h-full ll-overflow-y-auto">
                  <LicensesView
                    onBack={handleBackToTaskLists}
                    showBackButton={true}
                    compact={true}
                  />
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

// pages/login.tsx
type AuthTab = "signin" | "signup" | "reset";

const AUTH_PRIMARY_BUTTON_CLASS =
  "ll-inline-flex ll-w-full ll-items-center ll-justify-center ll-rounded-lg ll-bg-gray-900 ll-px-4 ll-py-2x5 ll-text-sm ll-font-semibold ll-text-gray-50 ll-shadow-sm ll-transition-colors ll-hover-opacity-90 ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-disabled-cursor-not-allowed ll-disabled-opacity-70 ll-dark-bg-gray-50 ll-dark-text-gray-900 ll-dark-focus-visible-outline-gray-300";

const AUTH_SECONDARY_BUTTON_CLASS =
  "ll-inline-flex ll-w-full ll-items-center ll-justify-center ll-rounded-lg ll-border ll-border-gray-300 ll-bg-white-b ll-px-4 ll-py-2x5 ll-text-sm ll-font-semibold ll-text-gray-900 ll-shadow-sm ll-transition-colors ll-hover-bg-gray-50 ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-disabled-cursor-not-allowed ll-disabled-opacity-70 ll-dark-border-gray-700 ll-dark-bg-gray-900b ll-dark-text-gray-50 ll-dark-hover-bg-gray-950 ll-dark-focus-visible-outline-gray-300";

type FormInputProps = {
  id: string;
  label: string;
  type: HTMLInputTypeAttribute;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled: boolean;
  placeholder: string;
  autoComplete?: string;
};

function FormInput({
  id,
  label,
  type,
  value,
  onChange,
  error,
  disabled,
  placeholder,
  autoComplete,
}: FormInputProps) {
  return (
    <div className="ll-flex ll-flex-col ll-gap-1">
      <label
        htmlFor={id}
        className="ll-text-sm ll-font-medium ll-text-gray-900 ll-dark-text-gray-50"
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className="ll-rounded-xl ll-border ll-border-gray-300 ll-bg-white ll-px-3 ll-py-2 ll-text-sm ll-text-gray-900 ll-shadow-sm ll-focus-border-gray-600 ll-focus-outline-none ll-focus-ring-2 ll-focus-ring-gray-300 ll-disabled-cursor-not-allowed ll-disabled-opacity-60 ll-dark-border-gray-700 ll-dark-bg-gray-900 ll-dark-text-gray-50 ll-dark-focus-border-gray-300 ll-dark-focus-ring-gray-700"
      />
      {error ? (
        <p
          id={`${id}-error`}
          className="ll-text-xs ll-text-red-600 ll-dark-text-red-400"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

function AuthPageLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="ll-min-h-screen ll-w-full ll-bg-gray-50 ll-text-gray-900 ll-dark-bg-gray-950 ll-dark-text-gray-50">
      <main
        id="main-content"
        tabIndex={-1}
        className="ll-mx-auto ll-flex ll-min-h-screen ll-w-full ll-max-w-xl ll-flex-col ll-justify-center ll-px-4 ll-py-10 ll-sm-px-6"
      >
        <div className="ll-w-full ll-rounded-24px ll-border ll-border-gray-300 ll-bg-white-b ll-p-6 ll-shadow-sm ll-dark-border-gray-700 ll-dark-bg-gray-900b ll-sm-p-8">
          <div className="ll-mb-6 ll-text-center">
            <h1 className="ll-font-display ll-text-2xl ll-font-semibold ll-tracking-tight ll-sm-text-3xl">
              {title}
            </h1>
          </div>
          {children}
        </div>
        <p className="ll-mt-6 ll-text-center ll-text-xs ll-text-gray-600 ll-dark-text-gray-300">
          {t("copyright")}
        </p>
      </main>
    </div>
  );
}

function LoginPage() {
  const { t, i18n } = useTranslation();
  const authStatus = useAuthStatus();
  const [activeTab, setActiveTab] = useState<AuthTab>("signin");
  useDocumentTitle(
    activeTab === "reset"
      ? t("auth.passwordReset.title")
      : t(`auth.tabs.${activeTab}`),
  );
  const signInTabRef = useRef<HTMLButtonElement>(null);
  const signUpTabRef = useRef<HTMLButtonElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const isOnline = useIsOnline();
  const [errors, setErrors] = useState<FormErrors>({});
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  useEffect(() => {
    if (authStatus === "authenticated" && !isProvisioning) {
      window.location.replace("/app/");
    }
  }, [authStatus, isProvisioning]);

  const handleAuthAction = async (
    e: SubmitEvent<HTMLFormElement>,
    action: () => Promise<void>,
    validationData: Parameters<typeof validateAuthForm>[0],
    setLoadingState: (loading: boolean) => void,
    rejectBlockedDomain = false,
  ) => {
    e.preventDefault();

    const newErrors = validateAuthForm(validationData, t, rejectBlockedDomain);
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setLoadingState(true);
    setErrors({});

    try {
      await action();
    } catch (error) {
      setErrors({
        general: resolveErrorMessage(error, t, "auth.error.general"),
      });
    } finally {
      setLoadingState(false);
    }
  };

  const handleSignIn = (e: SubmitEvent<HTMLFormElement>) => {
    void handleAuthAction(
      e,
      async () => {
        await signIn(email.trim(), password);
        log("login", { method: "email" });
      },
      { email, password },
      setLoading,
    );
  };

  const handleSignUp = (e: SubmitEvent<HTMLFormElement>) => {
    const resolvedLanguage = normalizeLanguage(i18n.language);
    void handleAuthAction(
      e,
      async () => {
        setIsProvisioning(true);
        try {
          await signUp(email.trim(), password, resolvedLanguage);
          log("sign_up", { method: "email" });
        } finally {
          setIsProvisioning(false);
        }
      },
      { email, password, confirmPassword, requirePasswordConfirm: true },
      setLoading,
      true,
    );
  };

  const handlePasswordReset = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    const newErrors = validateAuthForm({ email, password: "" }, t);
    if (newErrors.email) {
      setErrors({ email: newErrors.email });
      return;
    }

    setResetLoading(true);
    setErrors({});

    try {
      await sendPasswordResetEmail(
        email.trim(),
        normalizeLanguage(i18n.language),
      );
      setResetSent(true);
      logAppEvent("password_reset_email_sent");
    } catch (error) {
      setErrors({
        general: resolveErrorMessage(error, t, "auth.error.general"),
      });
    } finally {
      setResetLoading(false);
    }
  };

  const resetForm = () => {
    setPassword("");
    setConfirmPassword("");
    setErrors({});
    setResetSent(false);
  };

  const handleTabChange = (tab: AuthTab) => {
    setActiveTab(tab);
    resetForm();
  };

  const handleAuthTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    tab: "signin" | "signup",
  ) => {
    let nextTab: "signin" | "signup" | null = null;
    if (event.key === "Home") nextTab = "signin";
    if (event.key === "End") nextTab = "signup";
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      nextTab = tab === "signin" ? "signup" : "signin";
    }
    if (!nextTab) return;
    event.preventDefault();
    handleTabChange(nextTab);
    (nextTab === "signin" ? signInTabRef : signUpTabRef).current?.focus();
  };

  const tabButtonClass = (isActive: boolean) =>
    [
      "ll-inline-flex ll-w-full ll-items-center ll-justify-center ll-rounded-lg ll-px-3 ll-py-2 ll-text-sm ll-font-semibold ll-transition-colors ll-focus-visible-outline-1 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-focus-visible-outline-gray-300",
      isActive
        ? "ll-bg-white-b ll-text-gray-900 ll-shadow-sm ll-dark-bg-gray-900b ll-dark-text-gray-50"
        : "ll-text-gray-600 ll-hover-bg-white-70 ll-dark-text-gray-300 ll-dark-hover-bg-gray-900-60",
    ].join(" ");

  const primaryButtonClass = AUTH_PRIMARY_BUTTON_CLASS;
  const secondaryButtonClass = AUTH_SECONDARY_BUTTON_CLASS;
  const selectedLanguage = normalizeLanguage(
    i18n.resolvedLanguage ?? i18n.language,
  );

  return (
    <AuthPageLayout title={t("title")}>
      <div className="ll-mb-6 ll-flex ll-justify-end">
        <select
          value={selectedLanguage}
          onChange={(event) => void changeAppLanguage(event.target.value)}
          className="ll-rounded-md ll-border ll-border-gray-300 ll-bg-white-b ll-px-3 ll-py-2 ll-text-sm ll-text-gray-900 ll-outline-none ll-transition ll-focus-border-gray-600 ll-dark-border-gray-700 ll-dark-bg-gray-950 ll-dark-text-gray-50 ll-dark-focus-border-gray-300"
          aria-label={t("settings.language.title")}
        >
          {SUPPORTED_LANGUAGES.map((language) => (
            <option key={language} value={language}>
              {LANGUAGE_DISPLAY_NAMES[language]}
            </option>
          ))}
        </select>
      </div>

      {activeTab !== "reset" ? (
        <div
          className="ll-mb-6 ll-grid ll-grid-cols-2 ll-gap-2 ll-rounded-xl ll-bg-gray-50 ll-p-1 ll-dark-bg-gray-900b"
          role="tablist"
          aria-label={t("title")}
        >
          <button
            ref={signInTabRef}
            id="auth-tab-signin"
            type="button"
            role="tab"
            tabIndex={activeTab === "signin" ? 0 : -1}
            aria-selected={activeTab === "signin"}
            aria-controls="auth-panel-signin"
            className={tabButtonClass(activeTab === "signin")}
            onClick={() => handleTabChange("signin")}
            onKeyDown={(event) => handleAuthTabKeyDown(event, "signin")}
          >
            {t("auth.tabs.signin")}
          </button>
          <button
            ref={signUpTabRef}
            id="auth-tab-signup"
            type="button"
            role="tab"
            tabIndex={activeTab === "signup" ? 0 : -1}
            aria-selected={activeTab === "signup"}
            aria-controls="auth-panel-signup"
            className={tabButtonClass(activeTab === "signup")}
            onClick={() => handleTabChange("signup")}
            onKeyDown={(event) => handleAuthTabKeyDown(event, "signup")}
          >
            {t("auth.tabs.signup")}
          </button>
        </div>
      ) : null}

      {activeTab === "signin" && (
        <section
          id="auth-panel-signin"
          role="tabpanel"
          aria-labelledby="auth-tab-signin"
          className="ll-space-y-4"
        >
          <form onSubmit={handleSignIn} className="ll-space-y-4">
            <FormInput
              id="signin-email"
              label={t("auth.form.email")}
              type="email"
              value={email}
              onChange={setEmail}
              error={errors.email}
              disabled={loading}
              placeholder={t("auth.placeholder.email")}
              autoComplete="email"
            />
            <FormInput
              id="signin-password"
              label={t("auth.form.password")}
              type="password"
              value={password}
              onChange={setPassword}
              error={errors.password}
              disabled={loading}
              placeholder={t("auth.placeholder.password")}
              autoComplete="current-password"
            />
            {errors.general && <Alert variant="error">{errors.general}</Alert>}
            {isOnline ? null : <ConnectionRequiredNote className="" />}
            <button
              type="submit"
              disabled={loading || !isOnline}
              className={primaryButtonClass}
            >
              {loading ? t("auth.button.signingIn") : t("auth.button.signin")}
            </button>
          </form>
          <button
            type="button"
            onClick={() => handleTabChange("reset")}
            className={secondaryButtonClass}
          >
            {t("auth.button.forgotPassword")}
          </button>
        </section>
      )}

      {activeTab === "signup" && (
        <section
          id="auth-panel-signup"
          role="tabpanel"
          aria-labelledby="auth-tab-signup"
          className="ll-space-y-4"
        >
          <form onSubmit={handleSignUp} className="ll-space-y-4">
            <FormInput
              id="signup-email"
              label={t("auth.form.email")}
              type="email"
              value={email}
              onChange={setEmail}
              error={errors.email}
              disabled={loading}
              placeholder={t("auth.placeholder.email")}
              autoComplete="email"
            />
            <FormInput
              id="signup-password"
              label={t("auth.form.password")}
              type="password"
              value={password}
              onChange={setPassword}
              error={errors.password}
              disabled={loading}
              placeholder={t("auth.placeholder.password")}
              autoComplete="new-password"
            />
            <FormInput
              id="signup-confirm"
              label={t("auth.form.confirmPassword")}
              type="password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              error={errors.confirmPassword}
              disabled={loading}
              placeholder={t("auth.placeholder.password")}
              autoComplete="new-password"
            />
            {errors.general && <Alert variant="error">{errors.general}</Alert>}
            {isOnline ? null : <ConnectionRequiredNote className="" />}
            <button
              type="submit"
              disabled={loading || !isOnline}
              className={primaryButtonClass}
            >
              {loading ? t("auth.button.signingUp") : t("auth.button.signup")}
            </button>
          </form>
        </section>
      )}

      {activeTab === "reset" && (
        <section className="ll-space-y-4">
          <form onSubmit={handlePasswordReset} className="ll-space-y-4">
            {resetSent ? (
              <Alert variant="success">{t("auth.passwordReset.success")}</Alert>
            ) : (
              <>
                <p className="ll-text-sm ll-text-gray-600 ll-dark-text-gray-300">
                  {t("auth.passwordReset.instruction")}
                </p>
                <FormInput
                  id="reset-email"
                  label={t("auth.form.email")}
                  type="email"
                  value={email}
                  onChange={setEmail}
                  error={errors.email}
                  disabled={resetLoading}
                  placeholder={t("auth.placeholder.email")}
                  autoComplete="email"
                />
                {errors.general && (
                  <Alert variant="error">{errors.general}</Alert>
                )}
                {isOnline ? null : <ConnectionRequiredNote className="" />}
                <button
                  type="submit"
                  disabled={resetLoading || !isOnline}
                  className={primaryButtonClass}
                >
                  {resetLoading
                    ? t("auth.button.sending")
                    : t("auth.button.sendResetEmail")}
                </button>
              </>
            )}
          </form>
          <button
            type="button"
            onClick={() => handleTabChange("signin")}
            className={secondaryButtonClass}
          >
            {t("auth.button.backToSignIn")}
          </button>
        </section>
      )}
    </AuthPageLayout>
  );
}

// pages/sharecodes.tsx
function HistoryBackButton() {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => window.history.back()}
      className="ll-pressable ll-rounded-full ll-p-2 ll-text-gray-600 ll-hover-bg-gray-50 ll-dark-text-gray-300 ll-dark-hover-bg-gray-900"
      aria-label={t("common.back")}
    >
      <AppIcon name="arrow-back" className="ll-h-6 ll-w-6" />
    </button>
  );
}

function ShareCodePreviewPage() {
  const { t } = useTranslation();
  const user = useUser();
  const settings = useSettings();
  const { taskLists: ownTaskLists } = useTaskListIndexState();
  const [sharecode] = useState(() =>
    new URL(window.location.href).searchParams.get("code"),
  );
  const preview = useSharePreview(sharecode);
  const [addToOrderLoading, setAddToOrderLoading] = useState(false);
  const [addToOrderError, setAddToOrderError] = useState<string | null>(null);
  const [joinedTaskListId, setJoinedTaskListId] = useState<string | null>(null);
  const [activeTaskAction, setActiveTaskAction] = useState<string | null>(null);
  const isOnline = useIsOnline();
  const sharedTaskListId =
    preview.status === "ready" ? preview.taskListId : null;
  const ownTaskList =
    ownTaskLists.find((item) => item.id === sharedTaskListId) ?? null;
  const isMember = ownTaskList !== null;
  const taskList =
    ownTaskList ?? (preview.status === "ready" ? preview.taskList : null);
  const loading =
    preview.status === "loading" || (preview.status === "ready" && !taskList);
  const error =
    preview.status === "notFound"
      ? t("pages.sharecode.notFound")
      : preview.status === "error"
        ? isOnline
          ? t("pages.sharecode.error")
          : t("common.requiresConnection")
        : null;
  useDocumentTitle(taskList?.name ?? error);

  useEffect(() => {
    if (!sharedTaskListId) return;
    log("share", { method: "share_code", content_type: "task_list" });
  }, [sharedTaskListId]);

  const openShareTaskAction = (taskId: string) => {
    setActiveTaskAction(taskId);
    if (!sharedTaskListId) return;
    window.history.pushState(
      {
        ...(isRecord(window.history.state) ? window.history.state : {}),
        lightlistTaskActionTaskListId: sharedTaskListId,
        lightlistTaskActionTaskId: taskId,
      },
      "",
      window.location.href,
    );
  };
  const closeShareTaskAction = () => {
    setActiveTaskAction(null);
    if (readTaskActionHistoryState(window.history.state) !== null) {
      window.history.back();
    }
  };
  useEffect(() => {
    const handlePopState = () => {
      setActiveTaskAction(
        readTaskActionHistoryState(window.history.state)?.taskId ?? null,
      );
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const handleAddToOrder = async () => {
    if (!sharedTaskListId || !user || !sharecode) return;

    try {
      setAddToOrderLoading(true);
      setAddToOrderError(null);
      await addSharedTaskListToOrder(sharedTaskListId, sharecode);
      logAppEvent("share_code_join");
      setJoinedTaskListId(sharedTaskListId);
      setAddToOrderLoading(false);
    } catch (err) {
      setAddToOrderError(
        resolveErrorMessage(err, t, "pages.sharecode.addToOrderError"),
      );
      setAddToOrderLoading(false);
    }
  };

  useEffect(() => {
    if (!joinedTaskListId || ownTaskList?.id !== joinedTaskListId) return;
    window.location.assign(
      `/app/?taskListId=${encodeURIComponent(joinedTaskListId)}`,
    );
  }, [joinedTaskListId, ownTaskList]);

  if (error) {
    return (
      <div className="ll-flex ll-h-full ll-flex-col ll-bg-gray-50 ll-dark-bg-gray-950">
        <div className="ll-bg-white-b ll-p-4 ll-shadow-sm ll-dark-bg-gray-900b">
          <HistoryBackButton />
        </div>
        <main id={MAIN_CONTENT_ID} tabIndex={-1} className="ll-p-4">
          <h1 className="ll-sr-only">{t("title")}</h1>
          <Alert variant="error">{error}</Alert>
        </main>
      </div>
    );
  }

  if (loading || !taskList) return <Spinner fullPage />;

  return (
    <div className="ll-flex ll-h-full ll-flex-col ll-bg-gray-50 ll-dark-bg-gray-950">
      <header className="ll-flex ll-items-center ll-justify-between ll-border-b ll-border-gray-300 ll-bg-white-b ll-px-4 ll-py-3 ll-dark-border-gray-700 ll-dark-bg-gray-900b">
        <HistoryBackButton />
        {user && !isMember && (
          <button
            type="button"
            onClick={handleAddToOrder}
            disabled={addToOrderLoading || !isOnline}
            className={BUTTON_PRIMARY_CLASS}
          >
            {addToOrderLoading
              ? t("common.loading")
              : t("pages.sharecode.addToOrder")}
          </button>
        )}
      </header>

      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="ll-safe-pb ll-flex-1 ll-overflow-y-auto"
      >
        {addToOrderError && (
          <div className="ll-p-4 ll-pb-0">
            <Alert variant="error">{addToOrderError}</Alert>
          </div>
        )}
        {user && !isMember && !isOnline ? (
          <ConnectionRequiredNote className="ll-p-4 ll-pb-0" />
        ) : null}

        <div className="ll-mx-auto ll-min-h-full ll-w-full ll-max-w-3xl">
          <TaskListCard
            taskList={taskList}
            autoSort={settings?.autoSort ?? true}
            taskInsertPosition={settings?.taskInsertPosition ?? "top"}
            isActive={true}
            shouldFocusNewTaskInput={false}
            onNewTaskInputFocusChange={() => {}}
            canDeleteTaskList={isMember}
            canManageShareCode={isMember}
            canEditTasks={isMember}
            canAddReminders={false}
            activeTaskActionTaskId={activeTaskAction}
            onOpenTaskAction={(_, taskId) => openShareTaskAction(taskId)}
            onCloseTaskAction={closeShareTaskAction}
          />
        </div>
      </main>
    </div>
  );
}

const PAGE_COMPONENTS = {
  "404": NotFoundPage,
  "500": ServerErrorPage,
  app: AppShellPage,
  login: LoginPage,
  sharecodes: ShareCodePreviewPage,
} as const;

const pageKey = document.body.dataset.page;
const Page =
  (pageKey && PAGE_COMPONENTS[pageKey as keyof typeof PAGE_COMPONENTS]) ||
  PAGE_COMPONENTS["404"];

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Missing root element");
}

const warmUpStartupData = (): void => {
  const uid = readLastUid();
  if (!uid) {
    return;
  }
  const db = getDbInstance();
  void getDocFromCache(doc(db, "settings", uid)).catch(() => {});
  void getDocFromCache(doc(db, "taskListOrder", uid)).catch(() => {});
  void getMemberKey(uid)
    .then((memberKey) =>
      getDocsFromCache(getMemberTaskListsQuery(db, memberKey)),
    )
    .catch(() => {});
};

const loadAppData = pageKey === "app" || pageKey === "sharecodes";

if (loadAppData) {
  getAuthInstance();
  getDbInstance();
  warmUpStartupData();
}

const root = webBootstrapState.root ?? createRoot(rootElement);
webBootstrapState.root = root;

void changeAppLanguage(i18next.language).finally(() => {
  root.render(
    <StrictMode>
      <AppWrapper loadAppData={loadAppData}>
        <Page />
      </AppWrapper>
    </StrictMode>,
  );
});
