import { METIERS } from "@shared/catalog";
import type { CourseLevel, LessonType } from "@shared/models";

export const LEVEL_LABELS: Record<CourseLevel, string> = {
  debutant: "Débutant",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
};

export const LESSON_TYPE_LABELS: Record<LessonType, string> = {
  video: "Vidéo",
  quiz: "Quiz",
  text: "Texte",
};

export const metierName = (slug: string) => METIERS.find((m) => m.slug === slug)?.name ?? (slug || "—");
