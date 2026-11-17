import type { Config } from "@react-router/dev/config";

/**
 * Phase 8 — SEO : rendu serveur (SSR).
 *  - Les pages marketing sont rendues à la demande par la fonction `ssr` (codebase Cloud Functions « ssr »),
 *    avec des données fraîches (Firestore via firebase-admin) et mises en cache 5 minutes par le CDN Hosting.
 *  - /app, /admin, /forum et les pages d'authentification restent rendues côté client
 *    (gabarit routes/client-only.tsx : clientLoader.hydrate + HydrateFallback).
 * Aucun pré-rendu : Hosting ne doit servir que les ressources statiques (build/client/assets…),
 * toutes les URL de pages sont réécrites vers la fonction.
 */
export default {
  ssr: true,
} satisfies Config;
