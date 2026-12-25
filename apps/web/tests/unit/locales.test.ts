import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { readLocales } from "./load.ts";

const repoRoot = resolve(import.meta.dirname, "../../../..");
const locales = readLocales();

const flatten = (
  node: Record<string, unknown>,
  prefix = "",
): Map<string, string> =>
  new Map(
    Object.entries(node).flatMap(([key, value]): [string, string][] =>
      typeof value === "string"
        ? [[prefix + key, value]]
        : typeof value === "object" && value !== null && !Array.isArray(value)
          ? [...flatten(value as Record<string, unknown>, `${prefix}${key}.`)]
          : [],
    ),
  );

const isText = (key: string) => !key.startsWith("datePatterns.");
const base = flatten(locales.ja);
const placeholdersOf = (text: string) =>
  [...new Set(text.match(/{{\s*[^}]+}}/g))].sort();

describe("文言", () => {
  it("対応言語が揃っている", () => {
    assert.deepEqual(Object.keys(locales).sort(), [
      "ar",
      "de",
      "en",
      "es",
      "fr",
      "hi",
      "id",
      "ja",
      "ko",
      "pt-BR",
      "zh-CN",
    ]);
  });

  for (const [language, locale] of Object.entries(locales)) {
    it(`${language}: key と置換変数が ja と一致し、空でない`, () => {
      const texts = flatten(locale);
      assert.deepEqual(
        [...texts.keys()].filter(isText).sort(),
        [...base.keys()].filter(isText).sort(),
      );
      for (const [key, text] of texts) {
        if (!isText(key)) continue;
        assert.ok(text.trim(), key);
        assert.deepEqual(
          placeholdersOf(text),
          placeholdersOf(base.get(key) ?? ""),
          key,
        );
      }
    });
  }

  for (const [platform, directory, pattern] of [
    ["web", "apps/web/src", /\bt\(\s*"([\w.]+)"/g],
    [
      "ios",
      "apps/ios/Lightlist/Sources",
      /\b(?:t|translations\.t)\(\s*"([\w.]+)"/g,
    ],
    [
      "android",
      "apps/android/app/src/main/java/com/lightlist/app",
      /\bt\(\s*"([\w.]+)"/g,
    ],
  ] as const) {
    it(`${platform}: 使っている key がすべてある`, () => {
      const used = readdirSync(resolve(repoRoot, directory), {
        recursive: true,
        encoding: "utf8",
      })
        .filter((file) => /\.(tsx?|swift|kt)$/.test(file))
        .flatMap((file) => [
          ...readFileSync(resolve(repoRoot, directory, file), "utf8").matchAll(
            pattern,
          ),
        ])
        .map((match) => match[1]);
      assert.ok(used.length > 50);
      assert.deepEqual(
        [...new Set(used)].filter((key) => !base.has(key)),
        [],
      );
    });
  }
});
