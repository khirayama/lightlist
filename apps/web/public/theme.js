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
    const value = (
      new URLSearchParams(location.search).get("lang") ||
      localStorage.getItem("i18nextLng") ||
      navigator.language ||
      ""
    ).toLowerCase();
    const primary = value.split(/[-_]/)[0];
    const direct = ["ja", "en", "es", "de", "fr", "ko", "hi", "ar"];
    const language = direct.includes(primary)
      ? primary
      : primary === "zh"
        ? "zh-CN"
        : primary === "pt"
          ? "pt-BR"
          : primary === "id" || primary === "in"
            ? "id"
            : "ja";
    root.lang = language;
    root.dir = language === "ar" ? "rtl" : "ltr";
  } catch {}
})();
