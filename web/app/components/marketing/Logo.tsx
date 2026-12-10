import { BRAND } from "@shared/brand";
import { cx } from "~/components/ui";

/** Monogramme : un « 1 » posé sur une marche (Tier One). Même dessin que /favicon.svg. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cx("shrink-0", className)}>
      <rect width="32" height="32" rx="8" fill="#ffc53d" />
      <path d="M15 7.5h5.5V22h-4.4v-8.6l-3.4 1.8-1.4-3.6Z" fill="#0f0e10" />
      <rect x="9.5" y="24" width="13" height="2.6" rx="1.3" fill="#0f0e10" />
    </svg>
  );
}

export function Logo({ dark = true, className }: { dark?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 whitespace-nowrap", className)}>
      <LogoMark className="size-8" />
      <span className={cx("hidden text-lg font-black tracking-tight uppercase min-[420px]:inline", dark ? "text-fg" : "text-ink-950")}>{BRAND.name}</span>
    </span>
  );
}
