import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, beforeEach, describe, it } from "node:test";
import { deleteApp, initializeApp } from "firebase/app";
import {
  arrayRemove,
  arrayUnion,
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  increment,
  query,
  setDoc,
  setLogLevel,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import type { Firestore } from "firebase/firestore";

// 毎回全 document を消すため、同じ emulator を使う Functions のテストと project を分ける
const PROJECT_ID = "demo-lightlist-rules";
const [host, port] = (
  process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8180"
).split(":");

setLogLevel("silent");

const connect = (uid: string | null) => {
  const app = initializeApp(
    { projectId: PROJECT_ID, apiKey: "test" },
    uid ?? "anonymous",
  );
  const db = getFirestore(app);
  connectFirestoreEmulator(
    db,
    host,
    Number(port),
    uid ? { mockUserToken: { user_id: uid } } : {},
  );
  return { app, db };
};

const clients = {
  alice: connect("alice"),
  bob: connect("bob"),
  carol: connect("carol"),
  anonymous: connect(null),
};
const alice = clients.alice.db;
const bob = clients.bob.db;
const carol = clients.carol.db;
const anonymous = clients.anonymous.db;

const LIST = "list1";
const CODE = "ABCD1234";
const NOW = 1_798_000_000_000;

const memberKey = (uid: string) =>
  createHash("sha256").update(`lightlist-member:${uid}`).digest("hex");

const allowed = (operation: Promise<unknown>) => operation;
const denied = (operation: Promise<unknown>) =>
  assert.rejects(operation, { code: "permission-denied" });

const newTaskList = (uid: string, id = LIST) => ({
  id,
  name: "リスト",
  tasks: {},
  history: [],
  shareCode: null,
  background: null,
  memberCount: 1,
  memberKeys: [memberKey(uid)],
  createdAt: NOW,
  updatedAt: NOW,
});

const task = (id: string) => ({
  id,
  text: "牛乳",
  completed: false,
  date: "",
  order: 1,
  pinned: false,
});

// 以下はアプリ（sync.ts）と同じ形の batch
const createList = (
  db: Firestore,
  uid: string,
  { id = LIST, data = {}, member = {}, order = true } = {},
) => {
  const batch = writeBatch(db);
  batch.set(doc(db, "taskLists", id), { ...newTaskList(uid, id), ...data });
  batch.set(doc(db, "taskLists", id, "members", uid), {
    joinedAt: NOW,
    joinCode: null,
    ...member,
  });
  if (order)
    batch.set(
      doc(db, "taskListOrder", uid),
      { [id]: { order: 1 }, createdAt: NOW, updatedAt: NOW },
      { merge: true },
    );
  return batch.commit();
};

const share = (db: Firestore, code = CODE, previous: string | null = null) => {
  const batch = writeBatch(db);
  if (previous) batch.delete(doc(db, "shareCodes", previous));
  batch.set(doc(db, "shareCodes", code), { taskListId: LIST, createdAt: NOW });
  batch.update(doc(db, "taskLists", LIST), { shareCode: code, updatedAt: NOW });
  return batch.commit();
};

const join = (
  db: Firestore,
  uid: string,
  { code = CODE, key = memberKey(uid), count = 1, order = true } = {},
) => {
  const batch = writeBatch(db);
  if (order)
    batch.set(
      doc(db, "taskListOrder", uid),
      { [LIST]: { order: 1 }, createdAt: NOW, updatedAt: NOW },
      { merge: true },
    );
  batch.set(doc(db, "taskLists", LIST, "members", uid), {
    joinedAt: NOW,
    joinCode: code,
  });
  batch.update(doc(db, "taskLists", LIST), {
    memberCount: increment(count),
    memberKeys: arrayUnion(key),
    updatedAt: NOW,
  });
  return batch.commit();
};

const leave = (db: Firestore, uid: string) => {
  const batch = writeBatch(db);
  batch.update(doc(db, "taskListOrder", uid), {
    [LIST]: deleteField(),
    updatedAt: NOW,
  });
  batch.delete(doc(db, "taskLists", LIST, "members", uid));
  batch.update(doc(db, "taskLists", LIST), {
    memberCount: increment(-1),
    memberKeys: arrayRemove(memberKey(uid)),
    updatedAt: NOW,
  });
  return batch.commit();
};

const removeList = (db: Firestore, uid: string, code: string | null) => {
  const batch = writeBatch(db);
  batch.update(doc(db, "taskListOrder", uid), {
    [LIST]: deleteField(),
    updatedAt: NOW,
  });
  batch.delete(doc(db, "taskLists", LIST, "members", uid));
  if (code) batch.delete(doc(db, "shareCodes", code));
  batch.delete(doc(db, "taskLists", LIST));
  return batch.commit();
};

beforeEach(async () => {
  const response = await fetch(
    `http://${host}:${port}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
    { method: "DELETE" },
  );
  assert.equal(response.status, 200);
});

after(() =>
  Promise.all(Object.values(clients).map(({ app }) => deleteApp(app))),
);

describe("settings / taskListOrder", () => {
  const settings = {
    theme: "system",
    language: "ja",
    taskInsertPosition: "top",
    autoSort: true,
    notifySharedListUpdates: false,
    notifyReminders: false,
    hapticsEnabled: false,
    startupView: "taskList",
    createdAt: NOW,
    updatedAt: NOW,
  };

  it("本人だけが読み書きできる", async () => {
    await allowed(setDoc(doc(alice, "settings", "alice"), settings));
    await allowed(getDoc(doc(alice, "settings", "alice")));
    await allowed(
      updateDoc(doc(alice, "settings", "alice"), {
        "notificationDevices.d1": { token: "t", platform: "web", updatedAt: 1 },
      }),
    );
    for (const db of [bob, anonymous]) {
      await denied(getDoc(doc(db, "settings", "alice")));
      await denied(setDoc(doc(db, "settings", "alice"), settings));
      await denied(deleteDoc(doc(db, "settings", "alice")));
      await denied(getDoc(doc(db, "taskListOrder", "alice")));
      await denied(
        setDoc(doc(db, "taskListOrder", "alice"), { updatedAt: NOW }),
      );
    }
  });

  it("許可していない field と値を拒否する", async () => {
    for (const change of [
      { admin: true },
      { theme: "red" },
      { language: "ru" },
      { autoSort: "yes" },
      { startupView: "home" },
      { updatedAt: "now" },
    ])
      await denied(
        setDoc(doc(alice, "settings", "alice"), { ...settings, ...change }),
      );
  });
});

describe("taskLists", () => {
  it("作成者だけが読み書きできる", async () => {
    await allowed(createList(alice, "alice"));
    await allowed(getDoc(doc(alice, "taskLists", LIST)));
    const own = await getDocs(
      query(
        collection(alice, "taskLists"),
        where("memberKeys", "array-contains", memberKey("alice")),
      ),
    );
    assert.equal(own.size, 1);
    await allowed(
      updateDoc(doc(alice, "taskLists", LIST), {
        "tasks.t1": task("t1"),
        history: ["牛乳"],
        updatedAt: NOW,
      }),
    );
    for (const db of [bob, anonymous]) {
      await denied(getDoc(doc(db, "taskLists", LIST)));
      await denied(getDocs(collection(db, "taskLists")));
      await denied(
        getDocs(
          query(
            collection(db, "taskLists"),
            where("memberKeys", "array-contains", memberKey("alice")),
          ),
        ),
      );
      await denied(
        updateDoc(doc(db, "taskLists", LIST), { name: "x", updatedAt: NOW }),
      );
      await denied(deleteDoc(doc(db, "taskLists", LIST)));
      await denied(getDoc(doc(db, "taskLists", LIST, "members", "alice")));
    }
  });

  it("作成時の不正な形を拒否する", async () => {
    await denied(createList(anonymous, "alice"));
    await denied(createList(alice, "bob"));
    await denied(createList(alice, "alice", { order: false }));
    for (const data of [
      { id: "other" },
      { memberCount: 2 },
      { memberKeys: [memberKey("alice"), memberKey("bob")] },
      { memberKeys: [memberKey("bob")] },
      { memberKeys: ["alice"] },
      { shareCode: CODE },
      { background: "red" },
      { ownerUid: "alice" },
      { createdAt: "now" },
      { history: Array.from({ length: 301 }, String) },
    ])
      await denied(createList(alice, "alice", { data }));
  });

  it("更新時に固定の field と membership を書き換えられない", async () => {
    await createList(alice, "alice");
    for (const change of [
      { id: "other" },
      { createdAt: 1 },
      { memberCount: 2 },
      { memberCount: 0 },
      { memberKeys: arrayUnion(memberKey("bob")) },
      { shareCode: CODE },
      { extra: 1 },
      { name: 1 },
      { background: "#12345" },
      { history: Array.from({ length: 301 }, String) },
    ])
      await denied(updateDoc(doc(alice, "taskLists", LIST), change));
    await allowed(
      updateDoc(doc(alice, "taskLists", LIST), { background: "#A1b2C3" }),
    );
  });

  it("最後のメンバーだけが、関連 document と同時に削除できる", async () => {
    await createList(alice, "alice");
    await denied(deleteDoc(doc(alice, "taskLists", LIST)));
    await share(alice);
    await denied(removeList(alice, "alice", null));
    await join(bob, "bob");
    await denied(removeList(alice, "alice", CODE));
    await leave(bob, "bob");
    await allowed(removeList(alice, "alice", CODE));
  });
});

describe("共有", () => {
  beforeEach(() => createList(alice, "alice"));

  it("コードの発行・解決・回転・解除", async () => {
    await allowed(share(alice));
    await allowed(getDoc(doc(anonymous, "shareCodes", CODE)));
    await denied(getDocs(collection(alice, "shareCodes")));
    await allowed(share(alice, "WXYZ9876", CODE));
    assert.equal(
      (await getDoc(doc(anonymous, "shareCodes", CODE))).exists(),
      false,
    );
    const batch = writeBatch(alice);
    batch.delete(doc(alice, "shareCodes", "WXYZ9876"));
    batch.update(doc(alice, "taskLists", LIST), { shareCode: null });
    await allowed(batch.commit());
  });

  it("リストと食い違うコードを作れない", async () => {
    await denied(
      setDoc(doc(alice, "shareCodes", CODE), {
        taskListId: LIST,
        createdAt: NOW,
      }),
    );
    await denied(share(bob));
    await denied(share(alice, "abcd1234"));
    await share(alice);
    await denied(share(alice, "WXYZ9876"));
    await denied(deleteDoc(doc(alice, "shareCodes", CODE)));
    await denied(
      updateDoc(doc(alice, "shareCodes", CODE), { taskListId: "x" }),
    );
    await denied(deleteDoc(doc(bob, "shareCodes", CODE)));
  });

  it("コードがあれば参加でき、読み書き・退出ができる", async () => {
    await share(alice);
    await allowed(join(bob, "bob"));
    await allowed(getDoc(doc(bob, "taskLists", LIST)));
    await allowed(
      updateDoc(doc(bob, "taskLists", LIST), { "tasks.t1": task("t1") }),
    );
    await denied(getDoc(doc(carol, "taskLists", LIST)));
    await allowed(leave(bob, "bob"));
    await denied(getDoc(doc(bob, "taskLists", LIST)));
  });

  it("コードなし・誤ったコード・解除後のコードでは参加できない", async () => {
    await denied(join(bob, "bob"));
    await share(alice);
    await denied(join(bob, "bob", { code: "WXYZ9876" }));
    await share(alice, "WXYZ9876", CODE);
    await denied(join(bob, "bob"));
  });

  it("参加と退出で他人の membership を操作できない", async () => {
    await share(alice);
    await denied(join(bob, "carol"));
    await denied(join(bob, "bob", { key: memberKey("carol") }));
    await denied(join(bob, "bob", { count: 2 }));
    await denied(join(bob, "bob", { order: false }));
    await join(bob, "bob");
    await denied(join(bob, "bob"));
    await denied(deleteDoc(doc(bob, "taskLists", LIST, "members", "alice")));
    await denied(
      updateDoc(doc(bob, "taskLists", LIST), {
        memberCount: increment(-1),
        memberKeys: arrayRemove(memberKey("alice")),
      }),
    );
  });
});

describe("reminders", () => {
  const reminder = {
    ownerUid: "alice",
    text: "薬",
    date: "2030-01-01",
    time: "09:00",
    repeat: { freq: "none", interval: 1, weekdays: [], monthlyBy: "day" },
    timeZone: "Asia/Tokyo",
    taskListId: null,
    enabled: true,
    nextFireAt: null,
    createdAt: NOW,
    updatedAt: NOW,
  };

  it("本人だけが読み書きできる", async () => {
    const ref = doc(alice, "reminders", "r1");
    await allowed(setDoc(ref, reminder));
    await allowed(updateDoc(ref, { text: "水", enabled: false }));
    await allowed(updateDoc(ref, { text: "薬".repeat(200) }));
    await allowed(updateDoc(ref, { text: "💊".repeat(100) }));
    await allowed(
      getDocs(
        query(collection(alice, "reminders"), where("ownerUid", "==", "alice")),
      ),
    );
    for (const db of [bob, anonymous]) {
      await denied(getDoc(doc(db, "reminders", "r1")));
      await denied(updateDoc(doc(db, "reminders", "r1"), { text: "x" }));
      await denied(deleteDoc(doc(db, "reminders", "r1")));
      await denied(setDoc(doc(db, "reminders", "r2"), reminder));
    }
    await allowed(deleteDoc(ref));
  });

  it("不正な値と、配信時刻・所有者の書き換えを拒否する", async () => {
    const weekly = { ...reminder.repeat, freq: "weekly" };
    for (const change of [
      { text: "  " },
      { text: "x".repeat(201) },
      { date: "2030-13-01" },
      { time: "24:00" },
      { nextFireAt: NOW },
      { taskListId: "a/b" },
      { sourceTaskKey: "x" },
      { extra: 1 },
      { repeat: weekly },
      { repeat: { ...weekly, weekdays: [8] } },
      { repeat: { ...weekly, weekdays: [1, 1] } },
      { repeat: { ...reminder.repeat, freq: "daily", interval: 0 } },
      { repeat: { ...reminder.repeat, freq: "daily", interval: 100 } },
    ])
      await denied(
        setDoc(doc(alice, "reminders", "r1"), { ...reminder, ...change }),
      );
    await allowed(
      setDoc(doc(alice, "reminders", "r1"), {
        ...reminder,
        repeat: { ...weekly, weekdays: [1, 7] },
        taskListId: LIST,
        sourceTaskKey: `${LIST}:t1`,
      }),
    );
    for (const change of [
      { nextFireAt: NOW },
      { ownerUid: "bob" },
      { createdAt: 1 },
    ])
      await denied(updateDoc(doc(alice, "reminders", "r1"), change));
  });
});

describe("apiTokens とその他", () => {
  const hash = "a".repeat(64);
  const token = { uid: "alice", name: "Claude", createdAt: NOW };

  it("本人だけが一覧・作成・削除でき、hash の照会はできない", async () => {
    const ref = doc(alice, "apiTokens", hash);
    await allowed(setDoc(ref, token));
    await allowed(
      getDocs(
        query(collection(alice, "apiTokens"), where("uid", "==", "alice")),
      ),
    );
    await denied(getDoc(ref));
    await denied(updateDoc(ref, { name: "x" }));
    await denied(
      getDocs(query(collection(bob, "apiTokens"), where("uid", "==", "alice"))),
    );
    await denied(deleteDoc(doc(bob, "apiTokens", hash)));
    await denied(setDoc(doc(bob, "apiTokens", "b".repeat(64)), token));
    await denied(setDoc(doc(alice, "apiTokens", "short"), token));
    await denied(
      setDoc(doc(alice, "apiTokens", "c".repeat(64)), {
        ...token,
        name: "x".repeat(51),
      }),
    );
    await allowed(deleteDoc(ref));
  });

  it("Functions 専用と未定義の collection は触れない", async () => {
    for (const path of ["notificationThrottles/x", "unknown/x"]) {
      await denied(getDoc(doc(alice, path)));
      await denied(setDoc(doc(alice, path), { a: 1 }));
    }
  });
});
