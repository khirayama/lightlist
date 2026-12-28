import assert from "node:assert/strict";
import { it } from "node:test";
import {
  PASSWORD,
  addTask,
  button,
  createAccountWithoutData,
  createText,
  eventually,
  expectTasks,
  openPage,
  openSignedUp,
  openView,
  readServer,
  signIn,
  t,
  waitForSignedOut,
  taskRow,
} from "./harness.ts";

type StoredValue = Record<string, string>;
type StoredTasks = {
  mapValue: {
    fields?: Record<
      string,
      { mapValue: { fields: Record<string, StoredValue> } }
    >;
  };
};

const toKey = (offset: number) => {
  const date = new Date(Date.now() + offset * 86_400_000);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(
    date,
  );
};

const readStoredOrder = async (texts: string[]) => {
  const lists = await readServer("taskLists");
  const { tasks } =
    lists
      .map(({ fields }) => fields as { tasks: StoredTasks })
      .find(({ tasks }) =>
        texts.every((text) => JSON.stringify(tasks).includes(`"${text}"`)),
      ) ?? {};
  return Object.values(tasks?.mapValue.fields ?? {})
    .map(({ mapValue: { fields } }) => ({
      text: fields.text.stringValue,
      order: Number(fields.order.integerValue ?? fields.order.doubleValue),
    }))
    .sort((a, b) => a.order - b.order)
    .map(({ text }) => text);
};

it("登録すると初期リストが作られ、タスクの追加・完了・編集・削除が保存される", async () => {
  const { page } = await openSignedUp("tasks");
  await page
    .getByRole("button", { name: t("app.initialTaskListName") })
    .waitFor();

  await addTask(page, "牛乳");
  await addTask(page, "明日 卵");
  await addTask(page, "ピン 薬");
  await expectTasks(page, ["薬", "卵", "牛乳"]);

  await page.getByRole("checkbox", { name: "卵", exact: true }).check();
  await expectTasks(page, ["薬", "牛乳", "卵"]);

  await button(page, "牛乳").click();
  const editor = page.locator("textarea.ll-task-row-edit");
  await editor.fill("豆乳");
  await editor.press("Enter");
  await expectTasks(page, ["薬", "豆乳", "卵"]);

  await button(page, "豆乳").click();
  await editor.fill("破棄される編集");
  await editor.press("Escape");
  await expectTasks(page, ["薬", "豆乳", "卵"]);

  await taskRow(page, "豆乳")
    .getByRole("button", { name: t("pages.tasklist.setDate"), exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: t("pages.tasklist.pinTask"), exact: true })
    .click();
  await taskRow(page, "豆乳")
    .getByRole("button", { name: t("pages.tasklist.unpinTask"), exact: true })
    .waitFor();

  await eventually(async () => {
    const stored = JSON.stringify(await readServer("taskLists"));
    assert.ok(stored.includes("豆乳") && stored.includes(toKey(1)));
  });
  await page.reload();
  await expectTasks(page, ["薬", "豆乳", "卵"]);
  assert.equal(
    await page.getByRole("checkbox", { name: "卵", exact: true }).isChecked(),
    true,
  );

  await page
    .getByRole("button", { name: t("pages.tasklist.deleteCompleted") })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: t("auth.button.delete"), exact: true })
    .click();
  await expectTasks(page, ["薬", "豆乳"]);
  await page.reload();
  await expectTasks(page, ["薬", "豆乳"]);
});

it("キーボードで並び替えた順序が保存される", async () => {
  const { page } = await openSignedUp("reorder");
  for (const text of ["三", "二", "一"]) await addTask(page, text);
  await expectTasks(page, ["一", "二", "三"]);
  await taskRow(page, "一")
    .getByRole("button", { name: t("app.dragHint"), exact: true })
    .focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(300);
  await page.keyboard.press("Space");
  await expectTasks(page, ["二", "一", "三"]);
  await eventually(async () =>
    assert.deepEqual(await readStoredOrder(["一", "二", "三"]), [
      "二",
      "一",
      "三",
    ]),
  );
  await page.reload();
  await expectTasks(page, ["二", "一", "三"]);
});

it("リストを作成・編集・削除できる", async () => {
  const { page } = await openSignedUp("lists");
  await button(page, t("app.createNew")).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").first().fill("旅行");
  await button(dialog, t("app.create")).click();
  await page.getByRole("button", { name: /^旅行/ }).waitFor();
  await addTask(page, "切符");
  await expectTasks(page, ["切符"]);

  await button(page, t("taskList.editDetails")).click();
  await dialog.getByRole("textbox").first().fill("出張");
  await button(dialog, t("taskList.save")).click();
  await page.getByRole("button", { name: /^出張/ }).waitFor();

  await button(page, t("taskList.editDetails")).click();
  await button(dialog, t("taskList.deleteList")).click();
  await page
    .getByRole("dialog", { name: t("taskList.deleteListConfirm.title") })
    .getByRole("button", { name: t("auth.button.delete"), exact: true })
    .click();
  await page
    .getByRole("button", { name: /^出張/ })
    .waitFor({ state: "detached" });
  await expectTasks(page, []);
  await eventually(async () =>
    assert.equal(
      JSON.stringify(await readServer("taskLists")).includes("切符"),
      false,
    ),
  );
});

it("オフラインの変更が、再接続とリロードの後にサーバーへ届く", async () => {
  const { page } = await openSignedUp("offline");
  await addTask(page, "接続中");
  await expectTasks(page, ["接続中"]);
  await page.context().setOffline(true);
  await addTask(page, "圏外で追加");
  await page.getByRole("checkbox", { name: "接続中", exact: true }).check();
  await expectTasks(page, ["圏外で追加", "接続中"]);
  assert.equal(
    JSON.stringify(await readServer("taskLists")).includes("圏外で追加"),
    false,
  );
  await page.context().setOffline(false);
  await eventually(async () =>
    assert.ok(
      JSON.stringify(await readServer("taskLists")).includes("圏外で追加"),
    ),
  );
  await page.reload();
  await expectTasks(page, ["圏外で追加", "接続中"]);
});

it("カレンダーとリマインダー", async () => {
  const { page } = await openSignedUp("calendar");
  await addTask(page, "明日 歯医者");
  await page
    .getByRole("button", { name: new RegExp(`^${t("app.calendar")}`) })
    .click();
  await page.getByText("歯医者", { exact: true }).first().waitFor();

  await openView(page, "reminders.title");
  await button(page, t("reminders.add")).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("textbox", { name: t("reminders.textPlaceholder") })
    .fill("薬を飲む");
  await dialog
    .getByRole("combobox", { name: t("reminders.repeat.title") })
    .selectOption("daily");

  await page.setViewportSize({ width: 1280, height: 667 });
  await dialog
    .getByRole("textbox", { name: t("reminders.textPlaceholder") })
    .focus();
  await dialog
    .getByRole("button", { name: new RegExp(`^${t("reminders.startDate")}`) })
    .click();
  const calendar = dialog.locator(".ll-sheet-calendar");
  await calendar.waitFor();
  await eventually(async () => {
    const calendarBox = await calendar.boundingBox();
    const submitBox = await button(dialog, t("common.add")).boundingBox();
    assert.ok(calendarBox && submitBox);
    assert.ok(
      calendarBox.y + calendarBox.height <= submitBox.y,
      "日付を開くと月カレンダーの全体が見える",
    );
  });
  assert.equal(
    await page.evaluate(() => document.activeElement?.tagName),
    "BUTTON",
    "入力欄のフォーカスが外れ、キーボードが閉じる",
  );
  await button(dialog, t("common.add")).click();
  await page.getByRole("button", { name: /薬を飲む/ }).waitFor();
  await eventually(async () => {
    const reminder = (await readServer("reminders")).find(({ fields }) =>
      JSON.stringify(fields).includes("薬を飲む"),
    );
    assert.ok(reminder);
    assert.match(
      JSON.stringify(reminder.fields.nextFireAt),
      /integerValue/,
      "Functions が次回時刻を計算する",
    );
  });
});

it("設定を変えると、言語・書字方向・テーマが保存される", async () => {
  const { page } = await openSignedUp("settings");
  await openView(page, "settings.title");
  await page.getByLabel(t("settings.theme.title")).selectOption("dark");
  await eventually(async () =>
    assert.match(
      await page.evaluate(() =>
        document.documentElement.outerHTML.slice(0, 400),
      ),
      /dark/,
    ),
  );
  await page.getByLabel(t("settings.language.title")).selectOption("ar");
  const ar = createText("ar");
  await page
    .getByRole("heading", { name: ar("settings.title"), exact: true })
    .waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dir), "rtl");
  await eventually(async () => {
    const stored = JSON.stringify(await readServer("settings"));
    assert.ok(stored.includes('"ar"') && stored.includes('"dark"'));
  });
  await page.reload();
  await page
    .getByRole("heading", { name: ar("settings.title"), exact: true })
    .waitFor();
});

it("誤ったパスワードを拒否し、ログアウト後に他人のデータが残らない", async () => {
  const { page, email } = await openSignedUp("session");
  await addTask(page, "秘密のタスク");
  await expectTasks(page, ["秘密のタスク"]);
  await openView(page, "settings.title");
  await button(page, t("settings.danger.signOut")).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: t("auth.button.signOut"), exact: true })
    .click();
  await waitForSignedOut(page);
  await page.goto("/app/");
  await waitForSignedOut(page);
  assert.equal(await page.getByText("秘密のタスク").count(), 0);

  await page.goto("/login/");
  await signIn(page, email, "wrong-password");
  await page.getByRole("alert").first().waitFor();
  assert.match(page.url(), /\/login\//);
  await signIn(page, email, PASSWORD);
  await page.waitForURL("**/app/**");
  await expectTasks(page, ["秘密のタスク"]);
});

it("未ログインではアプリを開けない", async () => {
  await waitForSignedOut(await openPage("/app/"));
});

it("発行した API トークンで MCP を呼べ、削除すると使えなくなる", async () => {
  const { page } = await openSignedUp("token");
  await addTask(page, "MCP から見えるタスク");
  await expectTasks(page, ["MCP から見えるタスク"]);
  await openView(page, "settings.title");
  await page
    .getByRole("button", { name: t("settings.apiTokens.title") })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("#api-token-name").fill("e2e");
  await button(dialog, t("settings.apiTokens.create")).click();
  const token = await dialog
    .getByLabel(t("settings.apiTokens.tokenLabel"), { exact: true })
    .inputValue();
  const listTaskLists = () =>
    fetch("http://127.0.0.1:5101/demo-lightlist/asia-northeast1/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "list_task_lists", arguments: {} },
      }),
    });
  await eventually(async () =>
    assert.match(await (await listTaskLists()).text(), /\\"openTaskCount\\":1/),
  );
  await button(dialog, t("settings.apiTokens.delete")).click();
  await page
    .getByRole("dialog", { name: t("settings.apiTokens.deleteTitle") })
    .getByRole("button", { name: t("settings.apiTokens.delete"), exact: true })
    .click();
  await eventually(async () =>
    assert.equal((await listTaskLists()).status, 401),
  );
});

it("現在のパスワードを確認してから、パスワードを変更する", async () => {
  const { page, email } = await openSignedUp("password");
  const newPassword = `${PASSWORD}-new`;
  await openView(page, "settings.title");
  await button(page, t("settings.passwordChange.title")).click();
  const submit = button(page, t("settings.passwordChange.submitButton"));
  await page.locator("#current-password").fill("wrong-password");
  await page.locator("#new-password").fill(newPassword);
  await page.locator("#confirm-new-password").fill("mismatch");
  await submit.click();
  await page.getByText(t("auth.validation.confirmPassword.notMatch")).waitFor();
  await page.locator("#confirm-new-password").fill(newPassword);
  await submit.click();
  await page.getByText(t("auth.error.invalidCredential")).waitFor();
  await page.locator("#current-password").fill(PASSWORD);
  await submit.click();
  await page.getByText(t("settings.passwordChange.successMessage")).waitFor();

  const other = await openPage("/login/");
  await signIn(other, email, PASSWORD);
  await other.getByRole("alert").first().waitFor();
  await signIn(other, email, newPassword);
  await other.waitForURL("**/app/**");
});

it("退会するとサーバーのデータが消え、ログインできなくなる", async () => {
  const { page, email } = await openSignedUp("delete");
  await addTask(page, "退会で消えるタスク");
  await eventually(async () =>
    assert.ok(
      JSON.stringify(await readServer("taskLists")).includes(
        "退会で消えるタスク",
      ),
    ),
  );
  await openView(page, "settings.title");
  await button(page, t("settings.danger.deleteAccount")).click();
  const confirmDelete = page
    .getByRole("dialog")
    .getByRole("button", { name: t("auth.button.delete"), exact: true });
  await page.locator("#delete-password").fill("wrong-password");
  await confirmDelete.click();
  await page
    .getByRole("dialog")
    .getByText(t("auth.error.invalidCredential"))
    .waitFor();
  await page.locator("#delete-password").fill(PASSWORD);
  await confirmDelete.click();
  await waitForSignedOut(page);
  assert.equal(
    JSON.stringify(await readServer("taskLists")).includes(
      "退会で消えるタスク",
    ),
    false,
  );
  await page.goto("/login/");
  await signIn(page, email, PASSWORD);
  await page.getByRole("alert").first().waitFor();
});

it("初期データがないアカウントでも、ログインすると作成した初期リストを開く", async () => {
  const email = await createAccountWithoutData("heal");
  const page = await openPage("/login/", {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await signIn(page, email, PASSWORD);
  await page.waitForURL("**/app/**");
  await button(page, t("common.back")).waitFor();
  await addTask(page, "牛乳");
  await expectTasks(page, ["牛乳"]);
});

it("スマートフォンの幅で、一覧と詳細を行き来できる", async () => {
  const { page } = await openSignedUp("mobile", {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await addTask(page, "牛乳");
  await expectTasks(page, ["牛乳"]);
  await button(page, t("common.back")).click();
  await page
    .getByRole("button", { name: t("app.initialTaskListName") })
    .click();
  await expectTasks(page, ["牛乳"]);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    true,
    "横にはみ出さない",
  );
});
