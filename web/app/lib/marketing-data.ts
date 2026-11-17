/**
 * Phase 8 — SEO : types des données marketing rendues côté serveur (loaders) et helpers sans dépendance serveur.
 * Les loaders vivent dans `marketing.server.ts` (firebase-admin) ; ce module est importable partout.
 */
import type { CourseMarketing, FaqItem } from "@shared/catalog";
import type { CourseStatus } from "@shared/models";
import { useRouteLoaderData } from "react-router";

/** Formation telle qu'affichée sur le site public : éditorial du catalogue + données vivantes de Firestore. */
export interface PublicCourse extends CourseMarketing {
  status: CourseStatus;
  /** Note moyenne des avis vérifiés (absente tant qu'il n'y a pas d'avis). */
  ratingAvg?: number;
  ratingCount?: number;
  /** Date ISO de dernière mise à jour (Firestore), sinon absente. */
  updatedAt?: string;
  /** Compteurs Firestore (formations hors catalogue, sans programme détaillé). */
  lessonCount?: number;
  totalDurationMin?: number;
}

/** Durée vidéo et nombre de leçons affichables, programme détaillé ou compteurs Firestore. */
export function courseStats(c: PublicCourse | CourseMarketing): { videoMin: number; lessons: number; quizzes: number; totalMin: number } {
  let videoMin = 0;
  let lessons = 0;
  let quizzes = 0;
  let totalMin = 0;
  for (const m of c.curriculum) {
    for (const l of m.lessons) {
      lessons++;
      totalMin += l.durationMin;
      if (l.type === "video") videoMin += l.durationMin;
      if (l.type === "quiz") quizzes++;
    }
  }
  if (!lessons && "lessonCount" in c) {
    lessons = c.lessonCount ?? 0;
    totalMin = videoMin = c.totalDurationMin ?? 0;
  }
  return { videoMin, lessons, quizzes, totalMin };
}

export interface PublicReview {
  id: string;
  rating: number;
  text: string;
  author: string;
  createdAt?: string;
}

/** Prix d'affichage en euros TTC. */
export interface PriceTable {
  monthly: number;
  yearly: number;
  /** Prix barrés par identifiant de produit (euros). */
  compareAt: Record<string, number>;
  /** Prix par slug de formation (euros). */
  course: Record<string, number>;
  /** true quand les prix viennent de Firestore. */
  live: boolean;
}

/** Données partagées par toutes les pages du site public (loader du gabarit marketing). */
export interface MarketingShellData {
  /** Formations publiées, dans l'ordre du catalogue. */
  courses: PublicCourse[];
  prices: PriceTable;
  /** "firestore" ou "catalog" (repli). */
  source: "firestore" | "catalog";
}

/** Textes éditables d'une page : `pages/{pageId}.fields` (clé → texte). */
export type PageFields = Record<string, string>;

/**
 * Texte éditable d'une page : la valeur Firestore si elle existe et n'est pas vide, sinon le texte par défaut.
 * Toutes les accroches marketing passent par ce helper (édition sur la page à venir).
 */
export function pageText(page: PageFields | null | undefined, key: string, fallback: string): string {
  const v = page?.[key];
  return typeof v === "string" && v.trim() ? v : fallback;
}

/** Surcharges éditoriales d'une formation : `courseMarketing/{slug}`. */
export interface CourseMarketingOverride {
  promise?: string;
  outcomes?: string[];
  audience?: string[];
  prerequisites?: string[];
  faq?: FaqItem[];
  metaTitle?: string;
  metaDescription?: string;
}

export const MARKETING_LAYOUT_ID = "routes/marketing/layout";

/** Données du gabarit marketing (formations publiées, prix). */
export function useMarketingShell(): MarketingShellData | undefined {
  return useRouteLoaderData(MARKETING_LAYOUT_ID) as MarketingShellData | undefined;
}

/** Note arrondie pour l'affichage : 4,6. */
export const formatRating = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
