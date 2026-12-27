import i18next from "i18next";
import type { Resource, TFunction } from "i18next";
import jaLocale from "./locales/ja.json";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import {
  DEFAULT_LANGUAGE,
  type Language,
  SUPPORTED_LANGUAGES,
  getLanguageDirection,
  isRecord,
  normalizeLanguage,
} from "./model";

export const LANGUAGE_DISPLAY_NAMES: Record<Language, string> = {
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

let requestedLanguage: Language | null = null;

export const changeAppLanguage = async (value: string): Promise<void> => {
  const language = normalizeLanguage(value);
  requestedLanguage = language;
  await loadLocaleResources(language).catch(() => {});
  if (requestedLanguage !== language) return;
  await i18next.changeLanguage(language);
  const displayedLanguage = normalizeLanguage(i18next.resolvedLanguage);
  document.documentElement.lang = displayedLanguage;
  document.documentElement.dir = getLanguageDirection(displayedLanguage);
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
  "auth/wrong-password": "auth.error.invalidCredential",
  "auth/user-not-found": "auth.error.invalidCredential",
  "auth/email-already-in-use": "auth.error.emailAlreadyInUse",
  "auth/weak-password": "auth.error.weakPassword",
  "auth/invalid-email": "auth.error.invalidEmail",
  "auth/operation-not-allowed": "auth.error.operationNotAllowed",
  "auth/too-many-requests": "auth.error.tooManyRequests",
  "auth/requires-recent-login": "auth.error.requiresRecentLogin",
} as const;

export type FormErrors = Partial<{
  email: string;
  password: string;
  confirmPassword: string;
  general: string;
}>;

export const isCodedError = (error: unknown): error is { code: string } =>
  isRecord(error) && typeof error.code === "string";

export class LocalizedError extends Error {
  readonly translationKey: string;

  constructor(translationKey: string) {
    super(translationKey);
    this.translationKey = translationKey;
  }
}

export const isAbortError = (error: unknown): boolean =>
  isRecord(error) &&
  (error.name === "AbortError" ||
    error.code === "aborted" ||
    (typeof error.message === "string" &&
      error.message.toLowerCase().includes("aborted a request")));

export const resolveErrorMessage = (
  error: unknown,
  t: TFunction<"translation">,
  fallbackKey: Parameters<TFunction<"translation">>[0],
): string => {
  if (error instanceof LocalizedError) {
    return t(error.translationKey as never);
  }
  if (isCodedError(error) && Object.hasOwn(ERROR_KEY_MAP, error.code)) {
    return t(ERROR_KEY_MAP[error.code as keyof typeof ERROR_KEY_MAP]);
  }
  return t(fallbackKey as never);
};

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: { translation: typeof jaLocale };
  }
}
