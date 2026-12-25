import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import i18next from "i18next";
import { runnerImport } from "vite";

const webRoot = resolve(import.meta.dirname, "../..");

export const vectorsUrl = (name: string) =>
  new URL(`../../../../shared/test-vectors/${name}.json`, import.meta.url);

export const readVectors = <T>(name: string): T =>
  JSON.parse(readFileSync(vectorsUrl(name), "utf8"));

export const readLocales = (): Record<string, Record<string, unknown>> =>
  JSON.parse(
    readFileSync(resolve(webRoot, "../../shared/locales/locales.json"), "utf8"),
  );

// アプリの source は bundler 前提の import を使うため、Vite の変換を通して読み込む
export const importSource = async <T>(path: string): Promise<T> =>
  (
    await runnerImport<T>(resolve(webRoot, "src", path), {
      root: webRoot,
      configFile: false,
      logLevel: "error",
      resolve: { alias: { "@": resolve(webRoot, "src") } },
    })
  ).module;

export const loadModel = async () => {
  await i18next.init({
    lng: "ja",
    fallbackLng: "ja",
    resources: Object.fromEntries(
      Object.entries(readLocales()).map(([language, translation]) => [
        language,
        { translation },
      ]),
    ),
  });
  return importSource<typeof import("../../src/model.ts")>("model.ts");
};
