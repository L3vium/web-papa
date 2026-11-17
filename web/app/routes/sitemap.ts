/**
 * sitemap.xml — rendu serveur : formations publiées (Firestore, repli catalogue) avec lastmod réel quand il est connu,
 * pages piliers, ressources et pages institutionnelles. Les formations masquées ou archivées sont exclues.
 */
import { DOMAINS } from "@shared/catalog";
import { ARTICLES } from "~/content/articles";
import { loadShell } from "~/lib/marketing.server";
import { absoluteUrl } from "~/lib/seo";

/** Date de dernière révision éditoriale des pages statiques (à mettre à jour lors des refontes de contenu). */
const CONTENT_REVISED = "2026-11-17";

const STATIC: { path: string; priority: string; changefreq: string }[] = [
  { path: "/", priority: "1.0", changefreq: "weekly" },
  { path: "/formations", priority: "0.9", changefreq: "weekly" },
  ...DOMAINS.map((d) => ({ path: d.path, priority: "0.9", changefreq: "monthly" })),
  { path: "/ressources", priority: "0.7", changefreq: "weekly" },
  { path: "/ressources/glossaire", priority: "0.6", changefreq: "monthly" },
  { path: "/tarifs", priority: "0.7", changefreq: "monthly" },
  { path: "/faq", priority: "0.5", changefreq: "monthly" },
  { path: "/a-propos", priority: "0.4", changefreq: "yearly" },
  { path: "/mentions-legales", priority: "0.1", changefreq: "yearly" },
  { path: "/cgv", priority: "0.1", changefreq: "yearly" },
  { path: "/confidentialite", priority: "0.1", changefreq: "yearly" },
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const day = (iso: string) => iso.slice(0, 10);

export async function loader() {
  const { courses } = await loadShell();
  const latestCourse = courses.reduce((max, c) => (c.updatedAt && c.updatedAt > max ? c.updatedAt : max), "");
  const siteLastmod = day([CONTENT_REVISED, latestCourse].sort().at(-1)!);

  const entries = [
    ...STATIC.map((s) => ({ ...s, lastmod: s.path === "/" || s.path === "/formations" ? siteLastmod : CONTENT_REVISED })),
    ...courses.map((c) => ({ path: `/formations/${c.slug}`, priority: "0.8", changefreq: "monthly", lastmod: day(c.updatedAt ?? CONTENT_REVISED) })),
    ...ARTICLES.map((a) => ({ path: `/ressources/${a.slug}`, priority: "0.6", changefreq: "monthly", lastmod: day(a.dateModified) })),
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
