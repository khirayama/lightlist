import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// 配信用の設定。vite.config.ts が作った dist と worker/index.ts を、cf が読む .cloudflare/output にまとめる。
// ページの build と dev（vite.config.ts）は Worker を通さない
export default defineConfig({
  root: import.meta.dirname,
  // E2E は一時ディレクトリの build を配信する
  publicDir: process.env.LIGHTLIST_ASSETS_DIR ?? "dist",
  plugins: [cloudflare({ types: { generate: false }, inspectorPort: false })],
});
