/**
 * Phase 2 — éditeur : outils d'édition du lecteur de leçon (chargés à la demande, admin en mode édition).
 *  - <LessonToolbar>  : affordances « Modifier » au-dessus de la scène (support, quiz/exercice, retranscription,
 *                       prompteur, synchronisation, réglages) ;
 *  - <LessonOverlays> : éditeur de slides (par-dessus la page), tiroir du quiz, retranscription, prompteur ;
 *  - <LessonSync>     : panneau de synchronisation, sous la scène (utilise le lecteur de la page).
 */
import { ListChecks, Mic, PencilLine, Presentation, Subtitles, Timer, X } from "lucide-react";
import { lazy, Suspense, useEffect, useRef } from "react";
import { draftTargets } from "@shared/drafts";
import type { DeckTheme } from "@shared/deck";
import { paths, type Lesson, type Quiz, type QuizAnswers, type Video } from "@shared/models";
import { QuizEditor, type QuizEditorIO } from "~/components/admin/course/QuizEditor";
import { TranscriptEditor } from "~/components/admin/TranscriptEditor";
import type { SlideWithId } from "~/components/deck/model";
import type { PlayerStore } from "~/components/player/store";
import { Badge, Spinner } from "~/components/ui";
import { useDocument, type WithId } from "~/lib/firestore-hooks";
import { useRequiredEditSession } from "../session";
import { EditChip } from "../ui";
import { LessonSettingsButton } from "./LessonSettings";
import { SyncPanel } from "./SyncPanel";
import { Teleprompter } from "./Teleprompter";

const DeckEditor = lazy(() => import("~/components/deck/editor/DeckEditor"));

export type LessonTool = "deck" | "quiz" | "transcript" | "prompter" | "sync";

export function LessonToolbar({ lesson, hasSlides, onTool }: { lesson: WithId<Lesson>; hasSlides: boolean; onTool: (t: LessonTool) => void }) {
  const session = useRequiredEditSession();
  const isVideo = lesson.type === "video";
  const pending = [...session.drafts.keys()].some((t) => t.split("/")[1] === lesson.id);
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-gold-300/15 px-3 py-2 ring-1 ring-gold-400/40" role="toolbar" aria-label="Modifier la leçon">
      <PencilLine className="size-4 text-gold-600" aria-hidden />
      {!lesson.published && <Badge tone="gold">Non publiée</Badge>}
      {pending && <Badge tone="dark">Modifications en brouillon</Badge>}
      {(lesson.type === "slides" || isVideo) && (
        <EditChip onClick={() => onTool("deck")} icon={<Presentation className="size-3.5" aria-hidden />}>
          Modifier le support
        </EditChip>
      )}
      {(lesson.type === "quiz" || (isVideo && lesson.hasExercise)) && (
        <EditChip onClick={() => onTool("quiz")} icon={<ListChecks className="size-3.5" aria-hidden />}>
          {lesson.type === "quiz" ? "Modifier le quiz" : "Modifier l'exercice"}
        </EditChip>
      )}
      {isVideo && lesson.videoId && (
        <EditChip onClick={() => onTool("transcript")} icon={<Subtitles className="size-3.5" aria-hidden />}>
          Retranscription
        </EditChip>
      )}
      {hasSlides && (
        <EditChip onClick={() => onTool("prompter")} icon={<Mic className="size-3.5" aria-hidden />}>
          Prompteur
        </EditChip>
      )}
      {isVideo && hasSlides && (
        <EditChip onClick={() => onTool("sync")} icon={<Timer className="size-3.5" aria-hidden />}>
          Synchroniser
        </EditChip>
      )}
      <span className="ml-auto">
        <LessonSettingsButton lesson={lesson} align="right" />
      </span>
    </div>
  );
}

export function LessonOverlays({
  tool,
  onClose,
  courseId,
  lesson,
  slides,
  theme,
  deckTitle,
}: {
  tool: LessonTool | null;
  onClose: () => void;
  courseId: string;
  lesson: WithId<Lesson>;
  slides: SlideWithId[];
  theme: DeckTheme;
  deckTitle: string;
}) {
  if (tool === "deck")
    return (
      <Suspense
        fallback={
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/60">
            <Spinner className="size-8 text-white" />
          </div>
        }
      >
        <DeckEditor courseId={courseId} lessonId={lesson.id} lesson={lesson} onClose={onClose} />
      </Suspense>
    );
  if (tool === "quiz") return <QuizDrawer courseId={courseId} lesson={lesson} onClose={onClose} />;
  if (tool === "transcript" && lesson.videoId) return <TranscriptModal videoId={lesson.videoId} onClose={onClose} />;
  if (tool === "prompter") return <Teleprompter slides={slides} theme={theme} title={deckTitle || lesson.title} onClose={onClose} />;
  return null;
}

export function LessonSync({ courseId, lesson, slides, theme, store, onClose }: { courseId: string; lesson: WithId<Lesson>; slides: SlideWithId[]; theme: DeckTheme; store: PlayerStore; onClose: () => void }) {
  return <SyncPanel key={lesson.id} courseId={courseId} lesson={lesson} slides={slides} theme={theme} store={store} onClose={onClose} />;
}

/** Tiroir latéral : éditeur de quiz complet (tous types de questions, minuteur), branché sur la session. */
function QuizDrawer({ courseId, lesson, onClose }: { courseId: string; lesson: WithId<Lesson>; onClose: () => void }) {
  const session = useRequiredEditSession();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const io: QuizEditorIO = {
    load: async () => {
      const [quiz, answers] = await Promise.all([session.read<Quiz>(draftTargets.quiz(lesson.id)), session.read<QuizAnswers>(draftTargets.quizAnswers(lesson.id))]);
      return { quiz, answers };
    },
    save: (quiz, answers) =>
      session.commit([
        { target: draftTargets.quiz(lesson.id), op: "set", data: JSON.parse(JSON.stringify(quiz)) },
        { target: draftTargets.quizAnswers(lesson.id), op: "set", data: JSON.parse(JSON.stringify(answers)) },
      ]),
  };
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label={`Quiz — ${lesson.title}`}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-3xl bg-ink-50 p-0 shadow-2xl backdrop:bg-ink-950/40"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-ink-200 bg-white px-5 py-3">
        <p className="font-semibold text-ink-900">{lesson.type === "quiz" ? "Quiz" : "Exercice de fin de vidéo"}</p>
        <button type="button" onClick={onClose} className="rounded-md p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-800" aria-label="Fermer">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="p-5">
        {!session.direct && <p className="mb-3 text-xs text-ink-500">Formation publiée : l'enregistrement crée un brouillon, appliqué à la publication.</p>}
        <QuizEditor courseId={courseId} lessonId={lesson.id} lessonTitle={lesson.title} io={io} />
      </div>
    </dialog>
  );
}

/** Éditeur de retranscription existant (back-office), ouvert sur la vidéo de la leçon. */
function TranscriptModal({ videoId, onClose }: { videoId: string; onClose: () => void }) {
  const video = useDocument<Video>(paths.video(videoId));
  if (video.loading) return null;
  if (!video.data) return null;
  return <TranscriptEditor video={video.data} open onClose={onClose} />;
}
