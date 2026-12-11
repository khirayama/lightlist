#!/usr/bin/env node
import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const packageName = "com.lightlist.app";
const api = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}`;
const uploadApi = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${packageName}`;
const [bundleArg, track = "internal", status = "completed"] = process.argv.slice(2);
const credentialsPath = process.env.LIGHTLIST_PLAY_SERVICE_ACCOUNT?.trim();

if (!bundleArg) {
  console.error("使い方: upload-play.mjs <aab> [track] [status]");
  process.exit(1);
}
if (!credentialsPath) {
  console.error(
    "LIGHTLIST_PLAY_SERVICE_ACCOUNT に service account の JSON key のパスを設定してください",
  );
  process.exit(1);
}
if (!["completed", "draft"].includes(status)) {
  console.error("status は completed または draft を指定してください");
  process.exit(1);
}

const base64url = (value) => Buffer.from(value).toString("base64url");

const fetchAccessToken = async ({ client_email, private_key, token_uri }) => {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: client_email,
      scope: "https://www.googleapis.com/auth/androidpublisher",
      aud: token_uri,
      iat: now,
      exp: now + 3600,
    }),
  );
  const signature = createSign("RSA-SHA256")
    .update(`${header}.${claims}`)
    .sign(private_key, "base64url");
  const response = await fetch(token_uri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claims}.${signature}`,
    }),
  });
  if (!response.ok) {
    throw new Error(`access token の取得に失敗しました: ${response.status} ${await response.text()}`);
  }
  return (await response.json()).access_token;
};

const credentials = JSON.parse(await readFile(credentialsPath, "utf8"));
const bundle = await readFile(resolve(bundleArg));
const accessToken = await fetchAccessToken(credentials);

const call = async (label, url, init = {}) => {
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, ...init.headers },
    signal: AbortSignal.timeout(600_000),
  });
  if (!response.ok) {
    throw new Error(`${label}に失敗しました: ${response.status} ${await response.text()}`);
  }
  return response.json();
};

const edit = await call("edit の作成", `${api}/edits`, { method: "POST" });
const uploaded = await call(
  "AAB のアップロード",
  `${uploadApi}/edits/${edit.id}/bundles?uploadType=media`,
  {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: bundle,
  },
);
await call("track の更新", `${api}/edits/${edit.id}/tracks/${track}`, {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    track,
    releases: [{ versionCodes: [String(uploaded.versionCode)], status }],
  }),
});
await call("edit の確定", `${api}/edits/${edit.id}:commit`, { method: "POST" });
console.log(`versionCode ${uploaded.versionCode} を ${track} track へ ${status} で公開しました`);
