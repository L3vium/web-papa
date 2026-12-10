/**
 * Identité visuelle d'une formation : une couleur pastel + une icône.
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

/** Couleurs pastel désaturées (fond de carte) + texte sombre posé dessus (contraste AAA). */
const INK = "#1c1b1f";
const PALETTE = {
  lavender: { bg: "#c9c0e8", fg: INK },
  sky: { bg: "#b9d6e6", fg: INK },
  rose: { bg: "#e8bfc3", fg: INK },
  sand: { bg: "#e9d7ad", fg: INK },
  sage: { bg: "#c3d7c2", fg: INK },
  mauve: { bg: "#dcc4d9", fg: INK },
  peach: { bg: "#ecccb2", fg: INK },
  periwinkle: { bg: "#bac6e4", fg: INK },
  linen: { bg: "#e8e2d4", fg: INK },
  seafoam: { bg: "#b8d8d1", fg: INK },
} as const;
type Tone = keyof typeof PALETTE;

const KNOWN: Record<string, { tone: Tone; icon: LucideIcon }> = {
  "risk-management-conformite": { tone: "sand", icon: ShieldCheck },
  "risque-de-credit-ifrs-9": { tone: "lavender", icon: Landmark },
  "risques-de-marche-liquidite": { tone: "sky", icon: Waves },
  "risque-operationnel-dora": { tone: "rose", icon: ServerCog },
  "bale-3-crr3-solvabilite": { tone: "periwinkle", icon: Building2 },
  "lcb-ft-kyc-tracfin": { tone: "mauve", icon: Fingerprint },
  "sanctions-embargos-gel-avoirs": { tone: "peach", icon: Ban },
  "protection-clientele-mif2-abus-de-marche": { tone: "linen", icon: Users },
  "finance-durable-csrd-sfdr-taxonomie": { tone: "sage", icon: Leaf },
  "risques-climatiques-esg-banque": { tone: "seafoam", icon: CloudSun },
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
