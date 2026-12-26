import en from "../design/copy/tasks-en.json" with { type: "json" };
const local = (t) => (process.env.DEMO_LANG === "en" ? en[t] : t);
import { createRequire } from "node:module";
import { randomBytes, createHash } from "node:crypto";
import { once } from "node:events";
const require = createRequire(
  new URL("../../firebase/functions/package.json", import.meta.url),
);
if (
  !["127.0.0.1:8180", "localhost:8180"].includes(
    process.env.FIRESTORE_EMULATOR_HOST,
  )
)
  throw Error("Local emulator required");
process.env.FUNCTIONS_EMULATOR = "true";
require("firebase-admin/app").initializeApp({ projectId: "lightlist-dev" });
const db = require("firebase-admin/firestore").getFirestore();
const express = require("express");
const { mcp } = require("./lib/mcp.js");
const token = "ll_" + randomBytes(32).toString("base64url");
const day = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return new Intl.DateTimeFormat("sv-SE").format(date);
};
async function call(name, args) {
  const app = express();
  app.use(
    express.json({
      verify(req, res, buf) {
        req.rawBody = buf;
      },
    }),
  );
  app.post("/mcp", mcp);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/mcp",
      {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name, arguments: args },
        }),
      },
    );
    const text = await response.text();
    const { result, error } = JSON.parse(
      text.startsWith("{")
        ? text
        : text
            .split("\n")
            .find((l) => l.startsWith("data:"))
            .slice(5),
    );
    if (!response.ok || error || result?.isError)
      throw Error(error?.message ?? result?.content?.[0]?.text ?? "MCP failed");
  } finally {
    server.close();
  }
}
export async function seed() {
  const [base] = (await db.collection("taskLists").get()).docs;
  const [order] = (await db.collection("taskListOrder").get()).docs;
  const uid = order.id;
  const lists = [
    [
      base.id,
      "自分のこと",
      null,
      [
        ["歯医者を予約する", 0],
        ["図書館に本を返す", 1],
        ["朝のランニング 5km", 1],
        ["美術館のチケットを取る", 3],
        ["読みたい本をメモする"],
        ["花を飾る"],
      ],
    ],
    [
      "work",
      "仕事",
      "#38BDF8",
      [
        ["企画書を仕上げる", 1],
        ["デザインレビュー", 2],
        ["撮影場所を下見する", 4],
        ["新しい名刺を注文する"],
      ],
    ],
    [
      "trip",
      "京都の旅",
      "#FBBF24",
      [
        ["町家の宿を予約する", 2],
        ["新幹線の時間を決める", 3],
        ["朝ごはんのお店を探す"],
        ["フィルムを買う"],
        ["行きたい庭園を選ぶ"],
      ],
    ],
  ];
  const batch = db.batch();
  const orders = {};
  for (const [index, [id, name, background, rows]] of lists.entries()) {
    const tasks = Object.fromEntries(
      rows.map(([text, d], i) => [
        "item" + i,
        {
          id: "item" + i,
          text: local(text),
          order: i,
          date: d === undefined ? "" : day(d),
          completed: !index && i === 5,
          pinned: !index && !i,
        },
      ]),
    );
    const ref = db.doc("taskLists/" + id);
    batch.set(ref, {
      ...base.data(),
      id,
      name: local(name),
      background,
      tasks,
    });
    batch.set(ref.collection("members").doc(uid), {
      joinedAt: Date.now(),
      joinCode: null,
    });
    orders[id] = { order: index + 1 };
  }
  batch.update(order.ref, orders);
  batch.set(
    db.doc("apiTokens/" + createHash("sha256").update(token).digest("hex")),
    { uid, name: "demo", createdAt: Date.now() },
  );
  await batch.commit();
  for (const [time, text, offset] of [
    ["07:30", "ランニングに出る", 1],
    ["10:00", "見積もりを送る", 1],
    ["18:30", "図書館に本を返す", 1],
  ])
    await call("add_reminder", {
      time,
      text: local(text),
      date: day(offset),
      timeZone: "Asia/Tokyo",
    });
}
export const add = () =>
  call("add_task", {
    taskListId: "work",
    text: local("見積もりを送る"),
    date: day(1),
    pinned: true,
  });
export const close = () => db.terminate();
