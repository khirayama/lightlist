import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  accountId: "3be94fe02250b737f7a9dcec19a3be39",
  worker: {
    name: "lightlist",
    compatibilityDate: "2026-10-01",
    entrypoint: "worker/index.ts",
    workersDev: false,
    previewUrls: false,
    domains: ["lightlist.app", "www.lightlist.app"],
    assets: {
      notFoundHandling: "404-page",
      runWorkerFirst: ["/mcp"],
    },
    env: {
      ASSETS: bindings.assets(),
      MCP_RATE_LIMITER: bindings.rateLimit({
        namespace: "1001",
        simple: { limit: 300, period: 60 },
      }),
      // Functions と同じ値を登録する（docs/deployment.md）。未登録なら deploy が失敗する
      MCP_PROXY_SECRET: bindings.secret(),
    },
  },
});
