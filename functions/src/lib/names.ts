/** Contrôle des pseudos réservés (fonctions pures). */
import { BRAND } from "@shared/brand";

/** Minuscules, sans accents ni séparateurs, chiffres « leet » courants ramenés : « Modé-r4teur » → « moderateur ». */
export function normalizeForCheck(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/4/g, "a")
    .replace(/3/g, "e")
    .replace(/[^a-z0-9]/g, "");
}

const RESERVED = ["admin", "moderateur", "moderator", normalizeForCheck(BRAND.name)].filter(Boolean);

/** Vrai si le pseudo imite un rôle d'équipe ou la marque (réservé au staff). */
export function isReservedName(name: string): boolean {
  const n = normalizeForCheck(name);
  return RESERVED.some((r) => n.includes(r));
}
