#!/usr/bin/env node
/**
 * npm run stripe:setup — enregistre les 2 clés Stripe dans Secret Manager (saisie masquée, rien n'est écrit dans
 * le dépôt) puis déploie les 4 fonctions de paiement. À relancer pour passer des clés de test aux clés live.
 *   STRIPE_SECRET_KEY     : Stripe → Développeurs → Clés API → « Clé secrète » (sk_test_… ou sk_live_…)
 *   STRIPE_WEBHOOK_SECRET : Stripe → Workbench → Webhooks → tier-one-functions → « Signing secret » (whsec_…)
 */
import { spawnSync } from "node:child_process";

const project = "bank-risk-formation";
const run = (args) => {
  const r = spawnSync(`npx --yes firebase-tools@15 ${args}`, { stdio: "inherit", shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

console.log("\n1/2  Collez la clé secrète Stripe (sk_test_… ou sk_live_…) :");
run(`functions:secrets:set STRIPE_SECRET_KEY --project ${project}`);
console.log("\n2/2  Collez le « Signing secret » du webhook tier-one-functions (whsec_…) :");
run(`functions:secrets:set STRIPE_WEBHOOK_SECRET --project ${project}`);

console.log("\nDéploiement des fonctions de paiement…");
const r = spawnSync("npm run deploy:payments", { stdio: "inherit", shell: true });
process.exit(r.status ?? 1);
