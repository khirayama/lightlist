import assert from "node:assert/strict";
import { it } from "node:test";
import { BASE_URL, openPage } from "./harness.ts";

const LANGUAGE_PATHS = {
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
const PAGES = [
  "",
  "docs/",
  "privacy/",
  "terms/",
  "support/",
  "account-deletion/",
];

const get = (path: string) => fetch(BASE_URL + path, { redirect: "manual" });

it("全言語の LP・使い方・法的ページと、そこからのリンク・asset が開ける", async () => {
  const links = new Set<string>();
  const targets = Object.entries(LANGUAGE_PATHS).flatMap(([language, prefix]) =>
    PAGES.map((slug) => ({ language, prefix, slug })),
  );
  await Promise.all(
    targets.map(async ({ language, prefix, slug }) => {
      const response = await get(prefix + slug);
      assert.equal(response.status, 200, prefix + slug);
      const html = await response.text();
      assert.match(html, new RegExp(`<html[^>]*lang="${language}"`));
      assert.doesNotMatch(html, /\{\{|undefined|%[A-Z_]+%/, prefix + slug);
      if (!slug) {
        const media = language === "ja" ? "ja" : "en";
        for (const file of [
          "personal.png",
          "trip.png",
          "work.png",
          "calendar.png",
          "demo.mp4",
          "og.png",
        ])
          assert.ok(html.includes(`/showcase/${media}/${file}`));
      }
      for (const [, url] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g))
        links.add(url);
    }),
  );
  assert.ok(links.size > 20);
  const broken = await Promise.all(
    [...links].map(async (url) => {
      const { status } = await get(url);
      return status < 400 ? [] : [`${status} ${url}`];
    }),
  );
  assert.deepEqual(broken.flat(), []);
});

it("セキュリティ header・404・PWA・deep link の設定を配信する", async () => {
  const home = await get("/");
  assert.match(
    home.headers.get("content-security-policy") ?? "",
    /default-src 'self'/,
  );
  assert.equal(home.headers.get("x-frame-options"), "DENY");
  assert.equal(home.headers.get("x-content-type-options"), "nosniff");
  assert.equal((await get("/no-such-page")).status, 404);

  const association = await get("/.well-known/apple-app-site-association");
  assert.match(
    association.headers.get("content-type") ?? "",
    /application\/json/,
  );
  assert.match(await association.text(), /W4K4GKP248\.app\.lightlist\.ios/);
  const serviceWorker = await (await get("/sw.js")).text();
  assert.doesNotMatch(serviceWorker, /__BUILD_ID__/);
});

it(
  "Android の App Links の設定を配信する",
  {
    todo: "assetlinks.json が未配置（Play App Signing の fingerprint が必要）",
  },
  async () => {
    const response = await get("/.well-known/assetlinks.json");
    assert.equal(response.status, 200);
    assert.match(await response.text(), /com\.lightlist\.app/);
  },
);

it("LP とアプリの各ページが、JavaScript のエラーなく表示される", async () => {
  for (const path of ["/", "/ar/", "/docs/", "/login/", "/no-such-page"]) {
    const page = await openPage(path);
    await page.getByRole("heading").first().waitFor();
  }
});

it("LP のリストを切り替え、動画は開いたときに読み込む", async () => {
  const page = await openPage("/");
  const video = page.locator("#lp-demo video");
  assert.equal(await video.getAttribute("src"), null);
  await page.locator(".ll-lp-lists button").nth(1).click();
  assert.equal(
    await page.locator('[data-position="center"] img').getAttribute("src"),
    "/showcase/ja/work.png",
  );
  await page.locator("#lp-watch").click();
  await video.waitFor();
  assert.equal(await video.getAttribute("src"), "/showcase/ja/demo.mp4");
  await page.keyboard.press("Escape");
  await video.waitFor({ state: "hidden" });
});
