/**
 * Phase 8 — SEO : accès Firestore côté serveur (rendu des pages marketing) via firebase-admin.
 *
 * - Actif uniquement quand un environnement Google est détecté (Cloud Functions / Cloud Run), quand
 *   l'émulateur est configuré (FIRESTORE_EMULATOR_HOST) ou quand SSR_FIRESTORE=on. Sinon : null, et les pages
 *   retombent sur le catalogue éditorial (shared/src/catalog.ts). SSR_FIRESTORE=off force le repli.
 * - firebase-admin est importé dynamiquement : aucun coût au démarrage quand Firestore n'est pas utilisé.
 * - Toutes les lectures passent par `withTimeout` (une page ne doit jamais attendre Firestore indéfiniment)
 *   et par un petit cache mémoire (le CDN de Firebase Hosting met déjà les pages en cache 5 minutes).
 */
import type { Firestore } from "firebase-admin/firestore";

export function isFirestoreEnabled(): boolean {
  const flag = process.env.SSR_FIRESTORE;
  if (flag === "off") return false;
  if (flag === "on") return true;
  return Boolean(
    process.env.K_SERVICE || // Cloud Functions v2 / Cloud Run
      process.env.FUNCTION_TARGET ||
      process.env.FIRESTORE_EMULATOR_HOST ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS,
  );
}

let dbPromise: Promise<Firestore | null> | null = null;

/** Instance Firestore (Admin SDK) ou null si indisponible. */
export function adminDb(): Promise<Firestore | null> {
  if (!isFirestoreEnabled()) return Promise.resolve(null);
  dbPromise ??= (async () => {
    const [{ getApps, initializeApp }, { getFirestore }] = await Promise.all([import("firebase-admin/app"), import("firebase-admin/firestore")]);
    const projectId =
      process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? (process.env.FIRESTORE_EMULATOR_HOST ? "demo-papa" : undefined);
    const app = getApps()[0] ?? initializeApp(projectId ? { projectId } : undefined);
    return getFirestore(app);
  })().catch((err: unknown) => {
    console.error("[ssr] Firestore indisponible, repli sur le catalogue :", err);
    return null;
  });
  return dbPromise;
}

/** Rejette si la promesse ne se résout pas dans le délai imparti. */
export function withTimeout<T>(p: Promise<T>, ms = 2500): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Firestore : délai de ${ms} ms dépassé`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

const cache = new Map<string, { exp: number; value: Promise<unknown> }>();

/** Mémoïsation courte (par instance de fonction) des lectures publiques. */
export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.exp > now) return hit.value as Promise<T>;
  const value = load();
  cache.set(key, { exp: now + ttlMs, value });
  if (cache.size > 500) {
    for (const [k, v] of cache) if (v.exp <= now) cache.delete(k);
  }
  return value;
}

/** Convertit un Timestamp Firestore (ou une date) en ISO 8601, sinon undefined. */
export function toIso(v: unknown): string | undefined {
  if (v && typeof v === "object" && "toDate" in v && typeof (v as { toDate: unknown }).toDate === "function") {
    const d = (v as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString();
  return undefined;
}
