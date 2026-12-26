import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import * as logger from "firebase-functions/logger";
import * as functionsV1 from "firebase-functions/v1";
import { setGlobalOptions } from "firebase-functions/v2";
import { onDocumentWritten, onDocumentWrittenWithAuthContext } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { deleteDocuments, errorCodeOf, isTaskListMember } from "./common";
import { hasVisibleTaskListChange, notifyTaskListMembers } from "./notifications";
import { deliverDueReminders, scheduleReminder } from "./reminders";
import { syncSharePreview } from "./share-preview";

initializeApp();
setGlobalOptions({ region: "asia-northeast1", maxInstances: 3 });

export { mcp } from "./mcp";

export const notifySharedTaskListUpdates = onDocumentWrittenWithAuthContext(
  { document: "taskLists/{taskListId}", memory: "256MiB", timeoutSeconds: 30 },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    const taskListId = event.params.taskListId;
    const syncPreviewPromise = syncSharePreview(
      getFirestore,
      taskListId,
      before,
      after,
      Date.parse(event.time),
    ).catch((error: unknown) => {
      logger.error("share preview sync failed", { taskListId, code: errorCodeOf(error) });
    });
    const actorUid = event.authId;
    if (
      !before ||
      !after ||
      !actorUid ||
      !isTaskListMember(before, actorUid) ||
      !hasVisibleTaskListChange(before, after)
    ) {
      await syncPreviewPromise;
      return;
    }
    await Promise.all([
      syncPreviewPromise,
      notifyTaskListMembers(taskListId, after, actorUid).catch((error: unknown) => {
        logger.error("task list notification failed", { taskListId, code: errorCodeOf(error) });
      }),
    ]);
  },
);

export const scheduleReminderOnWrite = onDocumentWritten(
  { document: "reminders/{reminderId}", memory: "256MiB", timeoutSeconds: 30, retry: true },
  async (event) => {
    if (!event.data?.after.exists) return;
    await scheduleReminder(event.data.after, event.data.before.data());
  },
);

export const deliverReminders = onSchedule(
  {
    schedule: "* * * * *",
    timeZone: "Etc/UTC",
    retryCount: 0,
    maxInstances: 1,
    memory: "256MiB",
    timeoutSeconds: 120,
  },
  deliverDueReminders,
);

export const deleteApiTokensOnUserDelete = functionsV1
  .region("asia-northeast1")
  .runWith({ maxInstances: 1, memory: "256MB", timeoutSeconds: 30, failurePolicy: true })
  .auth.user()
  .onDelete(async (user) => {
    const db = getFirestore();
    const [tokens, reminders] = await Promise.all([
      db.collection("apiTokens").where("uid", "==", user.uid).select().get(),
      db.collection("reminders").where("ownerUid", "==", user.uid).select().get(),
    ]);
    await deleteDocuments([...tokens.docs, ...reminders.docs]);
  });
