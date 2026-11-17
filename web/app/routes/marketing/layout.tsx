/**
 * Gabarit du site public : pages marketing, authentification (/connexion…) et forum (/forum…).
 * Volontairement générique : lien d'évitement, annonce, en-tête, contenu, pied de page, bandeau cookies.
 * Chaque page rend son propre <main>.
 *
 * Phase 8 — SEO : rendu côté serveur. Le loader fournit à toutes les pages les formations publiées
 * et les prix (Firestore via firebase-admin, repli sur le catalogue) — voir useMarketingShell().
 */
import { isRouteErrorResponse, Link, Outlet, type ShouldRevalidateFunctionArgs } from "react-router";
import type { Route } from "./+types/layout";
import { CookieBanner } from "~/components/CookieBanner";
import { MarketingEditorHost } from "~/components/edit/marketing";
import { AnnouncementBar } from "~/components/marketing/AnnouncementBar";
import { SiteFooter } from "~/components/SiteFooter";
import { SiteHeader } from "~/components/SiteHeader";
import { loadShell } from "~/lib/marketing.server";

export async function loader() {
  return loadShell();
}

/** Utilisé uniquement quand l'ErrorBoundary du gabarit s'affiche (les pages ont leur propre `meta`). */
export const meta: Route.MetaFunction = ({ error }) =>
  error
    ? [
        { title: isRouteErrorResponse(error) && error.status === 404 ? "Page introuvable" : "Erreur" },
        { name: "robots", content: "noindex, nofollow" },
      ]
    : [];

/** Les formations et les prix changent rarement : inutile de les recharger à chaque navigation. */
export function shouldRevalidate({ formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return formMethod && formMethod !== "GET" ? defaultShouldRevalidate : false;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenu"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold text-ink-900 shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Aller au contenu
      </a>
      <AnnouncementBar />
      <SiteHeader />
      <div id="contenu" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </div>
      <SiteFooter />
      <CookieBanner />
      {/* Édition marketing : rien pour un visiteur ; éditeur chargé à la demande pour un admin + MFA. */}
      <MarketingEditorHost />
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

/** Erreurs des pages publiques (404 d'une formation ou d'un article inconnu…) : rendues dans le gabarit du site. */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <Shell>
      <main className="container-page flex min-h-[60vh] flex-col items-center justify-center gap-4 py-24 text-center">
        <p className="font-display text-6xl font-semibold text-brand-600">{notFound ? "404" : "Erreur"}</p>
        <h1 className="font-display text-3xl font-semibold">{notFound ? "Page introuvable" : "Une erreur est survenue"}</h1>
        <p className="max-w-md text-ink-600">
          {notFound ? "Cette page n'existe pas ou a été déplacée." : "Nous n'avons pas pu afficher cette page. Réessayez dans un instant."}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link to="/formations" className="rounded-lg bg-ink-900 px-5 py-2.5 font-medium text-white hover:bg-ink-800">
            Voir les formations
          </Link>
          <Link to="/ressources" className="rounded-lg px-5 py-2.5 font-medium text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50">
            Ressources
          </Link>
        </div>
      </main>
    </Shell>
  );
}
