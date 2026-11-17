/**
 * Panneau latéral du lecteur, à onglets : Retranscription · Slides · Ressources · Questions.
 * Onglets ARIA (flèches gauche/droite, Début/Fin), panneaux défilants indépendamment de la page.
 */
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { CheckCircle2, ExternalLink, MessageSquarePlus, MessagesSquare } from "lucide-react";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router";
import type { DeckTheme } from "@shared/deck";
import { paths, type ForumThread, type LessonContent } from "@shared/models";
import { LessonResources } from "~/components/app/LessonResources";
import { DeckStage, SlideView, slideTitle, type SlideWithId } from "~/components/deck";
import { useComputeForumAccess } from "~/components/forum/access";
import { Markdown } from "~/components/Markdown";
import { formatClock } from "~/components/player/store";
import { ButtonLink, cx, EmptyState, Spinner, timeAgo } from "~/components/ui";
import { db } from "~/lib/firebase";
import { useQuery } from "~/lib/firestore-hooks";

export type PanelTab = "transcript" | "slides" | "resources" | "questions";

const LABELS: Record<PanelTab, string> = {
  transcript: "Retranscription",
  slides: "Slides",
  resources: "Ressources",
  questions: "Questions",
};

export function SidePanel({ tabs, active, onChange, render }: { tabs: PanelTab[]; active: PanelTab; onChange: (t: PanelTab) => void; render: (t: PanelTab) => ReactNode }) {
  const base = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const current = tabs.includes(active) ? active : tabs[0]!;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const i = tabs.indexOf(current);
    let n = -1;
    if (e.key === "ArrowRight") n = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = tabs.length - 1;
    if (n < 0) return;
    e.preventDefault();
    onChange(tabs[n]!);
    listRef.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[n]?.focus();
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl bg-white ring-1 ring-ink-100">
      <div ref={listRef} role="tablist" aria-label="Compléments de la leçon" className="flex shrink-0 overflow-x-auto border-b border-ink-100" onKeyDown={onKeyDown}>
        {tabs.map((t) => (
          <button
            key={t}
            id={`${base}-tab-${t}`}
            type="button"
            role="tab"
            aria-selected={t === current}
            aria-controls={`${base}-panel-${t}`}
            tabIndex={t === current ? 0 : -1}
            onClick={() => onChange(t)}
            className={cx(
              "relative shrink-0 px-3 py-3 text-sm font-semibold whitespace-nowrap transition-colors xl:px-3.5",
              t === current ? "text-ink-900" : "text-ink-500 hover:text-ink-800",
            )}
          >
            {LABELS[t]}
            {t === current && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand-600" aria-hidden />}
          </button>
        ))}
      </div>
      <div id={`${base}-panel-${current}`} role="tabpanel" aria-labelledby={`${base}-tab-${current}`} className="min-h-0 flex-1 overflow-hidden" tabIndex={-1}>
        {render(current)}
      </div>
    </div>
  );
}

/* ── Slides ── */

export interface SlideItem {
  slide: SlideWithId;
  /** Index transmis à onSelect (position dans le support). */
  index: number;
  /** Instant de première apparition dans la vidéo, si synchronisée. */
  t: number | null;
}

export function SlidesTab({ items, theme, currentIndex, onSelect }: { items: SlideItem[]; theme: DeckTheme; currentIndex: number; onSelect: (item: SlideItem) => void }) {
  if (!items.length)
    return (
      <div className="p-4">
        <EmptyState title="Aucune slide" description="Le support de cette leçon n'est pas encore disponible." />
      </div>
    );
  return (
    <div className="h-full overflow-y-auto p-3" data-scroll-box="">
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
        {items.map((it) => {
          const current = it.index === currentIndex;
          const title = slideTitle(it.slide, it.index);
          return (
            <li key={it.slide.id}>
              <button
                type="button"
                onClick={() => onSelect(it)}
                aria-current={current ? "true" : undefined}
                aria-label={`Slide ${it.index + 1} : ${title}${it.t !== null ? ` (à ${formatClock(it.t)})` : ""}`}
                className={cx("group block w-full text-left", "focus-visible:outline-none")}
              >
                <span
                  className={cx(
                    "block overflow-hidden rounded-md ring-1 transition group-hover:ring-2 group-focus-visible:ring-2 group-focus-visible:ring-brand-500",
                    current ? "ring-2 ring-brand-600" : "ring-ink-200 group-hover:ring-ink-300",
                  )}
                >
                  <DeckStage>
                    <SlideView slide={it.slide} theme={theme} mode="thumb" />
                  </DeckStage>
                </span>
                <span className="mt-1 flex items-baseline gap-1.5 text-xs">
                  <span className={cx("font-semibold tabular-nums", current ? "text-brand-700" : "text-ink-500")}>{it.index + 1}.</span>
                  <span className="min-w-0 flex-1 truncate text-ink-700">{title}</span>
                  {it.t !== null && <span className="shrink-0 text-ink-400 tabular-nums">{formatClock(it.t)}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ── Ressources ── */

export function ResourcesTab({ courseId, content, loading, showBody }: { courseId: string; content: LessonContent | null; loading: boolean; showBody: boolean }) {
  if (loading)
    return (
      <div className="flex justify-center p-8">
        <Spinner className="size-6 text-ink-400" />
      </div>
    );
  const body = showBody ? content?.body?.trim() : "";
  const hasResources = !!content?.resources?.length;
  if (!body && !hasResources)
    return (
      <div className="p-4">
        <EmptyState title="Aucune ressource" description="Cette leçon ne comporte pas de document complémentaire." />
      </div>
    );
  return (
    <div className="h-full space-y-4 overflow-y-auto p-4" data-scroll-box="">
      {body && (
        <section aria-labelledby="notes-lecon">
          <h2 id="notes-lecon" className="mb-2 text-sm font-semibold text-ink-900">
            Notes de la leçon
          </h2>
          <Markdown className="prose-content text-sm">{body}</Markdown>
        </section>
      )}
      {hasResources && <LessonResources courseId={courseId} resources={content!.resources} />}
    </div>
  );
}

/* ── Questions (forum de la formation) ── */

export function QuestionsTab({ courseId }: { courseId: string }) {
  const access = useComputeForumAccess();
  const canRead = !access.loading && access.canRead;
  const { data: threads, loading, error } = useQuery<ForumThread>(
    () =>
      canRead
        ? query(collection(db(), paths.threads()), where("courseId", "==", courseId), where("hidden", "==", false), orderBy("lastPostAt", "desc"), limit(15))
        : null,
    [courseId, canRead],
  );
  const newLink = `/forum/nouveau?courseId=${encodeURIComponent(courseId)}`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-ink-100 p-3">
        <p className="text-xs text-ink-600">Les questions des élèves sur cette formation.</p>
        {access.canWrite && (
          <ButtonLink to={newLink} size="sm" variant="secondary" className="shrink-0">
            <MessageSquarePlus className="size-4" aria-hidden />
            Poser une question
          </ButtonLink>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" data-scroll-box="">
        {access.loading || (canRead && loading) ? (
          <div className="flex justify-center p-8">
            <Spinner className="size-6 text-ink-400" />
          </div>
        ) : !canRead ? (
          <div className="p-4">
            <EmptyState
              title="Forum réservé"
              description={
                access.readDenial === "unverified"
                  ? "Vérifiez votre adresse email pour accéder au forum."
                  : access.readDenial === "banned"
                    ? "Votre compte ne peut pas accéder au forum."
                    : "Le forum est réservé aux élèves inscrits à une formation."
              }
            />
          </div>
        ) : error ? (
          <p className="p-4 text-sm text-ink-600">Impossible de charger les questions pour le moment.</p>
        ) : !threads.length ? (
          <div className="p-4">
            <EmptyState
              title="Aucune question pour l'instant"
              description="Un point n'est pas clair ? Soyez le premier à poser votre question."
              action={
                access.canWrite ? (
                  <ButtonLink to={newLink} size="sm">
                    <MessageSquarePlus className="size-4" aria-hidden />
                    Poser une question
                  </ButtonLink>
                ) : undefined
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-ink-100">
            {threads.map((t) => (
              <li key={t.id}>
                <Link to={`/forum/t/${t.id}`} className="block px-4 py-3 hover:bg-ink-50">
                  <span className="flex items-start gap-2">
                    {t.acceptedPostId ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" aria-label="Résolu" />
                    ) : (
                      <MessagesSquare className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                    )}
                    <span className="min-w-0">
                      <span className="block text-sm leading-snug font-semibold text-ink-900">{t.title}</span>
                      <span className="mt-0.5 block text-xs text-ink-500">
                        {Math.max(0, (t.postCount ?? 1) - 1)} réponse{(t.postCount ?? 1) - 1 > 1 ? "s" : ""} · {timeAgo(t.lastPostAt)}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {canRead && threads.length > 0 && (
        <div className="border-t border-ink-100 p-3 text-right">
          <Link to="/forum" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
            Tout le forum
            <ExternalLink className="size-3" aria-hidden />
          </Link>
        </div>
      )}
    </div>
  );
}
