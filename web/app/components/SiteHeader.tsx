/**
 * En-tête du site : quasi pleine largeur (.container-wide), une seule entrée de navigation.
 * Côté droit selon la session : visiteur → « Connexion » + « Commencer » ; membre → menu compte.
 * Pendant le pré-rendu et le chargement de la session, les liens visiteur sont rendus invisibles
 * (pas de saut de mise en page, pas de flash « Connexion » pour un membre connecté).
 */
import { BRAND } from "@shared/brand";
import { ChevronDown, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { Logo } from "~/components/marketing/Logo";
import { cx } from "~/components/ui";
import { signOut, useAuth } from "~/lib/auth";

export const MAIN_NAV = [{ to: "/formations", label: "Formations" }] as const;

function AccountMenu() {
  const { user, claims } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const initial = (user?.displayName || user?.email || "?").trim().charAt(0).toUpperCase();
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 rounded-full py-1 pr-2 pl-1 text-sm text-mute hover:bg-white/5 hover:text-fg"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-panel-2 font-semibold text-fg ring-1 ring-line">{initial}</span>
        <ChevronDown aria-hidden className="size-4" />
        <span className="sr-only">Mon compte</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl bg-panel py-1 text-sm shadow-2xl ring-1 ring-line">
          <p className="truncate px-4 pt-2 pb-2 text-xs text-mute">{user?.email}</p>
          <Link role="menuitem" to="/app/compte" className="flex items-center gap-2 px-4 py-2 text-fg hover:bg-white/5">
            <UserRound aria-hidden className="size-4 text-mute" />
            Mon compte
          </Link>
          {claims.admin && (
            <Link role="menuitem" to="/admin" className="flex items-center gap-2 px-4 py-2 text-fg hover:bg-white/5">
              <ShieldCheck aria-hidden className="size-4 text-mute" />
              Administration
            </Link>
          )}
          <button role="menuitem" type="button" onClick={() => void signOut()} className="flex w-full items-center gap-2 px-4 py-2 text-left text-fg hover:bg-white/5">
            <LogOut aria-hidden className="size-4 text-mute" />
            Se déconnecter
          </button>
        </div>
      )}
    </div>
  );
}

function AuthActions() {
  const { user, loading: authLoading } = useAuth();
  // Si la session tarde (réseau lent, bloqueur), on affiche quand même les liens visiteur.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setWaited(true), 1500);
    return () => window.clearTimeout(t);
  }, []);
  const loading = authLoading && !waited;
  if (user && !loading) return <AccountMenu />;
  return (
    <div className={cx("flex items-center gap-1 sm:gap-2", loading && "invisible")}>
      <Link to="/connexion" className="rounded-lg px-3 py-2 text-sm font-medium text-mute hover:text-fg">
        Connexion
      </Link>
      <Link to="/inscription" className="rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-canvas hover:bg-accent-strong">
        Commencer
      </Link>
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/80 backdrop-blur-md">
      <div className="container-wide flex h-16 items-center gap-6 sm:gap-10">
        <Link to="/" className="rounded-lg" aria-label={`${BRAND.name} — accueil`}>
          <Logo />
        </Link>
        <nav aria-label="Navigation principale" className="flex-1">
          <ul className="flex items-center gap-1">
            {MAIN_NAV.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) => cx("rounded-lg px-3 py-2 text-sm font-medium transition-colors", isActive ? "text-fg" : "text-mute hover:text-fg")}
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <AuthActions />
      </div>
    </header>
  );
}
