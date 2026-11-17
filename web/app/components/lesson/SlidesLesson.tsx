/**
 * Leçon « Support interactif » (type slides) : l'apprenant avance à son rythme, étape par étape puis
 * slide par slide (boutons, flèches du clavier). La leçon est terminée à l'arrivée sur la dernière slide.
 */
import { ChevronLeft, ChevronRight, Maximize, Minimize } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DeckTheme } from "@shared/deck";
import { DeckStage, nextPosition, prevPosition, SlideView, slideTitle, stepCount, type DeckPosition, type LearnerData, type SlideWithId } from "~/components/deck";
import { Watermark } from "~/components/player/Watermark";
import { Button, cx } from "~/components/ui";

interface Props {
  slides: SlideWithId[];
  theme: DeckTheme;
  learner?: LearnerData;
  watermark: string;
  position: DeckPosition;
  onPosition: (pos: DeckPosition) => void;
  /** Appelé à l'arrivée sur la dernière slide. */
  onReachEnd: () => void;
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["TEXTAREA", "SELECT"].includes(el.tagName) || (el.tagName === "INPUT" && !["button", "checkbox", "radio"].includes((el as HTMLInputElement).type)));

export function SlidesLesson({ slides, theme, learner, watermark, position, onPosition, onReachEnd }: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [fs, setFs] = useState(false);
  const pos = { slide: Math.min(position.slide, slides.length - 1), step: Math.min(position.step, stepCount(slides[position.slide])) };
  const slide = slides[pos.slide];
  const next = nextPosition(slides, pos);
  const prev = prevPosition(slides, pos);
  const steps = stepCount(slide);

  const endRef = useRef(onReachEnd);
  endRef.current = onReachEnd;
  useEffect(() => {
    if (slides.length && pos.slide === slides.length - 1) endRef.current();
  }, [pos.slide, slides.length]);

  const go = useCallback((p: DeckPosition | null) => p && onPosition(p), [onPosition]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || document.querySelector("dialog[open]")) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("[role=tablist],[role=slider],[role=radiogroup]")) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        go(nextPosition(slides, pos));
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        go(prevPosition(slides, pos));
      } else if (e.key === "Home") {
        e.preventDefault();
        go({ slide: 0, step: 0 });
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        void toggleFs();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const onChange = () => setFs(document.fullscreenElement === wrapperRef.current && !!wrapperRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggleFs() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await wrapperRef.current?.requestFullscreen?.();
    } catch {
      /* plein écran indisponible */
    }
  }

  if (!slide) return null;
  const pct = Math.round(((pos.slide + (steps ? pos.step / (steps + 1) : 0) + 1) / slides.length) * 100);

  return (
    <div
      ref={wrapperRef}
      className={cx("flex flex-col overflow-hidden bg-ink-950 text-white", fs ? "h-full w-full" : "rounded-xl shadow-lg ring-1 ring-ink-900/10")}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      role="region"
      aria-roledescription="diaporama"
      aria-label="Support interactif"
    >
      <div className={cx("relative w-full", fs ? "min-h-0 flex-1" : "aspect-video")}>
        <DeckStage fill letterbox="#000">
          <SlideView
            key={slide.id}
            slide={slide}
            theme={theme}
            step={pos.step}
            mode="present"
            learner={learner}
            label={`Slide ${pos.slide + 1} sur ${slides.length} : ${slideTitle(slide, pos.slide)}`}
          />
        </DeckStage>
        <Watermark text={watermark} variant="deck" />
      </div>
      <div className="border-t border-white/10 bg-ink-950 px-2 py-2 sm:px-3">
        <div className="mb-2 h-1 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Progression dans le support">
          <div className="h-full rounded-full bg-brand-400 transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="dark" size="sm" onClick={() => go(prev)} disabled={!prev} aria-label="Précédent" className="bg-white/10 hover:bg-white/20">
            <ChevronLeft className="size-4" aria-hidden />
            <span className="hidden sm:inline">Précédent</span>
          </Button>
          <p className="min-w-0 flex-1 truncate text-center text-xs text-white/80 sm:text-sm" aria-live="polite">
            <span className="font-semibold text-white tabular-nums">
              Slide {pos.slide + 1} / {slides.length}
            </span>
            {steps > 0 && (
              <span className="text-white/60 tabular-nums">
                {" "}
                · étape {pos.step + 1}/{steps + 1}
              </span>
            )}
            <span className="hidden text-white/60 md:inline"> · {slideTitle(slide, pos.slide)}</span>
          </p>
          <button
            type="button"
            onClick={() => void toggleFs()}
            className="hidden rounded-md p-2 text-white/85 hover:bg-white/15 sm:inline-flex"
            aria-label={fs ? "Quitter le plein écran (F)" : "Plein écran (F)"}
            aria-pressed={fs}
          >
            {fs ? <Minimize className="size-4" aria-hidden /> : <Maximize className="size-4" aria-hidden />}
          </button>
          <Button variant="primary" size="sm" onClick={() => go(next)} disabled={!next} aria-label={next ? "Suivant" : "Fin du support"}>
            <span className="hidden sm:inline">{next ? "Suivant" : "Terminé"}</span>
            <ChevronRight className="size-4" aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
