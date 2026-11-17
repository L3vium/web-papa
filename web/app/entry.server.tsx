/**
 * Phase 8 — SEO : point d'entrée du rendu serveur (React Router, Node).
 *
 * - Rendu complet avant envoi (onAllReady) : HTML intégral pour les robots et pour le cache CDN.
 * - En-têtes de cache :
 *     pages marketing  → Cache-Control: public, s-maxage=300, stale-while-revalidate=86400 (CDN Firebase Hosting)
 *     zones privées    → Cache-Control: no-store + X-Robots-Tag: noindex, nofollow
 *   Les en-têtes de sécurité (CSP, HSTS…) restent définis dans firebase.json (appliqués par Hosting).
 */
import { PassThrough } from "node:stream";
import type { AppLoadContext, EntryContext, HandleDataRequestFunction } from "react-router";
import { createReadableStreamFromReadable } from "@react-router/node";
import { ServerRouter } from "react-router";
import { renderToPipeableStream } from "react-dom/server";

export const streamTimeout = 5_000;

/** Préfixes rendus côté client uniquement (voir routes/client-only.tsx). */
const PRIVATE_PREFIXES = ["/app", "/admin", "/forum", "/connexion", "/inscription", "/mot-de-passe-oublie", "/verifier-email", "/compte-suspendu"];

const MARKETING_CACHE = "public, s-maxage=300, stale-while-revalidate=86400";

export function isPrivatePath(pathname: string): boolean {
  const p = pathname.replace(/\.data$/, "");
  return PRIVATE_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));
}

function applyCacheHeaders(pathname: string, status: number, headers: Headers) {
  if (isPrivatePath(pathname)) {
    headers.set("Cache-Control", "no-store");
    headers.set("X-Robots-Tag", "noindex, nofollow");
    return;
  }
  if (headers.has("Cache-Control")) return; // défini explicitement par une route
  if (status === 200) headers.set("Cache-Control", MARKETING_CACHE);
  else if (status === 404 || status === 410) headers.set("Cache-Control", "public, s-maxage=60");
  else headers.set("Cache-Control", "no-store");
}

export const handleDataRequest: HandleDataRequestFunction = (response, { request }) => {
  applyCacheHeaders(new URL(request.url).pathname, response.status, response.headers);
  return response;
};

export default function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
  _loadContext: AppLoadContext,
) {
  const { pathname } = new URL(request.url);

  if (request.method.toUpperCase() === "HEAD") {
    applyCacheHeaders(pathname, responseStatusCode, responseHeaders);
    return new Response(null, { status: responseStatusCode, headers: responseHeaders });
  }

  return new Promise<Response>((resolve, reject) => {
    let shellRendered = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined = setTimeout(() => abort(), streamTimeout + 1000);

    const { pipe, abort } = renderToPipeableStream(<ServerRouter context={routerContext} url={request.url} />, {
      onAllReady() {
        shellRendered = true;
        const body = new PassThrough({
          final(callback) {
            clearTimeout(timeoutId);
            timeoutId = undefined;
            callback();
          },
        });
        const stream = createReadableStreamFromReadable(body);
        responseHeaders.set("Content-Type", "text/html; charset=utf-8");
        applyCacheHeaders(pathname, responseStatusCode, responseHeaders);
        pipe(body);
        resolve(new Response(stream, { headers: responseHeaders, status: responseStatusCode }));
      },
      onShellError(error: unknown) {
        reject(error);
      },
      onError(error: unknown) {
        responseStatusCode = 500;
        if (shellRendered) console.error(error);
      },
    });
  });
}
