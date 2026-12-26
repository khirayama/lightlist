import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import type { LocaleTree } from "./prepare.ts";

const ORIGIN = "https://lightlist.app";
const DEFAULT_PATH = "/en/";
const FAQ_KEYS = ["free", "share", "devices", "account"];
const MCP_URL = `${ORIGIN}/mcp`;
const LEGAL_CONTACT = "support@lightlist.app";

const LANGUAGES = [
  { code: "ja", path: "/", ogLocale: "ja_JP", dir: "ltr" },
  { code: "en", path: "/en/", ogLocale: "en_US", dir: "ltr" },
  { code: "es", path: "/es/", ogLocale: "es_ES", dir: "ltr" },
  { code: "de", path: "/de/", ogLocale: "de_DE", dir: "ltr" },
  { code: "fr", path: "/fr/", ogLocale: "fr_FR", dir: "ltr" },
  { code: "ko", path: "/ko/", ogLocale: "ko_KR", dir: "ltr" },
  { code: "zh-CN", path: "/zh-cn/", ogLocale: "zh_CN", dir: "ltr" },
  { code: "hi", path: "/hi/", ogLocale: "hi_IN", dir: "ltr" },
  { code: "ar", path: "/ar/", ogLocale: "ar_AR", dir: "rtl" },
  { code: "pt-BR", path: "/pt-br/", ogLocale: "pt_BR", dir: "ltr" },
  { code: "id", path: "/id/", ogLocale: "id_ID", dir: "ltr" },
] as const;

const LEGAL_PAGES = [
  { key: "privacy", slug: "privacy/" },
  { key: "terms", slug: "terms/" },
  { key: "support", slug: "support/" },
  { key: "accountDeletion", slug: "account-deletion/" },
] as const;

type Language = (typeof LANGUAGES)[number];
type LegalPage = (typeof LEGAL_PAGES)[number];
type LegalDocument = {
  title: string;
  description: string;
  intro: string[];
  sections: {
    heading: string;
    body?: string[];
    steps?: string[];
    list?: string[];
  }[];
};
type LegalLocale = { updated: string } & Record<
  LegalPage["key"],
  LegalDocument
>;
type Translate = (key: string) => string;

const webRoot = resolve(import.meta.dirname, "..");

const DOCS_SLUG = "docs/";
const DOCS_CLIENTS = [
  {
    name: "Claude Code",
    location: "",
    snippet: `claude mcp add --transport http lightlist ${MCP_URL} --header "Authorization: Bearer ll_..."`,
  },
  {
    name: "Codex",
    location: "~/.codex/config.toml",
    snippet: `[mcp_servers.lightlist]\nurl = "${MCP_URL}"\nhttp_headers = { "Authorization" = "Bearer ll_..." }`,
  },
  ...[
    { name: "Cursor", location: "~/.cursor/mcp.json", root: "mcpServers" },
    {
      name: "VS Code",
      location: "MCP: Open User Configuration",
      root: "servers",
    },
  ].map(({ name, location, root }) => ({
    name,
    location,
    snippet: JSON.stringify(
      {
        [root]: {
          lightlist: {
            ...(root === "servers" ? { type: "http" } : {}),
            url: MCP_URL,
            headers: { Authorization: "Bearer ll_..." },
          },
        },
      },
      null,
      2,
    ),
  })),
  {
    name: "Gemini CLI",
    location: "",
    snippet: `gemini mcp add --scope user --transport http --header "Authorization: Bearer ll_..." lightlist ${MCP_URL}`,
  },
];

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

let cachedLocales: Record<string, LocaleTree> | null = null;
const cachedLegalLocales = new Map<string, LegalLocale>();

const readLocales = (): Record<string, LocaleTree> => {
  if (!cachedLocales) {
    cachedLocales = JSON.parse(
      readFileSync(
        resolve(webRoot, "../../shared/locales/locales.json"),
        "utf8",
      ),
    ) as Record<string, LocaleTree>;
  }
  return cachedLocales;
};

const readLegalLocale = (language: Language): LegalLocale => {
  let legal = cachedLegalLocales.get(language.code);
  if (!legal) {
    legal = JSON.parse(
      readFileSync(resolve(webRoot, `src/legal/${language.code}.json`), "utf8"),
    ) as LegalLocale;
    cachedLegalLocales.set(language.code, legal);
  }
  return legal;
};

const lookup = (tree: LocaleTree, key: string) => {
  let value: string | LocaleTree | undefined = tree;
  for (const part of key.split(".")) {
    value = typeof value === "object" ? value[part] : undefined;
  }
  return typeof value === "string" ? value : undefined;
};

const createTranslate = (language: Language, legal: LegalLocale): Translate => {
  const locales = readLocales();
  const legalTitles = new Map<string, string>(
    LEGAL_PAGES.map(({ key }) => [`legal.${key}.title`, legal[key].title]),
  );
  return (key) => {
    const value =
      legalTitles.get(key) ??
      lookup(locales[language.code], key) ??
      lookup(locales.ja, key);
    if (value === undefined)
      throw new Error(`Missing page translation: ${key}`);
    return value;
  };
};

const alternateLinks = (indent: string, tag: string, slug = "") =>
  [
    ...LANGUAGES.map(
      ({ code, path }) =>
        `${indent}<${tag} rel="alternate" hreflang="${code}" href="${ORIGIN}${path}${slug}" />`,
    ),
    `${indent}<${tag} rel="alternate" hreflang="x-default" href="${ORIGIN}${DEFAULT_PATH}${slug}" />`,
  ].join("\n");

const replaceMeta = (html: string, attribute: string, content: string) =>
  html.replace(
    new RegExp(`(<meta\\s+${attribute}\\s+content=")[^"]*"`),
    (_, head: string) => `${head}${escapeHtml(content)}"`,
  );

const localizePage = (
  source: string,
  language: Language,
  t: Translate,
  page: { slug: string; title: string; description: string },
) => {
  const login =
    language.code === "ja" ? "/login/" : `/login/?lang=${language.code}`;
  const html = source
    .replace(
      /<html lang="[^"]*" dir="[^"]*"/,
      () => `<html lang="${language.code}" dir="${language.dir}"`,
    )
    .replace(
      /<title>[^<]*<\/title>/,
      () => `<title>${escapeHtml(page.title)}</title>`,
    )
    .replace(
      /(<link rel="canonical" href=")[^"]*"/,
      (_, head: string) => `${head}${ORIGIN}${language.path}${page.slug}"`,
    )
    .replace(
      /(<([a-z0-9]+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>)[^<]*(<\/\2\s*>)/g,
      (_, open: string, _tag: string, key: string, close: string) =>
        `${open}${escapeHtml(t(key))}${close}`,
    )
    .replace(
      /(<img\b[^>]*?\salt=")[^"]*("[^>]*\sdata-i18n-alt="([^"]+)")/g,
      (_, head: string, rest: string, key: string) =>
        `${head}${escapeHtml(t(key))}${rest}`,
    )
    .replace(
      `<option value="${language.code}">`,
      () => `<option value="${language.code}" selected>`,
    )
    .replaceAll('href="/"', `href="${language.path}"`)
    .replaceAll('href="/login/"', `href="${login}"`)
    .replaceAll('href="/docs/', `href="${language.path}${DOCS_SLUG}`)
    .replace(
      "</head>",
      () => `${alternateLinks("    ", "link", page.slug)}\n  </head>`,
    );
  return LEGAL_PAGES.reduce(
    (result, { slug }) =>
      result.replaceAll(`href="/${slug}"`, `href="${language.path}${slug}"`),
    replaceMeta(html, 'name="description"', page.description),
  );
};

const localizeLanding = (source: string, language: Language) => {
  const t = createTranslate(language, readLegalLocale(language));
  const url = `${ORIGIN}${language.path}`;
  const title = t("pages.index.seo.title");
  const description = t("pages.index.seo.description");
  const metas: [string, string][] = [
    ['name="keywords"', t("pages.index.seo.keywords")],
    ['property="og:title"', title],
    ['property="og:description"', description],
    ['property="og:url"', url],
    ['property="og:locale"', language.ogLocale],
    ['property="og:image:alt"', t("pages.index.headline").replace("\n", " ")],
    ['name="twitter:title"', title],
    ['name="twitter:description"', description],
  ];
  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: "Lightlist",
        url,
        description,
        inLanguage: language.code,
        applicationCategory: "ProductivityApplication",
        operatingSystem: "Web",
        image: `${ORIGIN}/showcase/ja/og.png`,
        offers: { "@type": "Offer", price: "0", priceCurrency: "JPY" },
      },
      {
        "@type": "FAQPage",
        inLanguage: language.code,
        mainEntity: FAQ_KEYS.map((key) => ({
          "@type": "Question",
          name: t(`pages.index.faq.${key}.question`),
          acceptedAnswer: {
            "@type": "Answer",
            text: t(`pages.index.faq.${key}.answer`),
          },
        })),
      },
    ],
  }).replace(/</g, "\\u003c");
  return metas
    .reduce(
      (html, [attribute, content]) => replaceMeta(html, attribute, content),
      localizePage(source, language, t, { slug: "", title, description }),
    )
    .replace(
      "</head>",
      () =>
        `  <script type="application/ld+json">${structuredData}</script>\n  </head>`,
    )
    .replaceAll(
      "/showcase/ja/",
      language.code === "ja" ? "/showcase/ja/" : "/showcase/en/",
    );
};

const localizeDocs = (source: string, language: Language) => {
  const t = createTranslate(language, readLegalLocale(language));
  const clients = DOCS_CLIENTS.map(
    ({ name, location, snippet }) =>
      `<details><summary>${escapeHtml(name)}</summary>${location ? `<p class="ll-docs-location"><code>${escapeHtml(location)}</code></p>` : ""}<pre tabindex="0"><code>${escapeHtml(snippet)}</code></pre></details>`,
  ).join("\n");
  return localizePage(source, language, t, {
    slug: DOCS_SLUG,
    title: `${t("pages.docs.title")} | Lightlist`,
    description: t("pages.docs.description"),
  }).replace("<!--docs:clients-->", () => clients);
};

const legalText = (value: string) =>
  escapeHtml(value).replaceAll(
    LEGAL_CONTACT,
    `<a href="mailto:${LEGAL_CONTACT}">${LEGAL_CONTACT}</a>`,
  );

const legalBlock = (tag: string, items: string[] | undefined) =>
  items
    ? `<${tag}>${items.map((item) => `<li>${legalText(item)}</li>`).join("")}</${tag}>`
    : "";

const paragraphs = (items: string[] | undefined, firstClass = "") =>
  (items ?? [])
    .map(
      (item, index) =>
        `<p${firstClass && index === 0 ? ` class="${firstClass}"` : ""}>${legalText(item)}</p>`,
    )
    .join("");

const localizeLegal = (source: string, language: Language, page: LegalPage) => {
  const legal = readLegalLocale(language);
  const document = legal[page.key];
  const content = [
    `<h1>${escapeHtml(document.title)}</h1>`,
    `<p class="ll-legal-updated">${escapeHtml(legal.updated)}</p>`,
    paragraphs(document.intro, "ll-legal-intro"),
    ...document.sections.map(
      (section) =>
        `<section><h2>${escapeHtml(section.heading)}</h2>${paragraphs(section.body)}${legalBlock("ol", section.steps)}${legalBlock("ul", section.list)}</section>`,
    ),
  ].join("\n");
  const nav = LEGAL_PAGES.map(
    (entry) =>
      `<a href="/${entry.slug}"${entry.key === page.key ? ' aria-current="page"' : ""}>${escapeHtml(legal[entry.key].title)}</a>`,
  ).join("");
  return localizePage(
    source.replace("<!--legal:nav-->", () => nav),
    language,
    createTranslate(language, legal),
    {
      slug: page.slug,
      title: `${document.title} | Lightlist`,
      description: document.description,
    },
  ).replace("<!--legal:content-->", () => content);
};

const LEGAL_ROUTES = LANGUAGES.flatMap((language) =>
  LEGAL_PAGES.map((page) => ({
    language,
    page,
    path: `${language.path}${page.slug}`,
  })),
);

const DIRECTORY_PAGES = new Set(["/app", "/login", "/sharecodes"]);

const findLanguage = (pathname: string, slug: string) =>
  LANGUAGES.find(({ path }) => `${path}${slug}` === pathname);

const sitemapEntry = (path: string, slug: string) =>
  `  <url>\n    <loc>${ORIGIN}${path}</loc>\n${alternateLinks("    ", "xhtml:link", slug)}\n  </url>`;

const writePage = (outDir: string, path: string, html: string) => {
  const dir = resolve(outDir, `.${path}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, "index.html"), html);
};

export const staticPages = (): Plugin => {
  let outDir = "";
  let isBuild = false;
  return {
    name: "static-pages",
    configResolved(config) {
      outDir = config.build.outDir;
      isBuild = config.command === "build";
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? "";
        const pathname = url.split("?")[0];
        if (
          DIRECTORY_PAGES.has(pathname) ||
          findLanguage(`${pathname}/`, DOCS_SLUG)
        ) {
          res.statusCode = 301;
          res.setHeader(
            "Location",
            `${pathname}/${url.slice(pathname.length)}`,
          );
          res.end();
          return;
        }
        if (pathname !== "/" && findLanguage(pathname, "")) {
          req.url = "/index.html";
        } else if (findLanguage(pathname, DOCS_SLUG)) {
          req.url = "/docs/index.html";
        } else if (LEGAL_ROUTES.some(({ path }) => path === pathname)) {
          req.url = "/legal/index.html";
        }
        next();
      });
    },
    transformIndexHtml(html, ctx) {
      if (!ctx.server) return html;
      const pathname = (ctx.originalUrl ?? "/").split("?")[0];
      if (ctx.path === "/docs/index.html") {
        return localizeDocs(
          html,
          findLanguage(pathname, DOCS_SLUG) ?? LANGUAGES[0],
        );
      }
      if (ctx.path === "/legal/index.html") {
        const route =
          LEGAL_ROUTES.find(({ path }) => path === pathname) ?? LEGAL_ROUTES[0];
        return localizeLegal(html, route.language, route.page);
      }
      if (ctx.path !== "/index.html") return html;
      return localizeLanding(html, findLanguage(pathname, "") ?? LANGUAGES[0]);
    },
    closeBundle() {
      const read = (path: string) =>
        readFileSync(resolve(outDir, path), "utf8");
      if (!isBuild || !existsSync(resolve(outDir, "index.html"))) return;
      const landing = read("index.html");
      const docs = read("docs/index.html");
      const legal = read("legal/index.html");
      rmSync(resolve(outDir, "legal"), { recursive: true });
      for (const language of LANGUAGES) {
        writePage(outDir, language.path, localizeLanding(landing, language));
        writePage(
          outDir,
          `${language.path}${DOCS_SLUG}`,
          localizeDocs(docs, language),
        );
      }
      for (const { language, page, path } of LEGAL_ROUTES) {
        writePage(outDir, path, localizeLegal(legal, language, page));
      }
      const entries = [
        ...LANGUAGES.map(({ path }) => sitemapEntry(path, "")),
        ...LANGUAGES.map(({ path }) =>
          sitemapEntry(`${path}${DOCS_SLUG}`, DOCS_SLUG),
        ),
        ...LEGAL_ROUTES.map(({ page, path }) => sitemapEntry(path, page.slug)),
      ];
      writeFileSync(
        resolve(outDir, "sitemap.xml"),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join("\n")}\n</urlset>\n`,
      );
    },
  };
};
