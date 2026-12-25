import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { beforeEach, describe, it } from "node:test";

const require = createRequire(import.meta.url);
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const { memberKeyOf } = require("../lib/common.js");
const { notifyTaskListMembers } = require("../lib/notifications.js");
const { deliverDueReminders } = require("../lib/reminders.js");

const PROJECT_ID = "demo-lightlist";
const FUNCTIONS_ORIGIN = process.env.LIGHTLIST_FUNCTIONS_ORIGIN ?? "http://127.0.0.1:5101";
assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator の中で実行してください");

initializeApp({ projectId: PROJECT_ID });
const db = getFirestore();

// FCM の emulator はないため、送信だけを差し替えて送る内容と失敗時の処理を検証する
const sent = [];
let failureOf = () => null;
getMessaging().sendEachForMulticast = async (message) => {
  sent.push(message);
  const responses = message.tokens.map((token) => {
    const code = failureOf(token);
    return code ? { success: false, error: { code } } : { success: true };
  });
  return {
    responses,
    successCount: responses.filter(({ success }) => success).length,
    failureCount: responses.filter(({ success }) => !success).length,
  };
};

const waitFor = async (read, message) => {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`時間内に完了しない: ${message}`);
};

// trigger が前のテストの書き込みを遅れて処理しても混ざらないよう、テストごとに ID を変える
let sequence = 0;
const createId = (prefix) => `${prefix}${Date.now().toString(36)}${(sequence += 1)}`;

const createTask = (id, order, fields = {}) => ({
  id,
  text: id,
  completed: false,
  date: "",
  order,
  pinned: false,
  ...fields,
});

const createList = async (uids, fields = {}) => {
  const id = createId("list");
  const batch = db.batch();
  batch.set(db.doc(`taskLists/${id}`), {
    id,
    name: "買い物",
    tasks: {},
    history: [],
    shareCode: null,
    background: null,
    memberCount: uids.length,
    memberKeys: uids.map(memberKeyOf),
    createdAt: 1,
    updatedAt: 1,
    ...fields,
  });
  for (const uid of uids) {
    batch.set(db.doc(`taskLists/${id}/members/${uid}`), { joinedAt: 1, joinCode: null });
  }
  await batch.commit();
  return id;
};

const tasksOf = async (taskListId) =>
  Object.values((await db.doc(`taskLists/${taskListId}`).get()).data().tasks);

const createReminder = async (ownerUid, fields = {}) => {
  const ref = db.doc(`reminders/${createId("r")}`);
  await ref.set({
    ownerUid,
    text: "薬",
    date: "2030-01-01",
    time: "09:00",
    repeat: { freq: "none", interval: 1, weekdays: [], monthlyBy: "day" },
    timeZone: "Asia/Tokyo",
    taskListId: null,
    enabled: true,
    nextFireAt: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...fields,
  });
  return ref;
};

const devices = (...tokens) =>
  Object.fromEntries(tokens.map((token) => [`d-${token}`, { token, platform: "ios", updatedAt: 1 }]));

beforeEach(() => {
  sent.length = 0;
  failureOf = () => null;
});

describe("Firestore trigger", () => {
  it("共有プレビューを作成・更新し、membership や履歴を載せない", async () => {
    const code = randomBytes(4).toString("hex").toUpperCase();
    const codeRef = db.doc(`shareCodes/${code}`);
    const id = await createList(["alice"], { history: ["秘密"] });
    const batch = db.batch();
    batch.set(codeRef, { taskListId: id, createdAt: 1 });
    batch.update(db.doc(`taskLists/${id}`), { shareCode: code });
    await batch.commit();
    const preview = await waitFor(async () => (await codeRef.get()).data()?.preview, "作成");
    assert.deepEqual(Object.keys(preview).sort(), ["background", "name", "syncedAt", "tasks"]);
    await db.doc(`taskLists/${id}`).update({ "tasks.t1": createTask("t1", 1) });
    await waitFor(async () => (await codeRef.get()).data()?.preview.tasks.t1, "更新");
  });

  it("リマインダーの次回時刻を計算し、停止・変更に追従する", async () => {
    const ref = await createReminder("alice");
    const read = async () => (await ref.get()).data();
    await waitFor(async () => (await read()).nextFireAt === Date.parse("2030-01-01T00:00:00Z"), "作成");
    await ref.update({ time: "10:30", updatedAt: Date.now() });
    await waitFor(async () => (await read()).nextFireAt === Date.parse("2030-01-01T01:30:00Z"), "変更");
    await ref.update({ enabled: false, updatedAt: Date.now() });
    await waitFor(async () => (await read()).nextFireAt === null, "停止");
  });

  it("退会で API トークンとリマインダーを消し、他人の分は残す", async () => {
    const uid = createId("user");
    await getAuth().createUser({ uid });
    const token = db.doc(`apiTokens/${createId("a")}`);
    const otherToken = db.doc(`apiTokens/${createId("b")}`);
    await token.set({ uid, name: "x", createdAt: 1 });
    await otherToken.set({ uid: "other", name: "x", createdAt: 1 });
    const reminder = await createReminder(uid);
    await getAuth().deleteUser(uid);
    await waitFor(
      async () => !(await token.get()).exists && !(await reminder.get()).exists,
      "退会時の削除",
    );
    assert.equal((await otherToken.get()).exists, true);
  });
});

describe("共有リストの更新通知", () => {
  it("操作した本人以外の、有効なメンバーだけへ言語に合わせて送る", async () => {
    const [actor, on, off] = ["actor", "on", "off"].map(createId);
    const id = await createList([actor, on, off]);
    await db.doc(`settings/${actor}`).set({ notifySharedListUpdates: true, notificationDevices: devices("a") });
    await db.doc(`settings/${on}`).set({
      notifySharedListUpdates: true,
      language: "en",
      notificationDevices: devices("ok", "dead"),
    });
    await db.doc(`settings/${off}`).set({ notifySharedListUpdates: false, notificationDevices: devices("c") });
    failureOf = (token) =>
      token === "dead" ? "messaging/registration-token-not-registered" : null;
    const list = (await db.doc(`taskLists/${id}`).get()).data();
    await notifyTaskListMembers(id, list, actor);
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0].tokens.toSorted(), ["dead", "ok"]);
    assert.equal(sent[0].notification.title, "買い物");
    assert.equal(sent[0].notification.body, require("../src/push-locales.json").en);
    assert.deepEqual(sent[0].data, { taskListId: id });
    assert.deepEqual(
      Object.keys((await db.doc(`settings/${on}`).get()).data().notificationDevices),
      ["d-ok"],
      "無効な token は外す",
    );
    await notifyTaskListMembers(id, list, actor);
    assert.equal(sent.length, 1, "10 分以内は再送しない");
  });
});

describe("リマインダーの配信", () => {
  const deliver = async (ownerUid, fields) => {
    // trigger の計算が終わってから、配信時刻を過去へ動かす
    const ref = await createReminder(ownerUid, fields);
    await waitFor(async () => (await ref.get()).data().nextFireAt !== null, "次回時刻");
    const fireAt = Date.now() - 1000;
    await ref.update({ nextFireAt: fireAt });
    await deliverDueReminders();
    return { fireAt, reminder: (await ref.get()).data() };
  };

  it("通知してリストへ追加し、次回へ進める", async () => {
    const uid = createId("owner");
    const id = await createList([uid], { tasks: { t1: createTask("t1", 1) } });
    await db.doc(`settings/${uid}`).set({
      notifyReminders: true,
      autoSort: false,
      taskInsertPosition: "top",
      notificationDevices: devices("x"),
    });
    const { fireAt, reminder } = await deliver(uid, {
      date: "2026-01-01",
      repeat: { freq: "daily", interval: 1, weekdays: [], monthlyBy: "day" },
      taskListId: id,
    });
    const own = sent.filter(({ tokens }) => tokens.includes("x"));
    assert.equal(own.length, 1);
    assert.equal(own[0].notification.body, "薬");
    assert.equal(own[0].data.taskListId, id);
    assert.ok(reminder.nextFireAt > Date.now());
    assert.equal(reminder.enabled, true);
    const tasks = (await tasksOf(id)).toSorted((a, b) => a.order - b.order);
    assert.deepEqual(tasks.map(({ text }) => text), ["薬", "t1"]);
    assert.equal(
      tasks[0].date,
      new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(fireAt),
    );
  });

  it("1 回だけのものは終了し、通知オフなら送らない", async () => {
    const uid = createId("owner");
    await db.doc(`settings/${uid}`).set({ notifyReminders: false, notificationDevices: devices("y") });
    const { reminder } = await deliver(uid, {
      date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
      timeZone: "UTC",
      time: "00:00",
    });
    assert.equal(sent.some(({ tokens }) => tokens.includes("y")), false);
    assert.ok(reminder.nextFireAt === null || reminder.nextFireAt > Date.now());
  });

  it("参加していないリストへは追加しない", async () => {
    const uid = createId("owner");
    const id = await createList(["stranger"]);
    await db.doc(`settings/${uid}`).set({ notifyReminders: true, notificationDevices: devices("z") });
    await deliver(uid, { taskListId: id });
    assert.deepEqual(await tasksOf(id), []);
    const own = sent.filter(({ tokens }) => tokens.includes("z"));
    assert.equal(own.length, 1);
    assert.equal(own[0].data.taskListId, undefined);
  });
});

describe("MCP", () => {
  const createToken = async (uid) => {
    const token = `ll_${randomBytes(32).toString("base64url")}`;
    await db
      .doc(`apiTokens/${createHash("sha256").update(token).digest("hex")}`)
      .set({ uid, name: "test", createdAt: 1 });
    return token;
  };
  const post = (token, body) =>
    fetch(`${FUNCTIONS_ORIGIN}/${PROJECT_ID}/asia-northeast1/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  const call = async (token, name, args = {}) => {
    const response = await post(token, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    });
    assert.equal(response.status, 200);
    const text = await response.text();
    const data = text.startsWith("{")
      ? text
      : text.split("\n").find((line) => line.startsWith("data:")).slice(5);
    const { result, error } = JSON.parse(data);
    if (error) return { isError: true, text: error.message };
    const content = result.content[0].text;
    return result.isError ? { isError: true, text: content } : JSON.parse(content);
  };

  it("トークンなし・不正・削除済みは 401", async () => {
    const token = await createToken(createId("user"));
    await db.doc(`apiTokens/${createHash("sha256").update(token).digest("hex")}`).delete();
    for (const value of [null, "ll_x", `ll_${"a".repeat(43)}`, token]) {
      const response = await post(value, {});
      assert.equal(response.status, 401);
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
  });

  it("タスクの追加・完了・並び替え・削除", async () => {
    const uid = createId("user");
    const token = await createToken(uid);
    const id = await createList([uid]);
    await db.doc(`settings/${uid}`).set({ autoSort: false, taskInsertPosition: "bottom" });
    const { taskLists } = await call(token, "list_task_lists");
    assert.deepEqual(taskLists, [{ id, name: "買い物", shared: false, openTaskCount: 0 }]);
    const first = await call(token, "add_task", { taskListId: id, text: "明日 牛乳" });
    assert.equal(first.task.text, "明日 牛乳", "本文は解析しない");
    const second = await call(token, "add_task", { taskListId: id, text: "卵", date: "2030-01-01" });
    await call(token, "update_task", { taskListId: id, taskId: first.task.id, completed: true });
    const moved = await call(token, "move_task", { taskListId: id, taskId: second.task.id, index: 0 });
    assert.deepEqual(moved.tasks.map(({ text }) => text), ["卵", "明日 牛乳"]);
    const { tasks } = await call(token, "get_tasks", { taskListId: id });
    assert.deepEqual(tasks.map(({ completed }) => completed), [false, true]);
    const removed = await call(token, "update_task", { taskListId: id, taskId: first.task.id, text: "" });
    assert.equal(removed.deleted, true);
    assert.equal((await tasksOf(id)).length, 1);
    const invalid = await call(token, "add_task", { taskListId: id, text: "x", date: "2030-02-30" });
    assert.equal(invalid.isError, true);
    assert.equal((await call(token, "add_task", { taskListId: id, text: " " })).isError, true);
  });

  it("同時に追加しても失われない", async () => {
    const uid = createId("user");
    const token = await createToken(uid);
    const id = await createList([uid]);
    const results = await Promise.all(
      ["a", "b", "c"].map((text) => call(token, "add_task", { taskListId: id, text })),
    );
    const added = results.filter(({ isError }) => !isError).length;
    assert.ok(added >= 1);
    assert.equal((await tasksOf(id)).length, added, "成功と返した分はすべて保存されている");
  });

  it("他人のリストとリマインダーは見えず、触れない", async () => {
    const token = await createToken(createId("user"));
    const id = await createList(["stranger"], { tasks: { t1: createTask("t1", 1) } });
    const reminder = await createReminder("stranger");
    assert.deepEqual((await call(token, "list_task_lists")).taskLists, []);
    assert.deepEqual((await call(token, "list_reminders")).reminders, []);
    for (const [name, args] of [
      ["get_tasks", { taskListId: id }],
      ["add_task", { taskListId: id, text: "x" }],
      ["update_task", { taskListId: id, taskId: "t1", text: "x" }],
      ["move_task", { taskListId: id, taskId: "t1", index: 0 }],
      ["update_reminder", { reminderId: reminder.id, text: "x" }],
      ["delete_reminder", { reminderId: reminder.id }],
      ["add_reminder", { text: "x", date: "2030-01-01", time: "09:00", timeZone: "UTC", taskListId: id }],
    ]) {
      const result = await call(token, name, args);
      assert.equal(result.isError, true, name);
      assert.match(result.text, /not found/, name);
    }
    assert.equal((await reminder.get()).exists, true);
    assert.equal((await tasksOf(id))[0].text, "t1");
  });

  it("リマインダーの追加・一時停止・削除", async () => {
    const token = await createToken(createId("user"));
    const past = await call(token, "add_reminder", { text: "x", date: "2020-01-01", time: "09:00", timeZone: "UTC" });
    assert.match(past.text, /past/);
    const { reminder } = await call(token, "add_reminder", {
      text: "薬",
      date: "2030-01-01",
      time: "09:00",
      timeZone: "Asia/Tokyo",
      repeat: { freq: "weekly" },
    });
    assert.deepEqual(reminder.repeat.weekdays, [2]);
    assert.equal(reminder.nextFireAt, "2030-01-01T00:00:00.000Z");
    const paused = await call(token, "update_reminder", { reminderId: reminder.id, enabled: false });
    assert.equal(paused.reminder.status, "paused");
    await call(token, "delete_reminder", { reminderId: reminder.id });
    assert.deepEqual((await call(token, "list_reminders")).reminders, []);
  });
});
