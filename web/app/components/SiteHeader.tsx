/**
 * En-tête du site public (pages marketing, authentification, forum).
 * Côté droit selon la session : visiteur → « Connexion » + « Commencer » ; membre → « Mon espace ».
 * Pendant le pré-rendu et le chargement de la session, les liens visiteur sont rendus invisibles
 * (pas de saut de mise en page, pas de flash « Connexion » pour un membre connecté).
 */
import { BRAND } from "@shared/brand";
import { ArrowRight, LayoutDashboard, Menu, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { Logo } from "~/components/marketing/Logo";
import { buttonClass, cx } from "~/components/ui";
import { useAuth } from "~/lib/auth";

export const MAIN_NAV = [
  { to: "/formations", label: "Formations" },
  { to: "/risques-bancaires", label: "Risques" },
  { to: "/conformite-bancaire", label: "Conformité" },
  { to: "/rse-finance-durable", label: "Finance durable" },
  { to: "/ressources", label: "Ressources" },
  { to: "/tarifs", label: "Tarifs" },
  { to: "/forum", label: "Forum" },
] as const;

function AuthActions({ mobile = false, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const { user, loading: authLoading } = useAuth();
  // Si la session tarde (réseau lent, bloqueur), on affiche quand même les liens visiteur.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setWaited(true), 1500);
    return () => window.clearTimeout(t);
  }, []);
  const loading = authLoading && !waited;
  if (user && !loading) {
    return (
      <Link to="/app" onClick={onNavigate} className={buttonClass("primary", mobile ? "lg" : "sm", mobile ? "w-full" : undefined)}>
        <LayoutDashboard aria-hidden className="size-4" />
        Mon espace
      </Link>
    );
  }
  return (
    <div className={cx("flex items-center gap-2", mobile && "flex-col items-stretch gap-3", loading && "invisible")}>
      <Link
        to="/connexion"
        onClick={onNavigate}
        className={cx(
          mobile
            ? buttonClass("secondary", "lg", "w-full bg-white/5 text-white ring-white/15 hover:bg-white/10")
            : "rounded-lg px-3 py-2 text-sm font-semibold text-ink-100 hover:bg-white/10 hover:text-white",
        )}
      >
        Connexion
      </Link>
      <Link to="/inscription" onClick={onNavigate} className={buttonClass("primary", mobile ? "lg" : "sm", mobile ? "w-full" : undefined)}>
        Commencer
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </div>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Ferme le menu mobile à chaque navigation.
  useEffect(() => setOpen(false), [location.pathname]);

  // Échap ferme le menu et rend le focus au bouton.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink-950/95 text-white backdrop-blur supports-[backdrop-filter]:bg-ink-950/85">
      <div className="container-page flex h-16 items-center justify-between gap-6">
        <Link to="/" className="rounded-lg" aria-label={`${BRAND.name} — accueil`}>
          <Logo />
        </Link>

        <nav aria-label="Navigation principale" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {MAIN_NAV.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    cx(
                      "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      isActive ? "bg-white/10 text-white" : "text-ink-200 hover:bg-white/5 hover:text-white",
                    )
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden lg:block">
          <AuthActions />
        </div>

        <button
          ref={buttonRef}
          type="button"
          className="-mr-2 inline-flex size-11 items-center justify-center rounded-lg text-ink-100 hover:bg-white/10 lg:hidden"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="sr-only">{open ? "Fermer le menu" : "Ouvrir le menu"}</span>
          {open ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
        </button>
      </div>

      <div id={panelId} hidden={!open} className="border-t border-white/10 bg-ink-950 lg:hidden">
        <nav aria-label="Navigation mobile" className="container-page py-4">
          <ul className="space-y-1">
            {MAIN_NAV.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    cx(
                      "block rounded-lg px-3 py-3 text-base font-medium",
                      isActive ? "bg-white/10 text-white" : "text-ink-100 hover:bg-white/5",
                    )
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-white/10 pt-4">
            <AuthActions mobile onNavigate={() => setOpen(false)} />
          </div>
        </nav>
      </div>
    </header>
  );
}
