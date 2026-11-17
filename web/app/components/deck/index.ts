/**
 * Moteur de slides en lecture seule (phase 1), conçu pour être réutilisé par l'éditeur (phase 2).
 *  - <DeckStage> : met le canevas 1920×1080 à l'échelle de son conteneur ;
 *  - <SlideView slide theme step mode> : rend une slide (mode present | edit | thumb) ;
 *  - ELEMENT_COMPONENTS / <ElementView> : un composant par type d'élément ;
 *  - useDeck / useDeckLearnerData / useStorageUrl : données ;
 *  - model.ts : normalisation, cues → position, chapitres, navigation par étapes.
 */
export { DeckStage } from "./DeckStage";
export { SlideView, ElementView, ELEMENT_COMPONENTS, type SlideViewProps } from "./SlideView";
export { DeckContextProvider, useDeckContext, type DeckMode, type DeckRenderContext } from "./context";
export { useDeck, useDeckLearnerData, useStorageUrl, type LearnerData, type SaveState } from "./hooks";
export * from "./model";
export { TextElement, ImageElement, ShapeElement, TableElement, CalloutElement, type El } from "./elements/basic";
export { AccordionElement, YoutubeElement, InputElement, CheckElement, SheetElement } from "./elements/interactive";
export { ChartElement } from "./elements/chart";
