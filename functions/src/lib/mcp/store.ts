/**
 * Persistance du serveur d'autorisation MCP (Firestore, collections serveur uniquement).
 *
 *  mcpClients/{clientId}        clients enregistrés par DCR (publics, sans secret)
 *  mcpAuthRequests/{requestId}  demandes /oauth/authorize en attente de consentement (10 min)
 *  mcpCodes/{sha256(code)}      codes d'autorisation, usage unique (2 min)
 *  mcpGrants/{grantId}          connexion accordée = famille de jetons (révocable)
 *  mcpTokens/{sha256(token)}    jetons d'accès (1 h) et de rafraîchissement (30 j, rotation)
 *
 * Aucun jeton ni code n'est stocké en clair. Le champ `expiresAt` de chaque collection est prévu
 * pour une politique TTL Firestore (voir docs/MCP.md).
 */
import type { Transaction } from "firebase-admin/firestore";
import { MCP_TTL, mcpPaths } from "@shared/mcp";
import { adminAuth, db, Timestamp } from "../admin";
import {
  checkAccessToken,
  decideRefresh,
  hashToken,
  isWellFormedToken,
  issueTokenPair,
  newToken,
  randomId,
  redirectMatches,
  verifyPkce,
  type StoredGrant,
  type StoredToken,
} from "./oauth";

/* ───────────────────────────── Documents ───────────────────────────── */

export interface ClientDoc {
  clientName: string;
  redirectUris: string[];
  createdAt: Timestamp;
  lastUsedAt: Timestamp | null;
  /** TTL : repoussé à chaque émission de jetons. */
  expiresAt: Timestamp;
  approvedOnce: boolean;
  /** Empreinte (SHA-256 tronqué) de l'IP d'enregistrement — jamais l'IP en clair. */
  ipHash: string;
}

export interface AuthRequestDoc {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string;
  scopes: string[];
  resource: string | null;
  status: "pending" | "approved" | "denied";
  uid: string | null;
  createdAt: Timestamp;
  expiresAt: Timestamp;
}

interface CodeDoc {
  requestId: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  uid: string;
  scopes: string[];
  resource: string | null;
  createdAt: Timestamp;
  expiresAt: Timestamp;
  usedAt: Timestamp | null;
  grantId: string | null;
}

export interface GrantDoc {
  uid: string;
  clientId: string;
  clientName: string;
  redirectHost: string;
  scopes: string[];
  createdAt: Timestamp;
  lastUsedAt: Timestamp | null;
  /** Expiration du refresh token courant (glissante) — sert aussi de TTL. */
  expiresAt: Timestamp;
  revokedAt: Timestamp | null;
  revokedReason: string | null;
}

interface TokenDoc {
  kind: "access" | "refresh";
  grantId: string;
  uid: string;
  clientId: string;
  scopes: string[];
  createdAt: Timestamp;
  expiresAt: Timestamp;
  rotatedAt: Timestamp | null;
}

const toStoredToken = (d: TokenDoc | undefined): StoredToken | undefined =>
  d && {
    kind: d.kind,
    grantId: d.grantId,
    uid: d.uid,
    clientId: d.clientId,
    scopes: d.scopes ?? [],
    createdAtMs: d.createdAt?.toMillis() ?? 0,
    expiresAtMs: d.expiresAt?.toMillis() ?? 0,
    rotatedAtMs: d.rotatedAt?.toMillis() ?? null,
  };
const toStoredGrant = (g: GrantDoc | undefined): StoredGrant | undefined => g && { revokedAtMs: g.revokedAt?.toMillis() ?? null };

/** Erreur OAuth (RFC 6749 §5.2) renvoyée telle quelle au client. */
export class OAuthError extends Error {
  constructor(
    public readonly error: string,
    public readonly description: string,
    public readonly status = 400,
  ) {
    super(description);
  }
}

export interface TokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}

const ts = (ms: number) => Timestamp.fromMillis(ms);

/* ───────────────────────────── Clients (DCR) ───────────────────────────── */

export async function registerClient(input: { clientName: string; redirectUris: string[]; ipHash: string }) {
  const clientId = `mcpc_${randomId(18)}`;
  const now = Date.now();
  const doc: ClientDoc = {
    clientName: input.clientName,
    redirectUris: input.redirectUris,
    createdAt: ts(now),
    lastUsedAt: null,
    expiresAt: ts(now + MCP_TTL.unusedClientSec * 1000),
    approvedOnce: false,
    ipHash: input.ipHash,
  };
  await db.doc(mcpPaths.client(clientId)).create(doc);
  return { clientId, issuedAt: Math.floor(now / 1000) };
}

export async function getClient(clientId: unknown): Promise<(ClientDoc & { id: string }) | null> {
  if (typeof clientId !== "string" || !/^mcpc_[A-Za-z0-9_-]{24}$/.test(clientId)) return null;
  const snap = await db.doc(mcpPaths.client(clientId)).get();
  if (!snap.exists) return null;
  const data = snap.data() as ClientDoc;
  if (data.expiresAt && data.expiresAt.toMillis() < Date.now()) return null;
  return { ...data, id: snap.id };
}

/** Retourne l'URI enregistrée correspondant à la demande (boucle locale : port ignoré). */
export function matchRegisteredRedirect(client: Pick<ClientDoc, "redirectUris">, requested: string | undefined): string | null {
  if (!requested) return client.redirectUris.length === 1 ? client.redirectUris[0]! : null;
  return client.redirectUris.some((r) => redirectMatches(requested, r)) ? requested : null;
}

/* ───────────────────────────── Demandes d'autorisation ───────────────────────────── */

export async function createAuthRequest(input: Omit<AuthRequestDoc, "status" | "uid" | "createdAt" | "expiresAt">) {
  const requestId = randomId(24);
  const now = Date.now();
  await db.doc(mcpPaths.authRequest(requestId)).create({
    ...input,
    status: "pending",
    uid: null,
    createdAt: ts(now),
    expiresAt: ts(now + MCP_TTL.authRequestSec * 1000),
  } satisfies AuthRequestDoc);
  return requestId;
}

export async function getAuthRequest(requestId: string) {
  const snap = await db.doc(mcpPaths.authRequest(requestId)).get();
  return snap.exists ? (snap.data() as AuthRequestDoc) : null;
}

/** URL de retour vers le client OAuth (code ou erreur), avec `state` et `iss` (RFC 9207). */
export function buildRedirect(redirectUri: string, params: Record<string, string>) {
  const url = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

type Decision = { ok: true; redirectUrl: string; clientId: string } | { ok: false; reason: "not_found" | "expired" | "already_used" };

/**
 * Consentement accordé par un admin (MFA) : la demande passe à `approved` et un code
 * d'autorisation à usage unique (haché, 2 min) est émis — le tout dans une transaction.
 */
export async function approveAuthRequest(requestId: string, uid: string, issuer: string): Promise<Decision> {
  const reqRef = db.doc(mcpPaths.authRequest(requestId));
  return db.runTransaction(async (tx): Promise<Decision> => {
    const snap = await tx.get(reqRef);
    if (!snap.exists) return { ok: false, reason: "not_found" };
    const r = snap.data() as AuthRequestDoc;
    if (r.status !== "pending") return { ok: false, reason: "already_used" };
    if (r.expiresAt.toMillis() < Date.now()) return { ok: false, reason: "expired" };

    const code = newToken("code");
    const now = Date.now();
    tx.create(db.doc(mcpPaths.code(hashToken(code))), {
      requestId,
      clientId: r.clientId,
      redirectUri: r.redirectUri,
      codeChallenge: r.codeChallenge,
      uid,
      scopes: r.scopes,
      resource: r.resource,
      createdAt: ts(now),
      expiresAt: ts(now + MCP_TTL.codeSec * 1000),
      usedAt: null,
      grantId: null,
    } satisfies CodeDoc);
    tx.update(reqRef, { status: "approved", uid });
    return { ok: true, clientId: r.clientId, redirectUrl: buildRedirect(r.redirectUri, { code, state: r.state, iss: issuer }) };
  });
}

export async function denyAuthRequest(requestId: string, uid: string, issuer: string): Promise<Decision> {
  const reqRef = db.doc(mcpPaths.authRequest(requestId));
  return db.runTransaction(async (tx): Promise<Decision> => {
    const snap = await tx.get(reqRef);
    if (!snap.exists) return { ok: false, reason: "not_found" };
    const r = snap.data() as AuthRequestDoc;
    if (r.status !== "pending") return { ok: false, reason: "already_used" };
    tx.update(reqRef, { status: "denied", uid });
    return {
      ok: true,
      clientId: r.clientId,
      redirectUrl: buildRedirect(r.redirectUri, {
        error: "access_denied",
        error_description: "L'administrateur a refusé l'accès.",
        state: r.state,
        iss: issuer,
      }),
    };
  });
}

/* ───────────────────────────── Jetons ───────────────────────────── */

function writeTokenPair(tx: Transaction, grantId: string, base: { uid: string; clientId: string; scopes: string[] }, nowMs: number) {
  const pair = issueTokenPair(nowMs);
  const common = { grantId, uid: base.uid, clientId: base.clientId, scopes: base.scopes, createdAt: ts(nowMs), rotatedAt: null };
  tx.create(db.doc(mcpPaths.token(pair.accessHash)), { ...common, kind: "access", expiresAt: ts(pair.accessExpiresAtMs) } satisfies TokenDoc);
  tx.create(db.doc(mcpPaths.token(pair.refreshHash)), { ...common, kind: "refresh", expiresAt: ts(pair.refreshExpiresAtMs) } satisfies TokenDoc);
  return pair;
}

const tokenResponse = (pair: ReturnType<typeof issueTokenPair>, scopes: string[], nowMs: number): TokenResponse => ({
  access_token: pair.access,
  token_type: "Bearer",
  expires_in: Math.round((pair.accessExpiresAtMs - nowMs) / 1000),
  refresh_token: pair.refresh,
  scope: scopes.join(" "),
});

type Outcome<T> = { ok: true; value: T } | { ok: false; error: OAuthError; event?: { grantId: string; uid: string; reason: string } };

/** grant_type=authorization_code (PKCE S256 obligatoire). */
export async function exchangeCode(input: { code: unknown; clientId: string; redirectUri: unknown; verifier: unknown }) {
  if (!isWellFormedToken(input.code, "code")) throw new OAuthError("invalid_grant", "Code d'autorisation invalide.");
  const codeRef = db.doc(mcpPaths.code(hashToken(input.code)));

  const out = await db.runTransaction(async (tx): Promise<Outcome<{ body: TokenResponse; grantId: string; uid: string }>> => {
    const snap = await tx.get(codeRef);
    if (!snap.exists) return { ok: false, error: new OAuthError("invalid_grant", "Code d'autorisation inconnu ou expiré.") };
    const c = snap.data() as CodeDoc;
    const clientRef = db.doc(mcpPaths.client(c.clientId));
    const clientSnap = await tx.get(clientRef);
    const nowMs = Date.now();

    if (c.usedAt) {
      // Rejeu d'un code : la connexion issue du premier échange est révoquée (RFC 6749 §4.1.2).
      if (c.grantId) {
        const grantRef = db.doc(mcpPaths.grant(c.grantId));
        const grantSnap = await tx.get(grantRef);
        if (grantSnap.exists && !(grantSnap.data() as GrantDoc).revokedAt) {
          tx.update(grantRef, { revokedAt: ts(nowMs), revokedReason: "code_reuse" });
        }
        return {
          ok: false,
          error: new OAuthError("invalid_grant", "Code d'autorisation déjà utilisé."),
          event: { grantId: c.grantId, uid: c.uid, reason: "code_reuse" },
        };
      }
      return { ok: false, error: new OAuthError("invalid_grant", "Code d'autorisation déjà utilisé.") };
    }
    if (c.expiresAt.toMillis() <= nowMs) return { ok: false, error: new OAuthError("invalid_grant", "Code d'autorisation expiré.") };
    if (c.clientId !== input.clientId) return { ok: false, error: new OAuthError("invalid_grant", "Ce code n'a pas été émis pour ce client.") };
    if (typeof input.redirectUri !== "string" || input.redirectUri !== c.redirectUri) {
      return { ok: false, error: new OAuthError("invalid_grant", "redirect_uri différente de celle de la demande d'autorisation.") };
    }
    if (!verifyPkce(input.verifier, c.codeChallenge)) return { ok: false, error: new OAuthError("invalid_grant", "Vérification PKCE échouée (code_verifier).") };
    if (!clientSnap.exists) return { ok: false, error: new OAuthError("invalid_client", "Client inconnu.", 401) };

    const client = clientSnap.data() as ClientDoc;
    const grantRef = db.collection(mcpPaths.grants()).doc();
    const pair = writeTokenPair(tx, grantRef.id, { uid: c.uid, clientId: c.clientId, scopes: c.scopes }, nowMs);
    tx.create(grantRef, {
      uid: c.uid,
      clientId: c.clientId,
      clientName: client.clientName,
      redirectHost: new URL(c.redirectUri).host,
      scopes: c.scopes,
      createdAt: ts(nowMs),
      lastUsedAt: ts(nowMs),
      expiresAt: ts(pair.refreshExpiresAtMs),
      revokedAt: null,
      revokedReason: null,
    } satisfies GrantDoc);
    tx.update(codeRef, { usedAt: ts(nowMs), grantId: grantRef.id });
    tx.update(clientRef, { lastUsedAt: ts(nowMs), approvedOnce: true, expiresAt: ts(pair.refreshExpiresAtMs) });
    return { ok: true, value: { body: tokenResponse(pair, c.scopes, nowMs), grantId: grantRef.id, uid: c.uid } };
  });
  return out;
}

/** grant_type=refresh_token : rotation systématique + détection de réutilisation. */
export async function refreshTokens(input: { refreshToken: unknown; clientId: string }) {
  if (!isWellFormedToken(input.refreshToken, "refresh")) throw new OAuthError("invalid_grant", "Jeton de rafraîchissement invalide.");
  const tokenRef = db.doc(mcpPaths.token(hashToken(input.refreshToken)));

  return db.runTransaction(async (tx): Promise<Outcome<{ body: TokenResponse; grantId: string; uid: string }>> => {
    const snap = await tx.get(tokenRef);
    const token = snap.data() as TokenDoc | undefined;
    const grantRef = token ? db.doc(mcpPaths.grant(token.grantId)) : null;
    const grantSnap = grantRef ? await tx.get(grantRef) : null;
    const grant = grantSnap?.data() as GrantDoc | undefined;
    const clientRef = token ? db.doc(mcpPaths.client(token.clientId)) : null;
    const clientSnap = clientRef ? await tx.get(clientRef) : null;
    const nowMs = Date.now();

    const decision = decideRefresh(toStoredToken(token), toStoredGrant(grant), input.clientId, nowMs);
    if (decision.action === "revoke_grant") {
      tx.update(grantRef!, { revokedAt: ts(nowMs), revokedReason: decision.reason });
      return {
        ok: false,
        error: new OAuthError("invalid_grant", "Jeton de rafraîchissement déjà utilisé : la connexion a été révoquée par sécurité."),
        event: { grantId: token!.grantId, uid: token!.uid, reason: decision.reason },
      };
    }
    if (decision.action === "reject" || !clientSnap?.exists) {
      return { ok: false, error: new OAuthError("invalid_grant", "Jeton de rafraîchissement invalide, expiré ou révoqué.") };
    }

    const pair = writeTokenPair(tx, token!.grantId, token!, nowMs);
    tx.update(tokenRef, { rotatedAt: ts(nowMs) });
    tx.update(grantRef!, { lastUsedAt: ts(nowMs), expiresAt: ts(pair.refreshExpiresAtMs) });
    tx.update(clientRef!, { lastUsedAt: ts(nowMs), expiresAt: ts(pair.refreshExpiresAtMs) });
    return { ok: true, value: { body: tokenResponse(pair, token!.scopes, nowMs), grantId: token!.grantId, uid: token!.uid } };
  });
}

/** RFC 7009 : révoque toute la connexion à laquelle appartient le jeton (accès ou rafraîchissement). */
export async function revokeByToken(token: unknown, clientId: string | undefined) {
  if (!isWellFormedToken(token, "access") && !isWellFormedToken(token, "refresh")) return null;
  const snap = await db.doc(mcpPaths.token(hashToken(token))).get();
  const t = snap.data() as TokenDoc | undefined;
  if (!t || (clientId && t.clientId !== clientId)) return null;
  await revokeGrant(t.grantId, "client_revocation");
  return { grantId: t.grantId, uid: t.uid };
}

export async function revokeGrant(grantId: string, reason: string) {
  const ref = db.doc(mcpPaths.grant(grantId));
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || (snap.data() as GrantDoc).revokedAt) return;
    tx.update(ref, { revokedAt: Timestamp.now(), revokedReason: reason });
  });
}

/* ───────────────────────────── Vérification d'un appel MCP ───────────────────────────── */

export interface McpAuthContext {
  uid: string;
  email: string | null;
  grantId: string;
  clientId: string;
  clientName: string;
  scopes: string[];
  /** Jeton d'accès (requis par l'interface AuthInfo du SDK ; jamais journalisé). */
  token: string;
  expiresAtMs: number;
}

export type VerifyResult = { ok: true; ctx: McpAuthContext } | { ok: false; reason: string };

/** Compte encore administrateur, actif, avec MFA, et sans révocation de sessions depuis la connexion. */
async function adminStillValid(uid: string, grantCreatedAtMs: number) {
  try {
    const user = await adminAuth.getUser(uid);
    const claims = (user.customClaims ?? {}) as Record<string, unknown>;
    if (user.disabled || claims.admin !== true || claims.banned === true) return null;
    const mfa = claims.mfaExempt === true || (user.multiFactor?.enrolledFactors?.length ?? 0) > 0;
    if (!mfa) return null;
    const validAfter = user.tokensValidAfterTime ? Date.parse(user.tokensValidAfterTime) : 0;
    if (validAfter && validAfter > grantCreatedAtMs + 1000) return null; // sessions révoquées après la connexion
    return { email: user.email ?? null };
  } catch {
    return null;
  }
}

const LAST_USED_REFRESH_MS = 5 * 60 * 1000;

/** Contrôle complet d'un jeton d'accès, refait à CHAQUE requête MCP. */
export async function verifyAccessToken(token: string | null): Promise<VerifyResult> {
  if (!isWellFormedToken(token, "access")) return { ok: false, reason: "malformed" };
  const snap = await db.doc(mcpPaths.token(hashToken(token))).get();
  const t = snap.data() as TokenDoc | undefined;
  const grantSnap = t ? await db.doc(mcpPaths.grant(t.grantId)).get() : null;
  const grant = grantSnap?.data() as GrantDoc | undefined;
  const nowMs = Date.now();
  const check = checkAccessToken(toStoredToken(t), toStoredGrant(grant), nowMs);
  if (!check.ok) return { ok: false, reason: check.reason };

  const admin = await adminStillValid(t!.uid, grant!.createdAt.toMillis());
  if (!admin) {
    await revokeGrant(t!.grantId, "admin_revoked");
    return { ok: false, reason: "not_admin" };
  }
  if (!grant!.lastUsedAt || nowMs - grant!.lastUsedAt.toMillis() > LAST_USED_REFRESH_MS) {
    await grantSnap!.ref.update({ lastUsedAt: ts(nowMs) }).catch(() => undefined);
  }
  return {
    ok: true,
    ctx: {
      uid: t!.uid,
      email: admin.email,
      grantId: t!.grantId,
      clientId: t!.clientId,
      clientName: grant!.clientName,
      scopes: t!.scopes,
      token: token,
      expiresAtMs: t!.expiresAt.toMillis(),
    },
  };
}
