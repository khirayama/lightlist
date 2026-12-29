import { Fragment, useEffect, useId, useState, useMemo } from "react";
import type { ReactNode } from "react";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import {
  type Language,
  SUPPORTED_LANGUAGES,
  type Settings,
  type StartupView,
  type TaskInsertPosition,
  type Theme,
} from "./model";
import {
  type FormErrors,
  LANGUAGE_DISPLAY_NAMES,
  resolveErrorMessage,
} from "./i18n";
import {
  type NotificationSettingKey,
  logAppEvent,
  resolveNotificationError,
  setNotificationSetting,
  writeLastUid,
} from "./firebase";
import {
  API_TOKEN_NAME_MAX_LENGTH,
  type ApiTokenStore,
  MCP_ENDPOINT_URL,
  buildMcpClientExamples,
  createApiToken,
  changePassword,
  deleteAccount,
  deleteApiToken,
  fetchApiTokens,
  hasPendingWrites,
  sendEmailChangeVerification,
  signOut,
  updateSettings,
} from "./sync";
import {
  clearStartupSnapshot,
  supportsHaptics,
  useSessionState,
  useSettingsState,
} from "./state";
import {
  Alert,
  AppIcon,
  BUTTON_DANGER_CLASS,
  BUTTON_DESTRUCTIVE_CLASS,
  BUTTON_PRIMARY_CLASS,
  BUTTON_SECONDARY_CLASS,
  BackButton,
  ConfirmDialog,
  ConnectionRequiredNote,
  CopiedStatus,
  CopyLabel,
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  Spinner,
  focusAfterRender,
  focusInvalidField,
  leavePage,
  rememberFocus,
  useIsOnline,
  AppHeader,
  SwitchTrack,
} from "./ui";
import {
  FormInput,
  validateEmailChangeForm,
  validatePasswordChangeForm,
} from "./auth";

type SettingsViewProps = {
  onBack?: () => void;
  showBackButton?: boolean;
  onOpenLicenses?: () => void;
};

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
  const tokenInputId = useId();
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
    const restoreFocus = rememberFocus();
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
      restoreFocus();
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
    } catch (err) {
      setError(resolveErrorMessage(err, t, "auth.error.general"));
    } finally {
      setDeleteTarget(null);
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
          <CopiedStatus copied={copiedField !== null} />
          {createdToken ? (
            <div className="ll-flex ll-flex-col ll-gap-3">
              <p role="status" className="ll-m-0 ll-text-sm ll-muted-text">
                {t("settings.apiTokens.createdNotice")}
              </p>
              <div className="ll-flex ll-flex-col ll-gap-2">
                <label htmlFor={tokenInputId} className="ll-field-label">
                  {t("settings.apiTokens.tokenLabel")}
                </label>
                <div className="ll-flex ll-gap-2">
                  <input
                    id={tokenInputId}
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
                    <CopyLabel copied={copiedField === "token"} />
                  </button>
                </div>
              </div>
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
                          aria-label={`${copiedField === example.id ? t("common.copied") : t("common.copy")}, ${example.name}`}
                          className={BUTTON_SECONDARY_CLASS}
                        >
                          <CopyLabel copied={copiedField === example.id} />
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
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleCreate();
            }}
            className="ll-flex ll-flex-col ll-gap-2"
          >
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
                type="submit"
                disabled={pendingAction !== null || !isOnline}
                className={BUTTON_PRIMARY_CLASS}
              >
                {pendingAction === "create"
                  ? t("settings.apiTokens.creating")
                  : t("settings.apiTokens.create")}
              </button>
            </div>
            {isOnline ? null : <ConnectionRequiredNote className="" />}
          </form>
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
                      aria-label={`${t("settings.apiTokens.delete")}, ${displayName(apiToken)}`}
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

function SettingsSection({ children }: { children: ReactNode }) {
  return (
    <section className="ll-rounded-xl ll-bg-white-b ll-px-4 ll-py-3 ll-dark-bg-gray-900b">
      {children}
    </section>
  );
}

function SelectRow<T extends string>({
  disabled,
  id,
  label,
  onChange,
  options,
  value,
}: {
  disabled: boolean;
  id: string;
  label: string;
  onChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
}) {
  return (
    <label
      htmlFor={id}
      className={clsx(
        "ll-settings-row ll-transition ll-focus-within-outline-2 ll-focus-within-outline-offset-2 ll-focus-within-outline-ring",
        disabled && "ll-opacity-50",
      )}
    >
      <span className="ll-min-w-0 ll-flex-1">{label}</span>
      <span className="ll-settings-select-wrap">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(event) => {
            const option = options.find(
              (candidate) => candidate.value === event.target.value,
            );
            if (option) onChange(option.value);
          }}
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

function SettingsSwitchRow({
  name,
  title,
  description,
  checked,
  disabled,
  onChange,
}: {
  name: string;
  title: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={clsx(
        "ll-flex ll-cursor-pointer ll-items-center ll-justify-between ll-gap-4 ll-border-t ll-border-gray-300 ll-py-3 ll-transition ll-focus-within-outline-2 ll-focus-within-outline-offset-2 ll-focus-within-outline-ring ll-dark-border-gray-700",
        disabled && "ll-opacity-50",
      )}
    >
      <input
        type="checkbox"
        name={name}
        role="switch"
        aria-checked={checked}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
        className="ll-peer ll-sr-only"
      />
      <span className="ll-flex ll-flex-col ll-gap-0x5">
        <span className="ll-text-sm ll-font-medium ll-text-gray-900 ll-dark-text-gray-50">
          {title}
        </span>
        <span className="ll-text-xs ll-text-gray-600 ll-dark-text-gray-300">
          {description}
        </span>
      </span>
      <SwitchTrack checked={checked} />
    </label>
  );
}

function SettingsNavRow({
  id,
  children,
  onClick,
  disabled,
}: {
  id?: string;
  children: ReactNode;
  onClick?: () => void;
  disabled: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="ll-settings-row"
    >
      {children}
      <AppIcon
        name="chevron-right"
        size={20}
        className="ll-muted-icon"
        aria-hidden="true"
        focusable="false"
      />
    </button>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  disabled,
  autoComplete,
  autoFocus,
  errorId,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  autoComplete: "current-password" | "new-password";
  autoFocus?: boolean;
  errorId?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="ll-field-label ll-mb-1 ll-block">
        {label}
      </label>
      <input
        id={id}
        type="password"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        aria-invalid={Boolean(errorId)}
        aria-describedby={errorId}
        className="ll-field"
      />
    </div>
  );
}

function PasswordChangeForm({
  isOnline,
  isSubmitting,
  onSubmittingChange,
  onClose,
}: {
  isOnline: boolean;
  isSubmitting: boolean;
  onSubmittingChange: (isSubmitting: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const errorId = useId();
  const [isChanged, setIsChanged] = useState(false);
  const error = errors.password ?? errors.confirmPassword ?? errors.general;

  const handleSubmit = async (form: HTMLFormElement) => {
    if (isSubmitting) return;
    const validationErrors = validatePasswordChangeForm(
      { newPassword, confirmPassword },
      t,
    );
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      focusInvalidField(form);
      return;
    }
    const restoreFocus = rememberFocus();
    onSubmittingChange(true);
    try {
      await changePassword(currentPassword, newPassword);
      setIsChanged(true);
      logAppEvent("password_changed");
    } catch (err) {
      setErrors({ general: resolveErrorMessage(err, t, "auth.error.general") });
    } finally {
      onSubmittingChange(false);
      restoreFocus();
    }
  };

  if (isChanged) {
    return (
      <div className="ll-flex ll-flex-col ll-gap-3 ll-pb-3 ll-pt-1">
        <Alert variant="success">
          {t("settings.passwordChange.successMessage")}
        </Alert>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="ll-text-xs ll-text-gray-600 ll-underline ll-hover-text-gray-900 ll-dark-text-gray-300 ll-dark-hover-text-gray-50"
        >
          {t("common.close")}
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit(event.currentTarget);
      }}
      className="ll-flex ll-flex-col ll-gap-3 ll-pb-3 ll-pt-1"
    >
      <p className="ll-text-xs ll-text-gray-600 ll-dark-text-gray-300">
        {t("settings.passwordChange.description")}
      </p>
      {error && (
        <Alert id={errorId} variant="error">
          {error}
        </Alert>
      )}
      <PasswordField
        autoFocus
        id="current-password"
        label={t("settings.passwordChange.currentPasswordLabel")}
        value={currentPassword}
        onChange={setCurrentPassword}
        disabled={isSubmitting}
        autoComplete="current-password"
      />
      <PasswordField
        id="new-password"
        label={t("settings.passwordChange.newPasswordLabel")}
        value={newPassword}
        onChange={setNewPassword}
        errorId={errors.password ? errorId : undefined}
        disabled={isSubmitting}
        autoComplete="new-password"
      />
      <PasswordField
        id="confirm-new-password"
        label={t("settings.passwordChange.confirmPasswordLabel")}
        value={confirmPassword}
        onChange={setConfirmPassword}
        errorId={errors.confirmPassword ? errorId : undefined}
        disabled={isSubmitting}
        autoComplete="new-password"
      />
      <div className="ll-flex ll-justify-end ll-gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className={BUTTON_SECONDARY_CLASS}
        >
          {t("common.cancel")}
        </button>
        <button
          type="submit"
          disabled={
            isSubmitting ||
            !currentPassword ||
            !newPassword ||
            !confirmPassword ||
            !isOnline
          }
          className={BUTTON_PRIMARY_CLASS}
        >
          {isSubmitting
            ? t("settings.passwordChange.submitting")
            : t("settings.passwordChange.submitButton")}
        </button>
      </div>
    </form>
  );
}

export function SettingsView({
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
  const [emailChangePassword, setEmailChangePassword] = useState("");
  const [emailChangeErrors, setEmailChangeErrors] = useState<FormErrors>({});
  const emailChangeError = emailChangeErrors.email ?? emailChangeErrors.general;
  const [emailChangeSuccess, setEmailChangeSuccess] = useState(false);
  const [isChangingEmail, setIsChangingEmail] = useState(false);
  const [showPasswordChangeForm, setShowPasswordChangeForm] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isUpdatingNotifications, setIsUpdatingNotifications] = useState(false);
  const [showApiTokens, setShowApiTokens] = useState(false);
  const [apiTokensDialogKey, setApiTokensDialogKey] = useState(0);

  const updateSetting = (
    next: Partial<
      Pick<
        Settings,
        | "theme"
        | "language"
        | "taskInsertPosition"
        | "autoSort"
        | "hapticsEnabled"
        | "startupView"
      >
    >,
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
    const restoreFocus = rememberFocus();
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
      restoreFocus();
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
      writeLastUid(null);
      clearStartupSnapshot();
      logAppEvent("sign_out");
      leavePage("/");
    } catch (err) {
      setError(resolveErrorMessage(err, t, "auth.error.general"));
      setPendingAction(null);
    }
  };

  const handleDeleteAccount = async () => {
    if (pendingAction) {
      return;
    }

    const restoreFocus = rememberFocus();
    setPendingAction("deleteAccount");
    setError(null);

    try {
      setDeleteError(null);
      await deleteAccount(deletePassword);
      setDeletePassword("");
      setShowDeleteConfirm(false);
      writeLastUid(null);
      clearStartupSnapshot();
      logAppEvent("delete_account");
      leavePage("/");
    } catch (err) {
      setDeleteError(resolveErrorMessage(err, t, "auth.error.general"));
      setPendingAction(null);
      restoreFocus();
    }
  };

  const handleEmailChangeSubmit = async (form: HTMLFormElement) => {
    if (isChangingEmail) return;
    const errors = validateEmailChangeForm({ newEmail }, t);
    setEmailChangeErrors(errors);
    if (errors.email) {
      focusInvalidField(form);
      return;
    }
    const restoreFocus = rememberFocus();
    setIsChangingEmail(true);
    try {
      await sendEmailChangeVerification(newEmail.trim(), emailChangePassword);
      setEmailChangeSuccess(true);
      setNewEmail("");
      setEmailChangePassword("");
      logAppEvent("email_change_requested");
    } catch (err) {
      setEmailChangeErrors({
        general: resolveErrorMessage(err, t, "auth.error.general"),
      });
    } finally {
      setIsChangingEmail(false);
      restoreFocus();
    }
  };

  const handleEmailChangeClose = () => {
    setShowEmailChangeForm(false);
    setNewEmail("");
    setEmailChangePassword("");
    setEmailChangeErrors({});
    setEmailChangeSuccess(false);
    focusAfterRender("settings-email-change");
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
    isLoading ||
    pendingAction !== null ||
    isChangingEmail ||
    isChangingPassword;
  const notificationsDisabled =
    actionsDisabled || !isOnline || isUpdatingNotifications;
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
  const themeOptions = (["system", "light", "dark"] as const).map((value) => ({
    value,
    label: t(`settings.theme.${value}`),
  }));
  const taskInsertPositionOptions = (["top", "bottom"] as const).map(
    (value) => ({ value, label: t(`settings.taskInsertPosition.${value}`) }),
  );
  const startupViewOptions = (
    ["taskList", "calendar", "taskLists"] as const
  ).map((value) => ({ value, label: t(`settings.startupView.${value}`) }));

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

        {settingsStatus === "error" && (
          <Alert variant="error">{t("app.loadError")}</Alert>
        )}

        <SettingsSection>
          <div className="ll-flex ll-flex-col">
            <h2 className="ll-settings-heading">
              {t("settings.userInfo.title")}
            </h2>
            <div className="ll-flex ll-flex-col">
              <div className="ll-settings-row">
                {user ? (
                  <p className="ll-m-0 ll-min-w-0 ll-break-all">{user.email}</p>
                ) : (
                  <div className="ll-h-5 ll-w-48 ll-animate-pulse ll-rounded ll-bg-gray-300 ll-dark-bg-gray-700" />
                )}
              </div>
              <div className="ll-border-t ll-border-gray-300 ll-dark-border-gray-700" />
              {!showEmailChangeForm && (
                <SettingsNavRow
                  id="settings-email-change"
                  onClick={() => setShowEmailChangeForm(true)}
                  disabled={actionsDisabled || !isOnline}
                >
                  {t("settings.emailChange.title")}
                </SettingsNavRow>
              )}
              {!isOnline && <ConnectionRequiredNote />}
              {showEmailChangeForm && (
                <div className="ll-flex ll-flex-col ll-gap-3 ll-pb-3 ll-pt-1">
                  {emailChangeSuccess ? (
                    <Alert variant="success">
                      {t("settings.emailChange.successMessage")}
                    </Alert>
                  ) : (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void handleEmailChangeSubmit(event.currentTarget);
                      }}
                      className="ll-flex ll-flex-col ll-gap-3"
                    >
                      {emailChangeError && (
                        <Alert id="email-change-error" variant="error">
                          {emailChangeError}
                        </Alert>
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
                          autoFocus
                          type="email"
                          aria-invalid={Boolean(emailChangeErrors.email)}
                          aria-describedby={
                            emailChangeErrors.email
                              ? "email-change-error"
                              : undefined
                          }
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          disabled={isChangingEmail}
                          placeholder={t(
                            "settings.emailChange.newEmailPlaceholder",
                          )}
                          className="ll-field"
                        />
                      </div>
                      <PasswordField
                        id="email-change-password"
                        label={t(
                          "settings.passwordChange.currentPasswordLabel",
                        )}
                        value={emailChangePassword}
                        onChange={setEmailChangePassword}
                        disabled={isChangingEmail}
                        autoComplete="current-password"
                      />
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
                          type="submit"
                          disabled={
                            isChangingEmail ||
                            !newEmail.trim() ||
                            !emailChangePassword ||
                            !isOnline
                          }
                          className={BUTTON_PRIMARY_CLASS}
                        >
                          {isChangingEmail
                            ? t("settings.emailChange.submitting")
                            : t("settings.emailChange.submitButton")}
                        </button>
                      </div>
                    </form>
                  )}
                  {emailChangeSuccess && (
                    <button
                      type="button"
                      autoFocus
                      onClick={handleEmailChangeClose}
                      className="ll-text-xs ll-text-gray-600 ll-underline ll-hover-text-gray-900 ll-dark-text-gray-300 ll-dark-hover-text-gray-50"
                    >
                      {t("common.close")}
                    </button>
                  )}
                </div>
              )}
              <div className="ll-border-t ll-border-gray-300 ll-dark-border-gray-700" />
              {showPasswordChangeForm ? (
                <PasswordChangeForm
                  isOnline={isOnline}
                  isSubmitting={isChangingPassword}
                  onSubmittingChange={setIsChangingPassword}
                  onClose={() => {
                    setShowPasswordChangeForm(false);
                    focusAfterRender("settings-password-change");
                  }}
                />
              ) : (
                <SettingsNavRow
                  id="settings-password-change"
                  onClick={() => setShowPasswordChangeForm(true)}
                  disabled={actionsDisabled || !isOnline}
                >
                  {t("settings.passwordChange.title")}
                </SettingsNavRow>
              )}
              <div className="ll-border-t ll-border-gray-300 ll-dark-border-gray-700" />
              <SettingsNavRow
                onClick={() => {
                  setApiTokensDialogKey((key) => key + 1);
                  setShowApiTokens(true);
                }}
                disabled={actionsDisabled}
              >
                {t("settings.apiTokens.title")}
              </SettingsNavRow>
              <ApiTokensDialog
                key={apiTokensDialogKey}
                open={showApiTokens}
                onOpenChange={setShowApiTokens}
              />
            </div>
          </div>
        </SettingsSection>

        {settings || isLoading ? (
          <SettingsSection>
            <fieldset className="ll-flex ll-flex-col ll-gap-0">
              <legend className="ll-settings-heading">
                {t("settings.display.title")}
              </legend>
              <div className="ll-divide-y ll-divide-gray-300 ll-dark-divide-gray-700">
                {settings ? (
                  <>
                    <SelectRow
                      id="settings-theme"
                      label={t("settings.theme.title")}
                      value={settings.theme}
                      disabled={actionsDisabled}
                      options={themeOptions}
                      onChange={handleThemeChange}
                    />
                    <SelectRow
                      id="settings-language"
                      label={t("settings.language.title")}
                      value={settings.language}
                      disabled={actionsDisabled}
                      options={languageOptions}
                      onChange={handleLanguageChange}
                    />
                  </>
                ) : (
                  [
                    ["theme", t("settings.theme.title")],
                    ["language", t("settings.language.title")],
                  ].map(([key, label]) => (
                    <div key={key} className="ll-settings-row">
                      <span>{label}</span>
                      {skeletonSelect}
                    </div>
                  ))
                )}
              </div>
            </fieldset>
          </SettingsSection>
        ) : null}

        {settings || isLoading ? (
          <SettingsSection>
            <fieldset className="ll-flex ll-flex-col ll-gap-0">
              <legend className="ll-settings-heading">
                {t("settings.behavior.title")}
              </legend>
              <div className="ll-divide-y ll-divide-gray-300 ll-dark-divide-gray-700">
                {settings ? (
                  <>
                    <SelectRow
                      id="settings-startup-view"
                      label={t("settings.startupView.title")}
                      value={settings.startupView}
                      disabled={actionsDisabled}
                      options={startupViewOptions}
                      onChange={handleStartupViewChange}
                    />
                    <SelectRow
                      id="settings-task-insert-position"
                      label={t("settings.taskInsertPosition.title")}
                      value={settings.taskInsertPosition}
                      disabled={actionsDisabled}
                      options={taskInsertPositionOptions}
                      onChange={handleTaskInsertPositionChange}
                    />
                  </>
                ) : (
                  [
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
              <SettingsSwitchRow
                name="autoSort"
                title={t("settings.autoSort.title")}
                description={t("settings.autoSort.enable")}
                checked={settings?.autoSort ?? true}
                disabled={actionsDisabled}
                onChange={handleAutoSortChange}
              />
              {supportsHaptics() ? (
                <SettingsSwitchRow
                  name="hapticsEnabled"
                  title={t("settings.haptics.title")}
                  description={t("settings.haptics.enable")}
                  checked={settings?.hapticsEnabled ?? false}
                  disabled={actionsDisabled}
                  onChange={handleHapticsChange}
                />
              ) : null}
              <SettingsSwitchRow
                name="notifySharedListUpdates"
                title={t("settings.notifications.title")}
                description={t("settings.notifications.enable")}
                checked={settings?.notifySharedListUpdates ?? false}
                disabled={notificationsDisabled}
                onChange={(enabled) =>
                  void handleNotificationsChange(
                    "notifySharedListUpdates",
                    enabled,
                  )
                }
              />
              <SettingsSwitchRow
                name="notifyReminders"
                title={t("settings.reminderNotifications.title")}
                description={t("settings.reminderNotifications.enable")}
                checked={settings?.notifyReminders ?? false}
                disabled={notificationsDisabled}
                onChange={(enabled) =>
                  void handleNotificationsChange("notifyReminders", enabled)
                }
              />
              {!isOnline && <ConnectionRequiredNote />}
            </fieldset>
          </SettingsSection>
        ) : null}

        <SettingsSection>
          <div className="ll-flex ll-flex-col">
            <h2 className="ll-settings-heading">{t("settings.legal.title")}</h2>
            {(["openSource", "bundledAssets"] as const).map((key, index) => (
              <Fragment key={key}>
                {index > 0 ? (
                  <div className="ll-border-t ll-border-gray-300 ll-dark-border-gray-700" />
                ) : null}
                <SettingsNavRow
                  onClick={onOpenLicenses}
                  disabled={!onOpenLicenses}
                >
                  {t(`settings.licenses.${key}`)}
                </SettingsNavRow>
              </Fragment>
            ))}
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
                disabled={actionsDisabled}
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

export function LicensesView({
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
