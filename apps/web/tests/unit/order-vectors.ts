import { writeFileSync } from "node:fs";
import type { TaskListStoreTask } from "../../src/model.ts";
import { loadModel, vectorsUrl } from "./load.ts";

type Model = Awaited<ReturnType<typeof loadModel>>;

const DATES = ["", "2030-01-01", "2030-01-02", "2031-12-31"];

// 乱数の種を固定し、同じ内容を何度でも生成できるようにする
const createRandom = (seed: number) => {
  let state = seed;
  return (limit: number) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor((state / 0x80000000) * limit);
  };
};

const toPairs = (tasks: TaskListStoreTask[]) =>
  tasks.map(({ id, order }) => [id, order]);

export const buildOrderVectors = (model: Model) => {
  const random = createRandom(20261225);
  return Array.from({ length: 60 }, (_, index) => {
    const tasks = Array.from(
      { length: 1 + random(9) },
      (__, taskIndex): TaskListStoreTask => ({
        id: `t${taskIndex}`,
        text: `task ${taskIndex}`,
        completed: random(3) === 0,
        date: DATES[random(DATES.length)],
        order: (random(24) - 6) / (index % 2 === 0 ? 1 : 4),
        pinned: random(4) === 0,
      }),
    );
    const manual = { autoSort: false, language: "ja" as const };
    const reversedIds = tasks.map((task) => task.id).reverse();
    return {
      tasks,
      autoSorted: toPairs(model.getAutoSortedTasks(tasks)),
      assigned: toPairs(
        model.getSortedTasks(tasks, { ...manual, taskInsertPosition: "top" }),
      ),
      reversed: toPairs(
        model.reorderTasksByIds(tasks, reversedIds, false) ?? [],
      ),
      displayed: model
        .getOrderedTasks(
          { tasks: Object.fromEntries(tasks.map((task) => [task.id, task])) },
          true,
        )
        .map((task) => task.id),
    };
  });
};

if (import.meta.main) {
  writeFileSync(
    vectorsUrl("task-orders"),
    `[\n${buildOrderVectors(await loadModel())
      .map((vector) => JSON.stringify(vector))
      .join(",\n")}\n]\n`,
  );
}
