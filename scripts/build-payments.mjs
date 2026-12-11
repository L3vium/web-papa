#!/usr/bin/env node
/**
 * Construit functions-payments/ : uniquement les 4 fonctions Stripe (voir functions/src/entry-payments.ts),
 * avec un package.json minimal. Déployé par le CI (firebase.spark.json, codebase « payments »).
 * Échoue si le bundle requiert un module npm absent de la liste (sinon la fonction planterait au démarrage).
 */
import { build } from "tsup";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fnDir = resolve(root, "functions");
const out = resolve(root, "functions-payments");
const DEPS = ["firebase-admin", "firebase-functions", "stripe", "zod"];

rmSync(resolve(out, "lib"), { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
  entry: { index: resolve(fnDir, "src/entry-payments.ts") },
  outDir: resolve(out, "lib"),
  format: ["cjs"],
  target: "node22",
  platform: "node",
  sourcemap: false,
  clean: true,
  silent: true,
  // Le package.json racine est « type: module » : forcer .js (le package généré est CommonJS).
  outExtension: () => ({ js: ".js" }),
  tsconfig: resolve(fnDir, "tsconfig.json"),
  noExternal: [/^@shared\//],
  external: DEPS.map((d) => new RegExp(`^${d}(/|$)`)),
});

const code = readFileSync(resolve(out, "lib/index.js"), "utf8");
const builtins = new Set([...builtinModules, ...builtinModules.map((m) => `node:${m}`)]);
const required = [...code.matchAll(/require\("([^"./][^"]*)"\)/g)]
  .map((m) => m[1])
  .filter((m) => !builtins.has(m))
  .map((m) => (m.startsWith("@") ? m.split("/").slice(0, 2).join("/") : m.split("/")[0]));
const missing = [...new Set(required)].filter((m) => !DEPS.includes(m));
if (missing.length) {
  console.error(`✖ functions-payments : modules requis non déclarés : ${missing.join(", ")}`);
  process.exit(1);
}

const fnPkg = JSON.parse(readFileSync(resolve(fnDir, "package.json"), "utf8"));
const pkg = {
  name: "functions-payments",
  type: "commonjs",
  private: true,
  main: "lib/index.js",
  engines: fnPkg.engines,
  dependencies: Object.fromEntries(DEPS.map((d) => [d, fnPkg.dependencies[d]])),
};
writeFileSync(resolve(out, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
// Variables non secrètes (PUBLIC_SITE_URL, APP_CHECK_ENFORCE…) : lues par firebase deploy dans le dossier source.
for (const f of [".env.bank-risk-formation"]) {
  if (existsSync(resolve(fnDir, f))) copyFileSync(resolve(fnDir, f), resolve(out, f));
}
console.log(`✔ functions-payments prêt (${(code.length / 1024).toFixed(0)} Ko, dépendances : ${DEPS.join(", ")}).`);
