import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Badge, cx, formatDuration } from "~/components/ui";
import { groupProgress, isLessonUnlocked } from "@shared/progression";
import { LessonStatusIcon, LESSON_TYPE_LABEL } from "./CourseVisuals";
import type { LessonGroup } from "./data";
import { ProgressRing } from "./ProgressRing";

interface OutlineProps {
  courseId: string;
  groups: LessonGroup[];
  completed: Set<string>;
  hasAccess: boolean;
  currentLessonId?: string;
  /** Variante compacte (barre latérale d'une leçon). */
  dense?: boolean;
  onNavigate?: () => void;
  /** Phase 3 — exercices : parcours séquentiel (module suivant débloqué quand le précédent est terminé). */
  sequential?: boolean;
  /** Ignore le parcours séquentiel (admin). */
  bypassSequence?: boolean;
}

/** Plan de cours : modules dépliables → leçons (type, durée, terminée, verrouillée). */
export function CourseOutline({ courseId, groups, completed, hasAccess, currentLessonId, dense, onNavigate, sequential, bypassSequence }: OutlineProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className={dense ? "space-y-2" : "space-y-4"}>
      {groups.map((g, gi) => {
        const isOpen = !collapsed.has(g.id);
        const { done, percent } = groupProgress(g, completed);
        const panelId = `module-${g.id}`;
        return (
          <section key={g.id} className={cx("overflow-hidden rounded-xl bg-white ring-1 ring-ink-100", !dense && "shadow-sm")}>
            <h3>
              <button
                type="button"
                onClick={() => toggle(g.id)}
                aria-expanded={isOpen}
                aria-controls={panelId}
                className={cx("flex w-full items-center gap-3 text-left hover:bg-ink-50", dense ? "px-3 py-2.5" : "px-5 py-4")}
              >
                <span className="flex-1">
                  <span className={cx("block text-xs font-semibold tracking-wide text-ink-500 uppercase")}>Module {gi + 1}</span>
                  <span className={cx("block font-semibold text-ink-900", dense ? "text-sm" : "")}>{g.title}</span>
                </span>
                <span className="text-xs text-ink-500 tabular-nums" aria-hidden>
                  {done}/{g.lessons.length}
                </span>
                <ProgressRing value={percent} size={dense ? 28 : 36} label={`Avancement du module ${gi + 1}`} />
                <ChevronDown className={cx("size-4 text-ink-400 transition-transform", isOpen && "rotate-180")} aria-hidden />
              </button>
            </h3>
            <ol id={panelId} hidden={!isOpen} className="border-t border-ink-100">
              {g.lessons.map((l) => {
                const locked = !hasAccess && !l.freePreview;
                const current = l.id === currentLessonId;
                const sequenceLocked = hasAccess && !isLessonUnlocked({ sequential, groups, completed, lessonId: l.id, bypass: bypassSequence });
                const rowClass = cx(
                  "flex items-center gap-3 border-l-2 transition-colors",
                  dense ? "px-3 py-2 text-sm" : "px-5 py-3",
                  current ? "border-brand-600 bg-brand-50/70" : "border-transparent",
                );
                const content = (
                  <>
                    <LessonStatusIcon type={l.type} done={completed.has(l.id)} locked={locked || sequenceLocked} />
                    <span className={cx("min-w-0 flex-1", current ? "font-semibold text-ink-900" : sequenceLocked ? "text-ink-500" : "text-ink-800")}>
                      <span className="block truncate">{l.title}</span>
                      {!dense && (
                        <span className="block text-xs text-ink-500">{sequenceLocked ? "Terminez le module précédent pour y accéder" : LESSON_TYPE_LABEL[l.type]}</span>
                      )}
                    </span>
                    {l.freePreview && !hasAccess && <Badge tone="brand">Aperçu</Badge>}
                    {/* Phase 2 — éditeur : leçons non publiées listées pour l'admin uniquement. */}
                    {l.published === false && <Badge tone="gold">Non publiée</Badge>}
                    {l.durationSec > 0 && <span className="shrink-0 text-xs text-ink-500 tabular-nums">{formatDuration(l.durationSec)}</span>}
                  </>
                );
                return (
                  <li key={l.id}>
                    {sequenceLocked ? (
                      <div className={cx(rowClass, "cursor-not-allowed")} aria-disabled="true" title="Terminez le module précédent pour y accéder">
                        {content}
                      </div>
                    ) : (
                      <Link
                        to={`/app/formations/${courseId}/${l.id}`}
                        onClick={onNavigate}
                        aria-current={current ? "page" : undefined}
                        className={cx(rowClass, !current && "hover:bg-ink-50")}
                      >
                        {content}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
