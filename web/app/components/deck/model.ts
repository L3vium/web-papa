/**
 * Utilitaires purs du moteur de slides (lecture et, en phase 2, édition) :
 * normalisation des données Firestore (valeurs par défaut du schéma partagé), synchronisation par cues,
 * chapitres, titres de slides.
 */
import { deckElement, deckThemeSchema, slideSchema, type DeckElement, type DeckTheme, type Slide } from "@shared/deck";
import type { SlideCue } from "@shared/models";

export type SlideWithId = Slide & { id: string };

export const DEFAULT_THEME: DeckTheme = deckThemeSchema.parse({});

/** Applique les valeurs par défaut du schéma ; écarte les éléments invalides plutôt que toute la slide. */
export function normalizeSlide(raw: unknown): Slide | null {
  const full = slideSchema.safeParse(raw);
  if (full.success) return full.data;
  const o = (raw ?? {}) as Record<string, unknown>;
  const elements: DeckElement[] = Array.isArray(o.elements)
    ? o.elements.flatMap((e) => {
        const p = deckElement.safeParse(e);
        if (!p.success) console.warn("Élément de slide ignoré (invalide)", p.error.issues[0]);
        return p.success ? [p.data] : [];
      })
    : [];
  const partial = slideSchema.safeParse({ ...o, elements });
  return partial.success ? partial.data : null;
}

export function normalizeTheme(raw: unknown): DeckTheme {
  const p = deckThemeSchema.safeParse(raw ?? {});
  return p.success ? p.data : DEFAULT_THEME;
}

/** Nombre d'étapes de construction d'une slide (0 = tout visible d'emblée). */
export function stepCount(slide: Pick<Slide, "elements"> | undefined): number {
  return slide ? slide.elements.reduce((m, el) => Math.max(m, el.step ?? 0), 0) : 0;
}

/** Position dans le support : index de slide (ordre `order`, 0-based) + étape de construction. */
export interface DeckPosition {
  slide: number;
  step: number;
}

/** Cue courant = dernier cue tel que t ≤ temps courant (cues triés par t). */
export function cueAt(cues: SlideCue[] | undefined, t: number): DeckPosition | null {
  if (!cues?.length) return null;
  let lo = 0;
  let hi = cues.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid]!.t <= t + 1e-3) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  const c = cues[Math.max(0, found)]!;
  return found < 0 ? { slide: c.slide, step: 0 } : { slide: c.slide, step: c.step };
}

/** Premier instant où une slide est affichée (null si aucun cue ne la cible). */
export function firstCueTime(cues: SlideCue[] | undefined, slide: number): number | null {
  const c = cues?.find((x) => x.slide === slide);
  return c ? c.t : null;
}

export const sortCues = (cues: SlideCue[] | undefined): SlideCue[] =>
  (cues ?? []).filter((c) => Number.isFinite(c.t) && c.t >= 0).slice().sort((a, b) => a.t - b.t);

/** Texte brut d'un Markdown restreint (titres de chapitres, vignettes). */
export function plainText(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>~|-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Titre d'une slide : le texte le plus haut placé (en privilégiant la police « display »). */
export function slideTitle(slide: Slide | undefined, index: number): string {
  const fallback = `Slide ${index + 1}`;
  if (!slide) return fallback;
  const texts = slide.elements.filter((e): e is Extract<DeckElement, { kind: "text" }> => e.kind === "text" && plainText(e.md).length > 0);
  if (!texts.length) return fallback;
  const best = [...texts].sort((a, b) => {
    const da = a.style?.font === "display" ? 0 : 1;
    const db = b.style?.font === "display" ? 0 : 1;
    return da - db || a.y - b.y;
  })[0]!;
  const t = plainText(best.md);
  return t.length > 80 ? `${t.slice(0, 77)}…` : t;
}

export interface Chapter {
  t: number;
  slide: number;
  title: string;
}

/** Chapitres de la vidéo : un par changement de slide dans les cues. */
export function chaptersFromCues(cues: SlideCue[], slides: Slide[]): Chapter[] {
  const out: Chapter[] = [];
  let last = -1;
  for (const c of cues) {
    if (c.slide === last) continue;
    last = c.slide;
    out.push({ t: c.t, slide: c.slide, title: slideTitle(slides[c.slide], c.slide) });
  }
  return out;
}

/** Position suivante en parcourant les étapes puis les slides (null en fin de support). */
export function nextPosition(slides: Slide[], pos: DeckPosition): DeckPosition | null {
  if (pos.step < stepCount(slides[pos.slide])) return { slide: pos.slide, step: pos.step + 1 };
  if (pos.slide < slides.length - 1) return { slide: pos.slide + 1, step: 0 };
  return null;
}

/** Position précédente (revient à la dernière étape de la slide précédente). */
export function prevPosition(slides: Slide[], pos: DeckPosition): DeckPosition | null {
  if (pos.step > 0) return { slide: pos.slide, step: pos.step - 1 };
  if (pos.slide > 0) return { slide: pos.slide - 1, step: stepCount(slides[pos.slide - 1]) };
  return null;
}

/** Clé de saisie d'une cellule de tableur. */
export const sheetCellKey = (elementId: string, r: number, c: number) => `${elementId}:${r}:${c}`;

/** Lettres de colonne façon tableur : 0 → A, 25 → Z, 26 → AA. */
export function columnLabel(i: number): string {
  let s = "";
  let n = i + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
