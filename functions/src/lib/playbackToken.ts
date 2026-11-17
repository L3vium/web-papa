/**
 * Jetons de lecture vidéo : base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload)).
 * Module PUR (aucune dépendance Firebase) → testé unitairement (functions/test/playbackToken.test.ts).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PlaybackTokenPayload } from "@shared/api";

const b64url = (buf: Buffer) => buf.toString("base64url");

function mac(data: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(data).digest();
}

export function signPlaybackToken(payload: PlaybackTokenPayload, secret: string): string {
  if (!secret) throw new Error("VIDEO_TOKEN_SECRET manquant");
  const body = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
  return `${body}.${b64url(mac(body, secret))}`;
}

const isNonEmptyString = (v: unknown, max = 128): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

/**
 * Vérifie signature (comparaison à temps constant) et expiration.
 * Renvoie le payload si valide, sinon null (jamais d'exception : aucune information divulguée à l'appelant).
 */
export function verifyPlaybackToken(
  token: string | undefined | null,
  secret: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): PlaybackTokenPayload | null {
  if (!secret || typeof token !== "string" || token.length > 2048) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts as [string, string];
  if (!body || !sig) return null;

  const expected = mac(body, secret);
  let given: Buffer;
  try {
    given = Buffer.from(sig, "base64url");
  } catch {
    return null;
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const p = payload as Partial<PlaybackTokenPayload>;
  if (
    !p ||
    typeof p !== "object" ||
    !isNonEmptyString(p.uid) ||
    !isNonEmptyString(p.videoId) ||
    !isNonEmptyString(p.deviceId, 64) ||
    typeof p.exp !== "number" ||
    !Number.isFinite(p.exp)
  ) {
    return null;
  }
  if (p.exp <= nowSec) return null;
  return { uid: p.uid, videoId: p.videoId, deviceId: p.deviceId, exp: p.exp };
}
