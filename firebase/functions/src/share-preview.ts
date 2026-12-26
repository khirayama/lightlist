import type { Firestore } from "firebase-admin/firestore";
import { isRecord, type RecordValue } from "./common";
import { readTasks } from "./tasks";

const SHARE_CODE_PATTERN = /^[A-Z0-9]{8}$/;

const shareCodeOf = (value: RecordValue | undefined): string | null =>
  typeof value?.shareCode === "string" && SHARE_CODE_PATTERN.test(value.shareCode)
    ? value.shareCode
    : null;

const previewOf = (taskList: RecordValue) => ({
  name: typeof taskList.name === "string" ? taskList.name : "",
  background: typeof taskList.background === "string" ? taskList.background : null,
  tasks: Object.fromEntries(readTasks(taskList).map((task) => [task.id, task])),
});

export const syncSharePreview = async (
  getDb: () => Firestore,
  taskListId: string,
  before: RecordValue | undefined,
  after: RecordValue | undefined,
  syncedAt: number,
): Promise<void> => {
  const shareCode = shareCodeOf(after);
  if (!after || !shareCode) return;
  const preview = previewOf(after);
  if (
    before &&
    shareCodeOf(before) === shareCode &&
    JSON.stringify(previewOf(before)) === JSON.stringify(preview)
  ) {
    return;
  }
  const db = getDb();
  const shareCodeRef = db.collection("shareCodes").doc(shareCode);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(shareCodeRef);
    const data = snapshot.data();
    if (data?.taskListId !== taskListId) return;
    const previous: unknown = isRecord(data.preview) ? data.preview.syncedAt : undefined;
    if (typeof previous === "number" && previous > syncedAt) return;
    transaction.update(shareCodeRef, { preview: { ...preview, syncedAt } });
  });
};
