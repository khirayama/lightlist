import { createHash } from "node:crypto";
import { getFirestore, type QueryDocumentSnapshot } from "firebase-admin/firestore";

export type RecordValue = Record<string, unknown>;

export const isRecord = (value: unknown): value is RecordValue =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const RESERVED_ID_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const isValidId = (value: string): boolean =>
  ID_PATTERN.test(value) && !RESERVED_ID_KEYS.has(value);

export const compareStrings = (left: string, right: string): number =>
  left === right ? 0 : left < right ? -1 : 1;

export const memberKeyOf = (uid: string): string =>
  createHash("sha256").update(`lightlist-member:${uid}`).digest("hex");

export const isTaskListMember = (taskList: RecordValue | undefined, uid: string): boolean =>
  Array.isArray(taskList?.memberKeys) && taskList.memberKeys.includes(memberKeyOf(uid));

export const taskListUrl = (taskListId: string): string =>
  `https://lightlist.app/app/?taskListId=${encodeURIComponent(taskListId)}`;

export const errorCodeOf = (error: unknown, fallback = "unknown"): string =>
  isRecord(error) && (typeof error.code === "string" || typeof error.code === "number")
    ? String(error.code)
    : fallback;

// gRPC の数値コードと、emulator などが返す文字列コードの両方を受ける
const hasStatus = (error: unknown, code: number, name: string): boolean =>
  isRecord(error) && (error.code === code || error.code === name);

export const isNotFound = (error: unknown): boolean => hasStatus(error, 5, "NOT_FOUND");

export const isFailedPrecondition = (error: unknown): boolean =>
  hasStatus(error, 9, "FAILED_PRECONDITION");

export const deleteDocuments = async (snapshots: QueryDocumentSnapshot[]) => {
  const db = getFirestore();
  for (let offset = 0; offset < snapshots.length; offset += 500) {
    const batch = db.batch();
    for (const snapshot of snapshots.slice(offset, offset + 500)) batch.delete(snapshot.ref);
    await batch.commit();
  }
};
