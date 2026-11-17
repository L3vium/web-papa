import { CheckCircle2, FileText, HelpCircle, Lock, PlayCircle, Presentation } from "lucide-react";
import type { CourseLevel, LessonType } from "@shared/models";
import { cx } from "~/components/ui";

export const LEVEL_LABEL: Record<CourseLevel, string> = {
  debutant: "Débutant",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
};

export const LESSON_TYPE_LABEL: Record<LessonType, string> = {
  video: "Vidéo",
  slides: "Support interactif",
  text: "Lecture",
  quiz: "Quiz",
};

export function LessonTypeIcon({ type, className }: { type: LessonType; className?: string }) {
  const Icon = type === "video" ? PlayCircle : type === "quiz" ? HelpCircle : type === "slides" ? Presentation : FileText;
  return <Icon className={cx("shrink-0", className ?? "size-4")} aria-hidden />;
}

/** Icône d'état d'une leçon : terminée, verrouillée ou type de contenu. */
export function LessonStatusIcon({ type, done, locked }: { type: LessonType; done: boolean; locked: boolean }) {
  if (done)
    return (
      <>
        <CheckCircle2 className="size-5 shrink-0 text-brand-600" aria-hidden />
        <span className="sr-only">Terminée</span>
      </>
    );
  if (locked)
    return (
      <>
        <Lock className="size-4 shrink-0 text-ink-400" aria-hidden />
        <span className="sr-only">Verrouillée</span>
      </>
    );
  return <LessonTypeIcon type={type} className="size-5 text-ink-400" />;
}

/** Visuel de couverture (image ou dégradé de repli). */
export function CourseCover({ title, coverUrl, className }: { title: string; coverUrl?: string; className?: string }) {
  return (
    <div className={cx("relative overflow-hidden bg-gradient-to-br from-ink-800 via-ink-900 to-brand-900", className)}>
      {coverUrl ? (
        <img src={coverUrl} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      ) : (
        <div aria-hidden className="absolute inset-0 flex items-end p-4">
          <span className="font-display text-lg leading-tight font-semibold text-white/90 line-clamp-2">{title}</span>
        </div>
      )}
    </div>
  );
}
