(() => {
  const root = document.documentElement;
  try {
    const theme = localStorage.getItem("lightlist.theme");
    const isDark =
      theme === "dark" ||
      (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    if (isDark) root.classList.add("dark");
    if (theme === "light" || theme === "dark") {
      document
        .querySelectorAll('meta[name="theme-color"]')
        .forEach((meta) =>
          meta.setAttribute("content", isDark ? "#030712" : "#ffffff"),
        );
    }
  } catch {}
  try {
    const direct = ["ja", "en", "es", "de", "fr", "ko", "hi", "ar"];
    const resolveLanguage = (candidate) => {
      if (!candidate) return null;
      const primary = candidate.toLowerCase().split(/[-_]/)[0];
      if (direct.includes(primary)) return primary;
      if (primary === "zh") return "zh-CN";
      if (primary === "pt") return "pt-BR";
      if (primary === "id" || primary === "in") return "id";
      return null;
    };
    const language =
      [
        new URLSearchParams(location.search).get("lang"),
        localStorage.getItem("i18nextLng"),
        navigator.language,
      ]
        .map(resolveLanguage)
        .find(Boolean) || "ja";
    root.lang = language;
    root.dir = language === "ar" ? "rtl" : "ltr";
  } catch {}
})();
