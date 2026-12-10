/**
 * sitemap.xml : accueil, catalogue, formations du catalogue éditorial et pages légales (site épuré).
 */
import { CATALOG_SUMMARIES } from "~/lib/courses";
import { absoluteUrl } from "~/lib/seo";

/** Date de dernière révision éditoriale des pages statiques (à mettre à jour lors des refontes de contenu). */
const CONTENT_REVISED = "2026-11-17";

const STATIC: { path: string; priority: string; changefreq: string }[] = [
  { path: "/", priority: "1.0", changefreq: "weekly" },
  { path: "/formations", priority: "0.9", changefreq: "weekly" },
  { path: "/mentions-legales", priority: "0.1", changefreq: "yearly" },
  { path: "/cgv", priority: "0.1", changefreq: "yearly" },
  { path: "/confidentialite", priority: "0.1", changefreq: "yearly" },
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const day = (iso: string) => iso.slice(0, 10);

export function loader() {
  const entries = [
    ...STATIC.map((s) => ({ ...s, lastmod: CONTENT_REVISED })),
    ...CATALOG_SUMMARIES.map((c) => ({ path: `/formations/${c.slug}`, priority: "0.8", changefreq: "monthly", lastmod: CONTENT_REVISED })),
  ];

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    entries
      .map(
        (e) =>
          `  <url><loc>${esc(absoluteUrl(e.path))}</loc><lastmod>${e.lastmod}</lastmod><changefreq>${e.changefreq}</changefreq><priority>${e.priority}</priority></url>`,
      )
      .join("\n") +
    `\n</urlset>\n`;
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=86400",
    },
  });
}
