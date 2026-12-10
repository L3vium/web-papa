/**
 * Identité visuelle d'une formation : une couleur pleine + une icône.
 * Formations du catalogue : choix fixe. Nouvelles formations : couleur et icône dérivées du slug (stables).
 */
import {
  Ban,
  Building2,
  CloudSun,
  Fingerprint,
  Gauge,
  Landmark,
  Leaf,
  type LucideIcon,
  ServerCog,
  ShieldCheck,
  Users,
  Waves,
} from "lucide-react";
import type { CourseDomain } from "@shared/models";
import { cx } from "~/components/ui";

/** Couleur de fond de la carte + couleur du texte posé dessus (contraste AA). */
const PALETTE = {
  violet: { bg: "#7c5cff", fg: "#ffffff" },
  cyan: { bg: "#2bb8e8", fg: "#0f0e10" },
  red: { bg: "#f0445a", fg: "#ffffff" },
  yellow: { bg: "#ffc53d", fg: "#0f0e10" },
  green: { bg: "#2ec27e", fg: "#0f0e10" },
  pink: { bg: "#ff8fb1", fg: "#0f0e10" },
  orange: { bg: "#ff7a3d", fg: "#0f0e10" },
  blue: { bg: "#3d7bff", fg: "#ffffff" },
  cream: { bg: "#f1e6c8", fg: "#0f0e10" },
  teal: { bg: "#17b3a3", fg: "#0f0e10" },
} as const;
type Tone = keyof typeof PALETTE;

const KNOWN: Record<string, { tone: Tone; icon: LucideIcon }> = {
  "risk-management-conformite": { tone: "yellow", icon: ShieldCheck },
  "risque-de-credit-ifrs-9": { tone: "violet", icon: Landmark },
  "risques-de-marche-liquidite": { tone: "cyan", icon: Waves },
  "risque-operationnel-dora": { tone: "red", icon: ServerCog },
  "bale-3-crr3-solvabilite": { tone: "blue", icon: Building2 },
  "lcb-ft-kyc-tracfin": { tone: "pink", icon: Fingerprint },
  "sanctions-embargos-gel-avoirs": { tone: "orange", icon: Ban },
  "protection-clientele-mif2-abus-de-marche": { tone: "cream", icon: Users },
  "finance-durable-csrd-sfdr-taxonomie": { tone: "green", icon: Leaf },
  "risques-climatiques-esg-banque": { tone: "teal", icon: CloudSun },
};
const DOMAIN_ICON: Record<CourseDomain, LucideIcon> = { risques: Gauge, conformite: ShieldCheck, rse: Leaf };
const TONES = Object.keys(PALETTE) as Tone[];

export function courseLook(slug: string, domain?: CourseDomain) {
  const known = KNOWN[slug];
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const tone = known?.tone ?? TONES[h % TONES.length]!;
  return { ...PALETTE[tone], icon: known?.icon ?? DOMAIN_ICON[domain ?? "risques"] };
}

/** « Écran » sombre avec l'icône de la formation, posé dans la carte colorée. */
export function CourseScreen({ slug, domain, className, iconClass }: { slug: string; domain?: CourseDomain; className?: string; iconClass?: string }) {
  const { bg, icon: Icon } = courseLook(slug, domain);
  return (
    <div className={cx("flex aspect-video items-center justify-center rounded-xl bg-canvas", className)}>
      <Icon aria-hidden strokeWidth={1.75} className={cx("size-14", iconClass)} style={{ color: bg }} />
    </div>
  );
}
