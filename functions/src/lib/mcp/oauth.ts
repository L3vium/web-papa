/**
 * Briques OAuth 2.1 du connecteur MCP — fonctions PURES (aucun accès Firestore),
 * testées dans functions/test/mcp-oauth.test.ts.
 *
 *  - PKCE S256 (RFC 7636) avec comparaison en temps constant ;
 *  - jetons opaques aléatoires, stockés uniquement sous forme de SHA-256 ;
 *  - liste blanche des redirect_uri (claude.ai / claude.com + boucle locale pour MCP Inspector / Claude Code) ;
 *  - décisions d'expiration / rotation / détection de réutilisation des jetons.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { MCP_SCOPE, MCP_SCOPES, MCP_TTL } from "@shared/mcp";

/* ───────────────────────────── Aléa & hachage ───────────────────────────── */

export const TOKEN_PREFIX = { access: "mcpat_", refresh: "mcprt_", code: "mcpac_" } as const;
export type TokenKind = keyof typeof TOKEN_PREFIX;

/** Identifiant aléatoire URL-safe (≥ 128 bits). */
export const randomId = (bytes = 18) => randomBytes(bytes).toString("base64url");

/** Jeton opaque : préfixe lisible (aide au repérage dans les fuites) + 256 bits d'aléa. */
export const newToken = (kind: TokenKind) => `${TOKEN_PREFIX[kind]}${randomBytes(32).toString("base64url")}`;

/** SHA-256 hexadécimal : seule forme stockée d'un jeton ou d'un code (clé de document). */
export const hashToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");

/** Format attendu d'un jeton (avant toute lecture Firestore). */
export function isWellFormedToken(token: unknown, kind: TokenKind): token is string {
  return typeof token === "string" && new RegExp(`^${TOKEN_PREFIX[kind]}[A-Za-z0-9_-]{43}$`).test(token);
}

/** Comparaison de chaînes en temps constant (longueurs différentes → false sans court-circuit exploitable). */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) {
    timingSafeEqual(ba, ba); // coût comparable
    return false;
  }
  return timingSafeEqual(ba, bb);
}

/* ───────────────────────────── PKCE ───────────────────────────── */

const VERIFIER_RE = /^[A-Za-z0-9._~-]{43,128}$/;
const CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;

export const isValidCodeChallenge = (c: unknown): c is string => typeof c === "string" && CHALLENGE_RE.test(c);

export const s256 = (verifier: string) => createHash("sha256").update(verifier, "ascii").digest("base64url");

/** Vérifie code_verifier contre le code_challenge S256 enregistré (RFC 7636 §4.6). */
export function verifyPkce(verifier: unknown, challenge: string): boolean {
  if (typeof verifier !== "string" || !VERIFIER_RE.test(verifier)) return false;
  if (!CHALLENGE_RE.test(challenge)) return false;
  return safeEqual(s256(verifier), challenge);
}

/* ───────────────────────────── redirect_uri ───────────────────────────── */

/** Hôtes autorisés par défaut (paramètre MCP_ALLOWED_REDIRECT_HOSTS). */
export const DEFAULT_REDIRECT_HOSTS = "claude.ai,claude.com,localhost,127.0.0.1";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** « claude.ai, https://claude.com/ ,LOCALHOST » → ["claude.ai", "claude.com", "localhost"] */
export function parseAllowedHosts(raw: string): string[] {
  return raw
    .split(",")
    .map((h) => h.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    .filter(Boolean);
}

export type RedirectCheck = { ok: true; url: URL; loopback: boolean } | { ok: false; reason: string };

/**
 * Une redirect_uri est acceptée si :
 *  - URL absolue sans fragment ni identifiants ;
 *  - https vers un hôte de la liste blanche, OU http vers une boucle locale (RFC 8252 §7.3) de la liste blanche.
 * Aucun autre schéma (pas de schéma applicatif personnalisé).
 */
export function checkRedirectUri(raw: unknown, allowedHosts: readonly string[]): RedirectCheck {
  if (typeof raw !== "string" || raw.length > 512) return { ok: false, reason: "redirect_uri manquante ou trop longue" };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "redirect_uri invalide" };
  }
  if (url.hash || raw.includes("#")) return { ok: false, reason: "redirect_uri ne doit pas contenir de fragment" };
  if (url.username || url.password) return { ok: false, reason: "redirect_uri ne doit pas contenir d'identifiants" };
  const host = url.hostname.toLowerCase();
  const loopback = LOOPBACK_HOSTS.has(host);
  if (url.protocol === "https:") {
    if (!allowedHosts.includes(host)) return { ok: false, reason: `hôte de redirection non autorisé : ${host}` };
    return { ok: true, url, loopback };
  }
  if (url.protocol === "http:" && loopback) {
    const listed = allowedHosts.includes(host) || (host === "[::1]" && allowedHosts.includes("::1"));
    if (!listed) return { ok: false, reason: `hôte de redirection non autorisé : ${host}` };
    return { ok: true, url, loopback };
  }
  return { ok: false, reason: "seules les redirections https (ou http vers localhost) sont acceptées" };
}

/**
 * Correspondance entre la redirect_uri demandée et une URI enregistrée : égalité exacte,
 * sauf pour les boucles locales http où le port est ignoré (RFC 8252 §7.3 — port éphémère).
 */
export function redirectMatches(requested: string, registered: string): boolean {
  if (requested === registered) return true;
  let a: URL;
  let b: URL;
  try {
    a = new URL(requested);
    b = new URL(registered);
  } catch {
    return false;
  }
  if (a.protocol !== "http:" || b.protocol !== "http:") return false;
  if (!LOOPBACK_HOSTS.has(a.hostname) || a.hostname !== b.hostname) return false;
  return a.pathname === b.pathname && a.search === b.search;
}

/* ───────────────────────────── Portées & ressource ───────────────────────────── */

/** Ne garde que les portées connues ; vide ou inconnu → portée par défaut. */
export function normalizeScopes(raw: unknown): string[] {
  const asked = typeof raw === "string" ? raw.split(/\s+/).filter(Boolean) : [];
  const kept = asked.filter((s) => (MCP_SCOPES as readonly string[]).includes(s));
  return kept.length ? [...new Set(kept)] : [MCP_SCOPE];
}

/** Paramètre `resource` (RFC 8707) : absent, ou égal à l'URL du serveur MCP (slash final toléré). */
export function resourceMatches(raw: unknown, resourceUrl: string): boolean {
  if (raw === undefined || raw === null || raw === "") return true;
  if (typeof raw !== "string") return false;
  const strip = (s: string) => s.replace(/\/+$/, "");
  return strip(raw) === strip(resourceUrl);
}

/* ───────────────────────────── Cycle de vie des jetons ───────────────────────────── */

export interface StoredToken {
  kind: "access" | "refresh";
  grantId: string;
  uid: string;
  clientId: string;
  scopes: string[];
  createdAtMs: number;
  expiresAtMs: number;
  /** Refresh token déjà échangé (rotation). */
  rotatedAtMs?: number | null;
}

export interface StoredGrant {
  revokedAtMs?: number | null;
}

export type AccessCheck = { ok: true } | { ok: false; reason: "unknown" | "wrong_kind" | "expired" | "revoked" };

/** Un jeton d'accès est utilisable s'il existe, est de type access, n'a pas expiré et sa connexion n'est pas révoquée. */
export function checkAccessToken(token: StoredToken | undefined, grant: StoredGrant | undefined, nowMs: number): AccessCheck {
  if (!token) return { ok: false, reason: "unknown" };
  if (token.kind !== "access") return { ok: false, reason: "wrong_kind" };
  if (nowMs >= token.expiresAtMs) return { ok: false, reason: "expired" };
  if (!grant || grant.revokedAtMs) return { ok: false, reason: "revoked" };
  return { ok: true };
}

export type RefreshDecision =
  | { action: "rotate" }
  | { action: "reject"; reason: "unknown" | "wrong_kind" | "client_mismatch" | "expired" | "revoked" | "concurrent_reuse" }
  /** Réutilisation d'un refresh token déjà échangé : vol présumé → révoquer toute la connexion. */
  | { action: "revoke_grant"; reason: "reuse_detected" };

/** Décide du sort d'un refresh token présenté au endpoint /oauth/token. */
export function decideRefresh(
  token: StoredToken | undefined,
  grant: StoredGrant | undefined,
  clientId: string,
  nowMs: number,
): RefreshDecision {
  if (!token) return { action: "reject", reason: "unknown" };
  if (token.kind !== "refresh") return { action: "reject", reason: "wrong_kind" };
  if (!safeEqual(token.clientId, clientId)) return { action: "reject", reason: "client_mismatch" };
  if (!grant || grant.revokedAtMs) return { action: "reject", reason: "revoked" };
  if (token.rotatedAtMs) {
    if (nowMs - token.rotatedAtMs <= MCP_TTL.refreshReuseGraceSec * 1000) return { action: "reject", reason: "concurrent_reuse" };
    return { action: "revoke_grant", reason: "reuse_detected" };
  }
  if (nowMs >= token.expiresAtMs) return { action: "reject", reason: "expired" };
  return { action: "rotate" };
}

/** Paire de jetons émise après un échange de code ou une rotation. */
export function issueTokenPair(nowMs: number) {
  const access = newToken("access");
  const refresh = newToken("refresh");
  return {
    access,
    refresh,
    accessHash: hashToken(access),
    refreshHash: hashToken(refresh),
    accessExpiresAtMs: nowMs + MCP_TTL.accessTokenSec * 1000,
    refreshExpiresAtMs: nowMs + MCP_TTL.refreshTokenSec * 1000,
  };
}

/** Extrait le jeton d'un en-tête `Authorization: Bearer …` (jamais de jeton en query string). */
export function bearerFrom(header: string | undefined): string | null {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header ?? "");
  return m ? m[1]! : null;
}

/** Chaîne affichable (nom de client déclaré par DCR) : sans caractères de contrôle, longueur bornée. */
export function cleanDisplayName(raw: unknown, fallback = "Client MCP"): string {
  if (typeof raw !== "string") return fallback;
  // eslint-disable-next-line no-control-regex
  const s = raw.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, "").trim().slice(0, 80);
  return s || fallback;
}
