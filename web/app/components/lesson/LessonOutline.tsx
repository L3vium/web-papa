/**
 * Sommaire compact du lecteur : modules repliables avec progression par module, leçon courante
 * mise en évidence (et ramenée dans la zone visible).
 */
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { LessonStatusIcon, LESSON_TYPE_LABEL } from "~/components/app/CourseVisuals";
import type { LessonGroup } from "~/components/app/data";
import { isLessonUnlocked } from "@shared/progression";
import { cx, formatDuration } from "~/components/ui";

interface Props {
  courseId: string;
  groups: LessonGroup[];
  completed: Set<string>;
  hasAccess: boolean;
  currentLessonId: string;
  onNavigate?: () => void;
  /** Parcours séquentiel : un module s'ouvre quand le précédent est terminé. */
  sequential?: boolean;
  bypassSequence?: boolean;
}

export function LessonOutline({ courseId, groups, completed, hasAccess, currentLessonId, onNavigate, sequential, bypassSequence }: Props) {
  const currentGroup = groups.find((g) => g.lessons.some((l) => l.id === currentLessonId))?.id;
  const [open, setOpen] = useState<Set<string>>(() => new Set(currentGroup ? [currentGroup] : groups.map((g) => g.id)));
  const currentRef = useRef<HTMLAnchorElement>(null);

  // Ouvre le module de la leçon courante à chaque changement de leçon.
  useEffect(() => {
    if (currentGroup) setOpen((s) => (s.has(currentGroup) ? s : new Set(s).add(currentGroup)));
  }, [currentGroup]);
  useEffect(() => {
    // Défilement du seul conteneur du sommaire (jamais de la page).
    const link = currentRef.current;
    const box = link?.closest<HTMLElement>("[data-scroll-box]");
    if (!link || !box) return;
    const top = link.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 60) box.scrollTop = Math.max(0, top - box.clientHeight / 3);
  }, [currentLessonId]);

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <nav aria-label="Sommaire de la formation" className="divide-y divide-ink-100">
      {groups.map((g, gi) => {
        const isOpen = open.has(g.id);
        const done = g.lessons.filter((l) => completed.has(l.id)).length;
        const pct = g.lessons.length ? Math.round((done / g.lessons.length) * 100) : 0;
        const panelId = `outline-${g.id}`;
        const dur = g.lessons.reduce((s, l) => s + (l.durationSec || 0), 0);
        return (
          <section key={g.id}>
            <h3>
              <button
                type="button"
                onClick={() => toggle(g.id)}
                aria-expanded={isOpen}
                aria-controls={panelId}
                className="flex w-full items-start gap-2 px-3 py-3 text-left hover:bg-ink-50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-semibold tracking-wide text-ink-500 uppercase">Module {gi + 1}</span>
                  <span className="block text-sm leading-snug font-semibold text-ink-900">{g.title}</span>
                  <span className="mt-1.5 flex items-center gap-2 text-[11px] text-ink-500">
                    <span
                      className="h-1 flex-1 overflow-hidden rounded-full bg-ink-100"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pct}
                      aria-label={`Progression du module ${gi + 1}`}
                    >
                      <span className="block h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {done}/{g.lessons.length}
                      {dur > 0 && ` · ${formatDuration(dur)}`}
                    </span>
                  </span>
                </span>
                <ChevronDown className={cx("mt-1 size-4 shrink-0 text-ink-400 transition-transform", isOpen && "rotate-180")} aria-hidden />
              </button>
            </h3>
            <ol id={panelId} hidden={!isOpen} className="pb-2">
              {g.lessons.map((l) => {
                const locked =
                  (!hasAccess && !l.freePreview) ||
                  (hasAccess && !isLessonUnlocked({ sequential, groups, completed, lessonId: l.id, bypass: bypassSequence }));
                const current = l.id === currentLessonId;
                return (
                  <li key={l.id}>
                    <Link
                      ref={current ? currentRef : undefined}
                      to={`/app/formations/${courseId}/${l.id}`}
                      onClick={onNavigate}
                      aria-current={current ? "page" : undefined}
                      className={cx(
                        "flex items-start gap-2.5 border-l-[3px] py-2 pr-3 pl-3 text-sm transition-colors",
                        current ? "border-brand-600 bg-brand-50/80" : "border-transparent hover:bg-ink-50",
                      )}
                    >
                      <span className="mt-0.5">
                        <LessonStatusIcon type={l.type} done={completed.has(l.id)} locked={locked} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cx("block leading-snug", current ? "font-semibold text-ink-900" : "text-ink-800")}>{l.title}</span>
                        <span className="mt-0.5 block text-xs text-ink-500">
                          {LESSON_TYPE_LABEL[l.type]}
                          {l.durationSec > 0 && ` · ${formatDuration(l.durationSec)}`}
                          {l.freePreview && !hasAccess && " · Aperçu gratuit"}
                          {/* Phase 2 — éditeur : visible par l'admin uniquement. */}
                          {l.published === false && <span className="font-semibold text-gold-600"> · Non publiée</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </nav>
  );
}
