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

const isLanguage = (value: string): value is Language =>
  Object.hasOwn(LANGUAGE_PATHS, value);

const LANGUAGE_ALIASES = new Map<string, Language>([
  ["zh", "zh-CN"],
  ["pt", "pt-BR"],
  ["in", "id"],
]);

function normalizeLanguage(value: string | null | undefined): Language {
  if (!value) return DEFAULT_LANGUAGE;
  if (isLanguage(value)) return value;
  const primary = value.toLowerCase().split(/[-_]/)[0];
  if (isLanguage(primary)) return primary;
  return LANGUAGE_ALIASES.get(primary) ?? DEFAULT_LANGUAGE;
}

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

const phones = document.querySelector<HTMLElement>(".ll-lp-phones");
if (phones) {
  const screens = Array.from(phones.querySelectorAll("div"));
  const buttons = document.querySelectorAll<HTMLButtonElement>(
    ".ll-lp-lists button",
  );
  let active = 0;
  const select = (index: number) => {
    active = (index + screens.length) % screens.length;
    screens.forEach((screen, i) => {
      screen.dataset.position = ["center", "left", "right"][
        (i - active + screens.length) % screens.length
      ];
      buttons[i].setAttribute("aria-pressed", String(i === active));
    });
  };
  buttons.forEach((button, i) =>
    button.addEventListener("click", () => select(i)),
  );
  phones.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const start = event.clientX;
    const screen =
      event.target instanceof Element
        ? event.target.closest("[data-position]")
        : null;
    phones.setPointerCapture(event.pointerId);
    phones.onpointerup = (end) => {
      if (end.pointerId !== event.pointerId) return;
      const distance = end.clientX - start;
      if (Math.abs(distance) > 32) select(active + Math.sign(distance));
      else if (screen instanceof HTMLDivElement)
        select(screens.indexOf(screen));
    };
    phones.onlostpointercapture = () => {
      phones.onpointerup = null;
    };
  });
}

const demo = document.querySelector<HTMLDialogElement>("#lp-demo");
const video = demo?.querySelector("video");
if (demo && video) {
  document.getElementById("lp-watch")?.addEventListener("click", () => {
    if (!video.src && video.dataset.src) video.src = video.dataset.src;
    demo.showModal();
    void video.play().catch(() => video.focus());
  });
  demo.addEventListener("close", () => video.pause());
  demo.addEventListener("click", (event) => {
    if (event.target === demo) demo.close();
  });
}
