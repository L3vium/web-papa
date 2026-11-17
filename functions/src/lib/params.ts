import { defineSecret, defineString } from "firebase-functions/params";

// Secrets (Secret Manager) — firebase functions:secrets:set NOM. En local : functions/.secret.local
export const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");
export const STRIPE_WEBHOOK_SECRET = defineSecret("STRIPE_WEBHOOK_SECRET");
export const VIDEO_TOKEN_SECRET = defineSecret("VIDEO_TOKEN_SECRET");
export const R2_SECRET_ACCESS_KEY = defineSecret("R2_SECRET_ACCESS_KEY");

// Paramètres non secrets — functions/.env
export const PUBLIC_SITE_URL = defineString("PUBLIC_SITE_URL", { default: "http://localhost:5173" });
export const R2_ACCOUNT_ID = defineString("R2_ACCOUNT_ID", { default: "" });
export const R2_BUCKET = defineString("R2_BUCKET", { default: "videos" });
export const R2_ACCESS_KEY_ID = defineString("R2_ACCESS_KEY_ID", { default: "" });
export const R2_PUBLIC_BASE_URL = defineString("R2_PUBLIC_BASE_URL", { default: "" });
export const STRIPE_TAX_ENABLED = defineString("STRIPE_TAX_ENABLED", { default: "false" });

// Phase 5 — retranscription (Speech-to-Text v2, voir docs/VIDEO_PIPELINE.md)
/** "false" désactive la retranscription automatique (statut « error » avec un message explicite). */
export const TRANSCRIBE_ENABLED = defineString("TRANSCRIBE_ENABLED", { default: "true" });
/** Région Speech-to-Text v2 : `europe-west4` (chirp_2) ou multi-région `eu` (chirp_3). */
export const SPEECH_LOCATION = defineString("SPEECH_LOCATION", { default: "europe-west4" });
/** Modèle Speech-to-Text v2 : `chirp_2` (horodatage par mot, jusqu'à 8 h d'audio) ou `chirp_3`. */
export const SPEECH_MODEL = defineString("SPEECH_MODEL", { default: "chirp_2" });
// Phase 7 — MCP
/**
 * Hôtes autorisés pour les redirect_uri OAuth du connecteur MCP (liste séparée par des virgules).
 * claude.ai / claude.com : connecteurs personnalisés Claude ; localhost / 127.0.0.1 : MCP Inspector, Claude Code.
 */
export const MCP_ALLOWED_REDIRECT_HOSTS = defineString("MCP_ALLOWED_REDIRECT_HOSTS", { default: "claude.ai,claude.com,localhost,127.0.0.1" });
