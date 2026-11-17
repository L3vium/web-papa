/**
 * Phase 4 — statistiques : briques communes du tableau de bord (période, cartes KPI, tendances, formats).
 */
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { trendPct } from "@shared/analytics";
import { cx } from "~/components/ui";

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

/** Sélecteur de période (groupe de boutons à bascule). */
export function PeriodPicker<T extends string | number>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { id: T; label: string }[];
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg bg-white p-0.5 ring-1 ring-ink-200">
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cx(
            "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            value === o.id ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-50 hover:text-ink-900",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const periodOptions = PERIODS.map((p) => ({ id: p, label: `${p} jours` }));

/** Variation vs période précédente : icône + texte (jamais la couleur seule). */
export function TrendBadge({ current, previous }: { current: number; previous: number }) {
  const pct = trendPct(current, previous);
  if (pct === null) return <span className="text-xs text-ink-500">pas de période de comparaison</span>;
  const rounded = Math.round(pct);
  const tone = rounded > 0 ? "text-brand-700" : rounded < 0 ? "text-red-700" : "text-ink-500";
  const Icon = rounded > 0 ? TrendingUp : rounded < 0 ? TrendingDown : Minus;
  const text = `${rounded > 0 ? "+" : rounded < 0 ? "−" : ""}${Math.abs(rounded).toLocaleString("fr-FR")} %`;
  return (
    <span className={cx("inline-flex items-center gap-1 text-xs font-medium", tone)}>
      <Icon className="size-3.5" aria-hidden />
      {text}
      <span className="font-normal text-ink-500">vs période précédente</span>
    </span>
  );
}

export function KpiCard({ label, value, footer, hint }: { label: string; value: ReactNode; footer?: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-ink-100">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink-900">{value}</p>
      {footer && <div className="mt-1">{footer}</div>}
      {hint && <p className="mt-0.5 text-xs text-ink-500">{hint}</p>}
    </div>
  );
}

/** Tableau de données repliable (alternative accessible aux graphiques). */
export function DataTableDetails({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="mt-3 rounded-lg ring-1 ring-ink-100">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-ink-700 hover:text-ink-900">{summary}</summary>
      <div className="max-h-80 overflow-auto px-3 pb-3">{children}</div>
    </details>
  );
}

export const fmtInt = (n: number | null | undefined) => (n == null ? "—" : Math.round(n).toLocaleString("fr-FR"));
/** 0.523 → « 52 % » (ratio 0..1). */
export const fmtRatio = (r: number | null | undefined, digits = 0) =>
  r == null ? "—" : `${(r * 100).toLocaleString("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: digits })} %`;
/** 52.3 → « 52 % » (pourcentage 0..100). */
export const fmtPct = (p: number | null | undefined, digits = 0) =>
  p == null ? "—" : `${p.toLocaleString("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: digits })} %`;
/** « 2026-11-17 » → « 17 nov. » */
export const fmtDay = (day: string, withYear = false) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );

/** Jour calendaire de Paris (yyyy-mm-dd), cohérent avec les clés videoStats/…/days et stats/daily/days. */
export const parisDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);

export const addDaysKey = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Lien vers le lecteur de leçon positionné à `t` secondes. */
export const lessonPlayerUrl = (courseId: string, lessonId: string, t?: number) =>
  `/app/formations/${encodeURIComponent(courseId)}/${encodeURIComponent(lessonId)}${t != null ? `?t=${Math.max(0, Math.floor(t))}` : ""}`;
