/**
 * Espace membre (connexion requise) : même en-tête que le site.
 * Le lecteur de leçon est sombre comme le reste du site ; les autres écrans (compte, notifications, paiement)
 * sont posés sur une feuille claire (.light-sheet).
 */
import { Outlet, useLocation } from "react-router";
import { SiteHeader } from "~/components/SiteHeader";
import { RequireAuth } from "~/lib/auth";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Espace membre");

export default function AppLayout() {
  const { pathname } = useLocation();
  const lesson = /^\/app\/formations\/[^/]+\/[^/]+/.test(pathname);
  return (
    <RequireAuth>
      <div className="flex min-h-dvh flex-col">
        <SiteHeader />
        {lesson ? (
          <div className="ink-dark flex-1">
            <Outlet />
          </div>
        ) : (
          <div className="container-page flex-1 py-8">
            <div className="light-sheet min-h-[60vh] overflow-hidden rounded-2xl">
              <Outlet />
            </div>
          </div>
        )}
      </div>
    </RequireAuth>
  );
}
