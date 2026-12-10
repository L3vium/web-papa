import type { Config } from "@react-router/dev/config";
import { COURSES } from "../shared/src/catalog";
import { ARTICLES } from "./app/content/articles";

/**
 * Deux modes de build :
 *
 * 1. SSR (par défaut, forfait Blaze) — Phase 8 SEO : les pages marketing sont rendues à la demande par la
 *    fonction `ssr` (Firestore via firebase-admin, cache CDN 5 minutes). /app, /admin, /forum et
 *    l'authentification restent rendus côté client (gabarit routes/client-only.tsx).
 *
 * 2. STATIQUE (`STATIC_SITE=1`, forfait gratuit Spark, aucune Cloud Function) : toutes les pages connues sont
 *    pré-rendues en HTML au moment du build (données lues dans Firestore si des identifiants Google sont
 *    présents, sinon catalogue éditorial). Les URL dynamiques restantes (forum, leçons…) passent par
 *    `__spa-fallback.html`. Lancé par `npm run build:static` (scripts/build-static.mjs).
 */
const STATIC_SITE = process.env.STATIC_SITE === "1";

export default {
  ssr: !STATIC_SITE,
  ...(STATIC_SITE && {
    async prerender({ getStaticPaths }) {
      return [
        ...getStaticPaths(),
        ...COURSES.map((c) => `/formations/${c.slug}`),
        ...ARTICLES.map((a) => `/ressources/${a.slug}`),
      ];
    },
  }),
} satisfies Config;
