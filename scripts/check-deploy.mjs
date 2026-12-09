// Garde-fou avant `npm run deploy` : refuse de déployer une configuration de démonstration.
import { existsSync, readFileSync } from "node:fs";

const errors = [];
const warnings = [];

const rc = JSON.parse(readFileSync(".firebaserc", "utf8"));
if (!rc.projects?.default || rc.projects.default.startsWith("demo-")) {
  errors.push(".firebaserc pointe encore vers le projet de démo : renseignez l'ID de votre projet Firebase.");
}

// Vite charge .env.production puis .env.production.local (qui surcharge) : on vérifie l'ensemble.
const envFiles = ["web/.env.production", "web/.env.production.local"];
const envFile = envFiles.join(" + ");
const env = envFiles.map((f) => (existsSync(f) ? readFileSync(f, "utf8") : "")).join("\n");
for (const key of ["VITE_FIREBASE_API_KEY", "VITE_FIREBASE_PROJECT_ID", "VITE_FIREBASE_APP_ID"]) {
  if (!new RegExp(`^${key}=.+`, "m").test(env)) errors.push(`${envFile} : ${key} manquant (copiez web/.env.example).`);
}
if (!/^VITE_RECAPTCHA_ENTERPRISE_KEY=.+/m.test(env)) warnings.push("App Check désactivé : VITE_RECAPTCHA_ENTERPRISE_KEY vide.");
if (/^VITE_USE_EMULATORS=true/m.test(env)) errors.push(`${envFile} : VITE_USE_EMULATORS doit valoir false.`);

// functions/.env (local, non versionné) + functions/.env.<projet> (versionné) : absent en CI, c'est normal.
const fnEnv = ["functions/.env", `functions/.env.${rc.projects?.default}`]
  .map((f) => (existsSync(f) ? readFileSync(f, "utf8") : ""))
  .join("\n");
if (!/^R2_PUBLIC_BASE_URL=.+/m.test(fnEnv)) warnings.push("R2 non configuré : les vidéos seront servies par Firebase Storage (bande passante payante).");
if (readFileSync("firebase.json", "utf8").includes("videos.example.com")) {
  warnings.push("firebase.json : remplacez videos.example.com (CSP) par votre domaine vidéo R2.");
}

for (const w of warnings) console.warn(`⚠ ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`✖ ${e}`);
  console.error("\nDéploiement annulé — voir docs/SETUP.md.");
  process.exit(1);
}
console.log("✔ Configuration de production OK.");
