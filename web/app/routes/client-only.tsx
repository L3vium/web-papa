/**
 * Phase 8 — SEO : gabarit transparent des zones rendues UNIQUEMENT côté client
 * (authentification, forum, espace membre, administration).
 *
 * `clientLoader.hydrate = true` + `HydrateFallback` : le serveur ne rend que l'indicateur de chargement,
 * les routes enfants (qui dépendent de Firebase Auth / Firestore côté navigateur) ne sont jamais exécutées
 * pendant le rendu serveur. Les en-têtes no-store + X-Robots-Tag noindex sont posés dans entry.server.tsx.
 */
import { Outlet } from "react-router";
import { FullPageSpinner } from "~/lib/auth";

export async function clientLoader() {
  return null;
}
clientLoader.hydrate = true as const;

export function HydrateFallback() {
  return <FullPageSpinner />;
}

export default function ClientOnly() {
  return <Outlet />;
}
