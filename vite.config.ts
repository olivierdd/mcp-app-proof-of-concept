import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const root = resolve(import.meta.dirname);
const extAppsVersion = JSON.parse(
  readFileSync(
    resolve(root, "node_modules/@modelcontextprotocol/ext-apps/package.json"),
    "utf-8",
  ),
).version;

export default defineConfig({
  root: resolve(root, "ui"),
  build: {
    outDir: resolve(root, "dist"),
    emptyOutDir: true,
    assetsInlineLimit: 10_000_000,
    rollupOptions: {
      input: resolve(root, "ui/index.html"),
    },
  },
  define: {
    __EXT_APPS_CDN__: JSON.stringify(
      `https://unpkg.com/@modelcontextprotocol/ext-apps@${extAppsVersion}/dist/src/app-with-deps.js`,
    ),
  },
});