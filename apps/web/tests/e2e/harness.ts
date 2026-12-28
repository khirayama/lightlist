import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { after, afterEach } from "node:test";
import type { TestContext } from "node:test";
import { chromium } from "playwright-core";
import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
  Locator,
  Page,
} from "playwright-core";
import { readLocales } from "../unit/load.ts";

const {
  LIGHTLIST_E2E_URL,
  LIGHTLIST_E2E_PROXY_PORT,
  FIREBASE_AUTH_EMULATOR_HOST,
  FIRESTORE_EMULATOR_HOST,
} = process.env;
assert.ok(LIGHTLIST_E2E_URL, "`just web e2e` で実行してください");
export const BASE_URL = LIGHTLIST_E2E_URL;
export const PASSWORD = "e2e-Passw0rd!";

const ARTIFACTS_DIR = resolve(
  import.meta.dirname,
  "../../.cloudflare/e2e-failures",
);
const locales = readLocales();

export const createText =
  (language: string) =>
  (key: string, values: Record<string, string | number> = {}): string => {
    let node: unknown = locales[language];
    for (const part of key.split("."))
      node = (node as Record<string, unknown> | undefined)?.[part];
    assert.equal(typeof node, "string", `文言がない: ${key}`);
    return Object.entries(values).reduce(
      (text, [name, value]) => text.replaceAll(`{{${name}}}`, String(value)),
      node as string,
    );
  };

export const t = createText("ja");

let browser: Promise<Browser> | undefined;
let contexts: BrowserContext[] = [];
let problems: string[] = [];

const openBrowser = () =>
  (browser ??= chromium.launch({
    channel: "chrome",
    args: [
      // 外部へは一切接続させない。Firebase だけ run.ts の proxy が emulator へ中継する
      `--host-resolver-rules=MAP * 127.0.0.1:${LIGHTLIST_E2E_PROXY_PORT}, EXCLUDE localhost, EXCLUDE 127.0.0.1`,
    ],
  }));

after(async () => (await browser)?.close());

// 操作が通っても、CSP 違反や未処理の例外があれば失敗にする
afterEach(async (context) => {
  const current = contexts;
  contexts = [];
  if (!(context as TestContext).passed) {
    mkdirSync(ARTIFACTS_DIR, { recursive: true });
    const name = context.name.replace(/[^\p{L}\p{N}]+/gu, "-");
    await Promise.all(
      current
        .flatMap((item) => item.pages())
        .map((page, index) =>
          page
            .screenshot({ path: `${ARTIFACTS_DIR}/${name}-${index}.png` })
            .catch(() => undefined),
        ),
    );
  }
  await Promise.all(current.map((item) => item.close()));
  const found = problems;
  problems = [];
  assert.deepEqual(found, []);
});

export const openPage = async (
  path: string,
  options: BrowserContextOptions = {},
): Promise<Page> => {
  const context = await (
    await openBrowser()
  ).newContext({
    baseURL: BASE_URL,
    ignoreHTTPSErrors: true,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
    ...options,
  });
  contexts.push(context);
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    // オフライン中に Analytics の SDK が内部で投げるもので、アプリの動作に影響しない
    if (!error.message.includes("(installations/app-offline)"))
      problems.push(`pageerror: ${error.message}`);
  });
  page.on("console", (message) => {
    if (/content security policy|refused to/i.test(message.text()))
      problems.push(`CSP: ${message.text()}`);
  });
  await page.goto(path);
  return page;
};

let sequence = 0;
export const createEmail = (name: string) =>
  `${name}-${process.pid}-${(sequence += 1)}@e2e.lightlist.app`;

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole("button", { name, exact: true });

export const signUp = async (page: Page, email: string) => {
  await page
    .getByRole("tab", { name: t("auth.tabs.signup"), exact: true })
    .click();
  await page.locator("#signup-email").fill(email);
  await page.locator("#signup-password").fill(PASSWORD);
  await page.locator("#signup-confirm").fill(PASSWORD);
  await button(page, t("auth.button.signup")).click();
  await page.waitForURL("**/app/**");
  await taskInput(page).waitFor();
};

export const signIn = async (page: Page, email: string, password: string) => {
  await page.locator("#signin-email").fill(email);
  await page.locator("#signin-password").fill(password);
  await button(page, t("auth.button.signin")).click();
};

export const openSignedUp = async (
  name: string,
  options?: BrowserContextOptions,
) => {
  const email = createEmail(name);
  const page = await openPage("/login/", options);
  await signUp(page, email);
  return { page, email };
};

// 初期データの作成に失敗したままのアカウントを作る
export const createAccountWithoutData = async (name: string) => {
  const email = createEmail(name);
  const response = await fetch(
    `http://${FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=e2e`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: PASSWORD }),
    },
  );
  assert.equal(response.status, 200);
  return email;
};

export const taskInput = (page: Page) =>
  page.getByRole("combobox", {
    name: t("pages.tasklist.addTaskPlaceholder"),
    exact: true,
  });

export const addTask = async (page: Page, text: string) => {
  await taskInput(page).fill(text);
  await taskInput(page).press("Enter");
};

export const taskRow = (page: Page, text: string) =>
  page
    .locator(".ll-task-row")
    .filter({ has: page.getByText(text, { exact: true }) });

export const visibleTasks = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-task-text]")]
      .filter(
        (element) =>
          element.checkVisibility() &&
          !element.closest("[inert], [aria-hidden=true]"),
      )
      .map((element) => element.innerText.trim()),
  );

export const eventually = async (check: () => Promise<void>) => {
  const deadline = Date.now() + 15_000;
  for (;;) {
    try {
      await check();
      return;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((done) => setTimeout(done, 100));
    }
  }
};

export const expectTasks = (page: Page, expected: string[]) =>
  eventually(async () => assert.deepEqual(await visibleTasks(page), expected));

// ログアウト後は画面側と認証の監視の両方が LP へ遷移させるため、1 回の遷移としては待てない
export const waitForSignedOut = (page: Page) =>
  eventually(async () => assert.equal(new URL(page.url()).pathname, "/"));

export const openView = (page: Page, key: string) =>
  button(page, t(key)).click();

export { button };

// 画面の表示だけでなく、サーバーに保存された内容を Rules を通さずに確かめる
export const readServer = async (
  collection: string,
): Promise<{ id: string; fields: Record<string, unknown> }[]> => {
  const response = await fetch(
    `http://${FIRESTORE_EMULATOR_HOST}/v1/projects/demo-lightlist/databases/(default)/documents/${collection}?pageSize=300`,
    { headers: { authorization: "Bearer owner" } },
  );
  assert.equal(response.status, 200);
  const { documents = [] } = (await response.json()) as {
    documents?: { name: string; fields: Record<string, unknown> }[];
  };
  return documents.map(({ name, fields }) => ({
    id: name.split("/").at(-1) ?? "",
    fields,
  }));
};
