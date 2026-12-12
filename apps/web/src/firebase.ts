import type { Root } from "react-dom/client";
import type { TFunction } from "i18next";
import { FirebaseError, getApps, initializeApp } from "firebase/app";
import type { FirebaseApp } from "firebase/app";
import type { Analytics } from "firebase/analytics";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
} from "firebase/auth";
import type { Auth } from "firebase/auth";
import {
  CACHE_SIZE_UNLIMITED,
  collection,
  deleteField,
  disableNetwork,
  doc,
  enableNetwork,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import type {
  Firestore,
  FirestoreError,
  SnapshotMetadata,
} from "firebase/firestore";
import { type Settings, isRecord } from "./model";
import { resolveErrorMessage } from "./i18n";

export type User = {
  uid: string;
  email: string | null;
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

export const webBootstrapState =
  globalThis.__LIGHTLIST_WEB_BOOTSTRAP__ ??
  (globalThis.__LIGHTLIST_WEB_BOOTSTRAP__ = {});

let cachedAuth: Auth | null = webBootstrapState.auth ?? null;

let cachedDb: Firestore | null = webBootstrapState.db ?? null;

const getApp = (): FirebaseApp =>
  getApps()[0] ??
  initializeApp({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  });

const WEB_NOTIFICATION_DEVICE_ID_KEY = "lightlist.notificationDeviceId";

const WEB_NOTIFICATION_TOKEN_OWNER_KEY = "lightlist.notificationTokenOwnerUid";

let webNotificationTokenIssued = false;

let webNotificationTokenRelease: Promise<void> | null = null;

export function readStorageItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorageItem(key: string, value: string | null): boolean {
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

export function releaseStaleWebNotificationToken(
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

export function resolveWebNotificationToken(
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
    const handleStateChange = () => {
      if (worker.state === "activated") {
        clearTimeout(timer);
        worker.removeEventListener("statechange", handleStateChange);
        resolve();
      } else if (worker.state === "redundant") {
        clearTimeout(timer);
        worker.removeEventListener("statechange", handleStateChange);
        reject(new Error("notification-unavailable"));
      }
    };
    const timer = setTimeout(() => {
      worker.removeEventListener("statechange", handleStateChange);
      reject(new Error("notification-unavailable"));
    }, 10000);
    worker.addEventListener("statechange", handleStateChange);
  });
}

export type NotificationSettingKey =
  "notifySharedListUpdates" | "notifyReminders";

export async function registerWebNotificationDevice(
  uid: string,
  options: {
    requestPermission: boolean;
    registeredToken?: string;
    enable?: NotificationSettingKey;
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
  await updateDoc(doc(getDbInstance(), "settings", uid), {
    [`notificationDevices.${deviceId}`]: {
      token,
      platform: "web",
      updatedAt: Date.now(),
    },
    ...(options.enable
      ? { [options.enable]: true, updatedAt: Date.now() }
      : {}),
  });
}

export async function unregisterWebNotificationDevice(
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

export async function setNotificationSetting(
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
  await updateDoc(doc(getDbInstance(), "settings", uid), {
    [key]: false,
    ...(otherEnabled ? {} : { notificationDevices: {} }),
    updatedAt: Date.now(),
  });
}

export const resolveNotificationError = (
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

export const getAuthInstance = (): Auth => {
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

export const getDbInstance = (): Firestore => {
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

type FirebaseAnalyticsModule = typeof import("firebase/analytics");

let analyticsModulePromise: Promise<FirebaseAnalyticsModule> | null = null;

const getAnalyticsModule = () => {
  analyticsModulePromise ??= import("firebase/analytics");
  return analyticsModulePromise;
};

let analyticsInstancePromise: Promise<Analytics | null> | null = null;

const initializeAnalyticsInstance = async (): Promise<Analytics | null> => {
  const { getAnalytics, initializeAnalytics, isSupported } =
    await getAnalyticsModule();
  const app = getApps()[0];
  let analytics: Analytics | null = null;
  if (app && (await isSupported())) {
    // 自動 page_view は共有コードや共有リスト名を page_location / page_title へ載せるため送らない
    try {
      analytics = initializeAnalytics(app, {
        config: { send_page_view: false },
      });
    } catch {
      analytics = getAnalytics(app);
    }
  }
  webBootstrapState.analytics = analytics;
  return analytics;
};

const getAnalyticsInstance = async (): Promise<Analytics | null> => {
  if (webBootstrapState.analytics !== undefined) {
    return webBootstrapState.analytics;
  }
  analyticsInstancePromise ??= initializeAnalyticsInstance().catch(
    (error: unknown) => {
      analyticsInstancePromise = null;
      throw error;
    },
  );
  return analyticsInstancePromise;
};

export const log = async (
  eventName: string,
  params?: Record<string, unknown>,
) => {
  try {
    if (import.meta.env.DEV) {
      console.log("[analytics]", eventName, Object.keys(params ?? {}));
    }
    const analytics = await getAnalyticsInstance();
    if (!analytics) return;
    const { logEvent } = await getAnalyticsModule();
    logEvent(analytics, eventName, params);
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn("[analytics] unavailable", getErrorCategory(error));
    }
  }
};

export const logAppEvent = (
  eventName: string,
  params?: Record<string, unknown>,
) => log(`app_${eventName}`, params);

const getErrorCategory = (error: unknown): string => {
  if (error instanceof FirebaseError) return error.code;
  if (error instanceof DOMException) {
    switch (error.name) {
      case "AbortError":
      case "NotAllowedError":
      case "QuotaExceededError":
      case "SecurityError":
      case "TimeoutError":
        return error.name;
      default:
        return "DOMException";
    }
  }
  if (error instanceof TypeError) return "TypeError";
  if (error instanceof RangeError) return "RangeError";
  if (error instanceof SyntaxError) return "SyntaxError";
  if (error instanceof ReferenceError) return "ReferenceError";
  return error instanceof Error ? "Error" : "unknown";
};

export const reportError = (operation: string, error: unknown) => {
  console.error(`[${operation}]`, getErrorCategory(error));
  void logException(operation, error);
};

export const logException = (operation: string, error?: unknown) =>
  logAppEvent("exception", {
    operation,
    ...(error === undefined ? {} : { error_category: getErrorCategory(error) }),
  });

type SyncListenerSource =
  "settings" | "task_list_order" | "task_lists" | "share_preview" | "reminders";

const logSyncListenerError = (
  source: SyncListenerSource,
  errorCategory: string,
) =>
  logAppEvent("sync_listener_error", { source, error_category: errorCategory });

const isRetryableFirestoreListenerError = (
  error: FirestoreError,
  authIsLoading = false,
): boolean =>
  ["aborted", "deadline-exceeded", "internal", "unavailable"].includes(
    error.code,
  ) ||
  (authIsLoading && error.code === "permission-denied");

export type RetryingListener = { markHealthy: () => void; dispose: () => void };

export function listenWithRetry({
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

const LAST_UID_STORAGE_KEY = "lightlist.lastUid";

export const readLastUid = (): string | null =>
  readStorageItem(LAST_UID_STORAGE_KEY);

export const writeLastUid = (uid: string | null): void => {
  writeStorageItem(LAST_UID_STORAGE_KEY, uid || null);
};

const MEMBER_KEY_PREFIX = "lightlist-member:";

const memberKeyRequests = new Map<string, Promise<string>>();

export const getMemberKey = (uid: string): Promise<string> => {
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

// cache だけの snapshot や未送信の書き込みを含む snapshot は、サーバーとの同期を示さない
export const isServerSnapshot = (snapshot: { metadata: SnapshotMetadata }) =>
  !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;

export const getMemberTaskListsQuery = (db: Firestore, memberKey: string) =>
  query(
    collection(db, "taskLists"),
    where("memberKeys", "array-contains", memberKey),
  );
