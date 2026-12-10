/**
 * Lecteur de leçon (façon Udemy, sobre) :
 *  - à gauche : sommaire repliable avec progression par module ;
 *  - au centre : la scène, selon le type et la mise en page de la leçon (vidéo, vidéo + slides
 *    synchronisées, voix + slides, support interactif, lecture, quiz) ;
 *  - à droite (sous la scène sur mobile) : Retranscription · Slides · Ressources · Questions.
 * `?t=123` démarre la vidéo à 123 s (liens de l'analyse d'audience).
 */
import { CheckCircle2, ChevronLeft, ChevronRight, ListTree, Lock, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { draftTargets, overlayDoc } from "@shared/drafts";
import { paths, type Lesson, type LessonContent, type Quiz } from "@shared/models";
import { isLessonUnlocked } from "@shared/progression";
import { LESSON_TYPE_LABEL, LessonTypeIcon } from "~/components/app/CourseVisuals";
import { Dialog } from "~/components/app/Dialog";
import { isValidId, progressPercent, saveProgress, useProgress } from "~/components/app/data";
import { PageError, PageLoading, PageNotFound } from "~/components/app/PageState";
import { ProgressBar } from "~/components/app/ProgressBar";
import { PurchaseCta } from "~/components/app/PurchaseCta";
import { QuizRunner } from "~/components/app/QuizRunner";
import { chaptersFromCues, cueAt, firstCueTime, sortCues, useDeck, useDeckLearnerData, type DeckPosition } from "~/components/deck";
import { CourseFinished, NextLessonCountdown } from "~/components/lesson/EndOfVideo";
import { LessonOutline } from "~/components/lesson/LessonOutline";
import { QuestionsTab, ResourcesTab, SidePanel, SlidesTab, type PanelTab, type SlideItem } from "~/components/lesson/SidePanel";
import { SlidesLesson } from "~/components/lesson/SlidesLesson";
import { BROWSE_ALL_STEPS, SyncedDeck } from "~/components/lesson/SyncedDeck";
import { TranscriptTab } from "~/components/lesson/TranscriptTab";
import {
  EditableMarkdown,
  EditableText,
  EditSessionProvider,
  LazyEditBar,
  LazyLessonOverlays,
  LazyLessonSync,
  LazyLessonToolbar,
  useCourseView,
  useEditSession,
  type EditOp,
  type LessonTool,
} from "~/components/edit";
import { Markdown } from "~/components/Markdown";
import { ProtectedVideoPlayer } from "~/components/player/ProtectedVideoPlayer";
import { PlayerStore, usePlayer } from "~/components/player/store";
import { Alert, Badge, Button, ButtonLink, cx, EmptyState, formatDuration, Spinner } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { DIRECT_EDITS } from "~/lib/edit-config";
import { youtubeEmbedUrl } from "~/lib/youtube";
import { useAuth } from "~/lib/auth";
import { useDocument, type WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Leçon");

const OUTLINE_KEY = "fc.outlineOpen";

function initialOutlineOpen(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const saved = localStorage.getItem(OUTLINE_KEY);
    if (saved === "1" || saved === "0") return saved === "1";
  } catch {
    /* préférence indisponible */
  }
  return window.matchMedia?.("(min-width: 1536px)").matches ?? true;
}

/** Phase 2 — éditeur : document complet d'une leçon modifiée (les brouillons contiennent le document entier). */
function lessonSet(l: WithId<Lesson>, patch: Partial<Lesson>): EditOp {
  const { id, ...data } = l;
  return { target: draftTargets.lesson(id), op: "set", data: { ...data, ...patch } };
}

export default function LessonPage() {
  const params = useParams();
  const courseId = isValidId(params.courseId) ? params.courseId : null;
  const lessonId = isValidId(params.lessonId) ? params.lessonId : null;
  // Phase 2 — éditeur : contenu publié, ou vue admin (leçons non publiées, brouillons en mode édition).
  const view = useCourseView(courseId);
  if (!courseId || !lessonId) return <PageNotFound title="Leçon introuvable" action={<ButtonLink to="/app">Mes formations</ButtonLink>} />;
  return (
    <EditSessionProvider courseId={courseId} course={view.liveCourse} lessons={view.lessons} drafts={view.drafts} enabled={view.editing}>
      <LessonView courseId={courseId} lessonId={lessonId} view={view} />
      {view.access.isStaff && !view.loading && view.liveCourse && (
        <Suspense fallback={null}>
          <LazyEditBar courseId={courseId} status={view.liveCourse.status} />
        </Suspense>
      )}
    </EditSessionProvider>
  );
}

function LessonView({ courseId, lessonId, view }: { courseId: string; lessonId: string; view: ReturnType<typeof useCourseView> }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const outline = view;
  const access = view.access;
  const session = useEditSession();
  const [tool, setTool] = useState<LessonTool | null>(null);
  const progress = useProgress(courseId);
  const [outlineOpen, setOutlineOpen] = useState(initialOutlineOpen);
  const [mobileOutline, setMobileOutline] = useState(false);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const ordered = useMemo(() => outline.groups.flatMap((g) => g.lessons), [outline.groups]);
  const index = ordered.findIndex((l) => l.id === lessonId);
  const lesson = index >= 0 ? ordered[index] : undefined;
  const prev = index > 0 ? ordered[index - 1] : undefined;
  const next = index >= 0 && index < ordered.length - 1 ? ordered[index + 1] : undefined;

  const hasAccess = courseId ? access.hasCourse(courseId) : false;
  const completed = useMemo(() => new Set(progress.data?.completedLessons ?? []), [progress.data]);
  // Parcours séquentiel (phase 3) : le module doit suivre un module entièrement terminé (admins exemptés).
  const sequenceLocked =
    !!lesson &&
    hasAccess &&
    !isLessonUnlocked({ sequential: outline.course?.sequential, groups: outline.groups, completed, lessonId: lesson.id, bypass: access.isStaff });
  // On n'attend la progression que si elle conditionne l'accès (parcours séquentiel).
  const waitingSequence = hasAccess && !!outline.course?.sequential && !access.isStaff && progress.loading;
  const canView = !!lesson && (hasAccess || lesson.freePreview) && !sequenceLocked && !waitingSequence;
  const isVideo = lesson?.type === "video";
  const isSlides = lesson?.type === "slides";
  const wantsDeck = canView && (isSlides || (isVideo && !!lesson?.hasDeck));
  const wantsQuiz = canView && (lesson?.type === "quiz" || (isVideo && !!lesson?.hasExercise));

  const content = useDocument<LessonContent>(canView && courseId && lessonId ? paths.lessonContent(courseId, lessonId) : null);
  const quiz = useDocument<Quiz>(wantsQuiz && courseId && lessonId ? paths.quiz(courseId, lessonId) : null);
  const deck = useDeck(courseId, lessonId, wantsDeck, { drafts: view.editing ? view.drafts : undefined });
  // Phase 2 — éditeur : contenu et quiz vus avec leurs brouillons en mode édition.
  const contentData = view.editing ? overlayDoc<LessonContent>(content.data, view.drafts.get(draftTargets.content(lessonId))) : content.data;
  const quizData = view.editing ? overlayDoc<Quiz>(quiz.data, view.drafts.get(draftTargets.quiz(lessonId))) : quiz.data;
  const learner = useDeckLearnerData(wantsDeck ? courseId : null, lessonId);

  // État du lecteur, partagé avec la retranscription et les slides (recréé à chaque leçon).
  const store = useMemo(() => new PlayerStore(), [lessonId]); // eslint-disable-line react-hooks/exhaustive-deps
  const cues = useMemo(() => sortCues(lesson?.cues), [lesson?.cues]);
  const chapters = useMemo(() => (isVideo && cues.length && deck.slides.length ? chaptersFromCues(cues, deck.slides) : []), [isVideo, cues, deck.slides]);
  const deckReady = deck.slides.length > 0;
  const layout = isVideo && lesson?.layout && lesson.layout !== "talking-head" && deckReady ? lesson.layout : "talking-head";

  const [browse, setBrowse] = useState<DeckPosition | null>(null);
  const [slidePos, setSlidePos] = useState<DeckPosition>({ slide: 0, step: 0 });
  const [tab, setTab] = useState<PanelTab>("transcript");
  const [endState, setEndState] = useState<"countdown" | "finished" | null>(null);
  const [exerciseOpen, setExerciseOpen] = useState(false);

  const tParam = searchParams.get("t");
  const linkStart = tParam !== null && /^\d{1,6}$/.test(tParam) ? Number(tParam) : null;

  const isDone = !!lessonId && completed.has(lessonId);
  const docExists = !!progress.data;
  const docExistsRef = useRef(docExists);
  docExistsRef.current = docExists;

  // Changement de leçon : réinitialisations + focus sur le titre (clavier / lecteur d'écran).
  useEffect(() => {
    setMarkError(null);
    setMobileOutline(false);
    setBrowse(null);
    setSlidePos({ slide: 0, step: 0 });
    setEndState(null);
    setExerciseOpen(false);
    setTool(null);
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [lessonId]);

  // « Modifier le support » depuis le programme : ?editer=support ouvre l'éditeur de slides.
  const openParam = searchParams.get("editer");
  const editing = !!session;
  useEffect(() => {
    if (!editing || openParam !== "support") return;
    setTool("deck");
    setSearchParams(
      (p) => {
        p.delete("editer");
        return p;
      },
      { replace: true },
    );
  }, [editing, openParam, setSearchParams]);

  useEffect(() => {
    setTab(lesson?.type === "video" && !DIRECT_EDITS ? "transcript" : lesson?.type === "slides" ? "slides" : "resources");
  }, [lessonId, lesson?.type]);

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

  const doneRef = useRef(isDone);
  doneRef.current = isDone;
  const onSlidesEnd = useCallback(() => {
    if (!doneRef.current) void write({ complete: true }).catch((e) => console.warn("Progression non enregistrée", e));
  }, [write]);

  // Fin de vidéo : exercice (s'il existe) ou enchaînement sur la leçon suivante.
  const hasExercise = isVideo && !!lesson?.hasExercise;
  const onEnded = useCallback(() => {
    if (hasExercise) {
      store.exitFullscreen();
      setExerciseOpen(true);
    } else setEndState(next ? "countdown" : "finished");
  }, [hasExercise, next, store]);
  const ended = usePlayer(store, (s) => s.ended);
  useEffect(() => {
    if (!ended) setEndState(null);
  }, [ended]);

  const syncedSlide = usePlayer(store, (s) => cueAt(cues, s.currentTime)?.slide ?? 0);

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

  function toggleOutline() {
    setOutlineOpen((o) => {
      try {
        localStorage.setItem(OUTLINE_KEY, o ? "0" : "1");
      } catch {
        /* préférence non mémorisée */
      }
      return !o;
    });
  }

  if (!courseId || !lessonId) return <PageNotFound title="Leçon introuvable" action={<ButtonLink to="/app">Mes formations</ButtonLink>} />;
  if (outline.loading || access.loading) return <PageLoading />;
  if (!outline.course || !lesson)
    return (
      <PageNotFound
        title="Leçon introuvable"
        description="Cette leçon n'existe pas ou n'est plus disponible."
        action={<ButtonLink to={outline.course ? `/formations/${courseId}` : "/app"}>Retour</ButtonLink>}
      />
    );
  if (outline.error) return <PageError />;

  const course = outline.course;
  const total = course.lessonCount || ordered.length;
  const pct = progressPercent(completed.size, total);
  const lessonHref = (id: string) => `/app/formations/${courseId}/${id}`;
  const watermark = user ? `${user.email ?? "élève"} · ${user.uid.slice(0, 8)}` : "";

  /* ── Slides : vignettes de l'onglet ── */
  const visibleSlides = deck.slides.filter((s) => !s.hidden);
  const slideItems: SlideItem[] = isSlides
    ? visibleSlides.map((slide, i) => ({ slide, index: i, t: null }))
    : deck.slides.flatMap((slide, i) => (slide.hidden ? [] : [{ slide, index: i, t: firstCueTime(cues, i) }]));
  const currentSlide = isSlides ? slidePos.slide : (browse?.slide ?? syncedSlide);
  function selectSlide(it: SlideItem) {
    if (isSlides) return setSlidePos({ slide: it.index, step: 0 });
    if (it.t !== null) {
      setBrowse(null);
      store.seek(it.t);
    } else if (layout !== "talking-head") setBrowse({ slide: it.index, step: BROWSE_ALL_STEPS });
  }

  const tabs: PanelTab[] = !canView
    ? ["questions"]
    : [...(isVideo && !DIRECT_EDITS ? (["transcript"] as const) : []), ...(wantsDeck ? (["slides"] as const) : []), "resources", "questions"];

  /* ── Scène ── */
  let stage: ReactNode;
  if (sequenceLocked) {
    stage = (
      <EmptyState
        title="Leçon verrouillée"
        description="Cette formation se suit dans l'ordre : terminez le module précédent pour débloquer celui-ci."
        action={<ButtonLink to={`/formations/${courseId}`}>Voir le programme</ButtonLink>}
      />
    );
  } else if (waitingSequence) {
    stage = (
      <div className="flex aspect-video items-center justify-center">
        <Spinner />
      </div>
    );
  } else if (!canView) {
    stage = (
      <div className="space-y-4">
        <div className="flex aspect-video flex-col items-center justify-center rounded-xl bg-ink-100 text-center text-ink-600">
          <Lock className="size-8" aria-hidden />
          <p className="mt-2 font-medium">Cette leçon fait partie de la formation complète.</p>
        </div>
        <PurchaseCta courseId={courseId} courseTitle={course.title} />
      </div>
    );
  } else if (isVideo && DIRECT_EDITS) {
    // Forfait gratuit : vidéo YouTube (non répertoriée) rangée dans le contenu protégé de la leçon.
    const yt = contentData?.youtubeId;
    stage = content.loading ? (
      <div className="flex aspect-video items-center justify-center rounded-xl bg-black">
        <Spinner className="size-8 text-white" />
      </div>
    ) : yt ? (
      <div className="aspect-video overflow-hidden rounded-xl bg-black">
        <iframe
          key={`${courseId}/${lessonId}`}
          src={youtubeEmbedUrl(yt, linkStart ?? 0)}
          title={lesson.title}
          className="size-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    ) : (
      <div className="flex aspect-video flex-col items-center justify-center rounded-xl bg-black text-center text-mute">
        <p className="font-medium text-white">Vidéo bientôt disponible</p>
        {session && <p className="mt-1 text-sm">Ajoutez le lien YouTube dans les réglages de la leçon.</p>}
      </div>
    );
  } else if (isVideo) {
    stage =
      progress.loading || (lesson.hasDeck && deck.loading) ? (
        <div className="flex aspect-video items-center justify-center rounded-xl bg-black">
          <Spinner className="size-8 text-white" />
        </div>
      ) : (
        <ProtectedVideoPlayer
          key={`${courseId}/${lessonId}`}
          courseId={courseId}
          lessonId={lessonId}
          title={lesson.title}
          startAt={linkStart ?? progress.data?.positions?.[lessonId] ?? 0}
          exactStart={linkStart !== null}
          completed={isDone}
          onPosition={onPosition}
          onComplete={onVideoComplete}
          onEnded={onEnded}
          store={store}
          layout={layout}
          chapters={chapters}
          deck={
            layout !== "talking-head" ? (
              <SyncedDeck store={store} slides={deck.slides} theme={deck.theme} cues={cues} learner={learner} browse={browse} onBrowse={setBrowse} />
            ) : undefined
          }
          overlay={
            endState === "countdown" && next ? (
              <NextLessonCountdown href={lessonHref(next.id)} title={next.title} onCancel={() => setEndState(null)} onReplay={() => store.seek(0, { play: true })} />
            ) : endState === "finished" ? (
              <CourseFinished courseHref={`/formations/${courseId}`} onClose={() => setEndState(null)} />
            ) : undefined
          }
        />
      );
  } else if (isSlides) {
    stage = deck.loading ? (
      <div className="flex aspect-video items-center justify-center rounded-xl bg-ink-950">
        <Spinner className="size-8 text-white" />
      </div>
    ) : visibleSlides.length ? (
      <SlidesLesson
        key={lessonId}
        slides={visibleSlides}
        theme={deck.theme}
        learner={learner}
        watermark={watermark}
        position={slidePos}
        onPosition={setSlidePos}
        onReachEnd={onSlidesEnd}
      />
    ) : (
      <EmptyState title="Support bientôt disponible" description="Les slides de cette leçon sont en cours de préparation." />
    );
  } else if (lesson.type === "quiz") {
    stage = quiz.loading ? (
      <PageLoading label="Chargement du quiz…" />
    ) : quizData && quizData.questions?.length ? (
      <QuizRunner key={lessonId} courseId={courseId} lessonId={lessonId} quiz={quizData} onPassed={() => void write({ complete: true }).catch(() => {})} />
    ) : (
      <EmptyState title="Quiz bientôt disponible" description="Les questions de ce quiz sont en cours de préparation." />
    );
  } else {
    stage = content.loading ? (
      <PageLoading label="Chargement de la leçon…" />
    ) : content.error ? (
      <Alert tone="error">Impossible de charger le contenu de cette leçon. Réessayez dans un instant.</Alert>
    ) : session ? (
      <article className="rounded-xl bg-white p-6 ring-1 ring-ink-100 sm:p-8">
        <EditableMarkdown
          value={contentData?.body ?? ""}
          label="Contenu de la leçon"
          placeholder="Rédigez le contenu de la leçon…"
          maxLength={200_000}
          onSave={(body) => {
            const { id: _id, ...rest } = (contentData ?? {}) as LessonContent & { id?: string };
            return session.commit([{ target: draftTargets.content(lessonId), op: "set", data: { ...rest, body, resources: contentData?.resources ?? [] } }]);
          }}
        />
      </article>
    ) : contentData?.body ? (
      <article className="rounded-xl bg-white p-6 ring-1 ring-ink-100 sm:p-8">
        <Markdown>{contentData.body}</Markdown>
      </article>
    ) : (
      <EmptyState title="Contenu bientôt disponible" />
    );
  }

  const outlineBody = (
    <LessonOutline
      courseId={courseId}
      groups={outline.groups}
      completed={completed}
      hasAccess={hasAccess}
      currentLessonId={lessonId}
      onNavigate={() => setMobileOutline(false)}
      sequential={course.sequential}
      bypassSequence={access.isStaff}
    />
  );

  return (
    <div className="mx-auto w-full max-w-[1760px] px-3 py-4 sm:px-5 lg:py-5">
      {/* Barre de formation */}
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <nav aria-label="Fil d'Ariane" className="min-w-0 flex-1 text-sm">
          <Link to={`/formations/${courseId}`} className="inline-flex max-w-full items-center gap-1 font-medium text-ink-600 hover:text-ink-900">
            <ChevronLeft className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{course.title}</span>
          </Link>
        </nav>
        {hasAccess && (
          <div className="flex w-48 items-center gap-2 text-xs text-ink-500">
            <span className="shrink-0">Progression</span>
            <ProgressBar value={pct} />
            <span className="shrink-0 font-semibold text-ink-700 tabular-nums">{pct} %</span>
          </div>
        )}
        <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setMobileOutline((v) => !v)} aria-expanded={mobileOutline} aria-controls="sommaire-mobile">
          {mobileOutline ? <X className="size-4" aria-hidden /> : <ListTree className="size-4" aria-hidden />}
          Sommaire
        </Button>
      </div>

      <div id="sommaire-mobile" hidden={!mobileOutline} className="mb-4 overflow-hidden rounded-xl bg-white ring-1 ring-ink-100 lg:hidden">
        {mobileOutline && outlineBody}
      </div>

      <div className="lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-5 xl:grid-cols-[auto_minmax(0,1fr)_22rem] 2xl:grid-cols-[auto_minmax(0,1fr)_25rem]">
        {/* Sommaire (desktop) */}
        <aside className="hidden lg:row-span-2 lg:block" aria-label="Sommaire">
          <div className={cx("sticky top-20 flex max-h-[calc(100vh-6rem)] flex-col overflow-hidden rounded-xl bg-white ring-1 ring-ink-100", outlineOpen ? "w-[17rem] 2xl:w-[19rem]" : "w-12")}>
            <div className={cx("flex shrink-0 items-center border-b border-ink-100", outlineOpen ? "justify-between px-3 py-2" : "justify-center py-2")}>
              {outlineOpen && <span className="text-sm font-semibold text-ink-900">Sommaire</span>}
              <button
                type="button"
                onClick={toggleOutline}
                className="rounded-md p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900"
                aria-label={outlineOpen ? "Replier le sommaire" : "Déplier le sommaire"}
                aria-expanded={outlineOpen}
                title={outlineOpen ? "Replier le sommaire" : "Déplier le sommaire"}
              >
                {outlineOpen ? <PanelLeftClose className="size-4" aria-hidden /> : <PanelLeftOpen className="size-4" aria-hidden />}
              </button>
            </div>
            {outlineOpen ? (
              <div className="min-h-0 flex-1 overflow-y-auto" data-scroll-box="">
                {outlineBody}
              </div>
            ) : (
              <button type="button" onClick={toggleOutline} className="flex flex-1 items-start justify-center py-4 text-ink-500 hover:text-ink-900" aria-hidden tabIndex={-1}>
                <ListTree className="size-5" />
              </button>
            )}
          </div>
        </aside>

        {/* Scène + titre */}
        <main className="min-w-0 lg:col-start-2">
          {session && (
            <Suspense fallback={null}>
              <LazyLessonToolbar lesson={lesson} hasSlides={visibleSlides.length > 0} onTool={setTool} />
            </Suspense>
          )}
          {stage}
          {session && tool === "sync" && isVideo && (
            <Suspense fallback={<Spinner className="mt-4" />}>
              <LazyLessonSync courseId={courseId} lesson={lesson} slides={visibleSlides} theme={deck.theme} store={store} onClose={() => setTool(null)} />
            </Suspense>
          )}

          <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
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
              <h1 ref={headingRef} tabIndex={-1} className="mt-1.5 font-display text-2xl leading-tight font-semibold text-ink-900 outline-none sm:text-[1.7rem]">
                <EditableText value={lesson.title} label="Titre de la leçon" required maxLength={200} onSave={(title) => session!.commit([lessonSet(lesson, { title })])} />
              </h1>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2" aria-live="polite">
              {canView && lesson.type !== "quiz" && !isDone && (
                <Button onClick={markDone} loading={marking} size="sm">
                  <CheckCircle2 className="size-4" aria-hidden />
                  Marquer comme terminé
                </Button>
              )}
              {prev && (
                <ButtonLink to={lessonHref(prev.id)} variant="secondary" size="sm" aria-label={`Leçon précédente : ${prev.title}`}>
                  <ChevronLeft className="size-4" aria-hidden />
                  <span className="hidden sm:inline">Précédente</span>
                </ButtonLink>
              )}
              {next && (
                <ButtonLink to={lessonHref(next.id)} variant="secondary" size="sm" aria-label={`Leçon suivante : ${next.title}`}>
                  <span className="hidden sm:inline">Suivante</span>
                  <ChevronRight className="size-4" aria-hidden />
                </ButtonLink>
              )}
            </div>
          </div>
          {markError && (
            <Alert tone="error" className="mt-3">
              {markError}
            </Alert>
          )}
        </main>

        {/* Panneau à onglets */}
        <aside className="mt-6 lg:col-start-2 xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:mt-0" aria-label="Compléments de la leçon">
          <div className="h-[32rem] xl:sticky xl:top-20 xl:h-[calc(100vh-6rem)]">
            <SidePanel
              tabs={tabs}
              active={tab}
              onChange={setTab}
              render={(t) =>
                t === "transcript" ? (
                  <TranscriptTab store={store} />
                ) : t === "slides" ? (
                  deck.loading ? (
                    <div className="flex justify-center p-8">
                      <Spinner className="size-6 text-ink-400" />
                    </div>
                  ) : (
                    <SlidesTab items={slideItems} theme={deck.theme} currentIndex={currentSlide} onSelect={selectSlide} />
                  )
                ) : t === "resources" ? (
                  <ResourcesTab courseId={courseId} content={contentData} loading={content.loading} showBody={lesson.type !== "text"} />
                ) : (
                  <QuestionsTab courseId={courseId} />
                )
              }
            />
          </div>
        </aside>
      </div>

      {/* Exercice de fin de vidéo */}
      {hasExercise && (
        <Dialog open={exerciseOpen} onClose={() => setExerciseOpen(false)} title="Exercice" description="Vérifiez vos acquis sur cette vidéo." size="lg">
          {quiz.loading ? (
            <div className="flex justify-center p-8">
              <Spinner className="size-6 text-ink-400" />
            </div>
          ) : quizData?.questions?.length ? (
            <QuizRunner key={`ex-${lessonId}`} courseId={courseId} lessonId={lessonId} quiz={quizData} onPassed={() => void write({ complete: true }).catch(() => {})} />
          ) : (
            <EmptyState title="Exercice bientôt disponible" description="Les questions sont en cours de préparation." />
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-ink-100 pt-4">
            <Button variant="secondary" size="sm" onClick={() => setExerciseOpen(false)}>
              Revoir la vidéo
            </Button>
            {next && (
              <ButtonLink to={lessonHref(next.id)} size="sm">
                Leçon suivante
                <ChevronRight className="size-4" aria-hidden />
              </ButtonLink>
            )}
          </div>
        </Dialog>
      )}

      {session && tool && tool !== "sync" && (
        <Suspense fallback={null}>
          <LazyLessonOverlays tool={tool} onClose={() => setTool(null)} courseId={courseId} lesson={lesson} slides={visibleSlides} theme={deck.theme} deckTitle={deck.title} />
        </Suspense>
      )}
    </div>
  );
}
