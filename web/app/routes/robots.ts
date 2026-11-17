import { absoluteUrl } from "~/lib/seo";

/** Zones privées : jamais explorées (elles renvoient aussi X-Robots-Tag: noindex, voir entry.server.tsx). */
export const PRIVATE_DISALLOW = [
  "/app/",
  "/admin/",
  "/api/",
  "/forum/nouveau",
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/verifier-email",
  "/compte-suspendu",
];

export function loader() {
  const body = [
    "User-agent: *",
    "Allow: /",
    ...PRIVATE_DISALLOW.map((p) => `Disallow: ${p}`),
    "",
    `Sitemap: ${absoluteUrl("/sitemap.xml")}`,
    "",
  ].join("\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=86400",
    },
  });
}
