#!/usr/bin/env node
/**
 * Phase 8 — SEO : prépare le codebase Cloud Functions « ssr » à partir du build React Router.
 *
 *  1. copie web/build/server → ssr/build/server ;
 *  2. écrit ssr/package.json avec EXACTEMENT les dépendances importées par le build serveur
 *     (versions reprises de web/package.json, functions/package.json et package.json racine),
 *     plus firebase-functions et firebase-admin.
 *
 * Lancé par `npm run build` et en predeploy (firebase.json). Prérequis : `npm -w web run build`.
 */
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const serverDir = resolve(root, "web/build/server");
const serverEntry = resolve(serverDir, "index.js");
const target = resolve(root, "ssr/build/server");

if (!existsSync(serverEntry)) {
  console.error("✖ web/build/server/index.js introuvable : lancez d'abord `npm -w web run build`.");
  process.exit(1);
}

rmSync(resolve(root, "ssr/build"), { recursive: true, force: true });
cpSync(serverDir, target, { recursive: true });

const readJson = (p) => JSON.parse(readFileSync(resolve(root, p), "utf8"));
const webPkg = readJson("web/package.json");
const fnPkg = readJson("functions/package.json");
const rootPkg = readJson("package.json");
const versions = {
  ...rootPkg.devDependencies,
  ...fnPkg.dependencies,
  ...webPkg.devDependencies,
  ...webPkg.dependencies,
};

// Spécificateurs nus importés par le build serveur (statiques et dynamiques).
const code = readFileSync(serverEntry, "utf8");
const specifiers = new Set();
for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"'./][^"']*)["']/g)) specifiers.add(m[1]);
const builtins = new Set([...builtinModules, ...builtinModules.map((b) => `node:${b}`)]);
const packageName = (s) => (s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0]);

const deps = { "firebase-functions": versions["firebase-functions"], "firebase-admin": versions["firebase-admin"] };
const missing = [];
for (const s of specifiers) {
  if (builtins.has(s) || s.startsWith("node:")) continue;
  const name = packageName(s);
  if (versions[name]) deps[name] = versions[name];
  else missing.push(name);
}
// Dépendances pairs indispensables.
for (const peer of ["react", "react-dom", "react-router"]) if (versions[peer]) deps[peer] = versions[peer];

if (missing.length) {
  console.error(`✖ Version introuvable pour : ${[...new Set(missing)].join(", ")} (ajoutez-les à web/package.json).`);
  process.exit(1);
}

const pkg = {
  name: "ssr",
  private: true,
  description: "Rendu serveur des pages marketing (fichier généré par scripts/build-ssr.mjs — ne pas modifier à la main).",
  type: "module",
  main: "index.js",
  engines: { node: "22" },
  dependencies: Object.fromEntries(Object.entries(deps).sort(([a], [b]) => a.localeCompare(b))),
};
writeFileSync(resolve(root, "ssr/package.json"), `${JSON.stringify(pkg, null, 2)}\n`);
console.log(`✓ ssr/ prêt : build serveur copié, ${Object.keys(pkg.dependencies).length} dépendances.`);
