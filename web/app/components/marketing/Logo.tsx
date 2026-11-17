import { BRAND } from "@shared/brand";
import { cx } from "~/components/ui";

/** Monogramme (indépendant du nom de marque) : barres ascendantes + trajectoire dorée. Même dessin que /favicon.svg. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cx("shrink-0", className)}>
      <rect width="32" height="32" rx="8" fill="#0d1e31" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="none" stroke="#fff" strokeOpacity="0.12" />
      <rect x="8" y="17" width="4" height="8" rx="1" fill="#12b386" />
      <rect x="14" y="13" width="4" height="12" rx="1" fill="#12b386" />
      <rect x="20" y="9" width="4" height="16" rx="1" fill="#34cd9f" />
      <path d="M7 14.5 L13 10 L17 12 L25 6" fill="none" stroke="#e7bd62" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25" cy="6" r="1.6" fill="#e7bd62" />
    </svg>
  );
}

export function Logo({ dark = true, className }: { dark?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="size-8" />
      <span className={cx("font-display text-lg font-semibold tracking-tight", dark ? "text-white" : "text-ink-950")}>{BRAND.name}</span>
    </span>
  );
}
