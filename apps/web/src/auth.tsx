import { useEffect, useRef, useState } from "react";
import type {
  HTMLInputTypeAttribute,
  ReactNode,
  KeyboardEvent,
  SubmitEvent,
} from "react";
import type { TFunction } from "i18next";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { SUPPORTED_LANGUAGES, isRecord, normalizeLanguage } from "./model";
import {
  type FormErrors,
  LANGUAGE_DISPLAY_NAMES,
  changeAppLanguage,
  resolveErrorMessage,
} from "./i18n";
import { log, logAppEvent } from "./firebase";
import {
  type AuthFormData,
  type EmailChangeFormData,
  addSharedTaskListToOrder,
  sendPasswordResetEmail,
  signIn,
  signUp,
} from "./sync";
import {
  useAuthStatus,
  useSettings,
  useSharePreview,
  useTaskListIndexState,
  useUser,
} from "./state";
import {
  Alert,
  AppIcon,
  BUTTON_PRIMARY_CLASS,
  ConnectionRequiredNote,
  MAIN_CONTENT_ID,
  Spinner,
  useDocumentTitle,
  useIsOnline,
} from "./ui";
import { TaskListCard } from "./task-list";
import { readTaskActionHistoryState } from "./routes";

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

const validateEmailAddress = (
  value: string,
  t: TFunction<"translation">,
  rejectBlockedDomain: boolean,
): string | undefined => {
  const email = value.trim();
  if (!email) return t("auth.validation.email.required");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return t("auth.validation.email.invalid");
  }
  if (rejectBlockedDomain && isBlockedEmailDomain(email)) {
    return t("auth.validation.email.domainNotAllowed");
  }
  return undefined;
};

const validateAuthForm = (
  data: AuthFormData,
  t: TFunction<"translation">,
  rejectBlockedDomain = false,
): FormErrors => {
  const errors: FormErrors = {};
  const emailError = validateEmailAddress(data.email, t, rejectBlockedDomain);
  if (emailError) errors.email = emailError;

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

export const validateEmailChangeForm = (
  data: EmailChangeFormData,
  t: TFunction<"translation">,
): FormErrors => {
  const email = validateEmailAddress(data.newEmail, t, true);
  return email ? { email } : {};
};

export const validatePasswordChangeForm = (
  data: { newPassword: string; confirmPassword: string },
  t: TFunction<"translation">,
): FormErrors => {
  if (data.newPassword.length < 8) {
    return { password: t("auth.validation.password.tooShort") };
  }
  if (data.newPassword !== data.confirmPassword) {
    return { confirmPassword: t("auth.validation.confirmPassword.notMatch") };
  }
  return {};
};

type AuthTab = "signin" | "signup" | "reset";

const AUTH_PRIMARY_BUTTON_CLASS =
  "ll-inline-flex ll-w-full ll-items-center ll-justify-center ll-rounded-lg ll-bg-gray-900 ll-px-4 ll-py-2x5 ll-text-sm ll-font-semibold ll-text-gray-50 ll-shadow-sm ll-transition-colors ll-hover-opacity-90 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-disabled-cursor-not-allowed ll-disabled-opacity-70 ll-dark-bg-gray-50 ll-dark-text-gray-900 ll-dark-focus-visible-outline-gray-300";

const AUTH_SECONDARY_BUTTON_CLASS =
  "ll-inline-flex ll-w-full ll-items-center ll-justify-center ll-rounded-lg ll-border ll-border-gray-500 ll-bg-white-b ll-px-4 ll-py-2x5 ll-text-sm ll-font-semibold ll-text-gray-900 ll-shadow-sm ll-transition-colors ll-hover-bg-gray-50 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-disabled-cursor-not-allowed ll-disabled-opacity-70 ll-dark-border-gray-500 ll-dark-bg-gray-900b ll-dark-text-gray-50 ll-dark-hover-bg-gray-950 ll-dark-focus-visible-outline-gray-300";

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

export function FormInput({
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
        className="ll-rounded-xl ll-border ll-border-gray-500 ll-bg-white ll-px-3 ll-py-2 ll-text-sm ll-text-gray-900 ll-shadow-sm ll-focus-border-gray-600 ll-focus-outline-none ll-focus-ring-2 ll-focus-ring-gray-300 ll-disabled-cursor-not-allowed ll-disabled-opacity-60 ll-dark-border-gray-500 ll-dark-bg-gray-900 ll-dark-text-gray-50 ll-dark-focus-border-gray-300 ll-dark-focus-ring-gray-700"
      />
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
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
        id={MAIN_CONTENT_ID}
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

export function LoginPage() {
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
    event: KeyboardEvent<HTMLButtonElement>,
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
    clsx(
      "ll-inline-flex ll-w-full ll-items-center ll-justify-center ll-rounded-lg ll-px-3 ll-py-2 ll-text-sm ll-font-semibold ll-transition-colors ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-focus-visible-outline-gray-300",
      isActive
        ? "ll-bg-white-b ll-text-gray-900 ll-shadow-sm ll-dark-bg-gray-900b ll-dark-text-gray-50"
        : "ll-text-gray-600 ll-hover-bg-white-70 ll-dark-text-gray-300 ll-dark-hover-bg-gray-900-60",
    );
  const selectedLanguage = normalizeLanguage(
    i18n.resolvedLanguage ?? i18n.language,
  );

  return (
    <AuthPageLayout title={t("title")}>
      <div className="ll-mb-6 ll-flex ll-justify-end">
        <select
          value={selectedLanguage}
          onChange={(event) => void changeAppLanguage(event.target.value)}
          className="ll-rounded-md ll-border ll-border-gray-500 ll-bg-white-b ll-px-3 ll-py-2 ll-text-sm ll-text-gray-900 ll-outline-none ll-transition ll-focus-border-gray-600 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-border-gray-500 ll-dark-bg-gray-950 ll-dark-text-gray-50 ll-dark-focus-border-gray-300 ll-dark-focus-visible-outline-gray-300"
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
          className="ll-mb-6 ll-grid ll-grid-cols-2 ll-gap-2 ll-rounded-xl ll-bg-gray-50 ll-p-1 ll-dark-bg-gray-950"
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
            aria-controls={
              activeTab === "signin" ? "auth-panel-signin" : undefined
            }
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
            aria-controls={
              activeTab === "signup" ? "auth-panel-signup" : undefined
            }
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
              className={AUTH_PRIMARY_BUTTON_CLASS}
            >
              {loading ? t("auth.button.signingIn") : t("auth.button.signin")}
            </button>
          </form>
          <button
            type="button"
            onClick={() => handleTabChange("reset")}
            className={AUTH_SECONDARY_BUTTON_CLASS}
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
              className={AUTH_PRIMARY_BUTTON_CLASS}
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
                  className={AUTH_PRIMARY_BUTTON_CLASS}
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
            className={AUTH_SECONDARY_BUTTON_CLASS}
          >
            {t("auth.button.backToSignIn")}
          </button>
        </section>
      )}
    </AuthPageLayout>
  );
}

function HistoryBackButton() {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) {
          window.history.back();
        } else {
          window.location.assign("/app/");
        }
      }}
      className="ll-pressable ll-rounded-full ll-p-2 ll-text-gray-600 ll-hover-bg-gray-50 ll-focus-visible-outline-2 ll-focus-visible-outline-offset-2 ll-focus-visible-outline-gray-600 ll-dark-text-gray-300 ll-dark-hover-bg-gray-900 ll-dark-focus-visible-outline-gray-300"
      aria-label={t("common.back")}
    >
      <AppIcon
        name="arrow-back"
        className="ll-h-6 ll-w-6"
        aria-hidden="true"
        focusable="false"
      />
    </button>
  );
}

const NOOP = () => {};

export function ShareCodePreviewPage() {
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

    setAddToOrderLoading(true);
    setAddToOrderError(null);
    try {
      await addSharedTaskListToOrder(sharedTaskListId, sharecode);
      logAppEvent("share_code_join");
      setJoinedTaskListId(sharedTaskListId);
    } catch (err) {
      setAddToOrderError(
        resolveErrorMessage(err, t, "pages.sharecode.addToOrderError"),
      );
    } finally {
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
            isActive
            shouldFocusNewTaskInput={false}
            onNewTaskInputFocusChange={NOOP}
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
