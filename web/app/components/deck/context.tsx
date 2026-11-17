import { createContext, useContext } from "react";
import type { DeckTheme } from "@shared/deck";
import type { LearnerData } from "./hooks";
import { DEFAULT_THEME } from "./model";

/**
 * Mode de rendu :
 *  - present : lecture apprenant (éléments interactifs, animations d'entrée) ;
 *  - edit    : éditeur (phase 2) — tout est visible, aucun élément n'est interactif ;
 *  - thumb   : vignette (aucune iframe ni graphique, rendu léger).
 */
export type DeckMode = "present" | "edit" | "thumb";

export interface DeckRenderContext {
  mode: DeckMode;
  theme: DeckTheme;
  /** Saisies apprenant (champs, tableurs modifiables). Absent : saisies locales non sauvegardées. */
  learner?: LearnerData;
}

const Ctx = createContext<DeckRenderContext>({ mode: "present", theme: DEFAULT_THEME });
export const DeckContextProvider = Ctx.Provider;
export const useDeckContext = () => useContext(Ctx);
