/**
 * Helpers PURS du forum (aucun accès Firebase) — testés dans functions/test/forum.test.ts.
 * Politique d'écriture, normalisation des contenus, anti-spam (liens des nouveaux comptes).
 */
import { toKeywords } from "@shared/api";
import type { ForumAccess } from "@shared/constants";
import { LIMITS } from "@shared/constants";

/* ───────────── Politique d'accès ───────────── */

export interface ForumActor {
  isStaff: boolean;
  isMember: boolean;
  emailVerified: boolean;
}

/**
 * Lecture — miroir de canReadForum() dans firestore.rules (pour un utilisateur connecté et non banni).
 * public_read : tout le monde ; registered : email vérifié ; paid : membres. Staff : toujours.
 */
export function canReadForum(access: ForumAccess, a: ForumActor): boolean {
  if (a.isStaff || a.isMember || access === "public_read") return true;
  return access === "registered" && a.emailVerified;
}

/**
 * Écriture — staff toujours ; sinon selon config/site.forumAccess :
 *   paid → membre ; registered → email vérifié ; public_read → membre (tout le monde lit, les membres écrivent).
 * Les comptes bannis sont rejetés en amont par callable().
 */
export function canWriteForum(access: ForumAccess, a: ForumActor): boolean {
  if (a.isStaff) return true;
  if (access === "registered") return a.emailVerified;
  return a.isMember;
}

/** Message d'erreur (français) quand l'écriture est refusée. */
export function writeDeniedMessage(access: ForumAccess): string {
  return access === "registered"
    ? "Veuillez vérifier votre adresse email pour participer au forum."
    : "La participation au forum est réservée aux membres.";
}

/** Normalise une valeur de configuration inconnue vers un niveau valide (défaut : "paid"). */
export function parseForumAccess(value: unknown): ForumAccess {
  return value === "registered" || value === "public_read" ? value : "paid";
}

/* ───────────── Normalisation ───────────── */

// Caractères de contrôle sauf \t (09) et \n (0A) ; \r est normalisé avant. Inclut les marques bidi invisibles.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F​‎‏‪-‮⁦-⁩﻿]/g;

/** Corps de message : fins de ligne unifiées, caractères de contrôle supprimés, ≤ 2 lignes vides consécutives, trim. */
export function normalizeBody(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_CHARS, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

/** Titre : une seule ligne, espaces compactés, caractères de contrôle supprimés. */
export function normalizeTitle(text: string): string {
  return text.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim();
}

/** Tags : minuscules, sans doublons, bornés à LIMITS.tagsPerThread. */
export function normalizeTags(tags: readonly string[]): string[] {
  const out: string[] = [];
  for (const t of tags) {
    const v = t.trim().toLowerCase();
    if (v && !out.includes(v)) out.push(v);
  }
  return out.slice(0, LIMITS.tagsPerThread);
}

/** Mots-clés de recherche d'un fil (titre + tags). */
export function threadKeywords(title: string, tags: readonly string[]): string[] {
  return toKeywords(`${title} ${tags.join(" ")}`);
}

/* ───────────── Anti-spam ───────────── */

/** Nombre de liens dans un texte : occurrences de http(s):// ou www. (« https://www.x » compte pour un). */
export function countLinks(text: string): number {
  // L'alternative essaie d'abord le schéma : « https://www. » est consommé en une seule correspondance.
  return text.match(/https?:\/\/(?:www\.)?|\bwww\./gi)?.length ?? 0;
}

/** Vrai si le compte a été créé il y a moins de LIMITS.newAccountDays jours. */
export function isNewAccount(createdAtMs: number, nowMs: number = Date.now()): boolean {
  if (!Number.isFinite(createdAtMs)) return true; // date inconnue → prudence
  return nowMs - createdAtMs < LIMITS.newAccountDays * 86_400_000;
}

/** Vrai si le message dépasse la limite de liens autorisée pour un nouveau compte. */
export function exceedsNewAccountLinks(body: string, createdAtMs: number, nowMs: number = Date.now()): boolean {
  return isNewAccount(createdAtMs, nowMs) && countLinks(body) > LIMITS.newAccountMaxLinks;
}

/** Tronque un texte pour un titre de notification. */
export function truncate(text: string, max = 80): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}
