import assert from "node:assert/strict";
import { it } from "node:test";
import worker from "../../worker/index.ts";

const createEnv = (success = true) => ({
  ASSETS: { fetch: async () => new Response("asset") },
  MCP_PROXY_SECRET: "secret",
  MCP_RATE_LIMITER: { limit: async () => ({ success }) },
});

const post = (headers: Record<string, string> = {}) =>
  new Request("https://lightlist.app/mcp", {
    method: "POST",
    body: "{}",
    headers,
  });

it("/mcp だけを Functions へ中継し、秘密の値は Worker の値で上書きする", async (context) => {
  const forwarded: Request[] = [];
  context.mock.method(globalThis, "fetch", async (request: Request) => {
    forwarded.push(request);
    return new Response("mcp");
  });
  const response = await worker.fetch(
    post({ "x-lightlist-proxy-secret": "forged", authorization: "Bearer t" }),
    createEnv(),
  );
  assert.equal(await response.text(), "mcp");
  assert.equal(
    forwarded[0].url,
    "https://asia-northeast1-lightlist-prod-b0269.cloudfunctions.net/mcp",
  );
  assert.equal(forwarded[0].method, "POST");
  assert.equal(forwarded[0].headers.get("x-lightlist-proxy-secret"), "secret");
  assert.equal(forwarded[0].headers.get("authorization"), "Bearer t");
  const asset = await worker.fetch(
    new Request("https://lightlist.app/mcp/other"),
    createEnv(),
  );
  assert.equal(await asset.text(), "asset");
  assert.equal(forwarded.length, 1);
});

it("上限を超えた要求は中継しない", async (context) => {
  const fetchMock = context.mock.method(globalThis, "fetch", async () => {
    throw new Error("中継してはいけない");
  });
  assert.equal((await worker.fetch(post(), createEnv(false))).status, 429);
  assert.equal(
    (
      await worker.fetch(
        post({ "content-length": String(1024 * 1024 + 1) }),
        createEnv(),
      )
    ).status,
    413,
  );
  assert.equal(fetchMock.mock.callCount(), 0);
});
