import {
  ArrowLeft,
  ChartLine,
  Bot,
  GraduationCap,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  ScrollText,
  Settings,
  Tags,
  Users,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { BRAND } from "@shared/brand";
import { RequireAuth, useAuth } from "~/lib/auth";
import { useSiteConfig } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { cx } from "~/components/ui";
import { AdminProviders } from "~/components/admin/ui";

export const meta = () => privateMeta("Administration");

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: "/admin", label: "Vue d'ensemble", icon: LayoutDashboard, end: true },
  // Phase 4 — statistiques
  { to: "/admin/statistiques", label: "Statistiques", icon: ChartLine },
  { to: "/admin/formations", label: "Formations", icon: GraduationCap },
  { to: "/admin/videos", label: "Vidéos", icon: Video },
  { to: "/admin/tarifs", label: "Tarifs", icon: Tags },
  { to: "/admin/utilisateurs", label: "Utilisateurs", icon: Users },
  { to: "/admin/forum", label: "Forum", icon: MessagesSquare },
  { to: "/admin/reglages", label: "Réglages", icon: Settings },
  { to: "/admin/journal", label: "Journal", icon: ScrollText },
  // Phase 7 — MCP
  { to: "/admin/connecteur-mcp", label: "Connecteur Claude", icon: Bot },
];

export default function AdminLayout() {
  return (
    <RequireAuth role="admin">
      <AdminProviders>
        <AdminShell />
      </AdminProviders>
    </RequireAuth>
  );
}

function AdminShell() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const config = useSiteConfig();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="light-sheet min-h-dvh">
      {/* Barre mobile */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-ink-100 bg-white px-4 py-3 lg:hidden">
        <button type="button" onClick={() => setOpen(true)} className="rounded-md p-1.5 text-ink-700 hover:bg-ink-100" aria-label="Ouvrir le menu" aria-expanded={open}>
          <Menu className="size-5" />
        </button>
        <span className="font-semibold text-ink-900">Administration</span>
        <span className="w-8" />
      </div>

      {/* Fond du tiroir mobile */}
      {open && <div className="fixed inset-0 z-40 bg-ink-950/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-ink-950 text-ink-100 transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="Navigation de l'administration"
      >
        <div className="flex items-center justify-between px-5 py-5">
          <Link to="/admin" className="leading-tight">
            <span className="block font-display text-lg font-semibold text-white">{BRAND.name}</span>
            <span className="text-xs uppercase tracking-widest text-gold-400">Administration</span>
          </Link>
          <button type="button" onClick={() => setOpen(false)} className="rounded-md p-1 text-ink-300 hover:bg-white/10 lg:hidden" aria-label="Fermer le menu">
            <X className="size-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cx(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive ? "bg-white/10 text-white" : "text-ink-300 hover:bg-white/5 hover:text-white",
                )
              }
            >
              <Icon className="size-4.5 shrink-0" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
        <SidebarFooter />
      </aside>

      <div className="lg:pl-64">
        {config.maintenance && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
            Mode maintenance activé — <Link to="/admin/reglages" className="font-semibold underline">modifier</Link>
          </div>
        )}
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function SidebarFooter() {
  const { user } = useAuth();
  return (
    <div className="border-t border-white/10 p-3">
      <Link to="/app" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink-300 hover:bg-white/5 hover:text-white">
        <ArrowLeft className="size-4" aria-hidden />
        Espace membre
      </Link>
      {user?.email && <p className="truncate px-3 pt-1 text-xs text-ink-400" title={user.email}>{user.email}</p>}
    </div>
  );
}
