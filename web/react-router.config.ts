import type { Config } from "@react-router/dev/config";
import { COURSES, METIERS } from "../shared/src/catalog";

/**
 * SPA + pré-rendu : les pages marketing sont générées en HTML statique au build (SEO),
 * l'espace membre (/app, /forum, /admin) est servi par __spa-fallback.html.
 */
export default {
  ssr: false,
  async prerender() {
    return [
      "/",
      "/sitemap.xml",
      "/robots.txt",
      "/formations",
      ...COURSES.map((c) => `/formations/${c.slug}`),
      "/metiers",
      ...METIERS.map((m) => `/metiers/${m.slug}`),
      "/tarifs",
      "/faq",
      "/a-propos",
      "/mentions-legales",
      "/cgv",
      "/confidentialite",
      "/cookies",
      "/connexion",
      "/inscription",
    ];
  },
} satisfies Config;
