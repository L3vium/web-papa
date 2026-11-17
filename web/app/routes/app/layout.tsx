import { collection, limit, query, where } from "firebase/firestore";
import { Bell, BookOpen, LogOut, Menu, MessagesSquare, Shield, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { BRAND } from "@shared/brand";
import { paths } from "@shared/models";
import { cx } from "~/components/ui";
import { RequireAuth, signOut, useAuth } from "~/lib/auth";
import { db } from "~/lib/firebase";
import { useQuery, useSiteConfig } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Espace membre");

export default function AppLayout() {
  return (
    <RequireAuth>
      <AppShell />
    </RequireAuth>
  );
}

function useUnreadCount() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { data } = useQuery(() => (uid ? query(collection(db(), paths.notifications(uid)), where("read", "==", false), limit(100)) : null), [uid]);
  return data.length;
}

interface NavItem {
  to: string;
  label: string;
  icon: typeof BookOpen;
  end?: boolean;
  badge?: number;
}

function AppShell() {
  const { claims } = useAuth();
  const site = useSiteConfig();
  const unread = useUnreadCount();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawer, setDrawer] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  const items: NavItem[] = [
    { to: "/app", label: "Mes formations", icon: BookOpen, end: true },
    { to: "/forum", label: "Forum", icon: MessagesSquare },
    { to: "/app/notifications", label: "Notifications", icon: Bell, badge: unread },
    { to: "/app/compte", label: "Mon compte", icon: UserRound },
    ...(claims.admin ? [{ to: "/admin", label: "Admin", icon: Shield }] : []),
  ];

  // Ferme le tiroir à chaque navigation.
  useEffect(() => setDrawer(false), [location.pathname]);

  // Tiroir mobile : Échap pour fermer, focus initial, verrouillage du scroll.
  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawer(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [drawer]);

  async function logout() {
    await signOut();
    navigate("/", { replace: true });
  }

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cx(
      "relative inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
      isActive ? "bg-white/10 text-white" : "text-ink-200 hover:bg-white/5 hover:text-white",
    );

  const badge = (n?: number) =>
    n ? (
      <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-gold-400 px-1.5 text-[11px] font-bold leading-5 text-ink-950 lg:absolute lg:-top-1 lg:-right-1 lg:ml-0">
        {n > 99 ? "99+" : n}
        <span className="sr-only"> non lue{n > 1 ? "s" : ""}</span>
      </span>
    ) : null;

  return (
    <div className="flex min-h-screen flex-col bg-ink-50/60">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow">
        Aller au contenu
      </a>
      <header className="sticky top-0 z-30 bg-ink-900 text-white shadow-sm">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight">
            <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 to-brand-700 text-sm font-bold">
              {BRAND.name.charAt(0)}
            </span>
            {BRAND.name}
          </Link>

          <nav aria-label="Espace membre" className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {items.map((it) => (
                <li key={it.to}>
                  <NavLink to={it.to} end={it.end} className={linkClass}>
                    <it.icon className="size-4" aria-hidden />
                    {it.label}
                    {badge(it.badge)}
                  </NavLink>
                </li>
              ))}
              <li>
                <button type="button" onClick={logout} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink-200 hover:bg-white/5 hover:text-white">
                  <LogOut className="size-4" aria-hidden />
                  Déconnexion
                </button>
              </li>
            </ul>
          </nav>

          <button
            ref={menuButton}
            type="button"
            onClick={() => setDrawer(true)}
            className="relative -mr-2 rounded-lg p-2 text-ink-100 hover:bg-white/10 lg:hidden"
            aria-label="Ouvrir le menu"
            aria-expanded={drawer}
            aria-controls="app-drawer"
          >
            <Menu className="size-6" aria-hidden />
            {unread > 0 && <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-gold-400 ring-2 ring-ink-900" aria-hidden />}
          </button>
        </div>
      </header>

      {/* Tiroir mobile */}
      <div className={cx("fixed inset-0 z-40 lg:hidden", drawer ? "" : "pointer-events-none")} aria-hidden={!drawer}>
        <div className={cx("absolute inset-0 bg-ink-950/50 transition-opacity", drawer ? "opacity-100" : "opacity-0")} onClick={() => setDrawer(false)} />
        <div
          id="app-drawer"
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          inert={!drawer}
          className={cx(
            "absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col bg-ink-900 p-4 text-white shadow-2xl transition-transform",
            drawer ? "translate-x-0" : "translate-x-full",
          )}
        >
          <div className="mb-4 flex items-center justify-between">
            <span className="font-display text-lg font-semibold">{BRAND.name}</span>
            <button
              type="button"
              onClick={() => {
                setDrawer(false);
                menuButton.current?.focus();
              }}
              className="rounded-lg p-2 text-ink-200 hover:bg-white/10"
              aria-label="Fermer le menu"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <nav aria-label="Espace membre (mobile)">
            <ul className="space-y-1">
              {items.map((it) => (
                <li key={it.to}>
                  <NavLink to={it.to} end={it.end} className={(s) => cx(linkClass(s), "flex w-full")}>
                    <it.icon className="size-4" aria-hidden />
                    {it.label}
                    {badge(it.badge)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <button type="button" onClick={logout} className="mt-auto flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink-200 hover:bg-white/5 hover:text-white">
            <LogOut className="size-4" aria-hidden />
            Déconnexion
          </button>
        </div>
      </div>

      {site.maintenance && (
        <div className="bg-amber-100 text-amber-950" role="status">
          <p className="container-page py-2.5 text-sm">
            <strong>Maintenance en cours.</strong> Certaines fonctionnalités peuvent être temporairement indisponibles. Merci de votre patience.
          </p>
        </div>
      )}
      {site.announcement && !site.maintenance && (
        <div className="bg-brand-50 text-brand-900">
          <p className="container-page py-2.5 text-sm">{site.announcement}</p>
        </div>
      )}

      <div id="contenu" className="flex-1" tabIndex={-1}>
        <Outlet />
      </div>

      <footer className="border-t border-ink-100 bg-white">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {BRAND.legalName}
          </p>
          <nav aria-label="Liens légaux" className="flex flex-wrap gap-4">
            <Link to="/cgv" className="hover:text-ink-800">CGV</Link>
            <Link to="/confidentialite" className="hover:text-ink-800">Confidentialité</Link>
            <a href={`mailto:${BRAND.supportEmail}`} className="hover:text-ink-800">Support</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
