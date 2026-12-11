#!/usr/bin/env node
/**
 * Build STATIQUE de production : pages pré-rendues + seulement les 4 fonctions Stripe (codebase « payments »).
 *
 *   npm run build:static
 *   npx firebase-tools deploy --config firebase.spark.json --only hosting,firestore
 *
 *  1. build du site avec STATIC_SITE=1 : pages pré-rendues + web/build/client/__spa-fallback.html
 *     (voir web/react-router.config.ts) ;
 *  2. écrit firebase.spark.json à partir de firebase.json : mêmes en-têtes et redirections, mais les réécritures
 *     vers des fonctions sont retirées et toute URL non pré-rendue sert le gabarit SPA. Pas de Functions ni de
 *     Storage (le bucket par défaut exige Blaze).
 *
 * Ce qui ne marche pas sans Functions : paiement, vidéos protégées, correction des exercices, actions admin
 * passant par des fonctions, connecteur MCP. Le site public, l'inscription/connexion et la lecture Firestore marchent.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const build = spawnSync("npm", ["-w", "web", "run", "build"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
  // SSR_FIRESTORE=off par défaut : pages pré-rendues depuis le catalogue éditorial (build reproductible, et
  // firebase-admin ne garde pas le processus ouvert). SSR_FIRESTORE=on pour lire Firestore au build.
  env: { ...process.env, STATIC_SITE: "1", SSR_FIRESTORE: process.env.SSR_FIRESTORE ?? "off" },
});
if (build.status !== 0) process.exit(build.status ?? 1);

const fallback = "web/build/client/__spa-fallback.html";
if (!existsSync(resolve(root, fallback))) {
  console.error(`✖ ${fallback} introuvable : le build statique n'a pas produit de gabarit SPA.`);
  process.exit(1);
}

const config = JSON.parse(readFileSync(resolve(root, "firebase.json"), "utf8"));
const hosting = {
  ...config.hosting,
  rewrites: [...config.hosting.rewrites.filter((r) => !r.function && !r.run), { source: "**", destination: "/__spa-fallback.html" }],
};
// Les pages pré-rendues changent à chaque déploiement : revalidées à chaque visite (le CDN de Hosting est purgé au
// déploiement). Règle placée AVANT celle de /assets/**, qui la surcharge (fichiers versionnés, immuables).
hosting.headers = [{ source: "**", headers: [{ key: "Cache-Control", value: "no-cache" }] }, ...hosting.headers];

// Seules fonctions déployées : le paiement Stripe (codebase « payments », bundle léger construit par
// scripts/build-payments.mjs). Rien d'autre ne tourne côté serveur : on reste dans les quotas gratuits.
const functions = [
  {
    source: "functions-payments",
    codebase: "payments",
    runtime: "nodejs22",
    ignore: ["node_modules", ".git", "*.log"],
    predeploy: ['node "$PROJECT_DIR/scripts/build-payments.mjs"', 'npm --prefix "$RESOURCE_DIR" install --omit=dev --no-audit --no-fund --loglevel=error'],
  },
];
const spark = { hosting, firestore: config.firestore, functions, auth: config.auth, emulators: config.emulators };
writeFileSync(resolve(root, "firebase.spark.json"), JSON.stringify(spark, null, 2) + "\n");
console.log("✔ Build statique prêt : web/build/client + firebase.spark.json (Hosting + règles Firestore).");
