/**
 * Phase 8 — SEO : adaptateur Node (http.IncomingMessage / ServerResponse, ou req/res Express des Cloud Functions)
 * → gestionnaire de requêtes React Router (API Fetch). Utilisé par la fonction `ssr` et par scripts/serve-ssr.mjs.
 */
import { Readable } from "node:stream";
import { createRequestHandler } from "react-router";

const first = (v) => String(Array.isArray(v) ? v[0] : (v ?? "")).split(",")[0].trim();

/**
 * @param {import("react-router").ServerBuild} build
 * @param {"production" | "development"} [mode]
 */
export function createNodeHandler(build, mode = "production") {
  const handle = createRequestHandler(build, mode);

  return async function handler(req, res) {
    try {
      const proto = first(req.headers["x-forwarded-proto"]) || "https";
      const host = first(req.headers["x-forwarded-host"]) || first(req.headers.host) || "localhost";
      const url = new URL(req.originalUrl ?? req.url ?? "/", `${proto}://${host}`);

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) for (const v of value) headers.append(key, v);
        else headers.set(key, String(value));
      }

      const method = (req.method ?? "GET").toUpperCase();
      const controller = new AbortController();
      res.on("close", () => controller.abort());

      /** @type {RequestInit & { duplex?: "half" }} */
      const init = { method, headers, signal: controller.signal };
      if (method !== "GET" && method !== "HEAD") {
        // Cloud Functions a déjà lu le corps (req.rawBody) ; en Node brut, on le transmet en flux.
        if (req.rawBody) init.body = req.rawBody;
        else {
          init.body = Readable.toWeb(req);
          init.duplex = "half";
        }
      }

      const response = await handle(new Request(url, init));

      res.statusCode = response.status;
      for (const [key, value] of response.headers) {
        if (key.toLowerCase() !== "set-cookie") res.setHeader(key, value);
      }
      const cookies = response.headers.getSetCookie?.() ?? [];
      if (cookies.length) res.setHeader("Set-Cookie", cookies);

      if (!response.body || method === "HEAD") {
        res.end();
        return;
      }
      Readable.fromWeb(response.body).pipe(res);
    } catch (err) {
      console.error("[ssr] erreur non gérée", err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end("Erreur interne du serveur.");
      } else {
        res.end();
      }
    }
  };
}
