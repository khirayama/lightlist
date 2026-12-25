import assert from "node:assert/strict";
import { it } from "node:test";
import type { Page } from "playwright-core";
import {
  addTask,
  button,
  eventually,
  expectTasks,
  openPage,
  openSignedUp,
  readServer,
  t,
} from "./harness.ts";

const generateCode = async (page: Page) => {
  await button(page, t("taskList.share")).click();
  const dialog = page.getByRole("dialog");
  await button(dialog, t("taskList.generateShare")).click();
  const code = await dialog
    .getByLabel(t("taskList.shareCode"), { exact: true })
    .inputValue();
  assert.match(code, /^[A-Z0-9]{8}$/);
  return code;
};

const closeDialog = async (page: Page) => {
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
};

const join = async (page: Page, code: string, task: string) => {
  await eventually(async () => {
    await page.goto(`/sharecodes/?code=${code}`);
    await page.getByText(task, { exact: true }).waitFor({ timeout: 2000 });
  });
  await button(page, t("pages.sharecode.addToOrder")).click();
  await page.waitForURL("**/app/**");
  await expectTasks(page, [task]);
};

it("共有コードで参加した 2 人の変更が、互いにリアルタイムで届く", async () => {
  const [{ page: alice }, { page: bob }] = await Promise.all([
    openSignedUp("alice"),
    openSignedUp("bob"),
  ]);
  await addTask(alice, "牛乳");
  await expectTasks(alice, ["牛乳"]);
  const code = await generateCode(alice);
  await closeDialog(alice);

  await join(bob, code, "牛乳");

  await addTask(bob, "卵");
  await expectTasks(alice, ["卵", "牛乳"]);
  await alice.getByRole("checkbox", { name: "牛乳", exact: true }).check();
  await eventually(async () =>
    assert.equal(
      await bob
        .getByRole("checkbox", { name: "牛乳", exact: true })
        .isChecked(),
      true,
    ),
  );

  // 同時に追加しても、どちらも失われない
  await Promise.all([addTask(alice, "A"), addTask(bob, "B")]);
  await eventually(async () => {
    for (const page of [alice, bob])
      for (const text of ["A", "B", "卵", "牛乳"])
        assert.equal(
          await page.getByRole("checkbox", { name: text, exact: true }).count(),
          1,
        );
  });

  // 一方が抜けても、もう一方には残る
  await button(bob, t("taskList.editDetails")).click();
  await button(bob.getByRole("dialog"), t("taskList.deleteList")).click();
  await bob
    .getByRole("dialog", { name: t("taskList.deleteListConfirm.title") })
    .getByRole("button", { name: t("auth.button.delete"), exact: true })
    .click();
  await expectTasks(bob, []);
  await alice.reload();
  await alice.getByRole("checkbox", { name: "A", exact: true }).waitFor();
});

it("タスク操作の直後にリスト名を変えても、他の人の変更が表示され続ける", async () => {
  const [{ page: alice }, { page: bob }] = await Promise.all([
    openSignedUp("alice"),
    openSignedUp("bob"),
  ]);
  await addTask(alice, "牛乳");
  const code = await generateCode(alice);
  await closeDialog(alice);
  await join(bob, code, "牛乳");

  // 圏外にして、2 つの書き込みが必ず同時に応答待ちになるようにする
  await alice.context().setOffline(true);
  await addTask(alice, "卵");
  await button(alice, t("taskList.editDetails")).click();
  const dialog = alice.getByRole("dialog");
  await dialog.getByRole("textbox").first().fill("共同");
  await button(dialog, t("taskList.save")).click();
  await dialog.waitFor({ state: "detached" });
  await alice.context().setOffline(false);
  await expectTasks(bob, ["卵", "牛乳"]);

  await addTask(bob, "パン");
  await expectTasks(alice, ["パン", "卵", "牛乳"]);
});

it("未ログインでは閲覧だけができ、解除したコードは使えなくなる", async () => {
  const { page: owner } = await openSignedUp("owner");
  await addTask(owner, "公開タスク");
  await expectTasks(owner, ["公開タスク"]);
  const code = await generateCode(owner);
  await eventually(async () =>
    assert.ok(
      JSON.stringify(
        (await readServer("shareCodes")).find(({ id }) => id === code),
      ).includes("公開タスク"),
    ),
  );

  const guest = await openPage(`/sharecodes/?code=${code.toLowerCase()}`);
  await guest.getByText("公開タスク", { exact: true }).waitFor();
  assert.equal(await button(guest, t("pages.sharecode.addToOrder")).count(), 0);
  assert.equal(await guest.getByRole("combobox").count(), 0);

  await button(owner.getByRole("dialog"), t("taskList.removeShare")).click();
  await button(
    owner.getByRole("dialog"),
    t("taskList.generateShare"),
  ).waitFor();
  await guest.reload();
  await guest.getByText(t("pages.sharecode.notFound")).waitFor();
});

it("存在しないコードと不正なコードはエラーになる", async () => {
  for (const code of ["ZZZZ9999", "../x", ""]) {
    const page = await openPage(
      `/sharecodes/?code=${encodeURIComponent(code)}`,
    );
    await page.getByText(t("pages.sharecode.notFound")).waitFor();
  }
});
