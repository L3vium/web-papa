/**
 * Support synchronisé à la vidéo : affiche la slide et l'étape du dernier cue atteint.
 * L'apprenant peut feuilleter librement (flèches ou onglet Slides) ; « Revenir à la vidéo » resynchronise.
 */
import { ChevronLeft, ChevronRight, RefreshCcw } from "lucide-react";
import type { DeckTheme } from "@shared/deck";
import type { SlideCue } from "@shared/models";
import { cueAt, DeckStage, SlideView, slideTitle, type DeckPosition, type LearnerData, type SlideWithId } from "~/components/deck";
import { usePlayer, type PlayerStore } from "~/components/player/store";
import { cx } from "~/components/ui";

interface Props {
  store: PlayerStore;
  slides: SlideWithId[];
  theme: DeckTheme;
  cues: SlideCue[];
  learner?: LearnerData;
  /** Position choisie par l'apprenant (null = suit la vidéo). */
  browse: DeckPosition | null;
  onBrowse: (pos: DeckPosition | null) => void;
}

export const BROWSE_ALL_STEPS = Number.POSITIVE_INFINITY;

export function SyncedDeck({ store, slides, theme, cues, learner, browse, onBrowse }: Props) {
  const syncedKey = usePlayer(store, (s) => {
    const p = cueAt(cues, s.currentTime);
    return p ? `${p.slide}:${p.step}` : "0:0";
  });
  const [ss, st] = syncedKey.split(":").map(Number) as [number, number];
  const synced = { slide: Math.min(Math.max(0, ss), slides.length - 1), step: st };
  const pos = browse ?? synced;
  const slide = slides[pos.slide];
  if (!slide) return null;

  // Navigation libre : slide par slide (toutes les étapes visibles), en sautant les slides masquées.
  const visible = slides.map((s, i) => ({ s, i })).filter((x) => !x.s.hidden || x.i === pos.slide);
  const at = visible.findIndex((x) => x.i === pos.slide);
  const prev = visible[at - 1];
  const next = visible[at + 1];
  const go = (i: number) => onBrowse(i === synced.slide && browse === null ? null : { slide: i, step: BROWSE_ALL_STEPS });

  return (
    <div className="group/deck absolute inset-0">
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

      <div className="pointer-events-none absolute inset-x-0 top-0 z-[13] flex justify-center p-2">
        {browse && (
          <button
            type="button"
            onClick={() => onBrowse(null)}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-ink-900/90 px-3 py-1.5 text-xs font-semibold text-white shadow-lg ring-1 ring-white/20 hover:bg-brand-700 sm:text-sm"
          >
            <RefreshCcw className="size-3.5" aria-hidden />
            Revenir à la vidéo
          </button>
        )}
      </div>

      <div
        className={cx(
          "absolute bottom-2 left-2 z-[13] flex items-center gap-1 rounded-lg bg-ink-950/75 p-1 text-white shadow ring-1 ring-white/15 backdrop-blur transition-opacity",
          browse ? "opacity-100" : "opacity-0 group-hover/deck:opacity-100 focus-within:opacity-100",
        )}
      >
        <button type="button" disabled={!prev} onClick={() => prev && go(prev.i)} className="rounded-md p-1 hover:bg-white/15 disabled:opacity-40" aria-label="Slide précédente">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <span className="px-1 text-xs tabular-nums" aria-live="polite">
          {pos.slide + 1} / {slides.length}
        </span>
        <button type="button" disabled={!next} onClick={() => next && go(next.i)} className="rounded-md p-1 hover:bg-white/15 disabled:opacity-40" aria-label="Slide suivante">
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
