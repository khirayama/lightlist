import { StrictMode, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "@/styles/globals.css";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import { doc, getDocFromCache, getDocsFromCache } from "firebase/firestore";
import { getLanguageDirection, normalizeLanguage } from "./model";
import { changeAppLanguage, isAbortError } from "./i18n";
import {
  getAuthInstance,
  getDbInstance,
  getMemberKey,
  getMemberTaskListsQuery,
  logException,
  readLastUid,
  readStorageItem,
  registerWebNotificationDevice,
  releaseStaleWebNotificationToken,
  webBootstrapState,
} from "./firebase";
import {
  AppStateProvider,
  isAuthFreePage,
  useSessionState,
  useSettings,
} from "./state";
import {
  ErrorBoundary,
  MAIN_CONTENT_ID,
  NotFoundPage,
  OfflineNotice,
  ServerErrorPage,
  applyTheme,
  focusMainContent,
} from "./ui";
import { LoginPage, ShareCodePreviewPage } from "./auth";
import { AppShellPage } from "./app-shell";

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
      const theme =
        settingsRef.current?.theme ?? readStorageItem("lightlist.theme");
      if (theme !== "light" && theme !== "dark") {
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
            onClick={(event) => {
              // hash は画面の route に使うため、書き換えずにフォーカスだけを移す
              event.preventDefault();
              focusMainContent();
            }}
            className="ll-pointer-events-none ll-absolute ll-top-2 ll-z-2000 ll-translate-y-neg-16 ll-rounded-lg ll-bg-gray-900 ll-px-4 ll-py-2 ll-text-sm ll-font-semibold ll-text-gray-50 ll-opacity-0 ll-shadow-lg ll-transition ll-focus-pointer-events-auto ll-focus-translate-y-0 ll-focus-opacity-100 ll-focus-outline-2 ll-focus-outline-offset-2 ll-focus-outline-ring ll-dark-bg-gray-50 ll-dark-text-gray-900"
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

const PAGE_COMPONENTS = {
  "404": NotFoundPage,
  "500": ServerErrorPage,
  app: AppShellPage,
  login: LoginPage,
  sharecodes: ShareCodePreviewPage,
} as const;

const isPageKey = (key: string): key is keyof typeof PAGE_COMPONENTS =>
  Object.hasOwn(PAGE_COMPONENTS, key);

const pageKey = document.body.dataset.page ?? "";
const Page = isPageKey(pageKey) ? PAGE_COMPONENTS[pageKey] : NotFoundPage;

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
// 翻訳 chunk の取得を Firebase の初期化と重ねるため、先に読み込みを始める
const languageReady = changeAppLanguage(i18next.language);

if (loadAppData) {
  getAuthInstance();
  getDbInstance();
  warmUpStartupData();
}

const root = webBootstrapState.root ?? createRoot(rootElement);
webBootstrapState.root = root;

void languageReady.finally(() => {
  root.render(
    <StrictMode>
      <AppWrapper loadAppData={loadAppData}>
        <Page />
      </AppWrapper>
    </StrictMode>,
  );
});
