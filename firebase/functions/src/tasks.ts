import { FieldValue } from "firebase-admin/firestore";
import { compareStrings, isRecord, isValidId } from "./common";

export type Task = {
  id: string;
  text: string;
  completed: boolean;
  date: string;
  order: number;
  pinned: boolean;
};

export type TaskSettings = {
  autoSort: boolean;
  taskInsertPosition: "top" | "bottom";
};

export const isValidDateKey = (value: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
};

const readTask = (taskId: string, value: unknown): Task | null =>
  isRecord(value) &&
  isValidId(taskId) &&
  value.id === taskId &&
  typeof value.text === "string" &&
  typeof value.completed === "boolean" &&
  typeof value.date === "string" &&
  typeof value.order === "number" &&
  Number.isFinite(value.order) &&
  (value.pinned == null || typeof value.pinned === "boolean")
    ? {
        id: taskId,
        text: value.text,
        completed: value.completed,
        date: value.date && isValidDateKey(value.date) ? value.date : "",
        order: value.order,
        pinned: value.pinned === true,
      }
    : null;

export const readTasks = (taskList: unknown): Task[] => {
  const tasks = isRecord(taskList) && isRecord(taskList.tasks) ? taskList.tasks : {};
  return Object.entries(tasks).flatMap(([taskId, value]) => readTask(taskId, value) ?? []);
};

export const hasTaskContent = (task: Pick<Task, "date" | "pinned" | "text">): boolean =>
  task.text.trim().length > 0 || Boolean(task.date) || task.pinned;

export const resolveTaskSettings = (data: unknown): TaskSettings => {
  const settings = isRecord(data) ? data : {};
  const taskInsertPosition = settings.taskInsertPosition ?? "top";
  const autoSort = settings.autoSort ?? true;
  if (
    (taskInsertPosition !== "top" && taskInsertPosition !== "bottom") ||
    typeof autoSort !== "boolean"
  ) {
    throw new Error("Settings data is malformed");
  }
  return { autoSort, taskInsertPosition };
};

const getTaskDisplayGroup = (task: Pick<Task, "completed" | "pinned">): number => {
  if (task.completed) return 2;
  return task.pinned ? 0 : 1;
};

export const getOrderedTasks = (tasks: Task[], displayOrder = false): Task[] =>
  tasks.filter(hasTaskContent).sort((a, b) => {
    const groupDifference = displayOrder ? getTaskDisplayGroup(a) - getTaskDisplayGroup(b) : 0;
    return groupDifference || a.order - b.order || compareStrings(a.id, b.id);
  });

// 並びを保ったまま、書き換える task が最少になるように order を割り当てる。
// 最長増加部分列の order は変えず、残りへ前後の中間値を入れる。小数の精度が足りないときだけ全件を連番に戻す
const assignTaskOrders = (tasks: Task[]): Task[] => {
  const tails: number[] = [];
  const previous: number[] = [];
  tasks.forEach((task, index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (tasks[tails[middle]].order < task.order) low = middle + 1;
      else high = middle;
    }
    previous.push(low > 0 ? tails[low - 1] : -1);
    tails[low] = index;
  });
  const kept = new Set<number>();
  for (
    let index = tails[tails.length - 1] ?? -1;
    index >= 0;
    index = previous[index]
  ) {
    kept.add(index);
  }

  const orders = tasks.map((task) => task.order);
  let start = 0;
  while (start < orders.length) {
    if (kept.has(start)) {
      start += 1;
      continue;
    }
    let end = start;
    while (end < orders.length && !kept.has(end)) end += 1;
    const count = end - start;
    const lower = start > 0 ? orders[start - 1] : null;
    const upper = end < orders.length ? orders[end] : null;
    for (let offset = 1; offset <= count; offset += 1) {
      orders[start + offset - 1] =
        lower === null
          ? (upper ?? count + 1) - (count + 1 - offset)
          : upper === null
            ? lower + offset
            : lower + ((upper - lower) * offset) / (count + 1);
    }
    start = end;
  }
  const isIncreasing = orders.every(
    (order, index) =>
      Number.isFinite(order) && (index === 0 || orders[index - 1] < order),
  );
  return tasks.map((task, index) => ({
    ...task,
    order: isIncreasing ? orders[index] : index + 1,
  }));
};

const getAutoSortedTasks = (tasks: Task[]): Task[] =>
  assignTaskOrders(
    [...tasks].sort(
      (a, b) =>
        getTaskDisplayGroup(a) - getTaskDisplayGroup(b) ||
        compareStrings(a.date || "9999-12-31", b.date || "9999-12-31") ||
        a.order - b.order ||
        compareStrings(a.id, b.id),
    ),
  );

export const getSortedTasks = (tasks: Task[], settings: TaskSettings): Task[] =>
  settings.autoSort ? getAutoSortedTasks(tasks) : assignTaskOrders(tasks);

export const insertTask = (
  orderedTasks: Task[],
  task: Omit<Task, "order">,
  settings: TaskSettings,
): Task[] => {
  const atTop = settings.taskInsertPosition === "top";
  const newTask: Task = {
    ...task,
    order: atTop
      ? (orderedTasks[0]?.order ?? 1) - 1
      : (orderedTasks[orderedTasks.length - 1]?.order ?? 0) + 1,
  };
  return getSortedTasks(atTop ? [newTask, ...orderedTasks] : [...orderedTasks, newTask], settings);
};

const canReorderTasks = (
  first: Pick<Task, "completed" | "date" | "pinned">,
  second: Pick<Task, "completed" | "date" | "pinned">,
  autoSort: boolean,
): boolean =>
  !autoSort ||
  (getTaskDisplayGroup(first) === getTaskDisplayGroup(second) && first.date === second.date);

export const reorderTasksByIds = (
  tasks: Task[],
  orderedTaskIds: string[],
  autoSort: boolean,
): Task[] | null => {
  if (tasks.length !== orderedTaskIds.length || new Set(orderedTaskIds).size !== tasks.length) {
    return null;
  }
  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const nextTasks = orderedTaskIds.flatMap((taskId) => tasksById.get(taskId) ?? []);
  if (
    nextTasks.length !== tasks.length ||
    nextTasks.some((task, index) => !canReorderTasks(task, tasks[index], autoSort))
  ) {
    return null;
  }
  return assignTaskOrders(nextTasks);
};

const TASK_FIELDS = ["text", "completed", "date", "order", "pinned"] as const;

export const buildTaskUpdateData = (
  previousTasks: Task[],
  tasks: Task[],
): Record<string, unknown> => {
  const updates: Record<string, unknown> = {};
  const previousById = new Map(previousTasks.map((task) => [task.id, task]));
  const nextTaskIds = new Set(tasks.map((task) => task.id));
  for (const task of previousTasks) {
    if (!nextTaskIds.has(task.id)) updates[`tasks.${task.id}`] = FieldValue.delete();
  }
  for (const task of tasks) {
    const previous = previousById.get(task.id);
    if (!previous) {
      updates[`tasks.${task.id}`] = task;
      continue;
    }
    for (const field of TASK_FIELDS) {
      if (previous[field] !== task[field]) updates[`tasks.${task.id}.${field}`] = task[field];
    }
  }
  return updates;
};
