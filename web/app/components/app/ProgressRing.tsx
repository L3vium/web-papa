import { cx } from "~/components/ui";

/** Anneau d'avancement sobre (module, formation). Phase 3 — exercices. */
export function ProgressRing({ value, size = 36, stroke = 3.5, label, className }: { value: number; size?: number; stroke?: number; label: string; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span role="img" aria-label={`${label} : ${v} %`} className={cx("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-ink-100" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          className={cx("transition-[stroke-dashoffset] duration-500", v === 100 ? "stroke-brand-600" : "stroke-brand-500")}
        />
      </svg>
      <span className="absolute text-[10px] font-semibold text-ink-700 tabular-nums" aria-hidden>
        {v === 100 ? "✓" : `${v}`}
      </span>
    </span>
  );
}
