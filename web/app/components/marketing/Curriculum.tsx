/**
 * Programme d'une formation en accordéon (<details> natif : accessible, sans JS, indexable).
 */
import { formatMinutes, type CourseMarketing } from "@shared/catalog";
import type { LessonType } from "@shared/models";
import { ChevronDown, CirclePlay, FileText, ListChecks, Presentation, type LucideIcon } from "lucide-react";
import { cx } from "~/components/ui";

const TYPE_META: Record<LessonType, { icon: LucideIcon; label: string }> = {
  video: { icon: CirclePlay, label: "Vidéo" },
  slides: { icon: Presentation, label: "Support interactif" },
  quiz: { icon: ListChecks, label: "Quiz" },
  text: { icon: FileText, label: "Fiche" },
};

export function Curriculum({
  course,
  openFirst = 1,
  maxModules,
  className,
}: {
  course: CourseMarketing;
  /** Nombre de modules ouverts par défaut. */
  openFirst?: number;
  /** Limite le nombre de modules affichés (aperçu). */
  maxModules?: number;
  className?: string;
}) {
  const modules = maxModules ? course.curriculum.slice(0, maxModules) : course.curriculum;
  return (
    <ol className={cx("space-y-3", className)}>
      {modules.map((m, i) => {
        const minutes = m.lessons.reduce((n, l) => n + l.durationMin, 0);
        return (
          <li key={m.module}>
            <details open={i < openFirst} className="group rounded-2xl bg-white ring-1 ring-ink-100 open:shadow-sm">
              <summary className="flex cursor-pointer list-none items-center gap-4 rounded-2xl px-5 py-4 marker:hidden hover:bg-ink-50/60 [&::-webkit-details-marker]:hidden">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-ink-950 font-display text-sm font-semibold text-gold-300">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink-950">{m.module}</span>
                  <span className="mt-0.5 block text-xs text-ink-500">
                    {m.lessons.length} leçons · {formatMinutes(minutes)}
                  </span>
                </span>
                <ChevronDown aria-hidden className="size-5 shrink-0 text-ink-400 transition-transform group-open:rotate-180" />
              </summary>
              <ul className="border-t border-ink-100 px-5 py-2">
                {m.lessons.map((l) => {
                  const { icon: Icon, label } = TYPE_META[l.type];
                  return (
                    <li key={l.title} className="flex items-center gap-3 py-2.5 text-sm">
                      <Icon aria-hidden className={cx("size-4 shrink-0", l.type === "quiz" ? "text-gold-600" : "text-ink-400")} />
                      <span className="sr-only">{label} : </span>
                      <span className="min-w-0 flex-1 text-ink-800">{l.title}</span>
                      {l.freePreview && (
                        <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-200">
                          Aperçu gratuit
                        </span>
                      )}
                      <span className="w-14 shrink-0 text-right tabular-nums text-xs text-ink-500">{l.durationMin} min</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
