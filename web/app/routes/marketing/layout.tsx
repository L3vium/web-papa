/**
 * Gabarit du site public : en-tête, contenu, pied de page, bandeau cookies.
 * Aucun loader : les pages s'affichent depuis le catalogue intégré puis Firestore en direct (voir ~/lib/courses),
 * ce qui marche aussi bien en pré-rendu statique (forfait gratuit) qu'en rendu serveur.
 * Admin : barre flottante « Mode édition » / « Voir comme visiteur » (sauf sur une formation, qui a la sienne).
 */
import { isRouteErrorResponse, Link, Outlet, useLocation } from "react-router";
import type { Route } from "./+types/layout";
import { CookieBanner } from "~/components/CookieBanner";
import { SiteAdminDock } from "~/components/edit/SiteAdminDock";
import { SiteFooter } from "~/components/SiteFooter";
import { SiteHeader } from "~/components/SiteHeader";

/** Utilisé uniquement quand l'ErrorBoundary du gabarit s'affiche (les pages ont leur propre `meta`). */
export const meta: Route.MetaFunction = ({ error }) =>
  error
    ? [
        { title: isRouteErrorResponse(error) && error.status === 404 ? "Page introuvable" : "Erreur" },
        { name: "robots", content: "noindex, nofollow" },
      ]
    : [];

function Shell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const coursePage = /^\/formations\/[^/]+\/?$/.test(pathname);
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenu"
        className="sr-only z-50 rounded-lg bg-fg px-4 py-2 font-semibold text-canvas focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Aller au contenu
      </a>
      <SiteHeader />
      <div id="contenu" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </div>
      <SiteFooter />
      <CookieBanner />
      {!coursePage && <SiteAdminDock />}
    </div>
  );
}

export default function MarketingLayout() {
  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}

/** Erreurs des pages publiques : rendues dans le gabarit du site. */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <Shell>
      <main className="container-page flex min-h-[60vh] flex-col items-center justify-center gap-4 py-24 text-center">
        <p className="text-6xl font-black tracking-tighter text-accent">{notFound ? "404" : "Erreur"}</p>
        <h1 className="text-3xl font-extrabold tracking-tight">{notFound ? "Page introuvable" : "Une erreur est survenue"}</h1>
        <Link to="/formations" className="mt-2 rounded-lg bg-accent px-5 py-2.5 font-semibold text-canvas hover:bg-accent-strong">
          Voir les formations
        </Link>
      </main>
    </Shell>
  );
}
