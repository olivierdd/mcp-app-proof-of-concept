import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");

const htmlPath = path.join(dist, "index.html");
let html = await fs.readFile(htmlPath, "utf-8");

/** Only replace the stylesheet link in the document head (not strings inside JS). */
const linkMatch = html.match(
  /<link[^>]*rel=["']stylesheet["'][^>]*href="([^"]+)"[^>]*>/i,
);
if (linkMatch) {
  const css = await fs.readFile(resolveAsset(dist, linkMatch[1]), "utf-8");
  html = html.replace(
    linkMatch[0],
    `<style>${css.replace(/<\/style/gi, "<\\/style")}</style>`,
  );
}

/** Replace only the first external script tag (Vite entry). Do not scan inlined JS. */
const scriptMatch = html.match(
  /<script[^>]+src="([^"]+)"[^>]*>\s*<\/script>/,
);
if (scriptMatch) {
  let js = await fs.readFile(resolveAsset(dist, scriptMatch[1]), "utf-8");
  js = js.replace(/<\/script/gi, "<\\/script");
  html = html.replace(
    scriptMatch[0],
    `<script type="module">${js}</script>`,
  );
}

const outPath = path.join(dist, "mcp-app.html");
await fs.writeFile(outPath, html, "utf-8");

const doctypeCount = (html.match(/<!DOCTYPE html>/gi) ?? []).length;
if (doctypeCount !== 1) {
  console.warn(
    `Warning: expected 1 DOCTYPE in mcp-app.html, found ${doctypeCount}. Host may not render UI.`,
  );
}

console.log(`Wrote ${outPath} (${(html.length / 1024).toFixed(1)} KB)`);

function resolveAsset(base, href) {
  const rel = href.replace(/^\//, "");
  const file = path.join(base, rel);
  if (!file.startsWith(base)) {
    throw new Error(`Invalid asset path: ${href}`);
  }
  return file;
}