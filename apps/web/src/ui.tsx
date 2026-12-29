import {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  Children,
  isValidElement,
  useLayoutEffect,
} from "react";
import type { ReactNode, SVGProps, ComponentProps } from "react";
import type { TFunction } from "i18next";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import clsx from "clsx";
import { useTranslation, withTranslation } from "react-i18next";
import type { WithTranslation } from "react-i18next";
import type { Locale } from "date-fns";
import { RestrictToVerticalAxis } from "@dnd-kit/abstract/modifiers";
import type { UniqueIdentifier } from "@dnd-kit/abstract";
import { Accessibility, PointerActivationConstraints } from "@dnd-kit/dom";
import { KeyboardSensor, PointerSensor } from "@dnd-kit/react";
import type {
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
} from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import { DayButton as DayPickerDayButton, DayPicker } from "react-day-picker";
import type { DayButtonProps } from "react-day-picker";
import {
  type Language,
  type Theme,
  formatDate,
  getLanguageDirection,
  isRecord,
  normalizeLanguage,
} from "./model";
import { logException, reportError, writeStorageItem } from "./firebase";
import { syncFailureListeners } from "./sync";

export const SORTABLE_SENSORS = [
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

export const TASK_SORTABLE_SENSORS = [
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

export const SORTABLE_MODIFIERS = [RestrictToVerticalAxis];

export function buildDndAccessibility(
  t: TFunction,
  getName: (id: string) => string,
): ReturnType<typeof Accessibility.configure> {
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
        if (!source || !isSortable(target)) return undefined;
        return t("a11y.dragOver", {
          item: getName(String(source.id)),
          position: target.index + 1,
        });
      },
      dragend: ({ operation, canceled }: DragEndEvent) => {
        const source = operation.source;
        if (!source) return undefined;
        if (canceled) {
          return t("a11y.dragCancel", { item: getName(String(source.id)) });
        }
        const target = operation.target;
        if (!isSortable(target)) return undefined;
        return t("a11y.dragEnd", {
          item: getName(String(source.id)),
          position: target.index + 1,
        });
      },
    },
  });
}

export const MAIN_CONTENT_ID = "main-content";

export const focusMainContent = () =>
  document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });

const focusFirstAvailable = (candidates: readonly (HTMLElement | null)[]) => {
  for (const candidate of candidates) {
    candidate?.focus();
    if (candidate && document.activeElement === candidate) return;
  }
  focusMainContent();
};

export const focusAfterRender = (id: string) =>
  requestAnimationFrame(() => document.getElementById(id)?.focus());

export const focusInvalidField = (form: HTMLFormElement) =>
  requestAnimationFrame(() =>
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
  );

const getActiveElement = (): HTMLElement | null => {
  const { activeElement } = document;
  return activeElement instanceof HTMLElement && activeElement !== document.body
    ? activeElement
    : null;
};

const getParentDialog = (element: HTMLElement | null) =>
  element?.closest<HTMLElement>('[role="dialog"]') ?? null;

// 処理中に無効化・削除される部品のフォーカスを、処理の後に戻す
export const rememberFocus = () => {
  const focused = getActiveElement();
  const dialog = getParentDialog(focused);
  return () =>
    requestAnimationFrame(() => {
      if (focused && !getActiveElement()) {
        focusFirstAvailable([focused, dialog]);
      }
    });
};

// 行が消えるときにフォーカスを移す先（次の行、なければ前の行の checkbox）
export const getAdjacentRowControl = (row: Element): HTMLElement | null => {
  const controls = [
    ...(row.parentElement?.querySelectorAll<HTMLElement>(
      'input[type="checkbox"]',
    ) ?? []),
  ];
  const index = controls.findIndex((control) => row.contains(control));
  return controls[index + 1] ?? controls[index - 1] ?? null;
};

export const applyTheme = (theme: Theme) => {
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
          <button
            type="button"
            onClick={onAction}
            className={ERROR_PAGE_ACTION_CLASS}
          >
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

  public componentDidCatch(error: Error) {
    reportError("error_boundary", error);
  }

  public render() {
    const { t, children } = this.props;

    if (this.state.hasError) {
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

export const ErrorBoundary = withTranslation()(ErrorBoundaryBase);

const onlineListeners = new Set<() => void>();
let currentOnline = navigator.onLine;
let onlineListenerRegistered = false;

const handleOnlineStatusChange = () => {
  const next = navigator.onLine;
  if (next === currentOnline) return;
  currentOnline = next;
  for (const listener of onlineListeners) listener();
};

export function useIsOnline() {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    currentOnline = navigator.onLine;
    setIsOnline(currentOnline);
    const update = () => setIsOnline(currentOnline);
    onlineListeners.add(update);
    if (!onlineListenerRegistered) {
      onlineListenerRegistered = true;
      window.addEventListener("online", handleOnlineStatusChange);
      window.addEventListener("offline", handleOnlineStatusChange);
    }
    return () => {
      onlineListeners.delete(update);
      if (onlineListeners.size === 0 && onlineListenerRegistered) {
        onlineListenerRegistered = false;
        window.removeEventListener("online", handleOnlineStatusChange);
        window.removeEventListener("offline", handleOnlineStatusChange);
      }
    };
  }, []);

  return isOnline;
}

export function ConnectionRequiredNote({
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

export function OfflineNotice() {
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

export type AppIconName =
  | "menu"
  | "menu-open"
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

const ICON_PATHS: Record<AppIconName, string> = {
  menu: "M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z",
  "menu-open":
    "M3 18h13v-2H3v2zm0-5h10v-2H3v2zm0-7v2h13V6H3zm18 9.59L17.42 12 21 8.41 19.59 7l-5 5 5 5L21 15.59z",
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
  id?: string;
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

export function Alert({ id, children, variant, className }: AlertProps) {
  const isError = variant === "error";

  return (
    <div
      id={id}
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

export const AppIcon = ({
  name,
  size = 24,
  color = "currentColor",
  ...props
}: SVGProps<SVGSVGElement> & {
  name: AppIconName;
  size?: string | number;
  color?: string;
}) => {
  const shouldMirrorArrow =
    (name === "arrow-back" ||
      name === "chevron-right" ||
      name === "menu-open") &&
    document.documentElement.dir.toLowerCase() === "rtl";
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
      <path d={ICON_PATHS[name]} />
    </svg>
  );
};

export function Spinner({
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
  preview?: string;
};

function ColorPicker({
  colors,
  selectedColor,
  onSelect,
  labelId,
}: {
  colors: readonly ColorOption[];
  selectedColor: string | null;
  onSelect: (color: string | null) => void;
  labelId: string;
}) {
  const { t } = useTranslation();
  const groupName = useId();
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      className="ll-flex ll-flex-wrap ll-gap-1"
    >
      {colors.map((color) => {
        const colorNameKey: ColorNameKey | undefined =
          color.value === null
            ? "taskList.backgroundNoneShort"
            : COLOR_NAME_KEYS[color.value];
        const previewColor =
          color.preview ?? color.value ?? "var(--tasklist-theme-bg)";

        return (
          <label key={color.value ?? "none"} className="ll-color-swatch">
            <input
              type="radio"
              name={groupName}
              checked={selectedColor === color.value}
              aria-label={
                colorNameKey ? t(colorNameKey) : (color.value ?? undefined)
              }
              onChange={() => onSelect(color.value)}
            />
            <span
              aria-hidden="true"
              className="ll-color-swatch-dot"
              data-empty={color.value === null ? "true" : undefined}
              style={{ backgroundColor: previewColor }}
            />
          </label>
        );
      })}
    </div>
  );
}

export function TaskListFields({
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
  const colorLabelId = useId();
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
        <span id={colorLabelId} className="ll-field-label">
          {t("taskList.selectColor")}
        </span>
        <ColorPicker
          colors={COLORS}
          selectedColor={background}
          onSelect={onBackgroundChange}
          labelId={colorLabelId}
        />
      </div>
    </>
  );
}

const openDialogClosers: { current: () => void }[] = [];

let isDialogHistoryTraversing = false;

let isDialogHistorySyncScheduled = false;

let leavingUrl: string | null = null;

// dialog を閉じるときの history.go はページ遷移を取り消すため、遷移を決めた後は履歴を戻さない
export const leavePage = (url: string) => {
  leavingUrl = url;
  if (!isDialogHistoryTraversing) window.location.replace(url);
};

export const getDialogHistoryDepth = (state: unknown): number => {
  const depth = isRecord(state) ? state.lightlistSheetDepth : undefined;
  return typeof depth === "number" && Number.isInteger(depth) && depth > 0
    ? depth
    : 0;
};

const syncDialogHistory = () => {
  isDialogHistorySyncScheduled = false;
  if (isDialogHistoryTraversing || leavingUrl !== null) return;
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
  if (leavingUrl !== null) {
    window.location.replace(leavingUrl);
    return;
  }
  openDialogClosers
    .slice(getDialogHistoryDepth(window.history.state))
    .reverse()
    .forEach((closer) => closer.current());
  scheduleDialogHistorySync();
});

export function useRetainedWhileClosing<T>(value: T | null): {
  shown: T | null;
  openKey: number;
} {
  const isOpen = value !== null;
  const [retained, setRetained] = useState(value);
  const [opening, setOpening] = useState({ isOpen, key: 0 });
  if (value !== null && value !== retained) {
    setRetained(value);
  }
  if (isOpen !== opening.isOpen) {
    setOpening({ isOpen, key: isOpen ? opening.key + 1 : opening.key });
  }
  return { shown: value ?? retained, openKey: opening.key };
}

export function Dialog({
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
      const index = openDialogClosers.indexOf(closer);
      if (index >= 0) {
        openDialogClosers.splice(index, 1);
      }
      scheduleDialogHistorySync();
    };
  }, [open]);
  return (
    <DialogPrimitive.Root {...props} open={open} onOpenChange={onOpenChange} />
  );
}

export const DialogTrigger = DialogPrimitive.Trigger;

export const DialogClose = DialogPrimitive.Close;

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

let latestDialogOpeners: readonly HTMLElement[] = [];

// Radix は Trigger のない dialog を閉じてもフォーカスを戻さない。autoFocus が動く前の render 中に起点を記録し、
// 起点が消えていれば、それを含んでいた dialog とその起点へ順にさかのぼる
function DialogPanel(props: ComponentProps<typeof DialogPrimitive.Content>) {
  const [openers] = useState<readonly HTMLElement[]>(() => {
    const opener = getActiveElement();
    if (!opener) return [];
    const dialog = getParentDialog(opener);
    return dialog ? [opener, dialog, ...latestDialogOpeners] : [opener];
  });
  useLayoutEffect(() => {
    latestDialogOpeners = openers;
  }, [openers]);
  return (
    <DialogPrimitive.Content
      {...props}
      onCloseAutoFocus={(event) => {
        if (openers.length === 0) return;
        event.preventDefault();
        if (!getActiveElement()) focusFirstAvailable(openers);
      }}
    />
  );
}

type DialogPanelProps = ComponentProps<typeof DialogPrimitive.Content> & {
  title: ReactNode;
  description?: ReactNode;
};

export function DialogContent({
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
      <DialogPanel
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
      </DialogPanel>
    </DialogPrimitive.Portal>
  );
}

export function ActionSheetContent({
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
      <DialogPanel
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
      </DialogPanel>
    </DialogPrimitive.Portal>
  );
}

export function DialogFooter({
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

export const BUTTON_PRIMARY_CLASS = "ll-pressable ll-btn ll-btn-primary";

export const BUTTON_SECONDARY_CLASS = "ll-pressable ll-btn ll-btn-secondary";

export const BUTTON_GHOST_CLASS = "ll-pressable ll-btn ll-btn-ghost";

export const BUTTON_TONAL_CLASS = "ll-pressable ll-btn ll-btn-tonal";

export const BUTTON_DANGER_CLASS = "ll-pressable ll-btn ll-btn-danger";

export const BUTTON_DESTRUCTIVE_CLASS =
  "ll-pressable ll-btn ll-btn-destructive";

export const ICON_BUTTON_CLASS = "ll-pressable ll-icon-btn";

export function BackButton({ onBack }: { onBack?: () => void }) {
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

export function ConfirmDialog({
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

export function CopiedStatus({ copied }: { copied: boolean }) {
  const { t } = useTranslation();
  return (
    <span role="status" className="ll-sr-only">
      {copied ? t("common.copied") : null}
    </span>
  );
}

export function useDocumentTitle(pageTitle: string | null | undefined) {
  const { t } = useTranslation();

  useEffect(() => {
    const appTitle = t("title");
    document.title = pageTitle ? `${pageTitle} - ${appTitle}` : appTitle;
  }, [pageTitle, t]);
}

export function NotFoundPage() {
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

export function ServerErrorPage() {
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

export const resolveTaskListBackground = (background: string | null): string =>
  background ?? "var(--tasklist-theme-bg)";

export const formatMonthKey = (date: Date): string =>
  formatDate(date).slice(0, 7);

export const getStringId = (id: UniqueIdentifier): string | null =>
  typeof id === "string" ? id : null;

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
  if (container.scrollLeft > 0) {
    rtlScrollModeCache = "positive-descending";
  } else {
    container.scrollLeft = 1;
    rtlScrollModeCache =
      container.scrollLeft === 0 ? "negative" : "positive-ascending";
  }
  container.remove();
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

export function Carousel({
  children,
  index,
  onIndexChange,
  direction = "ltr",
  className,
  showIndicators = true,
  ariaLabel,
  getIndicatorLabel,
  scrollEnabled = true,
  fitContent = false,
  jumpsToIndex = false,
  indicatorBackground,
  indicatorOnColoredBackground = false,
  onScrollStart,
  onScrollEnd,
}: {
  children: ReactNode;
  index: number;
  onIndexChange: (index: number) => void;
  direction?: CarouselDirection;
  className?: string;
  showIndicators?: boolean;
  ariaLabel?: string;
  getIndicatorLabel?: (index: number, total: number) => string;
  scrollEnabled?: boolean;
  fitContent?: boolean;
  jumpsToIndex?: boolean;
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
  const settledIndexRef = useRef(0);
  const skipSmoothSyncRef = useRef(false);
  const isJumpingRef = useRef(false);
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
    skipSmoothSyncRef.current = true;
  }, [direction]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || count === 0) return;
    if (isScrollingRef.current && currentIndex === settledIndexRef.current) {
      return;
    }
    settledIndexRef.current = currentIndex;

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
    if (Math.abs(container.scrollLeft - targetScrollLeft) > 2) {
      const reducesMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      isJumpingRef.current = jumpsToIndex;
      container.scrollTo({
        left: targetScrollLeft,
        behavior:
          jumpsToIndex || skipSmoothSyncRef.current || reducesMotion
            ? "instant"
            : "smooth",
      });
      // 離れたリストへ移るとき、途中のリストの色を横切らせずに内容だけを差し替える
      if (
        jumpsToIndex &&
        fitContent &&
        !skipSmoothSyncRef.current &&
        !reducesMotion
      ) {
        container.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 200,
          easing: "ease-out",
        });
      }
    }
    skipSmoothSyncRef.current = false;
  }, [count, currentIndex, direction, fitContent, jumpsToIndex]);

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
    // 位置を直接移したときのスクロールは、利用者の操作として扱わない
    if (isJumpingRef.current) {
      isJumpingRef.current = false;
      return;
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
      settledIndexRef.current = clampedIndex;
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
            "ll-top-14",
            fitContent
              ? "ll-carousel-indicator-sticky"
              : "ll-pointer-events-none ll-absolute ll-left-0 ll-right-0 ll-z-30 ll-flex ll-justify-center ll-gap-0x5",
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
                  "ll-pointer-events-auto ll-hover-bg-gray-900-10 ll-dark-hover-bg-gray-50-10",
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
          "ll-relative ll-flex ll-w-full ll-snap-x ll-snap-mandatory ll-scroll-smooth",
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

  const latestItemsById = new Map(latestItems.map((item) => [item.id, item]));
  const nextItems = optimisticItems.flatMap(
    (item) => latestItemsById.get(item.id) ?? [],
  );
  if (nextItems.length !== latestItems.length) return null;
  return nextItems.every((item, index) => item.id === latestItems[index]?.id)
    ? null
    : nextItems;
};

export const useOptimisticReorder = <T extends { id: string }>(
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

export const WEEK_STARTS_ON: Record<Language, 0 | 1 | 6> = {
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

export function Calendar({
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
      dir={getLanguageDirection(language)}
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

const taskDateFormatterCache = new Map<string, Intl.DateTimeFormat>();

export const getTaskDateFormatter = (language: string): Intl.DateTimeFormat => {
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

export function useToday(): Date {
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

export function TodayDate() {
  const { i18n } = useTranslation();
  const today = useToday();

  return (
    <time dateTime={formatDate(today)} className="ll-today-date ll-muted-text">
      {getTaskDateFormatter(i18n.language).format(today)}
    </time>
  );
}

export type CalendarDotColors = Record<string, Array<string | null>>;

export const NO_CALENDAR_DOT_COLORS: CalendarDotColors = {};

export const CalendarDotColorsContext = createContext(NO_CALENDAR_DOT_COLORS);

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

export const CALENDAR_DOT_COMPONENTS = { DayButton: CalendarDotDayButton };

export function RollingCountLabel({
  label,
  count,
}: {
  label: string;
  count: number;
}) {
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

export function CompletionCircle({ completed }: { completed: boolean }) {
  return (
    <div
      data-completed={completed ? "true" : "false"}
      className="ll-check-circle ll-task-completion-circle ll-flex ll-h-5 ll-w-5 ll-items-center ll-justify-center ll-rounded-full ll-border ll-bg-transparent ll-peer-focus-visible-ring-2 ll-peer-focus-visible-ring-ring"
    >
      <svg
        viewBox="0 0 20 20"
        aria-hidden="true"
        focusable="false"
        className="ll-task-completion-check"
      >
        <path d="M5.75 10.4 8.7 13.3 14.25 7.1" pathLength={1} />
      </svg>
    </div>
  );
}

// 文言が変わってもボタンの幅を変えない
export function CopyLabel({ copied }: { copied: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="ll-copy-label">
      <span data-hidden={copied ? "true" : undefined}>{t("common.copy")}</span>
      <span data-hidden={copied ? undefined : "true"}>
        <AppIcon name="check" size={18} aria-hidden="true" focusable="false" />
        {t("common.copied")}
      </span>
    </span>
  );
}

export function SwitchTrack({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "ll-settings-toggle ll-relative ll-inline-flex ll-h-7 ll-w-12 ll-shrink-0 ll-items-center ll-rounded-full ll-border",
        checked
          ? "ll-border-gray-900 ll-bg-gray-900 ll-dark-border-gray-50 ll-dark-bg-gray-50"
          : "ll-border-gray-500 ll-bg-transparent",
      )}
    >
      <span
        data-checked={checked ? "true" : "false"}
        className="ll-settings-toggle-thumb ll-inline-block ll-h-5 ll-w-5 ll-rounded-full"
      />
    </span>
  );
}

type AppHeaderProps = {
  backLabel: string;
  onBack: () => void;
  title?: string;
  center?: ReactNode;
};

export function AppHeader({
  backLabel,
  onBack,
  title,
  center,
}: AppHeaderProps) {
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

export function TaskStateNotice({
  icon,
  titleKey,
  hintKey,
}: {
  icon: AppIconName;
  titleKey:
    | "pages.tasklist.noTasks"
    | "pages.tasklist.allCompleted"
    | "app.emptyState"
    | "app.calendarNoDatedTasks"
    | "reminders.empty";
  hintKey?:
    | "pages.tasklist.noTasksHint"
    | "pages.tasklist.allCompletedHint"
    | "app.emptyStateHint"
    | "app.calendarEmptyHint"
    | "reminders.emptyHint";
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

export function TaskListDot({
  color,
  className,
}: {
  color: string | null | undefined;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={clsx("ll-list-dot", className)}
      data-empty={color ? undefined : "true"}
      style={color ? { backgroundColor: color } : undefined}
    />
  );
}

export function TaskSheetHeader({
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
