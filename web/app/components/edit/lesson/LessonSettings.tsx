/**
 * Phase 2 — éditeur : réglages d'une leçon (fenêtre ancrée) — type, vidéo, mise en page, durée, aperçu gratuit,
 * publication, exercice de fin de vidéo et minuteur. Tout passe par la session d'édition (brouillon ou direct).
 */
import { collection, query, where } from "firebase/firestore";
import { Settings2 } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { draftTargets } from "@shared/drafts";
import { LESSON_LAYOUTS, LESSON_TYPES, paths, type Lesson, type LessonContent, type LessonLayout, type LessonType, type Quiz, type Video } from "@shared/models";
import { LESSON_LAYOUT_LABELS, LESSON_TYPE_LABELS } from "~/components/admin/course/labels";
import { Toggle, useToast } from "~/components/admin/ui";
import { Button, cx, Input, Select } from "~/components/ui";
import { DIRECT_EDITS } from "~/lib/edit-config";
import { db } from "~/lib/firebase";
import { parseYoutubeId } from "~/lib/youtube";
import { useQuery, type WithId } from "~/lib/firestore-hooks";
import { useRequiredEditSession } from "../session";
import { lessonOp, Popover } from "../ui";

export function LessonSettingsButton({ lesson, compact, align }: { lesson: WithId<Lesson>; compact?: boolean; align?: "left" | "right" }) {
  return (
    <Popover
      label={`Réglages de « ${lesson.title} »`}
      align={align}
      trigger={(p) => (
        <button
          type="button"
          {...p}
          title="Réglages de la leçon"
          className={cx(
            "inline-flex items-center gap-1.5 rounded-md text-ink-600 hover:bg-ink-100 hover:text-ink-900",
            compact ? "size-8 justify-center" : "px-2.5 py-1.5 text-sm font-medium ring-1 ring-ink-200",
          )}
        >
          <Settings2 className="size-4" aria-hidden />
          {compact ? <span className="sr-only">Réglages de la leçon</span> : "Réglages"}
        </button>
      )}
    >
      {(close) => <LessonSettingsForm lesson={lesson} onDone={close} />}
    </Popover>
  );
}

const minutes = (sec: number | null | undefined) => (sec ? String(Math.round((sec / 60) * 10) / 10).replace(".", ",") : "");
const toSec = (raw: string) => {
  const v = Number(raw.trim().replace(",", "."));
  return raw.trim() && Number.isFinite(v) && v > 0 ? Math.round(v * 60) : null;
};

function LessonSettingsForm({ lesson, onDone }: { lesson: WithId<Lesson>; onDone: () => void }) {
  const session = useRequiredEditSession();
  const toast = useToast();
  const id = useId();
  const [type, setType] = useState<LessonType>(lesson.type);
  const [videoId, setVideoId] = useState(lesson.videoId ?? "");
  const [layout, setLayout] = useState<LessonLayout>(lesson.layout ?? "talking-head");
  const [duration, setDuration] = useState(minutes(lesson.durationSec));
  const [freePreview, setFreePreview] = useState(lesson.freePreview);
  const [published, setPublished] = useState(lesson.published);
  const [exercise, setExercise] = useState(!!lesson.hasExercise);
  const [timer, setTimer] = useState("");
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [saving, setSaving] = useState(false);
  // Forfait gratuit : la vidéo est un lien YouTube, rangé dans courses/{c}/content/{l} (lisible par les ayants droit).
  const [youtube, setYoutube] = useState("");
  const [savedYoutube, setSavedYoutube] = useState<string | null>(null);
  const hasQuiz = type === "quiz" || (type === "video" && exercise);

  const read = session.read; // stable : ne relit pas quand d'autres brouillons changent
  useEffect(() => {
    let alive = true;
    read<Quiz>(draftTargets.quiz(lesson.id)).then((q) => {
      if (!alive) return;
      setQuiz(q);
      setTimer(minutes(q?.timeLimitSec));
    });
    if (DIRECT_EDITS)
      read<LessonContent>(draftTargets.content(lesson.id)).then((c) => {
        if (!alive) return;
        setSavedYoutube(c?.youtubeId ?? "");
        setYoutube(c?.youtubeId ? `https://youtu.be/${c.youtubeId}` : "");
      });
    return () => {
      alive = false;
    };
  }, [read, lesson.id]);

  const videos = useQuery<Video>(() => (type === "video" && !DIRECT_EDITS ? query(collection(db(), paths.videos()), where("status", "==", "ready")) : null), [type]);
  const sorted = useMemo(() => [...videos.data].sort((a, b) => a.title.localeCompare(b.title, "fr")), [videos.data]);

  const save = async () => {
    const youtubeId = youtube.trim() ? parseYoutubeId(youtube) : "";
    if (DIRECT_EDITS && youtubeId === null) return toast.error("Lien YouTube non reconnu : collez l'adresse de la vidéo (youtube.com/watch?v=… ou youtu.be/…).");
    if (DIRECT_EDITS && type === "video" && published && !youtubeId) return toast.error("Une leçon vidéo publiée doit avoir un lien YouTube.");
    if (!DIRECT_EDITS && type === "video" && published && !videoId) return toast.error("Une leçon vidéo publiée doit être associée à une vidéo prête.");
    const video = videos.data.find((v) => v.id === videoId);
    const patch: Partial<Lesson> = {
      type,
      freePreview,
      published,
      durationSec: type === "video" && !DIRECT_EDITS && video?.durationSec ? Math.round(video.durationSec) : (toSec(duration) ?? 0),
      videoId: type === "video" ? videoId || undefined : undefined,
      layout: type === "video" ? layout : undefined,
      hasExercise: type === "video" ? exercise : undefined,
      cues: type === "video" ? lesson.cues : undefined,
    };
    const ops = [lessonOp(lesson, patch)];
    if (DIRECT_EDITS && savedYoutube !== null && (youtubeId ?? "") !== savedYoutube)
      ops.push({ target: draftTargets.content(lesson.id), op: "merge", data: { youtubeId: youtubeId || "" } });
    const limit = toSec(timer);
    if (hasQuiz && (quiz?.timeLimitSec ?? null) !== limit && (quiz || limit)) {
      const next: Quiz = { questions: quiz?.questions ?? [], passPercent: quiz?.passPercent ?? 70, ...(quiz ?? {}), timeLimitSec: limit };
      ops.push({ target: draftTargets.quiz(lesson.id), op: "set", data: next as unknown as Record<string, unknown> });
    }
    setSaving(true);
    try {
      await session.commit(ops);
      toast.success(session.direct ? "Leçon enregistrée." : "Modification enregistrée en brouillon.");
      onDone();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 text-sm">
      <p className="font-semibold text-ink-900">Réglages de la leçon</p>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-600">Type</span>
        <Select value={type} onChange={(e) => setType(e.target.value as LessonType)}>
          {LESSON_TYPES.map((t) => (
            <option key={t} value={t}>
              {LESSON_TYPE_LABELS[t]}
            </option>
          ))}
        </Select>
      </label>
      {type === "video" ? (
        <>
          {DIRECT_EDITS ? (
            <>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-600">Lien YouTube</span>
                <Input value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="https://youtu.be/…" />
                <span className="mt-1 block text-xs text-ink-500">Mettez la vidéo en « non répertoriée » sur YouTube, puis collez son lien.</span>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-600">Durée (minutes)</span>
                <Input inputMode="decimal" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="ex. 8" />
              </label>
            </>
          ) : (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-600">Vidéo</span>
            <Select value={videoId} onChange={(e) => setVideoId(e.target.value)}>
              <option value="">— Aucune —</option>
              {videoId && !videos.loading && !sorted.some((v) => v.id === videoId) && <option value={videoId}>Vidéo indisponible ({videoId})</option>}
              {sorted.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </Select>
          </label>
          )}
          <fieldset>
            <legend className="mb-1 text-xs font-medium text-ink-600">Mise en page</legend>
            <div className="grid gap-1">
              {LESSON_LAYOUTS.map((l) => (
                <label key={l} className={cx("flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 ring-1", layout === l ? "bg-brand-50 ring-brand-300" : "ring-ink-100 hover:bg-ink-50")}>
                  <input type="radio" name={`${id}-layout`} className="mt-0.5" checked={layout === l} onChange={() => setLayout(l)} />
                  <span>
                    <span className="block font-medium">{LESSON_LAYOUT_LABELS[l].label}</span>
                    <span className="block text-xs text-ink-500">{LESSON_LAYOUT_LABELS[l].hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <Toggle checked={exercise} onChange={setExercise} label="Exercice en fin de vidéo" />
        </>
      ) : (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-600">Durée estimée (minutes)</span>
          <Input inputMode="decimal" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="ex. 8" />
        </label>
      )}
      {hasQuiz && (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-600">Minuteur (minutes)</span>
          <Input inputMode="decimal" value={timer} onChange={(e) => setTimer(e.target.value)} placeholder="Sans minuteur" />
        </label>
      )}
      <Toggle checked={freePreview} onChange={setFreePreview} label="Aperçu gratuit" description="Visible par tout compte connecté." />
      <Toggle checked={published} onChange={setPublished} label="Publiée" description="Non publiée : visible uniquement par vous." />
      <div className="flex justify-end gap-2 pt-1">
        <Button size="sm" variant="ghost" onClick={onDone}>
          Annuler
        </Button>
        <Button size="sm" onClick={() => void save()} loading={saving}>
          Enregistrer
        </Button>
      </div>
    </div>
  );
}
