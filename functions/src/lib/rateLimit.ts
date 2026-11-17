import { HttpsError } from "firebase-functions/v2/https";
import { db, Timestamp } from "./admin";

/**
 * Limiteur à fenêtre glissante stocké dans rateLimits/{key} (inaccessible aux clients).
 * Lève resource-exhausted si `max` événements ont déjà eu lieu dans les `windowSec` dernières secondes,
 * ou si le dernier événement date de moins de `cooldownSec`.
 * Pensez à activer la TTL Firestore sur le champ `expiresAt` de la collection rateLimits.
 */
export async function rateLimit(key: string, { max, windowSec, cooldownSec = 0 }: { max: number; windowSec: number; cooldownSec?: number }) {
  const ref = db.collection("rateLimits").doc(key.replace(/\//g, "_"));
  await db.runTransaction(async (tx) => {
    const now = Date.now();
    const snap = await tx.get(ref);
    const hits = ((snap.data()?.hits as number[] | undefined) ?? []).filter((t) => t > now - windowSec * 1000);
    const last = hits[hits.length - 1];
    if (cooldownSec && last && now - last < cooldownSec * 1000) {
      const wait = Math.ceil((cooldownSec * 1000 - (now - last)) / 1000);
      throw new HttpsError("resource-exhausted", `Merci de patienter ${wait} s avant de recommencer.`);
    }
    if (hits.length >= max) throw new HttpsError("resource-exhausted", "Trop de requêtes. Réessayez un peu plus tard.");
    hits.push(now);
    tx.set(ref, { hits, expiresAt: Timestamp.fromMillis(now + windowSec * 1000) });
  });
}
