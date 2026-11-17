/**
 * Phase 6 — DRM : adaptateur Axinom DRM (alternative au défaut DoveRunner).
 * Message de licence = JWT HS256 signé avec la « communication key » (base64, 32 octets), envoyé dans
 * l'en-tête X-AxDRM-Message. Clés de contenu « inline » chiffrées AES-256-CBC sans remplissage
 * (clé = communication key, IV = octets du KID), politique d'usage par piste.
 * Docs : https://docs.axinom.com/services/drm/license-service/license-service-message
 *        https://docs.axinom.com/services/drm/license-service/entitlement-message/content-key-source
 * À valider avec un compte Axinom (non testé contre le service) : noms exacts des champs de politique.
 */
import { createCipheriv, createHmac } from "node:crypto";
import { kidToUuid } from "../cmaf";
import { isoSeconds, keyFor, originOf, type DrmLicenseContext, type DrmLicenseServers, type DrmProviderAdapter } from "./types";

export interface AxinomConfig {
  comKeyId: string;
  /** Communication key (base64). */
  comKey: string;
  widevineUrl: string;
  playreadyUrl: string;
  fairplayUrl: string;
  fpsCertUrl: string;
}

export const AXINOM_HEADER = "X-AxDRM-Message";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const b64url = (b: Buffer) => b.toString("base64url");

export function signJwtHs256(payload: object, key: Buffer): string {
  const head = b64url(Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" }), "utf8"));
  const body = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  const sig = b64url(createHmac("sha256", key).update(`${head}.${body}`).digest());
  return `${head}.${body}.${sig}`;
}

/** Clé de contenu chiffrée pour le message (AES-256-CBC, sans remplissage, IV = KID). */
export function axinomEncryptKey(keyHex: string, kidHex: string, comKey: Buffer): string {
  const c = createCipheriv("aes-256-cbc", comKey, Buffer.from(kidHex, "hex"));
  c.setAutoPadding(false);
  return Buffer.concat([c.update(Buffer.from(keyHex, "hex")), c.final()]).toString("base64");
}

export function axinomMessage(c: AxinomConfig, ctx: DrmLicenseContext): object {
  const comKey = Buffer.from(c.comKey.trim(), "base64");
  const policyOf = (label: "VIDEO" | "AUDIO") => (label === "VIDEO" ? "video" : "audio");
  const hasAudio = !!keyFor(ctx.keys, "AUDIO");
  const video = {
    name: "video",
    widevine: { device_security_level: ctx.requireHardware ? "HW_SECURE_DECODE" : "SW_SECURE_CRYPTO", ...(ctx.requireHdcp ? { hdcp: "HDCP_V1" } : {}) },
    playready: { min_device_security_level: ctx.requireHardware ? 3000 : 2000, ...(ctx.requireHdcp ? { digital_video_protection_level: 300 } : {}) },
    fairplay: { hdcp: ctx.requireHdcp ? "TYPE_0" : "NONE" },
  };
  const audio = { name: "audio", widevine: { device_security_level: "SW_SECURE_CRYPTO" }, playready: { min_device_security_level: 2000 } };
  return {
    version: 1,
    com_key_id: c.comKeyId.trim(),
    begin_date: isoSeconds(new Date(ctx.now.getTime() - 60_000)),
    expiration_date: isoSeconds(new Date(ctx.now.getTime() + 10 * 60_000)),
    message: {
      type: "entitlement_message",
      version: 2,
      license: { duration: ctx.licenseDurationSec, allow_persistence: false },
      content_keys_source: {
        inline: ctx.keys.map((k) => ({
          id: kidToUuid(k.kidHex),
          encrypted_key: axinomEncryptKey(k.keyHex, k.kidHex, comKey),
          iv: Buffer.from(k.ivHex, "hex").toString("base64"),
          usage_policy: policyOf(k.label),
        })),
      },
      content_key_usage_policies: hasAudio ? [video, audio] : [video],
    },
  };
}

export const axinom: DrmProviderAdapter<AxinomConfig> = {
  missing(c, { secrets }) {
    const out: string[] = [];
    if (!UUID_RE.test(c.comKeyId.trim())) out.push("DRM_AXINOM_COM_KEY_ID (UUID)");
    for (const [name, url] of [
      ["DRM_AXINOM_WIDEVINE_URL", c.widevineUrl],
      ["DRM_AXINOM_PLAYREADY_URL", c.playreadyUrl],
      ["DRM_AXINOM_FAIRPLAY_URL", c.fairplayUrl],
      ["DRM_AXINOM_FPS_CERT_URL", c.fpsCertUrl],
    ] as const) {
      if (!originOf(url)) out.push(`${name} (URL https)`);
    }
    if (secrets && Buffer.from(c.comKey.trim(), "base64").length !== 32) out.push("secret DRM_AXINOM_COM_KEY (base64 de 32 octets)");
    return out;
  },
  hosts(c) {
    return [...new Set([c.widevineUrl, c.playreadyUrl, c.fairplayUrl, c.fpsCertUrl].map(originOf).filter((h): h is string => !!h))];
  },
  licenseServers(c, ctx): DrmLicenseServers {
    const jwt = signJwtHs256(axinomMessage(c, ctx), Buffer.from(c.comKey.trim(), "base64"));
    const headers = { [AXINOM_HEADER]: jwt };
    return {
      widevine: { url: c.widevineUrl, headers },
      playready: { url: c.playreadyUrl, headers },
      fairplay: { url: c.fairplayUrl, headers, certificateUrl: c.fpsCertUrl, requestFormat: "raw", responseFormat: "raw" },
    };
  },
};
