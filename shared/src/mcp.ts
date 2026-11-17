/**
 * Connecteur MCP (Phase 7) — constantes et types partagés entre la Cloud Function `mcp`
 * (serveur MCP + serveur d'autorisation OAuth 2.1) et les pages /admin/connecteur-mcp.
 *
 * Toutes les collections `mcp*` sont SERVEUR UNIQUEMENT (refus par défaut dans firestore.rules) :
 * l'admin y accède via les callables mcp*.
 */

/** Chemins publics servis par la fonction `mcp` (rewrites Firebase Hosting). */
export const MCP_ROUTES = {
  endpoint: "/api/mcp",
  protectedResource: "/.well-known/oauth-protected-resource",
  authorizationServer: "/.well-known/oauth-authorization-server",
  register: "/oauth/register",
  authorize: "/oauth/authorize",
  token: "/oauth/token",
  revoke: "/oauth/revoke",
  /** Page de consentement (SPA, layout admin → admin + MFA). */
  consentPage: "/admin/connecteur-mcp/autoriser",
} as const;

/** Unique portée : lecture du catalogue + écriture de BROUILLONS (jamais de publication). */
export const MCP_SCOPE = "formations:brouillons";
export const MCP_SCOPES = [MCP_SCOPE] as const;

export const MCP_TTL = {
  /** Demande d'autorisation en attente de consentement. */
  authRequestSec: 10 * 60,
  /** Code d'autorisation (usage unique). */
  codeSec: 2 * 60,
  accessTokenSec: 60 * 60,
  /** Jeton de rafraîchissement (glissant : chaque rotation repart pour 30 jours). */
  refreshTokenSec: 30 * 24 * 60 * 60,
  /** Client enregistré (DCR) jamais utilisé : supprimé par la TTL Firestore. */
  unusedClientSec: 30 * 24 * 60 * 60,
  /**
   * Fenêtre pendant laquelle la réutilisation d'un refresh token déjà échangé est refusée SANS révoquer
   * la connexion (deux rafraîchissements concurrents du même client). Au-delà : vol présumé → révocation.
   */
  refreshReuseGraceSec: 30,
} as const;

/** Collections Firestore (serveur uniquement). */
export const mcpPaths = {
  clients: () => "mcpClients",
  client: (id: string) => `mcpClients/${id}`,
  authRequests: () => "mcpAuthRequests",
  authRequest: (id: string) => `mcpAuthRequests/${id}`,
  codes: () => "mcpCodes",
  code: (hash: string) => `mcpCodes/${hash}`,
  grants: () => "mcpGrants",
  grant: (id: string) => `mcpGrants/${id}`,
  tokens: () => "mcpTokens",
  token: (hash: string) => `mcpTokens/${hash}`,
} as const;

/** Vue d'une demande d'autorisation pour la page de consentement. */
export interface McpAuthRequestView {
  clientName: string;
  clientId: string;
  redirectUri: string;
  redirectHost: string;
  scopes: string[];
  status: "pending" | "approved" | "denied";
  expiresAt: number; // epoch ms
  /** true si le client n'a encore jamais été autorisé (premier enregistrement). */
  firstConnection: boolean;
}

/** Ligne « client enregistré » de /admin/connecteur-mcp. */
export interface McpClientView {
  clientId: string;
  clientName: string;
  redirectHosts: string[];
  createdAt: number | null;
  lastUsedAt: number | null;
}

/** Ligne « connexion » (= autorisation accordée, famille de jetons) de /admin/connecteur-mcp. */
export interface McpGrantView {
  grantId: string;
  clientId: string;
  clientName: string;
  redirectHost: string;
  uid: string;
  email: string | null;
  scopes: string[];
  createdAt: number | null;
  lastUsedAt: number | null;
  /** Expiration du refresh token courant (epoch ms). */
  expiresAt: number | null;
  active: boolean;
  revokedAt: number | null;
  revokedReason: string | null;
}
