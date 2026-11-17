/**
 * Promeut un compte existant administrateur (PRODUCTION).
 *
 *   npm run make-admin -- email@domaine.fr [--project mon-projet]
 *
 * Identifiants : Application Default Credentials (`gcloud auth application-default login`)
 * ou GOOGLE_APPLICATION_CREDENTIALS=chemin/vers/cle.json.
 * Pose le claim `admin` (SANS mfaExempt : la double authentification TOTP reste obligatoire),
 * met à jour users/{uid}.roles et le badge public du profil, et journalise l'action.
 */
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith("--") && a.includes("@"));
const pIdx = args.indexOf("--project");
const projectId = (pIdx >= 0 ? args[pIdx + 1] : undefined) ?? process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT;

if (!email) {
  console.error("Usage : npm run make-admin -- email@domaine.fr [--project mon-projet]");
  process.exit(1);
}

const emulated = Boolean(process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST);
initializeApp({
  ...(emulated ? {} : { credential: applicationDefault() }),
  ...(projectId ? { projectId } : {}),
});
const auth = getAuth();
const db = getFirestore();

let user;
try {
  user = await auth.getUserByEmail(email);
} catch (err) {
  if ((err as { code?: string }).code === "auth/user-not-found") {
    console.error(`Aucun compte pour ${email}. La personne doit d'abord s'inscrire sur le site.`);
    process.exit(1);
  }
  throw err;
}

const claims: Record<string, unknown> = { ...(user.customClaims ?? {}), admin: true };
delete claims.mfaExempt; // la MFA ne doit jamais être contournée en production
await auth.setCustomUserClaims(user.uid, claims);

await db.doc(`users/${user.uid}`).set({ roles: { admin: true } }, { merge: true });
await db.doc(`profiles/${user.uid}`).set({ badge: "admin" }, { merge: true });
await db.collection("auditLogs").add({
  actorId: "cli:make-admin",
  action: "role.admin.grant",
  target: `users/${user.uid}`,
  details: { email },
  createdAt: FieldValue.serverTimestamp(),
});

console.log(`
✔ ${email} (${user.uid}) est désormais administrateur${emulated ? " [ÉMULATEUR]" : ""}${projectId ? ` sur ${projectId}` : ""}.

⚠ Rappel : l'accès à /admin exige la double authentification TOTP.
  1. La personne se déconnecte puis se reconnecte (pour recevoir le nouveau claim).
  2. Elle active la double authentification depuis « Mon compte » (application Google Authenticator, 1Password…).
  3. Sans MFA, les règles et les fonctions admin refusent l'accès.
`);
process.exit(0);
