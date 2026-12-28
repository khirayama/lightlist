import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:https";
import type { AddressInfo } from "node:net";
import { createServer as createTcpServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// 配信物と同じ production build を、実際の Worker・_headers（CSP）で動かす。
// アプリに emulator 用の分岐を入れず、Chrome の名前解決で Firebase への通信だけを emulator へ向ける
const webRoot = resolve(import.meta.dirname, "../..");
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
if (!authHost || !firestoreHost)
  throw new Error("`just web e2e` で実行してください（emulator が必要です）");

const namePattern = process.argv[2];
const bin = (name: string) => resolve(webRoot, "node_modules/.bin", name);
const workDir = mkdtempSync(join(tmpdir(), "lightlist-e2e-"));
const outDir = join(workDir, "dist");

execFileSync(bin("vite"), ["build", "--outDir", outDir, "--logLevel", "warn"], {
  cwd: webRoot,
  stdio: "inherit",
  env: {
    ...process.env,
    VITE_FIREBASE_API_KEY: "e2e",
    VITE_FIREBASE_AUTH_DOMAIN: "demo-lightlist.firebaseapp.com",
    VITE_FIREBASE_PROJECT_ID: "demo-lightlist",
    VITE_FIREBASE_STORAGE_BUCKET: "demo-lightlist.firebasestorage.app",
    VITE_FIREBASE_MESSAGING_SENDER_ID: "1",
    VITE_FIREBASE_APP_ID: "1:1:web:1",
    VITE_FIREBASE_VAPID_KEY: "",
  },
});

const [keyPath, certPath] = [join(workDir, "key"), join(workDir, "cert")];
execFileSync(
  "openssl",
  [
    ...["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1"],
    ...["-subj", "/CN=localhost", "-keyout", keyPath, "-out", certPath],
  ],
  { stdio: "ignore" },
);

const proxy = createServer(
  { key: readFileSync(keyPath), cert: readFileSync(certPath) },
  (incoming, outgoing) => {
    const host = (incoming.headers.host ?? "").split(":")[0];
    const target =
      host === "firestore.googleapis.com"
        ? { host: firestoreHost, path: incoming.url }
        : host === "identitytoolkit.googleapis.com" ||
            host === "securetoken.googleapis.com"
          ? { host: authHost, path: `/${host}${incoming.url}` }
          : null;
    if (!target) {
      outgoing.writeHead(404).end();
      return;
    }
    const [hostname, port] = target.host.split(":");
    const forwarded = request(
      {
        hostname,
        port,
        path: target.path,
        method: incoming.method,
        headers: { ...incoming.headers, host: target.host },
      },
      (response) => {
        outgoing.writeHead(response.statusCode ?? 502, response.headers);
        outgoing.flushHeaders();
        response.pipe(outgoing);
      },
    );
    forwarded.on("error", () => outgoing.destroy());
    outgoing.on("close", () => forwarded.destroy());
    incoming.pipe(forwarded);
  },
);
await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));

const reservePort = () =>
  new Promise<number>((done) => {
    const server = createTcpServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => done(port));
    });
  });
const port = await reservePort();
const baseUrl = `http://localhost:${port}`;
let workerLog = "";
const workerConfig = ["-c", "vite.worker.config.ts", "--logLevel", "warn"];
const workerEnv = { ...process.env, LIGHTLIST_ASSETS_DIR: outDir };
execFileSync(bin("vite"), ["build", ...workerConfig], {
  cwd: webRoot,
  stdio: "inherit",
  env: workerEnv,
});
const worker = spawn(
  bin("vite"),
  ["preview", ...workerConfig, "--port", String(port), "--strictPort"],
  { cwd: webRoot, detached: true, env: workerEnv },
);
for (const stream of [worker.stdout, worker.stderr])
  stream.on("data", (chunk: Buffer) => (workerLog += chunk.toString()));

let exitCode = 1;
try {
  const deadline = Date.now() + 30_000;
  while (!(await fetch(baseUrl).catch(() => null))?.ok) {
    if (Date.now() > deadline || worker.exitCode !== null)
      throw new Error(`Worker が起動しません\n${workerLog}`);
    await new Promise((done) => setTimeout(done, 200));
  }
  exitCode = await new Promise<number>((done) => {
    spawn(
      process.execPath,
      [
        "--test",
        "--test-reporter=spec",
        ...(namePattern ? ["--test-name-pattern", namePattern] : []),
        resolve(import.meta.dirname, "*.test.ts"),
      ],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          LIGHTLIST_E2E_URL: baseUrl,
          LIGHTLIST_E2E_PROXY_PORT: String(
            (proxy.address() as AddressInfo).port,
          ),
        },
      },
    ).on("close", (code) => done(code ?? 1));
  });
} finally {
  if (worker.pid && worker.exitCode === null) process.kill(-worker.pid);
  proxy.closeAllConnections();
  proxy.close();
  rmSync(workDir, { recursive: true, force: true });
  // テスト用の Firebase 設定で作った出力を、`cf deploy --prebuilt` で配信できる場所に残さない
  rmSync(resolve(webRoot, ".cloudflare/output"), {
    recursive: true,
    force: true,
  });
}
process.exit(exitCode);
