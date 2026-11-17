#!/usr/bin/env node
/**
 * Phase 8 — SEO : serveur local de vérification du build de production (sans Firebase Hosting).
 *   npm run build && node scripts/serve-ssr.mjs [port]
 * Sert web/build/client en statique (comme Hosting) et tout le reste via le même adaptateur que la fonction `ssr`.
 * Sans FIRESTORE_EMULATOR_HOST ni identifiants Google, les pages utilisent le catalogue éditorial (repli).
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const clientDir = resolve(root, "web/build/client");
const port = Number(process.argv[2] ?? process.env.PORT ?? 4317);

const build = await import(pathToFileURL(resolve(root, "web/build/server/index.js")).href);
const { createNodeHandler } = await import(pathToFileURL(resolve(root, "ssr/handler.js")).href);
const handler = createNodeHandler(build);

const TYPES = {
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
  const file = resolve(clientDir, `.${path}`);
  if (file.startsWith(clientDir + sep) && existsSync(file) && statSync(file).isFile()) {
    res.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
    if (path.startsWith("/assets/")) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    createReadStream(file).pipe(res);
    return;
  }
  void handler(req, res);
}).listen(port, () => console.log(`SSR local : http://localhost:${port}`));
