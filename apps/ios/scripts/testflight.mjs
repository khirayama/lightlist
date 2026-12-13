#!/usr/bin/env node
import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";

const bundleId = "app.lightlist.ios";
const api = "https://api.appstoreconnect.apple.com/v1";
const whatsNew =
  "最新の変更を含むテスト版です。不具合や気になった点は TestFlight のフィードバックから送ってください。";
const pollIntervalMs = 30_000;
const processingTimeoutMs = 90 * 60_000;

const [version, buildNumber] = process.argv.slice(2);
const keyId = process.env.LIGHTLIST_ASC_KEY_ID?.trim();
const issuerId = process.env.LIGHTLIST_ASC_ISSUER_ID?.trim();
const groupNames = (process.env.LIGHTLIST_TESTFLIGHT_GROUPS ?? "")
  .split(",")
  .map((name) => name.trim())
  .filter(Boolean);

if (!version || !buildNumber) {
  console.error("使い方: testflight.mjs <version> <build>");
  process.exit(1);
}
if (!keyId || !issuerId) {
  console.error("LIGHTLIST_ASC_KEY_ID と LIGHTLIST_ASC_ISSUER_ID を設定してください");
  process.exit(1);
}
if (groupNames.length === 0) {
  console.error("LIGHTLIST_TESTFLIGHT_GROUPS に配布先の TestFlight グループ名を設定してください");
  process.exit(1);
}

const privateKey = await readFile(
  process.env.LIGHTLIST_ASC_KEY_PATH?.trim() ||
    `${homedir()}/.appstoreconnect/private_keys/AuthKey_${keyId}.p8`,
  "utf8",
);

const base64url = (value) => Buffer.from(value).toString("base64url");

const createToken = () => {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "ES256", kid: keyId, typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({ iss: issuerId, iat: now, exp: now + 1200, aud: "appstoreconnect-v1" }),
  );
  const signature = createSign("SHA256")
    .update(`${header}.${claims}`)
    .sign({ key: privateKey, dsaEncoding: "ieee-p1363" }, "base64url");
  return `${header}.${claims}.${signature}`;
};

const call = async (label, path, init = {}) => {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${createToken()}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${label}に失敗しました: ${response.status} ${text}`);
  }
  return text ? JSON.parse(text) : null;
};

const query = (params) => new URLSearchParams(params).toString();

const [app] = (await call("アプリの取得", `/apps?${query({ "filter[bundleId]": bundleId })}`)).data;
if (!app) {
  throw new Error(`App Store Connect に ${bundleId} のアプリがありません`);
}

const allGroups = (await call("TestFlight グループの取得", `/apps/${app.id}/betaGroups?limit=200`))
  .data;
const groups = groupNames.map((name) => {
  const group = allGroups.find((candidate) => candidate.attributes.name === name);
  if (!group) {
    const available = allGroups.map((candidate) => candidate.attributes.name).join(", ");
    throw new Error(`TestFlight グループ「${name}」がありません（既存: ${available || "なし"}）`);
  }
  return group;
});

const findBuild = async () => {
  const deadline = Date.now() + processingTimeoutMs;
  while (Date.now() < deadline) {
    const [build] = (
      await call(
        "ビルドの取得",
        `/builds?${query({
          "filter[app]": app.id,
          "filter[version]": buildNumber,
          "filter[preReleaseVersion.version]": version,
          limit: "1",
        })}`,
      )
    ).data;
    const state = build?.attributes.processingState;
    if (state === "VALID") {
      return build;
    }
    if (state === "FAILED" || state === "INVALID") {
      throw new Error(`ビルド ${version} (${buildNumber}) の処理が ${state} になりました`);
    }
    console.log(`ビルド ${version} (${buildNumber}) の処理を待っています: ${state ?? "未登録"}`);
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }
  throw new Error(`ビルド ${version} (${buildNumber}) の処理が ${processingTimeoutMs / 60_000} 分で終わりませんでした`);
};

const build = await findBuild();
const externalGroups = groups.filter((group) => !group.attributes.isInternalGroup);

if (externalGroups.length > 0) {
  const localizations = (
    await call("What to Test の取得", `/builds/${build.id}/betaBuildLocalizations`)
  ).data;
  if (localizations.length === 0) {
    await call("What to Test の作成", "/betaBuildLocalizations", {
      method: "POST",
      body: JSON.stringify({
        data: {
          type: "betaBuildLocalizations",
          attributes: { locale: "ja", whatsNew },
          relationships: { build: { data: { type: "builds", id: build.id } } },
        },
      }),
    });
  }
  for (const localization of localizations.filter((item) => !item.attributes.whatsNew)) {
    await call("What to Test の更新", `/betaBuildLocalizations/${localization.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        data: { type: "betaBuildLocalizations", id: localization.id, attributes: { whatsNew } },
      }),
    });
  }
}

const assignedGroups = groups.filter((group) => !group.attributes.hasAccessToAllBuilds);
if (assignedGroups.length > 0) {
  await call("TestFlight グループへの追加", `/builds/${build.id}/relationships/betaGroups`, {
    method: "POST",
    body: JSON.stringify({
      data: assignedGroups.map((group) => ({ type: "betaGroups", id: group.id })),
    }),
  });
}

if (externalGroups.length > 0) {
  const [submission] = (
    await call(
      "Beta App Review の確認",
      `/betaAppReviewSubmissions?${query({ "filter[build]": build.id })}`,
    )
  ).data;
  const reviewState =
    submission?.attributes.betaReviewState ??
    (
      await call("Beta App Review への提出", "/betaAppReviewSubmissions", {
        method: "POST",
        body: JSON.stringify({
          data: {
            type: "betaAppReviewSubmissions",
            relationships: { build: { data: { type: "builds", id: build.id } } },
          },
        }),
      })
    ).data.attributes.betaReviewState;
  console.log(`Beta App Review: ${reviewState}（承認後に外部テスターへ配布されます）`);
}

console.log(`ビルド ${version} (${buildNumber}) を TestFlight の ${groupNames.join(", ")} へ配布しました`);
