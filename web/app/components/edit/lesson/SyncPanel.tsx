/**
 * Phase 2 — éditeur : « Synchroniser » — pose des repères vidéo → slides (lesson.cues) en regardant la vidéo
 * de la page (même lecteur, aucune seconde session de lecture).
 *  - Enregistrement armé : → ou Espace = étape / slide suivante à l'instant courant, ← = retirer le dernier repère ;
 *    K reste lecture / pause ;
 *  - frise : repères déplaçables à la souris (ou au clavier : ← / → par 0,1 s, Maj par 1 s), clic = aller à l'instant ;
 *  - « Proposer automatiquement » (adminProposeCues) : alignement script ↔ retranscription, confiance par slide ;
 *  - « Enregistrer » écrit les cues via la session d'édition (brouillon ou direct), après contrôle des bornes.
 */
import { CircleDot, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { cueErrors } from "@shared/drafts";
import type { DeckTheme } from "@shared/deck";
import type { Lesson, SlideCue } from "@shared/models";
import { useConfirm, useToast } from "~/components/admin/ui";
import { DeckStage } from "~/components/deck/DeckStage";
import { cueAt, slideTitle, sortCues, type SlideWithId } from "~/components/deck/model";
import { SlideView } from "~/components/deck/SlideView";
import type { PlayerStore } from "~/components/player/store";
import { usePlayer } from "~/components/player/store";
import { Badge, Button, cx, Spinner } from "~/components/ui";
import { callFn } from "~/lib/api";
import type { WithId } from "~/lib/firestore-hooks";
import { useRequiredEditSession } from "../session";
import { lessonOp } from "../ui";
import { formatTime, moveCue, recordCue, undoCue } from "./sync";

type Proposal = { cues: SlideCue[]; slides: { slide: number; start: number | null; end: number | null; score: number }[] };

export function SyncPanel({ courseId, lesson, slides, theme, store, onClose }: { courseId: string; lesson: WithId<Lesson>; slides: SlideWithId[]; theme: DeckTheme; store: PlayerStore; onClose: () => void }) {
  const session = useRequiredEditSession();
  const toast = useToast();
  const confirm = useConfirm();
  const [cues, setCues] = useState<SlideCue[]>(() => sortCues(lesson.cues));
  const [armed, setArmed] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [proposing, setProposing] = useState(false);
  const time = usePlayer(store, (s) => s.currentTime);
  const duration = usePlayer(store, (s) => s.duration) || lesson.durationSec || 0;
  const bar = useRef<HTMLDivElement>(null);
  const live = useRef({ cues, time, slides });
  live.current = { cues, time, slides };

  const errors = useMemo(() => cueErrors(cues, slides, duration || undefined), [cues, slides, duration]);
  const pos = cueAt(cues, time) ?? { slide: 0, step: 0 };
  const update = (next: SlideCue[]) => {
    setCues(next);
    setDirty(true);
  };

  // Touches d'enregistrement interceptées avant le lecteur (qui utilise → et Espace).
  useEffect(() => {
    if (!armed) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        const r = recordCue(live.current.cues, live.current.time, live.current.slides);
        if (r.recorded) {
          setCues(r.cues);
          setDirty(true);
        } else toast.error("Fin du support atteinte : aucune étape suivante.");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        setCues(undoCue(live.current.cues, live.current.time));
        setDirty(true);
      } else if (e.key === "Escape") setArmed(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [armed, toast]);

  const seek = (t: number) => store.seek(Math.max(0, t));
  const timeAt = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * duration;
  };
  const dragCue = (e: RPointerEvent, i: number) => {
    e.stopPropagation();
    e.preventDefault();
    setSelected(i);
    const move = (ev: PointerEvent) => update(moveCue(live.current.cues, i, timeAt(ev.clientX), duration));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const save = async () => {
    if (errors.length) return toast.error(errors[0]!);
    setSaving(true);
    try {
      await session.commit([lessonOp(lesson, { cues: sortCues(cues) })]);
      setDirty(false);
      toast.success(session.direct ? "Repères enregistrés." : "Repères enregistrés en brouillon.");
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const propose = async () => {
    setProposing(true);
    try {
      const res = await callFn("adminProposeCues", { courseId, lessonId: lesson.id, apply: false });
      setProposal(res);
    } catch (err) {
      toast.error(err);
    } finally {
      setProposing(false);
    }
  };

  const close = async () => {
    if (dirty && !(await confirm({ title: "Abandonner les repères non enregistrés ?", confirmLabel: "Abandonner" }))) return;
    onClose();
  };

  const current = slides[pos.slide];
  return (
    <section className="mt-4 rounded-xl bg-white p-4 shadow-sm ring-2 ring-gold-400" aria-label="Synchronisation vidéo et support">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold text-ink-900">Synchroniser la vidéo et le support</h2>
        <Button size="sm" variant={armed ? "danger" : "dark"} onClick={() => setArmed((a) => !a)} aria-pressed={armed}>
          <CircleDot className={cx("size-4", armed && "animate-pulse")} aria-hidden /> {armed ? "Arrêter l'enregistrement" : "Démarrer l'enregistrement"}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => void propose()} loading={proposing} disabled={!lesson.videoId}>
          <Sparkles className="size-4" aria-hidden /> Proposer automatiquement
        </Button>
        <Button size="sm" onClick={() => void save()} loading={saving} disabled={!dirty}>
          Enregistrer les repères
        </Button>
        <button type="button" onClick={() => void close()} className="rounded-md p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-800" aria-label="Fermer la synchronisation">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <p className="mt-2 text-sm text-ink-600" aria-live="polite">
        {armed ? (
          <>
            Lancez la vidéo (<kbd className="rounded bg-ink-100 px-1">K</kbd>) et appuyez sur <kbd className="rounded bg-ink-100 px-1">→</kbd> ou <kbd className="rounded bg-ink-100 px-1">Espace</kbd> à chaque changement de slide ou
            d'étape ; <kbd className="rounded bg-ink-100 px-1">←</kbd> retire le dernier repère. Les repères situés après l'instant courant sont remplacés.
          </>
        ) : (
          "Activez l'enregistrement, ou ajustez les repères en les faisant glisser sur la frise."
        )}
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_14rem]">
        <div>
          <div
            ref={bar}
            className="relative h-14 cursor-pointer rounded-lg bg-ink-100"
            onPointerDown={(e) => duration && seek(timeAt(e.clientX))}
            role="group"
            aria-label="Frise des repères"
          >
            {duration > 0 &&
              cues.map((c, i) => (
                <button
                  key={`${i}-${c.slide}-${c.step}`}
                  type="button"
                  onPointerDown={(e) => dragCue(e, i)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected(i);
                    seek(c.t);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                      e.preventDefault();
                      e.stopPropagation();
                      const d = (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 0.1);
                      update(moveCue(cues, i, c.t + d, duration));
                    } else if (e.key === "Delete" || e.key === "Backspace") {
                      e.preventDefault();
                      update(cues.filter((_, j) => j !== i));
                    }
                  }}
                  className={cx(
                    "absolute top-1 flex h-12 -translate-x-1/2 cursor-ew-resize flex-col items-center rounded px-1 text-[10px] leading-tight font-semibold",
                    selected === i ? "bg-gold-400 text-ink-950" : c.step ? "bg-brand-100 text-brand-900" : "bg-ink-800 text-white",
                  )}
                  style={{ left: `${(c.t / duration) * 100}%` }}
                  aria-label={`Repère ${i + 1} : slide ${c.slide + 1}${c.step ? `, étape ${c.step}` : ""} à ${formatTime(c.t)}`}
                  title={`${formatTime(c.t)} — ${slideTitle(slides[c.slide], c.slide)}`}
                >
                  <span>{c.slide + 1}</span>
                  {c.step > 0 && <span className="font-normal">·{c.step}</span>}
                </button>
              ))}
            {duration > 0 && <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-red-500" style={{ left: `${(time / duration) * 100}%` }} aria-hidden />}
            {!duration && <p className="flex h-full items-center justify-center text-xs text-ink-500">Lancez la vidéo pour afficher la frise.</p>}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-500">
            <span className="tabular-nums">
              {formatTime(time)} / {formatTime(duration)}
            </span>
            <span>· {cues.length} repère{cues.length > 1 ? "s" : ""}</span>
            {selected !== null && cues[selected] && (
              <button type="button" onClick={() => (update(cues.filter((_, j) => j !== selected)), setSelected(null))} className="inline-flex items-center gap-1 text-red-600 hover:underline">
                <Trash2 className="size-3" aria-hidden /> Supprimer le repère {selected + 1}
              </button>
            )}
            <button type="button" onClick={() => update(undoCue(cues, time))} className="inline-flex items-center gap-1 hover:text-ink-800">
              <Undo2 className="size-3" aria-hidden /> Retirer le dernier
            </button>
            {cues.length > 0 && (
              <button type="button" onClick={() => update([])} className="hover:text-red-600">
                Tout effacer
              </button>
            )}
          </div>
          {errors.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs text-red-700" role="alert">
              {errors.slice(0, 4).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
        <div>
          {current && (
            <div className="overflow-hidden rounded-md ring-1 ring-ink-200">
              <DeckStage>
                <SlideView slide={current} theme={theme} step={pos.step} mode="thumb" />
              </DeckStage>
            </div>
          )}
          <p className="mt-1 text-xs text-ink-600">
            À {formatTime(time)} : slide {pos.slide + 1}
            {pos.step ? `, étape ${pos.step}` : ""}
          </p>
        </div>
      </div>

      {proposal && (
        <div className="mt-4 rounded-lg bg-ink-50 p-3 ring-1 ring-ink-100">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="mr-auto text-sm font-semibold text-ink-900">Proposition : script des slides aligné sur la retranscription</p>
            <Button
              size="sm"
              onClick={() => {
                update(sortCues(proposal.cues));
                setProposal(null);
              }}
              disabled={!proposal.cues.length}
            >
              Accepter ({proposal.cues.length} repères)
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setProposal(null)}>
              Ignorer
            </Button>
          </div>
          {!session.direct && <p className="mb-2 text-xs text-ink-500">L'alignement utilise le support et la retranscription publiés.</p>}
          <ul className="grid gap-1 text-xs sm:grid-cols-2">
            {proposal.slides.map((s) => {
              const pct = Math.round(s.score * 100);
              return (
                <li key={s.slide} className="flex items-center gap-2 rounded bg-white px-2 py-1 ring-1 ring-ink-100">
                  <span className="w-6 font-semibold text-ink-700">{s.slide + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{slideTitle(slides[s.slide], s.slide)}</span>
                  <span className="tabular-nums text-ink-500">{s.start === null ? "—" : formatTime(s.start)}</span>
                  <Badge tone={s.start === null ? "red" : pct >= 60 ? "brand" : pct >= 30 ? "gold" : "red"}>{s.start === null ? "non trouvée" : `${pct} %`}</Badge>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {proposing && (
        <p className="mt-3 flex items-center gap-2 text-xs text-ink-500">
          <Spinner className="size-3" /> Alignement en cours…
        </p>
      )}
    </section>
  );
}
