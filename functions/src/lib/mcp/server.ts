/**
 * Serveur MCP en HTTP « streamable », mode SANS ÉTAT : un McpServer + un transport par requête POST,
 * construits pour le contexte d'authentification déjà vérifié (verifyAccessToken).
 * Le SDK est chargé à la demande pour ne pas alourdir le démarrage à froid des autres fonctions
 * (toutes partagent le même bundle).
 */
import type { Request } from "firebase-functions/v2/https";
import type { Response } from "express";
import { BRAND } from "@shared/brand";
import { SERVER_INSTRUCTIONS } from "./content";
import { registerPrompts, registerTools } from "./tools";
import type { McpAuthContext } from "./store";

export async function handleMcpPost(req: Request, res: Response, ctx: McpAuthContext, opts: { siteUrl: string; resourceUrl: string }) {
  const [{ McpServer }, { StreamableHTTPServerTransport }] = await Promise.all([
    import("@modelcontextprotocol/sdk/server/mcp.js"),
    import("@modelcontextprotocol/sdk/server/streamableHttp.js"),
  ]);

  const server = new McpServer(
    { name: "formations-brouillons", title: `${BRAND.name} — formations (brouillons)`, version: "1.0.0" },
    { instructions: SERVER_INSTRUCTIONS },
  );
  registerTools(server, ctx, { siteUrl: opts.siteUrl });
  registerPrompts(server);

  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);

  const authed = Object.assign(req, {
    auth: {
      token: ctx.token,
      clientId: ctx.clientId,
      scopes: ctx.scopes,
      expiresAt: Math.floor(ctx.expiresAtMs / 1000),
      resource: new URL(opts.resourceUrl),
      extra: { uid: ctx.uid, grantId: ctx.grantId },
    },
  });
  await transport.handleRequest(authed, res, req.body);
}
