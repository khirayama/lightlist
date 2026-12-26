import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { staticPages } from "./scripts/pages.ts";
import { prepareAssets } from "./scripts/prepare.ts";

const htmlRoot = resolve(import.meta.dirname, "html");

const buildAssets = (): Plugin => {
  let outDir = "";
  return {
    name: "build-assets",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    buildStart: prepareAssets,
    closeBundle() {
      const serviceWorkerPath = resolve(outDir, "sw.js");
      if (!existsSync(serviceWorkerPath)) return;
      writeFileSync(
        serviceWorkerPath,
        readFileSync(serviceWorkerPath, "utf8").replaceAll(
          "__BUILD_ID__",
          Date.now().toString(36),
        ),
      );
    },
  };
};

export default defineConfig({
  root: htmlRoot,
  appType: "mpa",
  plugins: [buildAssets(), staticPages(), react()],
  publicDir: resolve(import.meta.dirname, "public"),
  resolve: {
    alias: {
      "/src": resolve(import.meta.dirname, "src"),
      "@": resolve(import.meta.dirname, "src"),
    },
  },
  envDir: import.meta.dirname,
  server: {
    host: true,
  },
  build: {
    outDir: resolve(import.meta.dirname, "dist"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 550,
    rolldownOptions: {
      input: Object.fromEntries(
        Object.entries({
          index: "index.html",
          legal: "legal/index.html",
          docs: "docs/index.html",
          login: "login/index.html",
          app: "app/index.html",
          sharecodes: "sharecodes/index.html",
          notFound: "404.html",
          serverError: "500.html",
        }).map(([name, path]) => [name, resolve(htmlRoot, path)]),
      ),
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {
              name: "firebase-analytics",
              test: /node_modules\/(?:firebase\/analytics|@firebase\/analytics)/,
            },
            {
              name: "firebase-messaging",
              test: /node_modules\/(?:firebase\/messaging|@firebase\/messaging)/,
            },
            {
              name: "firebase-installations",
              test: /node_modules\/(?:firebase\/installations|@firebase\/installations)/,
            },
            {
              name: "firebase-auth",
              test: /node_modules\/(?:firebase\/auth|@firebase\/auth)/,
            },
            {
              name: "firebase-firestore",
              test: /node_modules\/(?:firebase\/firestore|@firebase\/firestore|re2js)\//,
            },
            {
              name: "firebase-core",
              test: /node_modules\/(?:@firebase|firebase|idb|tslib)\//,
            },
            {
              name: "date-fns-default",
              test: /node_modules\/date-fns\/locale\/(?:en-US(?:\/|\.js|$)|_lib(?:\/|\.js|$))/,
            },
            { name: "date-fns", test: /node_modules\/date-fns\/(?!locale\/)/ },
            {
              name: "i18n",
              test: /node_modules\/(?:@babel\/runtime|html-parse-stringify|i18next|i18next-browser-languagedetector|react-i18next|use-sync-external-store)\//,
            },
            {
              name: "app-ui",
              test: /node_modules\/(?:@dnd-kit|@preact\/signals-core|@radix-ui|aria-hidden|detect-node-es|get-nonce|react-remove-scroll|react-remove-scroll-bar|react-style-singleton|use-callback-ref|use-sidecar)\//,
            },
            {
              name: "react-vendor",
              test: /node_modules\/(?:react|react-dom|scheduler)\//,
            },
          ],
        },
      },
    },
  },
});
