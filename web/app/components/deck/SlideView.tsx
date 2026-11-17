/**
 * Rendu d'une slide sur le canevas virtuel 1920×1080 (à placer dans un <DeckStage>).
 * Partagé par le lecteur (mode « present »), les vignettes (« thumb ») et l'éditeur de la phase 2 (« edit »).
 *
 *   <DeckStage><SlideView slide={s} theme={theme} step={2} mode="present" /></DeckStage>
 *
 * Étapes : un élément est visible quand `el.step ≤ step`. En lecture, un élément qui apparaît joue son
 * animation d'entrée (CSS, désactivée si prefers-reduced-motion) ; ceux déjà visibles à l'affichage de la
 * slide (saut direct) apparaissent sans animation, sauf ceux de l'étape courante.
 */
import { memo, useRef, type ComponentType, type ReactNode } from "react";
import { DECK_HEIGHT, DECK_WIDTH, type DeckElement, type DeckTheme, type Slide } from "@shared/deck";
import { DeckContextProvider, type DeckMode } from "./context";
import type { LearnerData } from "./hooks";
import { CalloutElement, ImageElement, ShapeElement, TableElement, TextElement, type El } from "./elements/basic";
import { ChartElement } from "./elements/chart";
import { AccordionElement, CheckElement, InputElement, SheetElement, YoutubeElement } from "./elements/interactive";

/** Un composant par type d'élément (réutilisé tel quel par l'éditeur). */
export const ELEMENT_COMPONENTS: { [K in DeckElement["kind"]]: ComponentType<{ el: El<K> }> } = {
  text: TextElement,
  image: ImageElement,
  shape: ShapeElement,
  youtube: YoutubeElement,
  accordion: AccordionElement,
  callout: CalloutElement,
  chart: ChartElement,
  table: TableElement,
  sheet: SheetElement,
  input: InputElement,
  check: CheckElement,
};

export function ElementView({ el }: { el: DeckElement }) {
  const C = ELEMENT_COMPONENTS[el.kind] as ComponentType<{ el: DeckElement }>;
  return <C el={el} />;
}

export interface SlideViewProps {
  slide: Slide;
  theme: DeckTheme;
  /** Étape de construction affichée (défaut : toutes les étapes). */
  step?: number;
  mode?: DeckMode;
  learner?: LearnerData;
  /** Décor par élément (sélection, poignées) — utilisé par l'éditeur. */
  renderElementOverlay?: (el: DeckElement) => ReactNode;
  /** Nom accessible de la slide. */
  label?: string;
}

export const SlideView = memo(function SlideView({ slide, theme, step = Number.POSITIVE_INFINITY, mode = "present", learner, renderElementOverlay, label }: SlideViewProps) {
  // Étape au premier affichage de cette slide : les éléments antérieurs apparaissent sans animation.
  const initialStep = useRef(step);
  const animate = mode === "present";
  const bg = slide.background ?? {};

  return (
    <DeckContextProvider value={{ mode, theme, learner }}>
      <div
        role="group"
        aria-roledescription="slide"
        aria-label={label}
        className="relative overflow-hidden"
        style={{ width: DECK_WIDTH, height: DECK_HEIGHT, background: bg.color ?? theme.background, color: theme.text }}
        inert={mode !== "present" ? true : undefined}
      >
        {bg.image && <SlideBackgroundImage src={bg.image} />}
        {slide.elements.map((el) => {
          const elStep = el.step ?? 0;
          const visible = mode === "edit" || elStep <= step;
          if (!visible) return null;
          const anim = animate && el.anim && el.anim !== "none" && elStep >= Math.min(initialStep.current, step) ? `deck-anim deck-anim-${el.anim}` : "";
          return (
            <div
              key={el.id}
              data-el={el.id}
              data-kind={el.kind}
              className={anim || undefined}
              style={{
                position: "absolute",
                left: el.x,
                top: el.y,
                width: el.w,
                height: el.h,
                transform: el.rotate ? `rotate(${el.rotate}deg)` : undefined,
              }}
            >
              <ElementView el={el} />
              {renderElementOverlay?.(el)}
            </div>
          );
        })}
      </div>
    </DeckContextProvider>
  );
});

function SlideBackgroundImage({ src }: { src: string }) {
  return (
    <div className="absolute inset-0" aria-hidden>
      <ImageElement el={{ id: "bg", kind: "image", src, alt: "", fit: "cover", x: 0, y: 0, w: DECK_WIDTH, h: DECK_HEIGHT, step: 0, anim: "none" }} />
    </div>
  );
}
