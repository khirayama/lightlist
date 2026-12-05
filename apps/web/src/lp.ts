import "@/styles/base.css";
import "@/styles/lp-styles.css";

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

const DEFAULT_LANGUAGE: Language = "ja";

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

const LANGUAGE_PATHS: Record<Language, string> = {
  ja: "/",
  en: "/en/",
  es: "/es/",
  de: "/de/",
  fr: "/fr/",
  ko: "/ko/",
  "zh-CN": "/zh-cn/",
  hi: "/hi/",
  ar: "/ar/",
  "pt-BR": "/pt-br/",
  id: "/id/",
};

const pageLanguage = normalizeLanguage(document.documentElement.lang);
const pageSuffix = window.location.pathname.endsWith("/docs/") ? "docs/" : "";
const readStoredLanguage = (): string | null => {
  try {
    return window.localStorage.getItem("i18nextLng");
  } catch {
    return null;
  }
};

const storedLanguage = readStoredLanguage();
if (pageLanguage === DEFAULT_LANGUAGE && storedLanguage) {
  const preferredLanguage = normalizeLanguage(storedLanguage);
  if (preferredLanguage !== pageLanguage) {
    window.location.replace(
      `${LANGUAGE_PATHS[preferredLanguage]}${pageSuffix}${window.location.hash}`,
    );
  }
}

const languageSelect = document.getElementById("lp-language");
if (languageSelect instanceof HTMLSelectElement) {
  languageSelect.value = pageLanguage;
  languageSelect.addEventListener("change", () => {
    const nextLanguage = normalizeLanguage(languageSelect.value);
    try {
      window.localStorage.setItem("i18nextLng", nextLanguage);
    } catch {}
    window.location.assign(
      `${LANGUAGE_PATHS[nextLanguage]}${pageSuffix}${window.location.hash}`,
    );
  });
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
