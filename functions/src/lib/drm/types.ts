/**
 * Phase 6 — DRM : interface commune des adaptateurs de fournisseurs de licences (modules PURS, testables).
 * Un adaptateur transforme (vidéo, élève, clés de contenu, exigences) en serveurs de licences + en-têtes
 * pour chaque système de clés. Les secrets lui sont passés en argument, jamais lus ici.
 */
import { createHash } from "node:crypto";
import type { PlaybackDrm } from "@shared/drm";
import type { DrmContentKey } from "../cmaf";

export interface DrmLicenseContext {
  uid: string;
  /** Identifiant de contenu côté fournisseur (= videoId, [A-Za-z0-9_-]). */
  contentId: string;
  keys: DrmContentKey[];
  requireHardware: boolean;
  requireHdcp: boolean;
  now: Date;
  /** Durée de validité de la licence (non persistante) en secondes. */
  licenseDurationSec: number;
}

export type DrmLicenseServers = Pick<PlaybackDrm, "widevine" | "playready" | "fairplay">;

export interface DrmProviderAdapter<C> {
  /** Problèmes de configuration (noms de paramètres/secrets, jamais de valeurs). `secrets: false` ignore les secrets. */
  missing(cfg: C, opts: { secrets: boolean }): string[];
  /** Origines à autoriser dans la CSP `connect-src`. */
  hosts(cfg: C): string[];
  licenseServers(cfg: C, ctx: DrmLicenseContext): DrmLicenseServers;
}

export const originOf = (url: string): string | null => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
};

export const keyFor = (keys: DrmContentKey[], label: DrmContentKey["label"]) => keys.find((k) => k.label === label);

/** Pseudonyme stable d'un élève pour le fournisseur (comptage des utilisateurs actifs) : l'uid Firebase n'est pas transmis. */
export const pseudonymousUserId = (uid: string): string => createHash("sha256").update(`papa-drm:${uid}`).digest("hex").slice(0, 32);

/** Date GMT « yyyy-mm-ddThh:mm:ssZ » (sans millisecondes). */
export const isoSeconds = (d: Date): string => d.toISOString().replace(/\.\d{3}Z$/, "Z");
