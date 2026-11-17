/**
 * Durcissement de Firebase Auth en PRODUCTION (à lancer une fois, après passage à Identity Platform) :
 *   • MFA TOTP (application d'authentification) activée — obligatoire pour les admins côté app/règles
 *   • Politique de mot de passe imposée côté serveur : 12+ caractères, majuscule, minuscule, chiffre, spécial
 *   • Protection contre l'énumération des emails
 *
 * Usage : GOOGLE_APPLICATION_CREDENTIALS=chemin/cle.json npm run configure-auth
 *    (ou `gcloud auth application-default login` puis npm run configure-auth -- <projectId>)
 */
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("Ce script cible la production : retirez FIREBASE_AUTH_EMULATOR_HOST.");
  process.exit(1);
}

const projectId = process.argv[2] ?? process.env.GCLOUD_PROJECT;
initializeApp({ credential: applicationDefault(), ...(projectId ? { projectId } : {}) });

await getAuth()
  .projectConfigManager()
  .updateProjectConfig({
    multiFactorConfig: {
      state: "ENABLED",
      providerConfigs: [{ state: "ENABLED", totpProviderConfig: { adjacentIntervals: 5 } }],
    },
    passwordPolicyConfig: {
      enforcementState: "ENFORCE",
      forceUpgradeOnSignin: true,
      constraints: {
        minLength: 12,
        maxLength: 128,
        requireUppercase: true,
        requireLowercase: true,
        requireNumeric: true,
        requireNonAlphanumeric: true,
      },
    },
    emailPrivacyConfig: { enableImprovedEmailPrivacy: true },
  });

console.log("✔ Auth configurée : MFA TOTP, politique de mot de passe, protection anti-énumération.");
