import { CheckCircle2, ChevronLeft, ChevronRight, ListTree, Lock, MessageCircleQuestion, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { paths, type LessonContent, type Quiz } from "@shared/models";
import { CourseOutline } from "~/components/app/CourseOutline";
import { LESSON_TYPE_LABEL, LessonTypeIcon } from "~/components/app/CourseVisuals";
import { isValidId, progressPercent, saveProgress, useAccess, useCourseOutline, useProgress } from "~/components/app/data";
import { LessonResources } from "~/components/app/LessonResources";
import { PageError, PageLoading, PageNotFound } from "~/components/app/PageState";
import { ProgressBar } from "~/components/app/ProgressBar";
import { PurchaseCta } from "~/components/app/PurchaseCta";
import { QuizRunner } from "~/components/app/QuizRunner";
import { Markdown } from "~/components/Markdown";
import { ProtectedVideoPlayer } from "~/components/player/ProtectedVideoPlayer";
import { Alert, Badge, Button, ButtonLink, cx, EmptyState, formatDuration, Spinner } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { useAuth } from "~/lib/auth";
import { useDocument } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Leçon");

export default function LessonPage() {
  const params = useParams();
  const courseId = isValidId(params.courseId) ? params.courseId : null;
  const lessonId = isValidId(params.lessonId) ? params.lessonId : null;
  const { user } = useAuth();
  const outline = useCourseOutline(courseId);
  const access = useAccess();
  const progress = useProgress(courseId);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const ordered = useMemo(() => outline.groups.flatMap((g) => g.lessons), [outline.groups]);
  const index = ordered.findIndex((l) => l.id === lessonId);
  const lesson = index >= 0 ? ordered[index] : undefined;
  const prev = index > 0 ? ordered[index - 1] : undefined;
  const next = index >= 0 && index < ordered.length - 1 ? ordered[index + 1] : undefined;

  const hasAccess = courseId ? access.hasCourse(courseId) : false;
  const canView = !!lesson && (hasAccess || lesson.freePreview);

  const content = useDocument<LessonContent>(canView && courseId && lessonId ? paths.lessonContent(courseId, lessonId) : null);
  const quiz = useDocument<Quiz>(canView && lesson?.type === "quiz" && courseId && lessonId ? paths.quiz(courseId, lessonId) : null);

  const completed = useMemo(() => new Set(progress.data?.completedLessons ?? []), [progress.data]);
  const isDone = !!lessonId && completed.has(lessonId);
  const docExists = !!progress.data;
  const docExistsRef = useRef(docExists);
  docExistsRef.current = docExists;

  // Focus sur le titre à chaque changement de leçon (navigation au clavier / lecteur d'écran).
  useEffect(() => {
    setMarkError(null);
    setOutlineOpen(false);
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [lessonId]);

  // Mémorise la dernière leçon ouverte (carte « Continuer » du tableau de bord).
  const touched = useRef<string | null>(null);
  useEffect(() => {
    if (!user || !courseId || !lessonId || !canView || progress.loading) return;
    if (touched.current === lessonId || progress.data?.lastLessonId === lessonId) return;
    touched.current = lessonId;
    saveProgress(user.uid, courseId, { lessonId, docExists }).catch((e) => console.warn("Progression non enregistrée", e));
  }, [user, courseId, lessonId, canView, progress.loading, progress.data?.lastLessonId, docExists]);

  const write = useCallback(
    (opts: { complete?: boolean; position?: number }) => {
      if (!user || !courseId || !lessonId) return Promise.resolve();
      return saveProgress(user.uid, courseId, { lessonId, docExists: docExistsRef.current, ...opts });
    },
    [user, courseId, lessonId],
  );

  const onPosition = useCallback((s: number) => void write({ position: s }).catch((e) => console.warn("Position non enregistrée", e)), [write]);
  const onVideoComplete = useCallback((s: number) => void write({ complete: true, position: s }).catch((e) => console.warn("Progression non enregistrée", e)), [write]);

  async function markDone() {
    setMarking(true);
    setMarkError(null);
    try {
      await write({ complete: true });
    } catch (err) {
      setMarkError(errorMessage(err));
    } finally {
      setMarking(false);
    }
  }

  if (!courseId || !lessonId) return <PageNotFound title="Leçon introuvable" action={<ButtonLink to="/app">Mes formations</ButtonLink>} />;
  if (outline.loading || access.loading) return <PageLoading />;
  if (!outline.course || !lesson)
    return (
      <PageNotFound
        title="Leçon introuvable"
        description="Cette leçon n'existe pas ou n'est plus disponible."
        action={<ButtonLink to={outline.course ? `/app/formations/${courseId}` : "/app"}>Retour</ButtonLink>}
      />
    );
  if (outline.error) return <PageError />;

  const course = outline.course;
  const total = course.lessonCount || ordered.length;
  const pct = progressPercent(completed.size, total);

  const sidebar = (
    <div className="space-y-4">
      <div>
        <Link to={`/app/formations/${courseId}`} className="font-display text-lg leading-snug font-semibold text-ink-900 hover:text-brand-700">
          {course.title}
        </Link>
        {hasAccess && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-xs text-ink-500">
              <span>Progression</span>
              <span className="font-semibold text-ink-700">{pct} %</span>
            </div>
            <ProgressBar value={pct} />
          </div>
        )}
      </div>
      <CourseOutline courseId={courseId} groups={outline.groups} completed={completed} hasAccess={hasAccess} currentLessonId={lessonId} dense onNavigate={() => setOutlineOpen(false)} />
    </div>
  );

  return (
    <div className="container-page py-6 sm:py-8">
      <div className="lg:grid lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-8">
        {/* Plan du cours : barre latérale (desktop) / panneau repliable (mobile) */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pr-1 pb-6">{sidebar}</div>
        </aside>

        <div className="mb-4 lg:hidden">
          <Button variant="secondary" size="sm" onClick={() => setOutlineOpen((v) => !v)} aria-expanded={outlineOpen} aria-controls="plan-mobile">
            {outlineOpen ? <X className="size-4" aria-hidden /> : <ListTree className="size-4" aria-hidden />}
            Plan du cours
          </Button>
          <div id="plan-mobile" hidden={!outlineOpen} className="mt-3 rounded-2xl bg-ink-50 p-4">
            {sidebar}
          </div>
        </div>

        <main className="min-w-0">
          <nav aria-label="Fil d'Ariane" className="mb-3 text-sm text-ink-500">
            <Link to={`/app/formations/${courseId}`} className="inline-flex items-center gap-1 hover:text-ink-800">
              <ChevronLeft className="size-4" aria-hidden />
              {course.title}
            </Link>
          </nav>
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-500">
            <LessonTypeIcon type={lesson.type} />
            <span>{LESSON_TYPE_LABEL[lesson.type]}</span>
            {lesson.durationSec > 0 && <span>· {formatDuration(lesson.durationSec)}</span>}
            {lesson.freePreview && !hasAccess && <Badge tone="brand">Aperçu gratuit</Badge>}
            {isDone && (
              <Badge tone="brand">
                <CheckCircle2 className="size-3.5" aria-hidden /> Terminée
              </Badge>
            )}
          </div>
          <h1 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-2xl font-semibold text-ink-900 outline-none sm:text-3xl">
            {lesson.title}
          </h1>

          <div className="mt-6 space-y-6">
            {!canView ? (
              <div className="space-y-4">
                <div className="flex aspect-video flex-col items-center justify-center rounded-2xl bg-ink-100 text-center text-ink-600">
                  <Lock className="size-8" aria-hidden />
                  <p className="mt-2 font-medium">Cette leçon fait partie de la formation complète.</p>
                </div>
                <PurchaseCta courseId={courseId} courseTitle={course.title} />
              </div>
            ) : (
              <>
                {lesson.type === "video" &&
                  (progress.loading ? (
                    <div className="flex aspect-video items-center justify-center rounded-2xl bg-black">
                      <Spinner className="size-8 text-white" />
                    </div>
                  ) : (
                    <ProtectedVideoPlayer
                      key={`${courseId}/${lessonId}`}
                      courseId={courseId}
                      lessonId={lessonId}
                      title={lesson.title}
                      startAt={progress.data?.positions?.[lessonId] ?? 0}
                      completed={isDone}
                      onPosition={onPosition}
                      onComplete={onVideoComplete}
                    />
                  ))}

                {lesson.type === "quiz" &&
                  (quiz.loading ? (
                    <PageLoading label="Chargement du quiz…" />
                  ) : quiz.data && quiz.data.questions?.length ? (
                    <QuizRunner key={lessonId} courseId={courseId} lessonId={lessonId} quiz={quiz.data} onPassed={() => void write({ complete: true }).catch(() => {})} />
                  ) : (
                    <EmptyState title="Quiz bientôt disponible" description="Les questions de ce quiz sont en cours de préparation." />
                  ))}

                {content.loading ? (
                  lesson.type === "text" && <PageLoading label="Chargement de la leçon…" />
                ) : content.error ? (
                  <Alert tone="error">Impossible de charger le contenu de cette leçon. Réessayez dans un instant.</Alert>
                ) : content.data?.body ? (
                  <article className={cx(lesson.type === "text" ? "rounded-2xl bg-white p-6 ring-1 ring-ink-100 sm:p-8" : "")}>
                    <Markdown>{content.data.body}</Markdown>
                  </article>
                ) : (
                  lesson.type === "text" && <EmptyState title="Contenu bientôt disponible" />
                )}

                {content.data?.resources?.length ? <LessonResources courseId={courseId} resources={content.data.resources} /> : null}
              </>
            )}

            {/* Barre d'actions */}
            <div className="flex flex-col gap-4 border-t border-ink-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="order-2 flex gap-2 sm:order-1">
                {prev ? (
                  <ButtonLink to={`/app/formations/${courseId}/${prev.id}`} variant="secondary" size="sm" aria-label={`Leçon précédente : ${prev.title}`}>
                    <ChevronLeft className="size-4" aria-hidden />
                    Précédente
                  </ButtonLink>
                ) : (
                  <span />
                )}
                {next && (
                  <ButtonLink to={`/app/formations/${courseId}/${next.id}`} variant="secondary" size="sm" aria-label={`Leçon suivante : ${next.title}`}>
                    Suivante
                    <ChevronRight className="size-4" aria-hidden />
                  </ButtonLink>
                )}
              </div>
              {canView && lesson.type !== "quiz" && (
                <div className="order-1 sm:order-2" aria-live="polite">
                  {isDone ? (
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700">
                      <CheckCircle2 className="size-5" aria-hidden />
                      Leçon terminée
                    </span>
                  ) : (
                    <Button onClick={markDone} loading={marking}>
                      <CheckCircle2 className="size-4" aria-hidden />
                      Marquer comme terminé
                    </Button>
                  )}
                </div>
              )}
            </div>
            {markError && <Alert tone="error">{markError}</Alert>}

            {canView && (
              <div className="flex items-start gap-3 rounded-2xl bg-ink-50 p-5 text-sm">
                <MessageCircleQuestion className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
                <p className="text-ink-700">
                  Un point n'est pas clair ?{" "}
                  <Link to={`/forum/nouveau?courseId=${encodeURIComponent(courseId)}`} className="font-semibold text-brand-700 hover:underline">
                    Poser une question sur le forum
                  </Link>
                </p>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
