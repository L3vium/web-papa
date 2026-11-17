import { Crown, ShieldCheck, Star } from "lucide-react";
import type { PublicProfile } from "@shared/models";
import { cx } from "~/components/ui";

const PALETTE = ["bg-brand-600", "bg-ink-700", "bg-gold-500", "bg-brand-800", "bg-ink-500", "bg-gold-600"];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase();
}

function colorFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function Avatar({ uid, name, profile, size = "md" }: { uid: string; name: string; profile?: PublicProfile | null; size?: "sm" | "md" }) {
  const dim = size === "sm" ? "size-8 text-xs" : "size-10 text-sm";
  if (profile?.avatarUrl) {
    return <img src={profile.avatarUrl} alt="" className={cx(dim, "shrink-0 rounded-full object-cover ring-2 ring-white")} loading="lazy" />;
  }
  return (
    <span aria-hidden className={cx(dim, colorFor(uid), "flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-white")}>
      {initials(name)}
    </span>
  );
}

/** Badge de rôle public (profil). */
export function RoleBadge({ badge }: { badge?: PublicProfile["badge"] }) {
  if (!badge) return null;
  const map = {
    admin: { label: "Équipe", icon: Crown, cls: "bg-ink-900 text-gold-300" },
    moderator: { label: "Modérateur", icon: ShieldCheck, cls: "bg-brand-100 text-brand-800" },
    member: { label: "Membre", icon: Star, cls: "bg-gold-300/40 text-gold-600" },
  } as const;
  const b = map[badge];
  if (!b) return null;
  const Icon = b.icon;
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", b.cls)}>
      <Icon className="size-3" aria-hidden /> {b.label}
    </span>
  );
}
