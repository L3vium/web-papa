import { COURSES, METIERS } from "@shared/catalog";
import { absoluteUrl } from "~/lib/seo";

const STATIC = ["/", "/formations", "/metiers", "/tarifs", "/faq", "/a-propos", "/mentions-legales", "/cgv", "/confidentialite"];

export function loader() {
  const urls = [...STATIC, ...COURSES.map((c) => `/formations/${c.slug}`), ...METIERS.map((m) => `/metiers/${m.slug}`)];
  const lastmod = new Date().toISOString().slice(0, 10);
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map((u) => `  <url><loc>${absoluteUrl(u)}</loc><lastmod>${lastmod}</lastmod></url>`).join("\n") +
    `\n</urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
