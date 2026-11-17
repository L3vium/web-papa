import { describe, expect, it } from "vitest";
import { MCP_SCOPE, MCP_TTL } from "@shared/mcp";
import {
  bearerFrom,
  checkAccessToken,
  checkRedirectUri,
  cleanDisplayName,
  decideRefresh,
  DEFAULT_REDIRECT_HOSTS,
  hashToken,
  isValidCodeChallenge,
  isWellFormedToken,
  issueTokenPair,
  newToken,
  normalizeScopes,
  parseAllowedHosts,
  redirectMatches,
  resourceMatches,
  s256,
  safeEqual,
  verifyPkce,
  type StoredToken,
} from "../src/lib/mcp/oauth";

const NOW = 1_800_000_000_000;
const HOSTS = parseAllowedHosts(DEFAULT_REDIRECT_HOSTS);

describe("PKCE S256", () => {
  // Vecteur officiel RFC 7636, annexe B.
  const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
  const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

  it("calcule le challenge du vecteur de la RFC 7636", () => {
    expect(s256(verifier)).toBe(challenge);
    expect(isValidCodeChallenge(challenge)).toBe(true);
  });

  it("accepte le bon verifier", () => {
    expect(verifyPkce(verifier, challenge)).toBe(true);
  });

  it("refuse un verifier différent, absent ou mal formé", () => {
    expect(verifyPkce(verifier.slice(0, -1) + "A", challenge)).toBe(false);
    expect(verifyPkce(undefined, challenge)).toBe(false);
    expect(verifyPkce("trop-court", challenge)).toBe(false);
    expect(verifyPkce(verifier + "!", challenge)).toBe(false); // caractère hors alphabet
    expect(verifyPkce("a".repeat(129), s256("a".repeat(129)))).toBe(false); // > 128 caractères
  });

  it("refuse le mode plain (challenge = verifier)", () => {
    expect(verifyPkce(verifier, verifier)).toBe(false);
  });

  it("safeEqual compare sans court-circuit sur les longueurs", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("jetons opaques", () => {
  it("ont un préfixe par type et 256 bits d'aléa", () => {
    const a = newToken("access");
    const r = newToken("refresh");
    expect(a).toMatch(/^mcpat_[A-Za-z0-9_-]{43}$/);
    expect(r).toMatch(/^mcprt_[A-Za-z0-9_-]{43}$/);
    expect(newToken("access")).not.toBe(a);
    expect(isWellFormedToken(a, "access")).toBe(true);
    expect(isWellFormedToken(a, "refresh")).toBe(false);
    expect(isWellFormedToken("mcpat_court", "access")).toBe(false);
    expect(isWellFormedToken(undefined, "access")).toBe(false);
  });

  it("ne sont stockés que hachés (SHA-256 hex, déterministe, différent du jeton)", () => {
    const t = newToken("access");
    const h = hashToken(t);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(t)).toBe(h);
    expect(h).not.toContain(t.slice(6));
    expect(hashToken(newToken("access"))).not.toBe(h);
  });

  it("issueTokenPair : accès 1 h, rafraîchissement 30 jours", () => {
    const p = issueTokenPair(NOW);
    expect(p.accessExpiresAtMs - NOW).toBe(MCP_TTL.accessTokenSec * 1000);
    expect(p.refreshExpiresAtMs - NOW).toBe(30 * 24 * 3600 * 1000);
    expect(p.accessHash).toBe(hashToken(p.access));
    expect(p.refreshHash).toBe(hashToken(p.refresh));
  });

  it("bearerFrom n'accepte que le schéma Bearer", () => {
    expect(bearerFrom("Bearer abc")).toBe("abc");
    expect(bearerFrom("bearer abc ")).toBe("abc");
    expect(bearerFrom("Basic abc")).toBeNull();
    expect(bearerFrom(undefined)).toBeNull();
    expect(bearerFrom("Bearer a b")).toBeNull();
  });
});

const access = (over: Partial<StoredToken> = {}): StoredToken => ({
  kind: "access",
  grantId: "g1",
  uid: "u1",
  clientId: "mcpc_client",
  scopes: [MCP_SCOPE],
  createdAtMs: NOW - 1000,
  expiresAtMs: NOW + 3600_000,
  rotatedAtMs: null,
  ...over,
});
const refresh = (over: Partial<StoredToken> = {}): StoredToken => access({ kind: "refresh", expiresAtMs: NOW + 30 * 86400_000, ...over });

describe("vérification d'un jeton d'accès", () => {
  it("accepte un jeton valide d'une connexion active", () => {
    expect(checkAccessToken(access(), { revokedAtMs: null }, NOW)).toEqual({ ok: true });
  });
  it("refuse un jeton inconnu, expiré, de mauvais type ou révoqué", () => {
    expect(checkAccessToken(undefined, { revokedAtMs: null }, NOW)).toEqual({ ok: false, reason: "unknown" });
    expect(checkAccessToken(access({ expiresAtMs: NOW }), {}, NOW)).toEqual({ ok: false, reason: "expired" });
    expect(checkAccessToken(refresh(), {}, NOW)).toEqual({ ok: false, reason: "wrong_kind" });
    expect(checkAccessToken(access(), { revokedAtMs: NOW - 1 }, NOW)).toEqual({ ok: false, reason: "revoked" });
    expect(checkAccessToken(access(), undefined, NOW)).toEqual({ ok: false, reason: "revoked" });
  });
});

describe("rotation des refresh tokens", () => {
  it("fait tourner un refresh token valide", () => {
    expect(decideRefresh(refresh(), { revokedAtMs: null }, "mcpc_client", NOW)).toEqual({ action: "rotate" });
  });

  it("refuse un jeton expiré, inconnu, d'accès ou d'un autre client", () => {
    expect(decideRefresh(refresh({ expiresAtMs: NOW - 1 }), {}, "mcpc_client", NOW)).toEqual({ action: "reject", reason: "expired" });
    expect(decideRefresh(undefined, {}, "mcpc_client", NOW)).toEqual({ action: "reject", reason: "unknown" });
    expect(decideRefresh(access(), {}, "mcpc_client", NOW)).toEqual({ action: "reject", reason: "wrong_kind" });
    expect(decideRefresh(refresh(), {}, "mcpc_autre", NOW)).toEqual({ action: "reject", reason: "client_mismatch" });
  });

  it("refuse tout rafraîchissement d'une connexion révoquée", () => {
    expect(decideRefresh(refresh(), { revokedAtMs: NOW - 5 }, "mcpc_client", NOW)).toEqual({ action: "reject", reason: "revoked" });
  });

  it("détecte la réutilisation d'un refresh token déjà échangé et révoque la connexion", () => {
    const used = refresh({ rotatedAtMs: NOW - (MCP_TTL.refreshReuseGraceSec + 1) * 1000 });
    expect(decideRefresh(used, { revokedAtMs: null }, "mcpc_client", NOW)).toEqual({ action: "revoke_grant", reason: "reuse_detected" });
  });

  it("tolère deux rafraîchissements concurrents (fenêtre de grâce) sans révoquer", () => {
    const justUsed = refresh({ rotatedAtMs: NOW - 2_000 });
    expect(decideRefresh(justUsed, { revokedAtMs: null }, "mcpc_client", NOW)).toEqual({ action: "reject", reason: "concurrent_reuse" });
  });

  it("la réutilisation l'emporte sur l'expiration (un vieux jeton volé déclenche quand même la révocation)", () => {
    const old = refresh({ rotatedAtMs: NOW - 86400_000, expiresAtMs: NOW - 1 });
    expect(decideRefresh(old, {}, "mcpc_client", NOW).action).toBe("revoke_grant");
  });
});

describe("liste blanche des redirect_uri", () => {
  it("accepte les callbacks claude.ai et claude.com", () => {
    expect(checkRedirectUri("https://claude.ai/api/mcp/auth_callback", HOSTS).ok).toBe(true);
    expect(checkRedirectUri("https://claude.com/api/mcp/auth_callback", HOSTS).ok).toBe(true);
  });

  it("accepte la boucle locale en http (MCP Inspector, Claude Code), quel que soit le port", () => {
    expect(checkRedirectUri("http://localhost:6274/oauth/callback", HOSTS).ok).toBe(true);
    expect(checkRedirectUri("http://127.0.0.1:33418/callback", HOSTS).ok).toBe(true);
  });

  it("refuse les autres hôtes, sous-domaines piégés et schémas", () => {
    for (const uri of [
      "https://evil.example/callback",
      "https://claude.ai.evil.example/api/mcp/auth_callback",
      "https://evilclaude.ai/cb",
      "http://claude.ai/api/mcp/auth_callback",
      "http://example.com/cb",
      "javascript:alert(1)",
      "claude://callback",
      "https://claude.ai/api/mcp/auth_callback#frag",
      "https://user:pass@claude.ai/cb",
      "pas une url",
      "https://claude.ai/" + "x".repeat(600),
    ]) {
      expect(checkRedirectUri(uri, HOSTS).ok, uri).toBe(false);
    }
    expect(checkRedirectUri(undefined, HOSTS).ok).toBe(false);
  });

  it("refuse localhost si la liste blanche ne le contient pas", () => {
    expect(checkRedirectUri("http://localhost:6274/cb", parseAllowedHosts("claude.ai")).ok).toBe(false);
  });

  it("normalise le paramètre MCP_ALLOWED_REDIRECT_HOSTS", () => {
    expect(parseAllowedHosts(" https://Claude.AI/ , claude.com,, localhost ")).toEqual(["claude.ai", "claude.com", "localhost"]);
  });

  it("correspondance avec l'URI enregistrée : exacte, ou port ignoré en boucle locale", () => {
    expect(redirectMatches("https://claude.ai/api/mcp/auth_callback", "https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(redirectMatches("https://claude.ai/api/mcp/auth_callback?x=1", "https://claude.ai/api/mcp/auth_callback")).toBe(false);
    expect(redirectMatches("http://localhost:7777/callback", "http://localhost:6274/callback")).toBe(true);
    expect(redirectMatches("http://localhost:7777/other", "http://localhost:6274/callback")).toBe(false);
    expect(redirectMatches("http://127.0.0.1:7777/callback", "http://localhost:6274/callback")).toBe(false);
    expect(redirectMatches("https://claude.com/api/mcp/auth_callback", "https://claude.ai/api/mcp/auth_callback")).toBe(false);
  });
});

describe("portées, ressource, nom affiché", () => {
  it("ne garde que les portées connues (défaut : brouillons)", () => {
    expect(normalizeScopes(undefined)).toEqual([MCP_SCOPE]);
    expect(normalizeScopes("openid offline_access")).toEqual([MCP_SCOPE]);
    expect(normalizeScopes(`${MCP_SCOPE} admin`)).toEqual([MCP_SCOPE]);
  });

  it("paramètre resource (RFC 8707) : absent ou identique à l'URL du serveur", () => {
    const url = "https://site.example/api/mcp";
    expect(resourceMatches(undefined, url)).toBe(true);
    expect(resourceMatches(url, url)).toBe(true);
    expect(resourceMatches(`${url}/`, url)).toBe(true);
    expect(resourceMatches("https://autre.example/api/mcp", url)).toBe(false);
  });

  it("nettoie le nom de client déclaré (caractères de contrôle, bidi, longueur)", () => {
    expect(cleanDisplayName("Claude‮\u0000 ")).toBe("Claude");
    expect(cleanDisplayName("x".repeat(200))).toHaveLength(80);
    expect(cleanDisplayName(42)).toBe("Client MCP");
  });
});
