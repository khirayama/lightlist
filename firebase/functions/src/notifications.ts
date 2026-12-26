import { FieldPath, FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { getMessaging, type MulticastMessage } from "firebase-admin/messaging";
import * as logger from "firebase-functions/logger";
import { errorCodeOf, isRecord, taskListUrl, type RecordValue } from "./common";
import pushLocales from "./push-locales.json";

const NOTIFICATION_COOLDOWN_MS = 10 * 60 * 1000;
const NOTIFICATION_TITLE_MAX_LENGTH = 100;
const MULTICAST_TOKEN_LIMIT = 500;
const INVALID_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);
const RECENT_NOTIFICATIONS_MAX_ENTRIES = 10_000;
const recentNotifications = new Map<string, number>();

export type DeviceRegistration = { deviceId: string; token: string };

type Delivery = { delivered: number; failureCodes: string[]; invalidDeviceIds: string[] };

const notificationBody = (language: unknown): string =>
  typeof language === "string" && Object.hasOwn(pushLocales, language)
    ? pushLocales[language as keyof typeof pushLocales]
    : pushLocales.ja;

const taskSignature = (value: unknown): string =>
  isRecord(value)
    ? JSON.stringify([value.id, value.text, value.completed, value.date, value.pinned === true])
    : "";

const tasksOf = (taskList: RecordValue): RecordValue =>
  isRecord(taskList.tasks) ? taskList.tasks : {};

export const hasVisibleTaskListChange = (before: RecordValue, after: RecordValue): boolean => {
  if (before.name !== after.name) return true;
  const previousTasks = tasksOf(before);
  const nextTasks = tasksOf(after);
  for (const taskId of new Set([...Object.keys(previousTasks), ...Object.keys(nextTasks)])) {
    const previousTask = Object.hasOwn(previousTasks, taskId) ? previousTasks[taskId] : undefined;
    const nextTask = Object.hasOwn(nextTasks, taskId) ? nextTasks[taskId] : undefined;
    if (taskSignature(previousTask) !== taskSignature(nextTask)) return true;
  }
  return false;
};

export const getRegistrations = (value: unknown): DeviceRegistration[] =>
  isRecord(value)
    ? Object.entries(value).flatMap(([deviceId, entry]) =>
        deviceId.length > 0 &&
        isRecord(entry) &&
        typeof entry.token === "string" &&
        entry.token.length > 0 &&
        typeof entry.platform === "string"
          ? [{ deviceId, token: entry.token }]
          : [],
      )
    : [];

const removeDevices = async (uid: string, [first, ...rest]: string[]) => {
  await getFirestore()
    .collection("settings")
    .doc(uid)
    .update(
      new FieldPath("notificationDevices", first),
      FieldValue.delete(),
      ...rest.flatMap((deviceId) => [new FieldPath("notificationDevices", deviceId), FieldValue.delete()]),
    );
};

// 送信に失敗した端末のうち token が無効なものは、次回以降に送らないよう settings から外す
export const sendToDevices = async (
  uid: string,
  registrations: DeviceRegistration[],
  messageOf: (tokens: string[]) => MulticastMessage,
): Promise<Delivery> => {
  const delivery: Delivery = { delivered: 0, failureCodes: [], invalidDeviceIds: [] };
  for (let offset = 0; offset < registrations.length; offset += MULTICAST_TOKEN_LIMIT) {
    const batch = registrations.slice(offset, offset + MULTICAST_TOKEN_LIMIT);
    const response = await getMessaging().sendEachForMulticast(
      messageOf(batch.map(({ token }) => token)),
    );
    delivery.delivered += response.successCount;
    const invalidDeviceIds: string[] = [];
    response.responses.forEach((result, index) => {
      if (result.success) return;
      const code = result.error?.code ?? "unknown";
      delivery.failureCodes.push(code);
      if (INVALID_TOKEN_CODES.has(code)) invalidDeviceIds.push(batch[index].deviceId);
    });
    if (invalidDeviceIds.length === 0) continue;
    await removeDevices(uid, invalidDeviceIds).then(
      () => delivery.invalidDeviceIds.push(...invalidDeviceIds),
      (error: unknown) => delivery.failureCodes.push(errorCodeOf(error, "cleanup_failed")),
    );
  }
  return delivery;
};

const isCoolingDown = (notifiedAt: unknown, now: number): boolean =>
  typeof notifiedAt === "number" && now - notifiedAt < NOTIFICATION_COOLDOWN_MS;

const claimNotification = async (throttleKey: string): Promise<boolean> => {
  const now = Date.now();
  if (isCoolingDown(recentNotifications.get(throttleKey), now)) return false;
  for (const [key, notifiedAt] of recentNotifications) {
    if (!isCoolingDown(notifiedAt, now)) recentNotifications.delete(key);
  }
  const db = getFirestore();
  const throttleRef = db.collection("notificationThrottles").doc(throttleKey);
  const storedAt = await db.runTransaction(async (transaction) => {
    const stored: unknown = (await transaction.get(throttleRef)).data()?.notifiedAt;
    if (typeof stored === "number" && isCoolingDown(stored, now)) return stored;
    transaction.set(throttleRef, {
      notifiedAt: now,
      expireAt: Timestamp.fromMillis(now + NOTIFICATION_COOLDOWN_MS),
    });
    return null;
  });
  if (recentNotifications.size >= RECENT_NOTIFICATIONS_MAX_ENTRIES) {
    const oldest = recentNotifications.keys().next().value;
    if (oldest !== undefined) recentNotifications.delete(oldest);
  }
  recentNotifications.set(throttleKey, storedAt ?? now);
  return storedAt === null;
};

const releaseNotification = async (throttleKey: string) => {
  recentNotifications.delete(throttleKey);
  await getFirestore().collection("notificationThrottles").doc(throttleKey).delete();
};

const sharedListMessage = (
  tokens: string[],
  taskListId: string,
  title: string,
  body: string,
): MulticastMessage => ({
  tokens,
  notification: { title, body },
  data: { taskListId },
  android: {
    priority: "high",
    collapseKey: taskListId,
    notification: { channelId: "shared_list_updates", tag: taskListId },
  },
  apns: {
    headers: { "apns-collapse-id": taskListId },
    payload: { aps: { sound: "default" } },
  },
  webpush: {
    notification: { tag: taskListId },
    fcmOptions: { link: taskListUrl(taskListId) },
  },
});

export const notifyTaskListMembers = async (
  taskListId: string,
  taskList: RecordValue,
  actorUid: string,
) => {
  if (typeof taskList.memberCount !== "number" || taskList.memberCount <= 1) return;
  const name =
    typeof taskList.name === "string"
      ? Array.from(taskList.name).slice(0, NOTIFICATION_TITLE_MAX_LENGTH).join("")
      : "";
  const title = name.trim().length > 0 ? name : "Lightlist";
  const throttleKey = `${taskListId}_${actorUid}`;
  if (!(await claimNotification(throttleKey))) return;

  const db = getFirestore();
  let delivered = 0;
  const failureCodes: string[] = [];
  try {
    const members = await db
      .collection("taskLists")
      .doc(taskListId)
      .collection("members")
      .select()
      .get();
    const results = await Promise.allSettled(
      members.docs
        .filter((member) => member.id !== actorUid)
        .map(async ({ id: uid }) => {
          const settings = (await db.collection("settings").doc(uid).get()).data();
          if (settings?.notifySharedListUpdates !== true) return;
          const body = notificationBody(settings.language);
          const delivery = await sendToDevices(
            uid,
            getRegistrations(settings.notificationDevices),
            (tokens) => sharedListMessage(tokens, taskListId, title, body),
          );
          delivered += delivery.delivered;
          failureCodes.push(...delivery.failureCodes);
        }),
    );
    for (const result of results) {
      if (result.status === "rejected") failureCodes.push(errorCodeOf(result.reason, "member_failed"));
    }
  } catch (error) {
    await releaseNotification(throttleKey).catch(() => undefined);
    throw error;
  }
  logger.info("shared list notification", { taskListId, delivered, failureCodes });
  if (delivered === 0 && failureCodes.length > 0) await releaseNotification(throttleKey);
};
