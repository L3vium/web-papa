// /* @__PURE__ */ : un paramètre non utilisé disparaît du bundle (sinon firebase deploy exige la valeur de chaque secret déclaré).
import { defineSecret, defineString } from "firebase-functions/params";

// Secrets (Secret Manager) — firebase functions:secrets:set NOM. En local : functions/.secret.local
export const STRIPE_SECRET_KEY = /* @__PURE__ */ defineSecret("STRIPE_SECRET_KEY");
export const STRIPE_WEBHOOK_SECRET = /* @__PURE__ */ defineSecret("STRIPE_WEBHOOK_SECRET");
export const VIDEO_TOKEN_SECRET = /* @__PURE__ */ defineSecret("VIDEO_TOKEN_SECRET");
export const R2_SECRET_ACCESS_KEY = /* @__PURE__ */ defineSecret("R2_SECRET_ACCESS_KEY");

// Paramètres non secrets — functions/.env
export const PUBLIC_SITE_URL = /* @__PURE__ */ defineString("PUBLIC_SITE_URL", { default: "http://localhost:5173" });
export const R2_ACCOUNT_ID = /* @__PURE__ */ defineString("R2_ACCOUNT_ID", { default: "" });
export const R2_BUCKET = /* @__PURE__ */ defineString("R2_BUCKET", { default: "videos" });
export const R2_ACCESS_KEY_ID = /* @__PURE__ */ defineString("R2_ACCESS_KEY_ID", { default: "" });
export const R2_PUBLIC_BASE_URL = /* @__PURE__ */ defineString("R2_PUBLIC_BASE_URL", { default: "" });
export const STRIPE_TAX_ENABLED = /* @__PURE__ */ defineString("STRIPE_TAX_ENABLED", { default: "false" });

// Phase 5 — retranscription (Speech-to-Text v2, voir docs/VIDEO_PIPELINE.md)
/** "false" désactive la retranscription automatique (statut « error » avec un message explicite). */
export const TRANSCRIBE_ENABLED = /* @__PURE__ */ defineString("TRANSCRIBE_ENABLED", { default: "true" });
/** Région Speech-to-Text v2 : `europe-west4` (chirp_2) ou multi-région `eu` (chirp_3). */
export const SPEECH_LOCATION = /* @__PURE__ */ defineString("SPEECH_LOCATION", { default: "europe-west4" });
/** Modèle Speech-to-Text v2 : `chirp_2` (horodatage par mot, jusqu'à 8 h d'audio) ou `chirp_3`. */
export const SPEECH_MODEL = /* @__PURE__ */ defineString("SPEECH_MODEL", { default: "chirp_2" });
// Phase 7 — MCP
/**
 * Hôtes autorisés pour les redirect_uri OAuth du connecteur MCP (liste séparée par des virgules).
 * claude.ai / claude.com : connecteurs personnalisés Claude ; localhost / 127.0.0.1 : MCP Inspector, Claude Code.
 */
export const MCP_ALLOWED_REDIRECT_HOSTS = /* @__PURE__ */ defineString("MCP_ALLOWED_REDIRECT_HOSTS", { default: "claude.ai,claude.com,localhost,127.0.0.1" });

// Phase 6 — DRM (multi-DRM, voir docs/VIDEO_PIPELINE.md « DRM (Phase 6) »). Tout est désactivé par défaut.
/** Fournisseur de licences : none | doverunner | ezdrm | axinom. `none` = HLS AES-128 inchangé. */
export const DRM_PROVIDER = /* @__PURE__ */ defineString("DRM_PROVIDER", { default: "none" });
/** "true" : refuse la lecture sans DRM matériel (Widevine L1, PlayReady SL3000, FairPlay). */
export const DRM_REQUIRE_HARDWARE = /* @__PURE__ */ defineString("DRM_REQUIRE_HARDWARE", { default: "false" });
/** "true" : exige HDCP sur les sorties vidéo (écrans externes sans HDCP refusés). */
export const DRM_REQUIRE_HDCP = /* @__PURE__ */ defineString("DRM_REQUIRE_HDCP", { default: "false" });
/** Chemin du binaire Shaka Packager ; vide = binaire du paquet npm officiel `shaka-packager`. */
export const SHAKA_PACKAGER_PATH = /* @__PURE__ */ defineString("SHAKA_PACKAGER_PATH", { default: "" });
// DoveRunner (ex-PallyCon) — adaptateur par défaut.
export const DRM_DOVERUNNER_SITE_ID = /* @__PURE__ */ defineString("DRM_DOVERUNNER_SITE_ID", { default: "" });
export const DRM_DOVERUNNER_LICENSE_URL = /* @__PURE__ */ defineString("DRM_DOVERUNNER_LICENSE_URL", { default: "https://drm-license.doverunner.com/ri/licenseManager.do" });
/** Certificat FairPlay (.der) ; vide = https://drm-license.doverunner.com/ri/fpsCert.do?siteId={SITE_ID}. */
export const DRM_DOVERUNNER_FPS_CERT_URL = /* @__PURE__ */ defineString("DRM_DOVERUNNER_FPS_CERT_URL", { default: "" });
export const DRM_DOVERUNNER_SITE_KEY = /* @__PURE__ */ defineSecret("DRM_DOVERUNNER_SITE_KEY");
export const DRM_DOVERUNNER_ACCESS_KEY = /* @__PURE__ */ defineSecret("DRM_DOVERUNNER_ACCESS_KEY");
// Axinom DRM.
export const DRM_AXINOM_COM_KEY_ID = /* @__PURE__ */ defineString("DRM_AXINOM_COM_KEY_ID", { default: "" });
export const DRM_AXINOM_WIDEVINE_URL = /* @__PURE__ */ defineString("DRM_AXINOM_WIDEVINE_URL", { default: "https://drm-widevine-licensing.axprod.net/AcquireLicense" });
export const DRM_AXINOM_PLAYREADY_URL = /* @__PURE__ */ defineString("DRM_AXINOM_PLAYREADY_URL", { default: "https://drm-playready-licensing.axprod.net/AcquireLicense" });
export const DRM_AXINOM_FAIRPLAY_URL = /* @__PURE__ */ defineString("DRM_AXINOM_FAIRPLAY_URL", { default: "https://drm-fairplay-licensing.axprod.net/AcquireLicense" });
/** Certificat FairPlay public (.der) hébergé par vos soins (Axinom ne le sert pas). */
export const DRM_AXINOM_FPS_CERT_URL = /* @__PURE__ */ defineString("DRM_AXINOM_FPS_CERT_URL", { default: "" });
export const DRM_AXINOM_COM_KEY = /* @__PURE__ */ defineSecret("DRM_AXINOM_COM_KEY");
// EZDRM : identifiant de compte (pX). Adaptateur non activable : l'authentification par rappel n'est pas implémentée.
export const DRM_EZDRM_ACCOUNT_ID = /* @__PURE__ */ defineString("DRM_EZDRM_ACCOUNT_ID", { default: "" });

/**
 * Secrets DRM à déclarer sur les fonctions qui signent des jetons de licence (getPlayback, adminDrmStatus).
 * Lu au CHARGEMENT du module (le CLI Firebase injecte functions/.env lors de l'analyse du code au déploiement) :
 * avec DRM_PROVIDER=none (défaut), aucun secret n'est déclaré → rien à créer dans Secret Manager pour déployer.
 * Dès qu'un fournisseur est choisi, ses secrets DOIVENT exister dans Secret Manager avant `firebase deploy`.
 */
export function drmSecretsForDeploy() {
  switch ((process.env.DRM_PROVIDER ?? "none").trim().toLowerCase()) {
    case "doverunner":
      return [DRM_DOVERUNNER_SITE_KEY, DRM_DOVERUNNER_ACCESS_KEY];
    case "axinom":
      return [DRM_AXINOM_COM_KEY];
    default:
      return [];
  }
}
