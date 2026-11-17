/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Routage HTTP de la fonction `mcp` : découverte OAuth (RFC 9728 / 8414), 401 + WWW-Authenticate,
 * CORS, DCR (liste blanche des redirect_uri), erreurs /oauth/authorize et /oauth/token sans Firestore réel.
 */
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

process.env.PUBLIC_SITE_URL = "https://site.example";
process.env.MCP_ALLOWED_REDIRECT_HOSTS = "claude.ai,claude.com,localhost,127.0.0.1";

const created = new Map<string, Record<string, unknown>>();
vi.mock("../src/lib/admin", () => ({
  db: {
    doc: (path: string) => ({
      path,
      create: async (data: Record<string, unknown>) => void created.set(path, data),
      get: async () => ({ exists: false, data: () => undefined }),
    }),
  },
  bucket: () => ({}),
  adminAuth: {},
  FieldValue: {},
  Timestamp: { fromMillis: (ms: number) => ({ toMillis: () => ms }) },
  IS_EMULATOR: true,
}));
vi.mock("../src/lib/audit", () => ({ audit: async () => undefined }));
vi.mock("../src/lib/rateLimit", () => ({ rateLimit: async () => undefined }));

const { mcp } = await import("../src/mcp");

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use((req, res) => void (mcp as unknown as (q: unknown, s: unknown) => Promise<void>)(req, res));
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe("découverte OAuth", () => {
  it("métadonnées de la ressource protégée (RFC 9728), forme suffixée et racine", async () => {
    for (const path of ["/.well-known/oauth-protected-resource/api/mcp", "/.well-known/oauth-protected-resource"]) {
      const res = await fetch(base + path);
      expect(res.status).toBe(200);
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
      expect(await res.json() as any).toMatchObject({
        resource: "https://site.example/api/mcp",
        authorization_servers: ["https://site.example"],
        bearer_methods_supported: ["header"],
      });
    }
  });

  it("métadonnées du serveur d'autorisation (RFC 8414)", async () => {
    const meta = (await (await fetch(`${base}/.well-known/oauth-authorization-server`)).json()) as any;
    expect(meta).toMatchObject({
      issuer: "https://site.example",
      authorization_endpoint: "https://site.example/oauth/authorize",
      token_endpoint: "https://site.example/oauth/token",
      registration_endpoint: "https://site.example/oauth/register",
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      grant_types_supported: ["authorization_code", "refresh_token"],
    });
    expect(meta.client_id_metadata_document_supported).toBeUndefined();
  });
});

describe("/api/mcp", () => {
  it("401 + WWW-Authenticate pointant vers les métadonnées sans jeton", async () => {
    const res = await fetch(`${base}/api/mcp`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(res.status).toBe(401);
    const www = res.headers.get("www-authenticate") ?? "";
    expect(www).toContain('resource_metadata="https://site.example/.well-known/oauth-protected-resource/api/mcp"');
    expect(www).toContain('scope="formations:brouillons"');
    expect(res.headers.get("access-control-expose-headers")).toContain("WWW-Authenticate");
  });

  it("401 invalid_token pour un jeton mal formé (sans lecture Firestore)", async () => {
    const res = await fetch(`${base}/api/mcp`, { method: "POST", headers: { authorization: "Bearer n-importe-quoi" } });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain('error="invalid_token"');
  });

  it("refuse un jeton passé en query string", async () => {
    const res = await fetch(`${base}/api/mcp?access_token=mcpat_${"a".repeat(43)}`, { method: "POST" });
    expect(res.status).toBe(401);
  });

  it("répond au preflight CORS", async () => {
    const res = await fetch(`${base}/api/mcp`, { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-headers")).toContain("Authorization");
  });
});

describe("enregistrement dynamique (RFC 7591)", () => {
  const register = (body: unknown) =>
    fetch(`${base}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  it("enregistre un client public claude.ai", async () => {
    const res = await register({ client_name: "Claude", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"], token_endpoint_auth_method: "none" });
    expect(res.status).toBe(201);
    const body = (await res.json()) as any;
    expect(body.client_id).toMatch(/^mcpc_[A-Za-z0-9_-]{24}$/);
    expect(body.token_endpoint_auth_method).toBe("none");
    expect(body.client_secret).toBeUndefined();
    expect(created.get(`mcpClients/${body.client_id}`)).toMatchObject({ clientName: "Claude", redirectUris: ["https://claude.ai/api/mcp/auth_callback"] });
  });

  it("refuse une redirect_uri hors liste blanche", async () => {
    const res = await register({ client_name: "Pirate", redirect_uris: ["https://evil.example/cb"] });
    expect(res.status).toBe(400);
    expect((await res.json() as any).error).toBe("invalid_redirect_uri");
  });

  it("refuse les grant types non pris en charge", async () => {
    const res = await register({ redirect_uris: ["https://claude.ai/api/mcp/auth_callback"], grant_types: ["client_credentials"] });
    expect(res.status).toBe(400);
    expect((await res.json() as any).error).toBe("invalid_client_metadata");
  });
});

describe("/oauth/authorize et /oauth/token", () => {
  it("client inconnu : page d'erreur, PAS de redirection", async () => {
    const res = await fetch(`${base}/oauth/authorize?client_id=inconnu&redirect_uri=https://evil.example/cb&response_type=code`, { redirect: "manual" });
    expect(res.status).toBe(400);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(await res.text()).toContain("Client inconnu");
  });

  it("token : client_id obligatoire", async () => {
    const res = await fetch(`${base}/oauth/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "grant_type=authorization_code&code=x",
    });
    expect(res.status).toBe(401);
    expect(await res.json() as any).toMatchObject({ error: "invalid_client" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("token : grant_type inconnu", async () => {
    const res = await fetch(`${base}/oauth/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `grant_type=password&client_id=mcpc_${"a".repeat(24)}`,
    });
    expect(res.status).toBe(400);
    expect((await res.json() as any).error).toBe("unsupported_grant_type");
  });

  it("token : code mal formé refusé avant toute lecture", async () => {
    const res = await fetch(`${base}/oauth/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `grant_type=authorization_code&client_id=mcpc_${"a".repeat(24)}&code=abc&code_verifier=x&redirect_uri=https://claude.ai/api/mcp/auth_callback`,
    });
    expect(res.status).toBe(400);
    expect((await res.json() as any).error).toBe("invalid_grant");
  });

  it("révocation : toujours 200 (RFC 7009)", async () => {
    const res = await fetch(`${base}/oauth/revoke`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "token=inconnu" });
    expect(res.status).toBe(200);
  });

  it("route inconnue : 404", async () => {
    expect((await fetch(`${base}/oauth/nope`)).status).toBe(404);
  });
});
