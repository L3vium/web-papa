import { METIERS } from "@shared/catalog";
import type { CourseDomain, CourseLevel, CourseStatus, LessonLayout, LessonType } from "@shared/models";

export const LEVEL_LABELS: Record<CourseLevel, string> = {
  debutant: "Débutant",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
};

export const LESSON_TYPE_LABELS: Record<LessonType, string> = {
  video: "Vidéo",
  slides: "Support interactif",
  quiz: "Quiz",
  text: "Texte",
};

export const LESSON_LAYOUT_LABELS: Record<LessonLayout, { label: string; hint: string }> = {
  "talking-head": { label: "Vidéo seule", hint: "La vidéo occupe tout l'écran." },
  presenter: { label: "Support + formateur", hint: "Le support au centre, la vidéo du formateur en vignette." },
  "voice-slides": { label: "Support + voix", hint: "Le support au centre, seule la voix de la vidéo est utilisée." },
};

export const COURSE_STATUS_LABELS: Record<CourseStatus, { label: string; hint: string; tone: "neutral" | "brand" | "gold" | "dark" }> = {
  draft: { label: "Brouillon", hint: "Visible uniquement par vous.", tone: "neutral" },
  published: { label: "Au catalogue", hint: "Listée, indexée et en vente.", tone: "brand" },
  hidden: { label: "Masquée", hint: "Hors catalogue : accessible par lien direct, non indexée. Les acheteurs gardent l'accès.", tone: "gold" },
  archived: { label: "Archivée", hint: "Retirée de la vente. Les acheteurs gardent l'accès.", tone: "dark" },
};

export const COURSE_DOMAIN_LABELS: Record<CourseDomain, string> = {
  risques: "Risques bancaires",
  conformite: "Conformité",
  rse: "RSE & finance durable",
};

export const metierName = (slug: string) => METIERS.find((m) => m.slug === slug)?.name ?? (slug || "—");
