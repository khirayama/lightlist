import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const require = createRequire(import.meta.url);
const common = require("../lib/common.js");
const reminders = require("../lib/reminders.js");
const tasks = require("../lib/tasks.js");
const { hasVisibleTaskListChange, getRegistrations } = require("../lib/notifications.js");

const readVectors = (name) =>
  JSON.parse(
    readFileSync(new URL(`../../../shared/test-vectors/${name}.json`, import.meta.url), "utf8"),
  );

const model = readVectors("model");
const { occurrences, nextFires } = readVectors("reminders");
const toPairs = (items) => items.map(({ id, order }) => [id, order]);
const createTask = (id, order) => ({
  id,
  order,
  text: id,
  completed: false,
  date: "",
  pinned: false,
});
const manual = { autoSort: false, taskInsertPosition: "top" };

describe("Web と同じ規則", () => {
  it("ID・日付・memberKey", () => {
    for (const id of model.ids.valid) assert.equal(common.isValidId(id), true, id);
    for (const id of model.ids.invalid) assert.equal(common.isValidId(id), false, id);
    for (const date of model.dates.valid) assert.equal(tasks.isValidDateKey(date), true, date);
    for (const date of model.dates.invalid) assert.equal(tasks.isValidDateKey(date), false, date);
    for (const { uid, expected } of model.memberKeys) {
      assert.equal(common.memberKeyOf(uid), expected);
    }
  });

  it("order の割り当て", () => {
    for (const { name, orders, expected } of model.assignOrders) {
      const input = orders.map((order, index) => createTask(`t${index}`, order));
      assert.deepEqual(
        tasks.getSortedTasks(input, manual).map(({ order }) => order),
        expected,
        name,
      );
    }
  });

  it("並び替え・表示順", () => {
    for (const vector of readVectors("task-orders")) {
      const reversedIds = vector.tasks.map(({ id }) => id).reverse();
      assert.deepEqual(
        toPairs(tasks.getSortedTasks(vector.tasks, { ...manual, autoSort: true })),
        vector.autoSorted,
      );
      assert.deepEqual(toPairs(tasks.getSortedTasks(vector.tasks, manual)), vector.assigned);
      assert.deepEqual(
        toPairs(tasks.reorderTasksByIds(vector.tasks, reversedIds, false)),
        vector.reversed,
      );
      assert.deepEqual(
        tasks.getOrderedTasks(vector.tasks, true).map(({ id }) => id),
        vector.displayed,
      );
    }
  });
});

it("壊れた task だけを除外し、不正な日付は日付なしにする", () => {
  assert.deepEqual(
    tasks.readTasks({
      tasks: {
        a: { ...createTask("a", 1), date: "2026-02-30" },
        b: { ...createTask("b", 2), text: 1 },
        c: createTask("別 ID", 3),
      },
    }),
    [createTask("a", 1)],
  );
  assert.deepEqual(tasks.readTasks(undefined), []);
});

describe("リマインダーの次回時刻", () => {
  for (const { name, base, expected, ...reminder } of nextFires) {
    it(name, () => {
      const actual = reminders.nextFireAtOf(reminder, Date.parse(base));
      assert.equal(actual, expected === null ? null : Date.parse(expected));
    });
  }

  for (const { name, anchor, repeat, from, to, days } of occurrences) {
    it(`通知日と一致する: ${name}`, () => {
      const reminder = { date: anchor, time: "12:00", repeat, timeZone: "UTC" };
      const actual = [];
      let base = Date.parse(`${from}T00:00:00Z`);
      for (;;) {
        const next = reminders.nextFireAtOf(reminder, base);
        if (next === null || next > Date.parse(`${to}T23:59:59Z`)) break;
        actual.push(new Date(next).toISOString().slice(0, 10));
        base = next + 1;
      }
      assert.deepEqual(actual, days);
    });
  }

  it("不正な時間帯は配信しない", () => {
    const { base, expected: _, name: __, ...reminder } = nextFires[0];
    assert.equal(
      reminders.nextFireAtOf({ ...reminder, timeZone: "Mars/Base" }, Date.parse(base)),
      null,
    );
  });
});

describe("通知の対象", () => {
  const list = { name: "a", tasks: { t: createTask("t", 1) } };
  it("並び順だけの変更は通知しない", () => {
    assert.equal(
      hasVisibleTaskListChange(list, { ...list, tasks: { t: createTask("t", 9) }, history: ["x"] }),
      false,
    );
    assert.equal(hasVisibleTaskListChange(list, { ...list, name: "b" }), true);
    assert.equal(hasVisibleTaskListChange(list, { ...list, tasks: {} }), true);
    assert.equal(
      hasVisibleTaskListChange(list, {
        ...list,
        tasks: { t: { ...createTask("t", 1), completed: true } },
      }),
      true,
    );
  });
  it("壊れた端末登録を除外する", () => {
    assert.deepEqual(
      getRegistrations({
        ok: { token: "x", platform: "ios" },
        empty: { token: "", platform: "ios" },
        broken: 1,
      }),
      [{ deviceId: "ok", token: "x" }],
    );
    assert.deepEqual(getRegistrations(null), []);
  });
});

describe("MCP の入口", () => {
  it("Worker を経由しない要求は 403 にする", async () => {
    process.env.MCP_PROXY_SECRET = "secret";
    const { mcp } = require("../lib/mcp.js");
    for (const secret of [undefined, "", "forged", "secres"]) {
      let status = 0;
      let body;
      const res = {
        set: () => res,
        on: () => res,
        status: (value) => {
          status = value;
          return res;
        },
        json: (value) => {
          body = value;
        },
      };
      await mcp({ method: "POST", headers: {}, get: () => secret }, res);
      assert.equal(status, 403);
      assert.deepEqual(body, { error: "forbidden" });
    }
  });
});
