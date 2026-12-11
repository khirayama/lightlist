import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const locales = JSON.parse(
  await readFile(
    resolve(import.meta.dirname, "../../../shared/locales/locales.json"),
    "utf8",
  ),
);
const pushLocales = Object.fromEntries(
  Object.entries(locales).map(([language, locale]) => [
    language,
    locale.pushNotifications.sharedListUpdated,
  ]),
);

await writeFile(
  resolve(import.meta.dirname, "../src/push-locales.json"),
  `${JSON.stringify(pushLocales, null, 2)}\n`,
);
