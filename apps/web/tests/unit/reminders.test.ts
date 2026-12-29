import assert from "node:assert/strict";
import { it } from "node:test";
import { importSource, loadModel, readVectors } from "./load.ts";

type Occurrences = {
  name: string;
  anchor: string;
  repeat: Parameters<
    typeof import("../../src/reminders.tsx").isReminderOccurrence
  >[1];
  from: string;
  to: string;
  days: string[];
}[];

// reminders.tsx が読み込む ui.tsx は、読み込み時に window へ listener を登録する
Object.assign(globalThis, { window: new EventTarget() });
const { formatDate, getInitialReminderDateTime, truncateReminderText } =
  await loadModel();
const { isReminderOccurrence } =
  await importSource<typeof import("../../src/reminders.tsx")>("reminders.tsx");

const toDate = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
};

it("本文は UTF-16 で 200 単位までで、絵文字を途中で切らない", () => {
  assert.equal(truncateReminderText("薬".repeat(200)), "薬".repeat(200));
  assert.equal(truncateReminderText("💊".repeat(101)), "💊".repeat(100));
  assert.equal(
    truncateReminderText(`薬${"💊".repeat(100)}`),
    `薬${"💊".repeat(99)}`,
  );
});

for (const { name, anchor, repeat, from, to, days } of readVectors<{
  occurrences: Occurrences;
}>("reminders").occurrences) {
  it(`通知日: ${name}`, () => {
    const actual: string[] = [];
    const end = toDate(to);
    for (const day = toDate(from); day <= end; day.setDate(day.getDate() + 1)) {
      if (isReminderOccurrence(toDate(anchor), repeat, day))
        actual.push(formatDate(day));
    }
    assert.deepEqual(actual, days);
  });
}

for (const { name, draftDate, now, date, time } of readVectors<{
  initialDateTimes: {
    name: string;
    draftDate: string | null;
    now: string;
    date: string;
    time: string;
  }[];
}>("reminders").initialDateTimes) {
  it(`新規作成の初期日時: ${name}`, () => {
    const actual = getInitialReminderDateTime(
      draftDate ?? undefined,
      new Date(now),
    );
    assert.deepEqual(
      { date: formatDate(actual.date), time: actual.time },
      { date, time },
    );
  });
}
