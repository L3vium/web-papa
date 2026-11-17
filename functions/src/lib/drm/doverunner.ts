/**
 * Phase 6 — DRM : adaptateur DoveRunner Multi-DRM (ex-PallyCon), jeton de licence v2.
 * Spécification : https://docs.doverunner.com/content-security/multi-drm/license/license-token/
 * Vecteur de test officiel : https://docs.doverunner.com/content-security/multi-drm/license/license-token-tutorial/
 * (reproduit dans functions/test/drm.test.ts).
 *
 *   policy    = base64( AES-256-CBC( JSON politique, clé = site key (32 octets UTF-8), IV = "0123456789abcdef", PKCS7 ) )
 *   hash      = base64( SHA-256( accessKey + drm_type + site_id + user_id + cid + policy + timestamp ) )
 *   jeton     = base64( JSON {drm_type, site_id, user_id, cid, policy, timestamp, hash, response_format, key_rotation} )
 *   en-tête   = pallycon-customdata-v2: <jeton>  (nom inchangé après le changement de marque)
 *
 * Les clés de contenu sont les NÔTRES (packager en clés brutes) : elles voyagent dans `external_key`,
 * à l'intérieur de la politique chiffrée avec la site key — illisibles par le navigateur, aucun appel
 * d'enregistrement de clé n'est nécessaire. Le jeton expire 600 s après `timestamp` (réglage console).
 */
import { createCipheriv, createHash } from "node:crypto";
import { isoSeconds, keyFor, originOf, pseudonymousUserId, type DrmLicenseContext, type DrmLicenseServers, type DrmProviderAdapter } from "./types";

export type DoveRunnerDrmType = "Widevine" | "PlayReady" | "FairPlay";

export interface DoveRunnerConfig {
  siteId: string;
  siteKey: string;
  accessKey: string;
  licenseUrl: string;
  /** Certificat FairPlay DER ; vide = dérivé du site ID. */
  fpsCertUrl: string;
}

export const DOVERUNNER_TOKEN_HEADER = "pallycon-customdata-v2";
const POLICY_IV = Buffer.from("0123456789abcdef", "utf8");

export function encryptPolicy(policyJson: string, siteKey: string): string {
  const key = Buffer.from(siteKey, "utf8");
  if (key.length !== 32) throw new Error("Site key DoveRunner invalide (32 caractères attendus)");
  const c = createCipheriv("aes-256-cbc", key, POLICY_IV); // PKCS7 par défaut
  return Buffer.concat([c.update(policyJson, "utf8"), c.final()]).toString("base64");
}

export interface DoveRunnerTokenInput {
  drmType: DoveRunnerDrmType;
  siteId: string;
  siteKey: string;
  accessKey: string;
  userId: string;
  cid: string;
  /** Politique (objet sérialisé tel quel, ou chaîne JSON déjà sérialisée). */
  policy: object | string;
  timestamp: string; // yyyy-mm-ddThh:mm:ssZ
}

export function doveRunnerToken(i: DoveRunnerTokenInput): string {
  const policy = encryptPolicy(typeof i.policy === "string" ? i.policy : JSON.stringify(i.policy), i.siteKey);
  const hash = createHash("sha256")
    .update(i.accessKey + i.drmType + i.siteId + i.userId + i.cid + policy + i.timestamp, "utf8")
    .digest("base64");
  const token = {
    drm_type: i.drmType,
    site_id: i.siteId,
    user_id: i.userId,
    cid: i.cid,
    policy,
    timestamp: i.timestamp,
    hash,
    response_format: "original",
    key_rotation: false,
  };
  return Buffer.from(JSON.stringify(token), "utf8").toString("base64");
}

const trackType = (label: "VIDEO" | "AUDIO") => (label === "VIDEO" ? "ALL_VIDEO" : "AUDIO");

/**
 * Politique v2 : licence non persistante et courte ; vidéo en DRM matériel si exigé (Widevine ≥ HW_SECURE_DECODE,
 * PlayReady SL3000), sinon SL2000 minimum (refuse les clients de test SL150) ; HDCP optionnel ; audio en
 * politique logicielle (SL3000 ne s'applique pas à l'audio — d'où une clé audio distincte).
 */
export function doveRunnerPolicy(ctx: DrmLicenseContext): object {
  const expire = new Date(ctx.now.getTime() + ctx.licenseDurationSec * 1000);
  const video = {
    track_type: "ALL_VIDEO",
    widevine: {
      security_level: ctx.requireHardware ? 4 : 1,
      required_hdcp_version: ctx.requireHdcp ? "HDCP_V1" : "HDCP_NONE",
      disable_analog_output: ctx.requireHdcp,
      allow_test_device: false,
    },
    playready: {
      security_level: ctx.requireHardware ? 3000 : 2000,
      digital_video_protection_level: ctx.requireHdcp ? 300 : 100,
    },
    fairplay: {
      hdcp_enforcement: ctx.requireHdcp ? 0 : -1,
      allow_airplay: false,
      allow_av_adapter: !ctx.requireHdcp,
    },
  };
  const audio = { track_type: "AUDIO", widevine: { security_level: 1, allow_test_device: false }, playready: { security_level: 2000 } };
  const hasAudio = !!keyFor(ctx.keys, "AUDIO");
  return {
    policy_version: 2,
    playback_policy: { persistent: false, expire_date: isoSeconds(expire) },
    security_policy: hasAudio ? [video, audio] : [video],
    external_key: {
      mpeg_cenc: ctx.keys.map((k) => ({ track_type: trackType(k.label), key_id: k.kidHex, key: k.keyHex, iv: k.ivHex })),
      hls_aes: ctx.keys.map((k) => ({ track_type: trackType(k.label), key: k.keyHex, iv: k.ivHex })),
    },
  };
}

export const doveRunnerFpsCertUrl = (c: DoveRunnerConfig) =>
  c.fpsCertUrl.trim() || `https://drm-license.doverunner.com/ri/fpsCert.do?siteId=${encodeURIComponent(c.siteId)}`;

export const doveRunner: DrmProviderAdapter<DoveRunnerConfig> = {
  missing(c, { secrets }) {
    const out: string[] = [];
    if (!/^[A-Z0-9]{4}$/.test(c.siteId.trim())) out.push("DRM_DOVERUNNER_SITE_ID (4 caractères, ex. ABCD)");
    if (!originOf(c.licenseUrl)) out.push("DRM_DOVERUNNER_LICENSE_URL (URL https)");
    if (!originOf(doveRunnerFpsCertUrl(c))) out.push("DRM_DOVERUNNER_FPS_CERT_URL (URL https)");
    if (secrets) {
      if (Buffer.byteLength(c.siteKey.trim(), "utf8") !== 32) out.push("secret DRM_DOVERUNNER_SITE_KEY (32 caractères)");
      if (!c.accessKey.trim()) out.push("secret DRM_DOVERUNNER_ACCESS_KEY");
    }
    return out;
  },
  hosts(c) {
    return [...new Set([originOf(c.licenseUrl), originOf(doveRunnerFpsCertUrl(c))].filter((h): h is string => !!h))];
  },
  licenseServers(c, ctx): DrmLicenseServers {
    const policy = JSON.stringify(doveRunnerPolicy(ctx));
    const base = {
      siteId: c.siteId.trim(),
      siteKey: c.siteKey.trim(),
      accessKey: c.accessKey.trim(),
      userId: pseudonymousUserId(ctx.uid),
      cid: ctx.contentId,
      policy,
      timestamp: isoSeconds(ctx.now),
    };
    const server = (drmType: DoveRunnerDrmType) => ({ url: c.licenseUrl, headers: { [DOVERUNNER_TOKEN_HEADER]: doveRunnerToken({ ...base, drmType }) } });
    return {
      widevine: server("Widevine"),
      playready: server("PlayReady"),
      fairplay: { ...server("FairPlay"), certificateUrl: doveRunnerFpsCertUrl(c), requestFormat: "spc-form", responseFormat: "base64" },
    };
  },
};
