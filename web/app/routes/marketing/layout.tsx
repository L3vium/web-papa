/**
 * Gabarit du site public : pages marketing, authentification (/connexion…) et forum (/forum…).
 * Volontairement générique : lien d'évitement, annonce, en-tête, contenu, pied de page, bandeau cookies.
 * Chaque page rend son propre <main>.
 */
import { Outlet } from "react-router";
import { CookieBanner } from "~/components/CookieBanner";
import { AnnouncementBar } from "~/components/marketing/AnnouncementBar";
import { SiteFooter } from "~/components/SiteFooter";
import { SiteHeader } from "~/components/SiteHeader";

export default function MarketingLayout() {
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
        <Outlet />
      </div>
      <SiteFooter />
      <CookieBanner />
    </div>
  );
}
