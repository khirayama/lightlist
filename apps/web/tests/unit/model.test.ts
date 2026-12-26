import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import type { Language, Task, TaskListStoreTask } from "../../src/model.ts";
import { loadModel, readVectors } from "./load.ts";
import { buildOrderVectors } from "./order-vectors.ts";

type ExpectedDate =
  | { offset: number }
  | { weekday: number }
  | { date: string }
  | { monthDay: string }
  | null;

type CurrentTask = Pick<Task, "text" | "date" | "pinned">;

type ModelVectors = {
  ids: { valid: string[]; invalid: string[] };
  dates: { valid: string[]; invalid: string[] };
  shareCodes: { input: string; expected: string | null }[];
  taskInputs: {
    language: Language;
    input: string;
    text: string;
    date: ExpectedDate;
    pinned: boolean;
  }[];
  taskEdits: {
    name: string;
    language: Language;
    current: CurrentTask;
    input: string;
    text: string;
    date: string;
    pinned: boolean;
  }[];
  sheetInputs: {
    name: string;
    language: Language;
    current: CurrentTask | null;
    input: string;
    date: string;
    pinned: boolean;
    expected: { text: string; date: string; pinned: boolean };
  }[];
  assignOrders: { name: string; orders: number[]; expected: number[] }[];
  histories: {
    name: string;
    text: string;
    old: string | null;
    history: string[];
    expected: string[];
  }[];
  heldPositions: {
    name: string;
    ids: string[];
    held: Record<string, number>;
    expected: string[];
  }[];
};

const model = await loadModel();
const vectors = readVectors<ModelVectors>("model");

const toKey = (date: Date) =>
  [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

const resolveExpectedDate = (expected: ExpectedDate): string => {
  if (!expected) return "";
  if ("date" in expected) return expected.date;
  const now = new Date();
  if ("monthDay" in expected) {
    const thisYear = `${toKey(now).slice(0, 4)}-${expected.monthDay}`;
    return thisYear >= toKey(now)
      ? thisYear
      : `${now.getFullYear() + 1}-${expected.monthDay}`;
  }
  const offset =
    "offset" in expected
      ? expected.offset
      : (expected.weekday - now.getDay() + 7) % 7;
  return toKey(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12),
  );
};

const createTask = (
  id: string,
  order: number,
  fields: Partial<TaskListStoreTask> = {},
): TaskListStoreTask => ({
  id,
  order,
  text: id,
  completed: false,
  date: "",
  pinned: false,
  ...fields,
});

const manualSettings = {
  autoSort: false,
  language: "ja",
  taskInsertPosition: "top",
} as const;

describe("識別子と日付", () => {
  it("ID", () => {
    for (const id of [...vectors.ids.valid, "x".repeat(128)])
      assert.equal(model.isSafeId(id), true, id);
    for (const id of [...vectors.ids.invalid, "x".repeat(129)])
      assert.equal(model.isSafeId(id), false, id);
  });

  it("日付", () => {
    for (const date of vectors.dates.valid) {
      const parsed = model.parseTaskDateValue(date);
      assert.ok(parsed, date);
      assert.equal(model.formatDate(parsed), date);
    }
    for (const date of vectors.dates.invalid)
      assert.equal(model.parseTaskDateValue(date), undefined, date);
  });

  it("共有コード", () => {
    for (const { input, expected } of vectors.shareCodes)
      assert.equal(model.normalizeShareCodeInput(input), expected, input);
  });

  it("言語", () => {
    for (const [input, expected] of [
      ["ja-JP", "ja"],
      ["en_US", "en"],
      ["zh-Hans-CN", "zh-CN"],
      ["pt", "pt-BR"],
      ["in", "id"],
      ["ru", "ja"],
      [null, "ja"],
    ] as const)
      assert.equal(model.normalizeLanguage(input), expected);
  });
});

describe("入力解析", () => {
  for (const { language, input, text, date, pinned } of vectors.taskInputs) {
    it(`${language}: ${input}`, () => {
      const actual = model.resolveTaskInput(input, language);
      assert.deepEqual(
        { text: actual.text, date: actual.date, pinned: actual.pinned },
        { text, date: resolveExpectedDate(date), pinned },
      );
    });
  }

  for (const edit of vectors.taskEdits) {
    it(`編集: ${edit.name}`, () => {
      const actual = model.resolveTaskInput(
        edit.input,
        edit.language,
        edit.current,
      );
      assert.deepEqual(
        { text: actual.text, date: actual.date, pinned: actual.pinned },
        { text: edit.text, date: edit.date, pinned: edit.pinned },
      );
    });
  }

  for (const sheet of vectors.sheetInputs) {
    it(`シート: ${sheet.name}`, () => {
      const { text, date, pinned } = model.resolveTaskSheetInput(
        { text: sheet.input, date: sheet.date, pinned: sheet.pinned },
        sheet.language,
        sheet.current ?? undefined,
      );
      assert.deepEqual({ text, date, pinned }, sheet.expected);
    });
  }

  it("当年にない日付と、繰り上げ先の年にない日付は解析しない", (context) => {
    context.mock.timers.enable({
      apis: ["Date"],
      now: new Date(2028, 2, 1, 12),
    });
    assert.equal(model.resolveTaskInput("2/29 x", "ja").text, "2/29 x");
    context.mock.timers.setTime(new Date(2028, 1, 28, 12).getTime());
    assert.equal(model.resolveTaskInput("2/29 x", "ja").date, "2028-02-29");
    context.mock.timers.setTime(new Date(2027, 1, 28, 12).getTime());
    assert.equal(model.resolveTaskInput("2/29 x", "ja").date, "");
  });

  it("年末は翌年へ繰り上げる", (context) => {
    context.mock.timers.enable({
      apis: ["Date"],
      now: new Date(2026, 11, 31, 23, 59),
    });
    assert.equal(model.resolveTaskInput("明日 x", "ja").date, "2027-01-01");
    assert.equal(model.resolveTaskInput("1/1 x", "ja").date, "2027-01-01");
    assert.equal(model.resolveTaskInput("12/31 x", "ja").date, "2026-12-31");
  });
});

describe("並び順", () => {
  for (const { name, orders, expected } of vectors.assignOrders) {
    it(name, () => {
      const tasks = orders.map((order, index) =>
        createTask(`t${index}`, order),
      );
      assert.deepEqual(
        model.getSortedTasks(tasks, manualSettings).map(({ order }) => order),
        expected,
      );
    });
  }

  it("共通ベクタが Web の実装と一致する（違えば order-vectors.ts で再生成する）", () => {
    assert.deepEqual(readVectors("task-orders"), buildOrderVectors(model));
  });

  it("並びを保ち、書き換えを最少にする", () => {
    for (const { tasks } of buildOrderVectors(model)) {
      const assigned = model.getSortedTasks(tasks, manualSettings);
      assert.deepEqual(
        assigned.map(({ id }) => id),
        tasks.map(({ id }) => id),
      );
      assigned.forEach(({ order }, index) => {
        assert.ok(index === 0 || assigned[index - 1].order < order);
      });
      const longest: number[] = [];
      tasks.forEach(({ order }, index) => {
        longest.push(
          1 +
            Math.max(
              0,
              ...tasks.flatMap((task, previous) =>
                previous < index && task.order < order
                  ? [longest[previous]]
                  : [],
              ),
            ),
        );
      });
      assert.equal(
        assigned.filter(({ order }, index) => order !== tasks[index].order)
          .length,
        tasks.length - Math.max(...longest),
      );
    }
  });

  it("ピン留め → 通常 → 完了、各グループは日付順（日付なしは最後）", () => {
    const tasks = [
      createTask("done", 1, { completed: true, pinned: true }),
      createTask("none", 2),
      createTask("late", 3, { date: "2030-02-01" }),
      createTask("early", 4, { date: "2030-01-01" }),
      createTask("pinned", 5, { pinned: true }),
    ];
    assert.deepEqual(
      model.getAutoSortedTasks(tasks).map(({ id }) => id),
      ["pinned", "early", "late", "none", "done"],
    );
  });

  it("自動並び替え中は日付かグループの違う task と入れ替えない", () => {
    const tasks = [
      createTask("a", 1, { date: "2030-01-01" }),
      createTask("b", 2, { date: "2030-01-01" }),
      createTask("c", 3),
    ];
    assert.deepEqual(
      model.reorderTasksByIds(tasks, ["b", "a", "c"], true)?.map((t) => t.id),
      ["b", "a", "c"],
    );
    assert.equal(model.reorderTasksByIds(tasks, ["a", "c", "b"], true), null);
    assert.equal(model.reorderTasksByIds(tasks, ["a", "b"], false), null);
    assert.equal(model.reorderTasksByIds(tasks, ["a", "b", "b"], false), null);
    assert.equal(model.reorderTasksByIds(tasks, ["a", "b", "x"], false), null);
  });

  for (const { name, ids, held, expected } of vectors.heldPositions) {
    it(`位置の保持: ${name}`, () => {
      assert.deepEqual(
        model
          .holdTaskPositions(
            ids.map((id) => ({ id })),
            new Map(Object.entries(held)),
          )
          .map(({ id }) => id),
        expected,
      );
    });
  }
});

describe("保存データ", () => {
  const store = {
    id: "list",
    name: "リスト",
    tasks: { a: createTask("a", 1) },
    history: ["牛乳"],
    shareCode: null,
    background: null,
    memberCount: 1,
    memberKeys: ["key"],
    createdAt: 1,
    updatedAt: 1,
  };

  it("変わった field だけを書く", () => {
    const [a, b, c] = ["a", "b", "c"].map((id, index) =>
      createTask(id, index + 1),
    );
    const updates = model.buildTaskUpdateData(
      [a, b],
      [{ ...a, completed: true }, c],
    );
    assert.deepEqual(Object.keys(updates).sort(), [
      "tasks.a.completed",
      "tasks.b",
      "tasks.c",
    ]);
    assert.equal(updates["tasks.a.completed"], true);
    assert.deepEqual(updates["tasks.c"], c);
    assert.deepEqual(model.buildTaskUpdateData([a, b], [a, b]), {});
  });

  it("壊れた task と history の要素だけを除外する", () => {
    const parsed = model.assertTaskListStore(
      {
        ...store,
        history: ["牛乳", 1, null],
        tasks: {
          a: createTask("a", 1, { date: "2026-02-30" }),
          b: { ...createTask("b", 2), text: 1 },
          c: { ...createTask("c", 3), order: Number.NaN },
          d: createTask("別 ID", 4),
          "e.f": createTask("e.f", 5),
        },
      },
      "list",
    );
    assert.deepEqual(parsed.history, ["牛乳"]);
    assert.deepEqual(parsed.tasks, { a: createTask("a", 1) });
  });

  it("壊れたリストは読み込まない", () => {
    assert.ok(model.assertTaskListStore(store, "list"));
    for (const broken of [
      { id: "other" },
      { name: 1 },
      { tasks: [] },
      { memberCount: 0 },
      { memberKeys: [1] },
      { updatedAt: "1" },
      { shareCode: 1 },
    ])
      assert.throws(
        () => model.assertTaskListStore({ ...store, ...broken }, "list"),
        JSON.stringify(broken),
      );
  });

  for (const { name, text, old, history, expected } of vectors.histories) {
    it(`入力候補: ${name}`, () => {
      assert.deepEqual(
        model.buildHistory({ ...store, history }, text, old ?? undefined),
        expected,
      );
    });
  }

  it("入力候補は 300 件まで", () => {
    const history = Array.from({ length: 300 }, (_, index) => `h${index}`);
    const next = model.buildHistory({ ...store, history }, "new");
    assert.equal(next.length, 300);
    assert.equal(next[0], "new");
  });
});

describe("暗号化ヘルパー", () => {
  it("sha256Hex が subtle の有無にかかわらず node:crypto と一致する", async () => {
    const cases = [
      "",
      "lightlist-member:uid-123",
      "日本語テスト🎉",
      "a".repeat(55),
      "a".repeat(56),
      "a".repeat(64),
      "a".repeat(128),
    ];
    for (const input of cases) {
      const expected = createHash("sha256").update(input).digest("hex");
      assert.equal(await model.sha256Hex(input), expected);
      assert.equal(await model.sha256Hex(input, undefined), expected);
    }
  });

  it("generateUuid が UUID v4 形式を返す", () => {
    assert.match(
      model.generateUuid(),
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
