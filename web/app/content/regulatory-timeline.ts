/**
 * Calendrier réglementaire affiché sur l'accueil et les pages piliers.
 * Dates vérifiées en novembre 2026 (textes publiés au Journal officiel de l'UE, orientations de l'EBA).
 * À relire à chaque mise à jour du site : modifier `CHECKED_AT` en conséquence.
 */
import type { CourseDomain } from "@shared/models";

export const TIMELINE_CHECKED_AT = "novembre 2026";

export interface RegulatoryMilestone {
  /** Date affichée (texte libre, déjà formatée). */
  date: string;
  /** Date ISO pour le tri et l'attribut <time>. */
  iso: string;
  title: string;
  text: string;
  domain: CourseDomain;
  /** Formation qui traite le sujet. */
  courseSlug: string;
  /** Article de fond (facultatif). */
  articleSlug?: string;
}

export const REGULATORY_TIMELINE: RegulatoryMilestone[] = [
  {
    date: "1er janvier 2025",
    iso: "2025-01-01",
    title: "CRR3 s'applique",
    text: "La finalisation de Bâle III entre en application dans l'Union (règlement (UE) 2024/1623). L'output floor monte progressivement de 50 % à 72,5 % en 2030.",
    domain: "risques",
    courseSlug: "bale-3-crr3-solvabilite",
    articleSlug: "crr3-finalisation-bale-3",
  },
  {
    date: "17 janvier 2025",
    iso: "2025-01-17",
    title: "DORA s'applique",
    text: "Gestion du risque lié aux TIC, notification des incidents majeurs, tests de résilience et encadrement des prestataires deviennent des obligations directement applicables.",
    domain: "risques",
    courseSlug: "risque-operationnel-dora",
    articleSlug: "dora-resilience-operationnelle-numerique",
  },
  {
    date: "11 janvier 2026",
    iso: "2026-01-11",
    title: "Orientations EBA sur les risques ESG",
    text: "Les banques doivent intégrer les risques environnementaux, sociaux et de gouvernance dans leurs processus de risque et préparer des plans de transition prudentiels.",
    domain: "rse",
    courseSlug: "risques-climatiques-esg-banque",
    articleSlug: "risque-climatique-banque",
  },
  {
    date: "26 février 2026",
    iso: "2026-02-26",
    title: "Omnibus I publié",
    text: "La directive (UE) 2026/470 recentre la CSRD sur les entreprises de plus de 1 000 salariés et 450 M€ de chiffre d'affaires net, à partir de l'exercice 2027.",
    domain: "rse",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
    articleSlug: "csrd-omnibus-reporting-durabilite",
  },
  {
    date: "1er janvier 2027",
    iso: "2027-01-01",
    title: "Risque de marché : nouvelle échéance",
    text: "Date d'application reportée des exigences de fonds propres pour risque de marché issues de la FRTB dans l'Union, assortie d'ajustements temporaires.",
    domain: "risques",
    courseSlug: "risques-de-marche-liquidite",
    articleSlug: "crr3-finalisation-bale-3",
  },
  {
    date: "10 juillet 2027",
    iso: "2027-07-10",
    title: "AMLR s'applique",
    text: "Le règlement européen LCB-FT (UE) 2024/1624 devient le corpus unique de vigilance pour toutes les entités assujetties, avec la sixième directive.",
    domain: "conformite",
    courseSlug: "lcb-ft-kyc-tracfin",
    articleSlug: "amlr-amla-reforme-lcb-ft",
  },
  {
    date: "1er janvier 2028",
    iso: "2028-01-01",
    title: "Supervision directe de l'AMLA",
    text: "L'autorité européenne de lutte contre le blanchiment supervise directement une quarantaine de groupes financiers transfrontières sélectionnés en 2027.",
    domain: "conformite",
    courseSlug: "lcb-ft-kyc-tracfin",
    articleSlug: "amlr-amla-reforme-lcb-ft",
  },
];
