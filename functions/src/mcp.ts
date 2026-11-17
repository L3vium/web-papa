/**
 * Phase 7 — Connecteur MCP pour Claude (claude.ai → Réglages → Connecteurs → Ajouter un connecteur personnalisé).
 *
 * Fonction HTTP `mcp` (rewrites Firebase Hosting) :
 *   POST /api/mcp                                   serveur MCP « streamable HTTP », sans état
 *   GET  /.well-known/oauth-protected-resource[/…]  RFC 9728
 *   GET  /.well-known/oauth-authorization-server    RFC 8414
 *   POST /oauth/register                            RFC 7591 (clients publics, limité en débit)
 *   GET  /oauth/authorize                           → page de consentement admin + MFA
 *   POST /oauth/token                               authorization_code (PKCE S256) / refresh_token (rotation)
 *   POST /oauth/revoke                              RFC 7009
 *
 * Callables admin (consentement et gestion des connexions) : mcpGetAuthorizationRequest, mcpApproveAuthorization,
 * mcpDenyAuthorization, mcpListConnections, mcpRevokeConnection, mcpRevokeClient.
 * Documentation : docs/MCP.md.
 */
import { createHash } from "node:crypto";
import { logger } from "firebase-functions";
import { onRequest, type Request } from "firebase-functions/v2/https";
import type { Response } from "express";
import { z } from "zod";
import { FUNCTIONS_REGION } from "@shared/constants";
import { MCP_ROUTES, MCP_SCOPE, MCP_SCOPES, mcpPaths, type McpClientView, type McpGrantView } from "@shared/mcp";
import { callable, HttpsError } from "./lib/callable";
import { adminAuth, db } from "./lib/admin";
import { audit } from "./lib/audit";
import { rateLimit } from "./lib/rateLimit";
import { MCP_ALLOWED_REDIRECT_HOSTS, PUBLIC_SITE_URL } from "./lib/params";
import {
  bearerFrom,
  checkRedirectUri,
  cleanDisplayName,
  isValidCodeChallenge,
  normalizeScopes,
  parseAllowedHosts,
  resourceMatches,
} from "./lib/mcp/oauth";
import {
  approveAuthRequest,
  buildRedirect,
  createAuthRequest,
  denyAuthRequest,
  exchangeCode,
  getAuthRequest,
  getClient,
  matchRegisteredRedirect,
  OAuthError,
  refreshTokens,
  registerClient,
  revokeByToken,
  revokeGrant,
  verifyAccessToken,
  type ClientDoc,
  type GrantDoc,
} from "./lib/mcp/store";

/* ───────────────────────────── Configuration ───────────────────────────── */

const siteUrl = () => PUBLIC_SITE_URL.value().replace(/\/+$/, "");
const resourceUrl = () => `${siteUrl()}${MCP_ROUTES.endpoint}`;
const prmUrl = () => `${siteUrl()}${MCP_ROUTES.protectedResource}${MCP_ROUTES.endpoint}`;
const allowedHosts = () => parseAllowedHosts(MCP_ALLOWED_REDIRECT_HOSTS.value());

function protectedResourceMetadata() {
  return {
    resource: resourceUrl(),
    authorization_servers: [siteUrl()],
    scopes_supported: [...MCP_SCOPES],
    bearer_methods_supported: ["header"],
    resource_name: "Connecteur Claude — formations (brouillons)",
    resource_documentation: `${siteUrl()}/admin/connecteur-mcp`,
  };
}

function authorizationServerMetadata() {
  const base = siteUrl();
  return {
    issuer: base,
    authorization_endpoint: `${base}${MCP_ROUTES.authorize}`,
    token_endpoint: `${base}${MCP_ROUTES.token}`,
    registration_endpoint: `${base}${MCP_ROUTES.register}`,
    revocation_endpoint: `${base}${MCP_ROUTES.revoke}`,
    scopes_supported: [...MCP_SCOPES],
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    authorization_response_iss_parameter_supported: true,
  };
}

/* ───────────────────────────── Réponses HTTP ───────────────────────────── */

function baseHeaders(res: Response) {
  res.set("Cache-Control", "no-store");
  res.set("Pragma", "no-cache");
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "no-referrer");
}

/**
 * CORS ouvert (`*`, sans cookies) UNIQUEMENT sur les endpoints que des clients navigateur (MCP Inspector)
 * appellent : métadonnées, DCR, token, révocation et /api/mcp (authentifié par jeton Bearer, jamais par cookie).
 * /oauth/authorize est une navigation : pas de CORS.
 */
function cors(res: Response, methods: string) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", methods);
  res.set("Access-Control-Allow-Headers", "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID");
  res.set("Access-Control-Expose-Headers", "WWW-Authenticate, Mcp-Session-Id, Mcp-Protocol-Version");
  res.set("Access-Control-Max-Age", "600");
}

const oauthError = (res: Response, e: OAuthError) => res.status(e.status).json({ error: e.error, error_description: e.description });

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Page d'erreur quand on ne peut PAS rediriger vers le client (client ou redirect_uri invalide). */
function errorPage(res: Response, message: string, status = 400) {
  res.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
  res.set("X-Frame-Options", "DENY");
  res
    .status(status)
    .type("html")
    .send(
      `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connexion impossible</title>` +
        `<body style="font-family:system-ui,sans-serif;max-width:560px;margin:15vh auto;padding:0 16px;color:#14213d">` +
        `<h1 style="color:#0b1f3a;font-size:1.4rem">Connexion du connecteur impossible</h1><p>${escapeHtml(message)}</p>` +
        `<p style="color:#555">Relancez la connexion depuis Claude (Réglages → Connecteurs). Si le problème persiste, consultez la page « Connecteur Claude » de l'administration.</p></body></html>`,
    );
}

/** Empreinte d'IP pour les clés de limitation (jamais l'IP en clair). */
const ipKey = (req: Request) => createHash("sha256").update(req.ip ?? "unknown").digest("hex").slice(0, 32);

async function limited(res: Response, key: string, max: number, windowSec: number, json = true) {
  try {
    await rateLimit(key, { max, windowSec });
    return false;
  } catch (err) {
    if (err instanceof HttpsError && err.code === "resource-exhausted") {
      res.set("Retry-After", String(Math.min(windowSec, 600)));
      if (json) res.status(429).json({ error: "temporarily_unavailable", error_description: "Trop de requêtes. Réessayez plus tard." });
      else errorPage(res, "Trop de tentatives. Réessayez dans quelques minutes.", 429);
      return true;
    }
    throw err;
  }
}

/** Paramètres du corps (x-www-form-urlencoded ou JSON) sous forme de chaînes. */
function formParams(req: Request): Record<string, string | undefined> {
  let body: unknown = req.body;
  if ((typeof body !== "object" || body === null) && req.rawBody?.length) {
    body = Object.fromEntries(new URLSearchParams(req.rawBody.toString("utf8")));
  }
  const out: Record<string, string | undefined> = {};
  if (body && typeof body === "object") {
    for (const [k, v] of Object.entries(body as Record<string, unknown>)) if (typeof v === "string") out[k] = v;
  }
  return out;
}

/** client_id d'un client public : corps, ou identifiant d'un en-tête Basic (secret vide ignoré). */
function clientIdFrom(req: Request, params: Record<string, string | undefined>) {
  if (params.client_id) return params.client_id;
  const m = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(req.get("authorization") ?? "");
  if (!m) return undefined;
  const [user] = Buffer.from(m[1]!, "base64").toString("utf8").split(":");
  return user ? decodeURIComponent(user) : undefined;
}

/* ───────────────────────────── Endpoints OAuth ───────────────────────────── */

const registrationSchema = z.looseObject({
  redirect_uris: z.array(z.string().max(512)).min(1).max(5),
  client_name: z.string().max(200).optional(),
  token_endpoint_auth_method: z.string().max(64).optional(),
  grant_types: z.array(z.string().max(64)).max(5).optional(),
  response_types: z.array(z.string().max(64)).max(5).optional(),
  scope: z.string().max(500).optional(),
});

async function handleRegister(req: Request, res: Response) {
  if (await limited(res, `mcp-register-ip-${ipKey(req)}`, 10, 3600)) return;
  if (await limited(res, "mcp-register-global", 100, 24 * 3600)) return;

  const parsed = registrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_client_metadata", error_description: "Métadonnées client invalides (redirect_uris requis)." });
    return;
  }
  const meta = parsed.data;
  const badGrant = (meta.grant_types ?? []).find((g) => g !== "authorization_code" && g !== "refresh_token");
  const badResponse = (meta.response_types ?? []).find((r) => r !== "code");
  if (badGrant || badResponse) {
    res.status(400).json({ error: "invalid_client_metadata", error_description: `Non pris en charge : ${badGrant ?? badResponse}.` });
    return;
  }
  const hosts = allowedHosts();
  for (const uri of meta.redirect_uris) {
    const check = checkRedirectUri(uri, hosts);
    if (!check.ok) {
      res.status(400).json({ error: "invalid_redirect_uri", error_description: check.reason });
      return;
    }
  }
  const clientName = cleanDisplayName(meta.client_name);
  const redirectUris = [...new Set(meta.redirect_uris)];
  const { clientId, issuedAt } = await registerClient({ clientName, redirectUris, ipHash: ipKey(req) });
  logger.info("[mcp] client enregistré", { clientId, clientName, hosts: redirectUris.map((u) => new URL(u).host) });
  res.status(201).json({
    client_id: clientId,
    client_id_issued_at: issuedAt,
    client_name: clientName,
    redirect_uris: redirectUris,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    scope: MCP_SCOPE,
  });
}

async function handleAuthorize(req: Request, res: Response) {
  if (await limited(res, `mcp-authorize-${ipKey(req)}`, 30, 600, false)) return;
  const q = Object.fromEntries(Object.entries(req.query).map(([k, v]) => [k, typeof v === "string" ? v : undefined]));

  // 1. Client et redirect_uri : en cas d'échec, on NE redirige PAS (page d'erreur locale).
  const client = await getClient(q.client_id);
  if (!client) return errorPage(res, "Client inconnu ou expiré. Supprimez puis ré-ajoutez le connecteur dans Claude.");
  const redirectUri = matchRegisteredRedirect(client, q.redirect_uri);
  if (!redirectUri) return errorPage(res, "L'adresse de retour (redirect_uri) ne correspond pas à celle enregistrée pour ce client.");
  const check = checkRedirectUri(redirectUri, allowedHosts());
  if (!check.ok) return errorPage(res, `Adresse de retour refusée : ${check.reason}.`);

  // 2. Autres erreurs : renvoyées au client via redirect_uri (RFC 6749 §4.1.2.1).
  const fail = (error: string, description: string) =>
    res.redirect(302, buildRedirect(redirectUri, { error, error_description: description, ...(q.state ? { state: q.state } : {}), iss: siteUrl() }));
  if (q.response_type !== "code") return fail("unsupported_response_type", "Seul response_type=code est accepté.");
  if (q.code_challenge_method !== "S256" || !isValidCodeChallenge(q.code_challenge)) {
    return fail("invalid_request", "PKCE obligatoire : code_challenge (S256) manquant ou invalide.");
  }
  if (!q.state || q.state.length > 1024) return fail("invalid_request", "Paramètre state manquant ou trop long.");
  if (!resourceMatches(q.resource, resourceUrl())) return fail("invalid_target", "Ressource inconnue : utilisez l'URL du serveur MCP de ce site.");

  const requestId = await createAuthRequest({
    clientId: client.id,
    redirectUri,
    codeChallenge: q.code_challenge!,
    state: q.state,
    scopes: normalizeScopes(q.scope),
    resource: q.resource ?? null,
  });
  res.redirect(302, `${siteUrl()}${MCP_ROUTES.consentPage}?req=${encodeURIComponent(requestId)}`);
}

async function handleToken(req: Request, res: Response) {
  const p = formParams(req);
  const clientId = clientIdFrom(req, p);
  if (!clientId || !/^mcpc_[A-Za-z0-9_-]{24}$/.test(clientId)) {
    return oauthError(res, new OAuthError("invalid_client", "client_id manquant ou invalide.", 401));
  }
  if (await limited(res, `mcp-token-${clientId}`, 30, 600)) return;
  if (await limited(res, `mcp-token-ip-${ipKey(req)}`, 120, 600)) return;

  try {
    let outcome;
    if (p.grant_type === "authorization_code") {
      if (!resourceMatches(p.resource, resourceUrl())) throw new OAuthError("invalid_target", "Ressource inconnue.");
      outcome = await exchangeCode({ code: p.code, clientId, redirectUri: p.redirect_uri, verifier: p.code_verifier });
    } else if (p.grant_type === "refresh_token") {
      outcome = await refreshTokens({ refreshToken: p.refresh_token, clientId });
    } else {
      throw new OAuthError("unsupported_grant_type", "grant_type non pris en charge (authorization_code, refresh_token).");
    }

    if (!outcome.ok) {
      if (outcome.event) {
        logger.warn("[mcp] réutilisation détectée, connexion révoquée", { grantId: outcome.event.grantId, reason: outcome.event.reason });
        await audit(outcome.event.uid, "mcp.grant.revoke.reuse", mcpPaths.grant(outcome.event.grantId), { reason: outcome.event.reason, clientId });
      }
      return oauthError(res, outcome.error);
    }
    if (p.grant_type === "authorization_code") {
      await audit(outcome.value.uid, "mcp.connect", mcpPaths.grant(outcome.value.grantId), { clientId });
    }
    res.status(200).json(outcome.value.body);
  } catch (err) {
    if (err instanceof OAuthError) return oauthError(res, err);
    throw err;
  }
}

async function handleRevoke(req: Request, res: Response) {
  if (await limited(res, `mcp-revoke-${ipKey(req)}`, 30, 600)) return;
  const p = formParams(req);
  const revoked = await revokeByToken(p.token, clientIdFrom(req, p));
  if (revoked) await audit(revoked.uid, "mcp.grant.revoke.client", mcpPaths.grant(revoked.grantId), {});
  res.status(200).json({}); // RFC 7009 §2.2 : 200 même pour un jeton inconnu
}

/* ───────────────────────────── Endpoint MCP ───────────────────────────── */

function unauthorized(res: Response, invalid: boolean) {
  const parts = [`resource_metadata="${prmUrl()}"`, `scope="${MCP_SCOPE}"`];
  if (invalid) parts.unshift(`error="invalid_token"`, `error_description="Jeton invalide, expiré ou révoqué"`);
  res.set("WWW-Authenticate", `Bearer ${parts.join(", ")}`);
  res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message: "Authentification requise." }, id: null });
}

async function handleMcp(req: Request, res: Response) {
  const token = bearerFrom(req.get("authorization"));
  if (!token) return unauthorized(res, false);
  const verified = await verifyAccessToken(token);
  if (!verified.ok) return unauthorized(res, true);

  if (req.method !== "POST") {
    res.set("Allow", "POST, OPTIONS");
    res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Serveur sans état : utilisez POST." }, id: null });
    return;
  }
  const { handleMcpPost } = await import("./lib/mcp/server");
  await handleMcpPost(req, res, verified.ctx, { siteUrl: siteUrl(), resourceUrl: resourceUrl() });
}

/* ───────────────────────────── Routage ───────────────────────────── */

/** Chemin public, y compris quand la fonction est appelée directement (/{projet}/{région}/mcp/…). */
const routePath = (req: Request) => req.path.replace(new RegExp(`^/[^/]+/${FUNCTIONS_REGION}/mcp(?=/|$)`), "") || "/";

export const mcp = onRequest(
  { region: FUNCTIONS_REGION, memory: "512MiB", timeoutSeconds: 120, concurrency: 40, maxInstances: 5, cors: false },
  async (req, res) => {
    baseHeaders(res);
    const path = routePath(req);
    try {
      // Métadonnées de découverte (RFC 9728 / RFC 8414) : publiques, CORS ouvert.
      if (path === MCP_ROUTES.protectedResource || path.startsWith(`${MCP_ROUTES.protectedResource}/`)) {
        cors(res, "GET, OPTIONS");
        if (req.method === "OPTIONS") return void res.status(204).end();
        res.set("Cache-Control", "public, max-age=300");
        return void res.json(protectedResourceMetadata());
      }
      if (path === MCP_ROUTES.authorizationServer || path.startsWith(`${MCP_ROUTES.authorizationServer}/`)) {
        cors(res, "GET, OPTIONS");
        if (req.method === "OPTIONS") return void res.status(204).end();
        res.set("Cache-Control", "public, max-age=300");
        return void res.json(authorizationServerMetadata());
      }
      if (path === MCP_ROUTES.authorize) {
        if (req.method !== "GET") return void res.set("Allow", "GET").status(405).end();
        return void (await handleAuthorize(req, res));
      }

      const post: Record<string, (req: Request, res: Response) => Promise<unknown>> = {
        [MCP_ROUTES.register]: handleRegister,
        [MCP_ROUTES.token]: handleToken,
        [MCP_ROUTES.revoke]: handleRevoke,
      };
      if (post[path]) {
        cors(res, "POST, OPTIONS");
        if (req.method === "OPTIONS") return void res.status(204).end();
        if (req.method !== "POST") return void res.set("Allow", "POST, OPTIONS").status(405).end();
        return void (await post[path]!(req, res));
      }
      if (path === MCP_ROUTES.endpoint) {
        cors(res, "GET, POST, DELETE, OPTIONS");
        if (req.method === "OPTIONS") return void res.status(204).end();
        return void (await handleMcp(req, res));
      }
      res.status(404).json({ error: "not_found" });
    } catch (err) {
      logger.error("[mcp] erreur inattendue", { path, err: err instanceof Error ? err.message : String(err) });
      if (!res.headersSent) res.status(500).json({ error: "server_error", error_description: "Erreur interne." });
    }
  },
);

/* ───────────────────────────── Callables admin ───────────────────────────── */

const requestErrors = {
  not_found: () => new HttpsError("not-found", "Demande d'autorisation introuvable. Relancez la connexion depuis Claude."),
  expired: () => new HttpsError("deadline-exceeded", "Demande expirée (10 minutes). Relancez la connexion depuis Claude."),
  already_used: () => new HttpsError("failed-precondition", "Cette demande a déjà été traitée."),
};

export const mcpGetAuthorizationRequest = callable("mcpGetAuthorizationRequest", { role: "admin" }, async ({ requestId }) => {
  const r = await getAuthRequest(requestId);
  if (!r) throw requestErrors.not_found();
  const client = (await db.doc(mcpPaths.client(r.clientId)).get()).data() as ClientDoc | undefined;
  if (!client) throw requestErrors.not_found();
  return {
    clientId: r.clientId,
    clientName: client.clientName,
    redirectUri: r.redirectUri,
    redirectHost: new URL(r.redirectUri).host,
    scopes: r.scopes,
    status: r.status,
    expiresAt: r.expiresAt.toMillis(),
    firstConnection: !client.approvedOnce,
  };
});

export const mcpApproveAuthorization = callable("mcpApproveAuthorization", { role: "admin" }, async ({ requestId }, ctx) => {
  await rateLimit(`mcp-approve-${ctx.uid}`, { max: 20, windowSec: 600 });
  const out = await approveAuthRequest(requestId, ctx.uid, siteUrl());
  if (!out.ok) throw requestErrors[out.reason]();
  await audit(ctx.uid, "mcp.authorize", mcpPaths.authRequest(requestId), {
    clientId: out.clientId,
    redirectHost: new URL(out.redirectUrl).host,
  });
  return { redirectUrl: out.redirectUrl };
});

export const mcpDenyAuthorization = callable("mcpDenyAuthorization", { role: "admin" }, async ({ requestId }, ctx) => {
  const out = await denyAuthRequest(requestId, ctx.uid, siteUrl());
  if (!out.ok) throw requestErrors[out.reason]();
  await audit(ctx.uid, "mcp.deny", mcpPaths.authRequest(requestId), { clientId: out.clientId });
  return { redirectUrl: out.redirectUrl };
});

const ms = (t: { toMillis(): number } | null | undefined) => (t ? t.toMillis() : null);

export const mcpListConnections = callable("mcpListConnections", { role: "admin" }, async () => {
  const [clientsSnap, grantsSnap] = await Promise.all([
    db.collection(mcpPaths.clients()).orderBy("createdAt", "desc").limit(100).get(),
    db.collection(mcpPaths.grants()).orderBy("createdAt", "desc").limit(100).get(),
  ]);
  const now = Date.now();
  const grantDocs = grantsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as GrantDoc) }));
  const uids = [...new Set(grantDocs.map((g) => g.uid))];
  const users = uids.length ? await adminAuth.getUsers(uids.map((uid) => ({ uid }))) : { users: [] };
  const emails = new Map(users.users.map((u) => [u.uid, u.email ?? null]));

  const clients: McpClientView[] = clientsSnap.docs.map((d) => {
    const c = d.data() as ClientDoc;
    return {
      clientId: d.id,
      clientName: c.clientName,
      redirectHosts: [...new Set(c.redirectUris.map((u) => new URL(u).host))],
      createdAt: ms(c.createdAt),
      lastUsedAt: ms(c.lastUsedAt),
    };
  });
  const grants: McpGrantView[] = grantDocs.map((g) => ({
    grantId: g.id,
    clientId: g.clientId,
    clientName: g.clientName,
    redirectHost: g.redirectHost,
    uid: g.uid,
    email: emails.get(g.uid) ?? null,
    scopes: g.scopes,
    createdAt: ms(g.createdAt),
    lastUsedAt: ms(g.lastUsedAt),
    expiresAt: ms(g.expiresAt),
    active: !g.revokedAt && (g.expiresAt?.toMillis() ?? 0) > now,
    revokedAt: ms(g.revokedAt),
    revokedReason: g.revokedReason ?? null,
  }));
  return { clients, grants, endpointUrl: resourceUrl() };
});

export const mcpRevokeConnection = callable("mcpRevokeConnection", { role: "admin" }, async ({ grantId }, ctx) => {
  const snap = await db.doc(mcpPaths.grant(grantId)).get();
  if (!snap.exists) throw new HttpsError("not-found", "Connexion introuvable.");
  await revokeGrant(grantId, "admin");
  const g = snap.data() as GrantDoc;
  await audit(ctx.uid, "mcp.grant.revoke", mcpPaths.grant(grantId), { clientId: g.clientId, clientName: g.clientName });
  return { ok: true };
});

export const mcpRevokeClient = callable("mcpRevokeClient", { role: "admin" }, async ({ clientId }, ctx) => {
  const ref = db.doc(mcpPaths.client(clientId));
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Client introuvable.");
  const grants = await db.collection(mcpPaths.grants()).where("clientId", "==", clientId).get();
  const active = grants.docs.filter((d) => !(d.data() as GrantDoc).revokedAt);
  for (const g of active) await revokeGrant(g.id, "admin_client");
  await ref.delete();
  await audit(ctx.uid, "mcp.client.revoke", mcpPaths.client(clientId), {
    clientName: (snap.data() as ClientDoc).clientName,
    revokedGrants: active.length,
  });
  return { ok: true, revokedGrants: active.length };
});
