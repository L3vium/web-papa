/**
 * Format des supports de cours (« decks ») — source unique pour le lecteur, l'éditeur,
 * l'import/export PPTX et le connecteur MCP (Claude génère des slides qui doivent passer ce schéma).
 *
 * Stockage : courses/{courseId}/decks/{lessonId} (métadonnées) + …/slides/{slideId} (une slide par document).
 * Coordonnées : canevas virtuel 1920×1080 (16:9), origine en haut à gauche, unités = px virtuels.
 * Texte : Markdown restreint (gras, italique, listes, liens) — rendu sans HTML brut.
 * Firestore interdit les tableaux de tableaux : les grilles sont des listes de lignes `{ cells: [...] }`.
 */
import { z } from "zod";

export const DECK_WIDTH = 1920;
export const DECK_HEIGHT = 1080;

const elementId = z.string().min(1).max(32).regex(/^[A-Za-z0-9_-]+$/);
const md = z.string().max(8_000);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Couleur hexadécimale #RRGGBB attendue");

/** Animations d'entrée, déclenchées à l'étape `step` (0 = visible dès l'affichage de la slide). */
export const DECK_ANIMATIONS = [
  "none",
  "fade",
  "slide-up",
  "slide-left",
  "zoom",
  // Phase 2 — éditeur : animations supplémentaires.
  "slide-down",
  "slide-right",
  "pop",
  "blur",
  "wipe",
] as const;
export type DeckAnimation = (typeof DECK_ANIMATIONS)[number];

const base = {
  id: elementId,
  x: z.number().min(-DECK_WIDTH).max(DECK_WIDTH * 2),
  y: z.number().min(-DECK_HEIGHT).max(DECK_HEIGHT * 2),
  w: z.number().min(1).max(DECK_WIDTH * 2),
  h: z.number().min(1).max(DECK_HEIGHT * 2),
  rotate: z.number().min(-360).max(360).optional(),
  /** Étape de construction : l'élément apparaît quand la slide atteint cette étape. */
  step: z.number().int().min(0).max(50).default(0),
  anim: z.enum(DECK_ANIMATIONS).default("none"),
};

export const textElement = z.object({
  ...base,
  kind: z.literal("text"),
  md,
  style: z
    .object({
      font: z.enum(["display", "body", "mono"]).default("body"),
      size: z.number().min(8).max(240).default(36),
      weight: z.enum(["regular", "medium", "bold"]).default("regular"),
      color: color.optional(),
      align: z.enum(["left", "center", "right"]).default("left"),
      valign: z.enum(["top", "middle", "bottom"]).default("top"),
    })
    .default({ font: "body", size: 36, weight: "regular", align: "left", valign: "top" }),
});

export const imageElement = z.object({
  ...base,
  kind: z.literal("image"),
  /** Chemin Storage (deck-assets/…), image Firestore (fs:courses/…/assets/…) ou URL https. */
  src: z.string().min(1).max(1024),
  alt: z.string().max(300).default(""),
  fit: z.enum(["contain", "cover"]).default("contain"),
});

export const shapeElement = z.object({
  ...base,
  kind: z.literal("shape"),
  shape: z.enum(["rect", "rounded", "ellipse", "line", "arrow"]),
  fill: color.optional(),
  stroke: color.optional(),
  strokeWidth: z.number().min(0).max(40).default(0),
});

export const youtubeElement = z.object({
  ...base,
  kind: z.literal("youtube"),
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/, "Identifiant YouTube à 11 caractères"),
  start: z.number().int().min(0).optional(),
});

export const accordionElement = z.object({
  ...base,
  kind: z.literal("accordion"),
  items: z.array(z.object({ title: z.string().max(200), md })).min(1).max(20),
});

export const calloutElement = z.object({
  ...base,
  kind: z.literal("callout"),
  tone: z.enum(["info", "key", "warning", "success"]).default("info"),
  title: z.string().max(200).optional(),
  md,
});

export const chartElement = z.object({
  ...base,
  kind: z.literal("chart"),
  chartType: z.enum(["bar", "line", "area", "pie", "stacked-bar"]),
  title: z.string().max(200).optional(),
  labels: z.array(z.string().max(80)).min(1).max(100),
  series: z
    .array(z.object({ name: z.string().max(80), values: z.array(z.number()).max(100) }))
    .min(1)
    .max(12),
  unit: z.string().max(12).optional(),
});

const gridRow = (maxCols: number) => z.object({ cells: z.array(z.string().max(500)).max(maxCols) });

export const tableElement = z.object({
  ...base,
  kind: z.literal("table"),
  header: z.boolean().default(true),
  rows: z.array(gridRow(20)).min(1).max(60),
});

/** Tableur : petites feuilles inline, grosses feuilles en JSON dans Storage (`ref`). */
export const sheetElement = z.object({
  ...base,
  kind: z.literal("sheet"),
  rows: z.array(gridRow(52)).max(200).optional(),
  ref: z.string().max(1024).optional(),
  /** L'apprenant peut modifier ses propres valeurs (sauvegardées pour lui uniquement). */
  learnerEditable: z.boolean().default(false),
});

/** Champ de saisie libre pour l'apprenant (réponse conservée dans son espace). */
export const inputElement = z.object({
  ...base,
  kind: z.literal("input"),
  label: z.string().max(200),
  placeholder: z.string().max(200).optional(),
  multiline: z.boolean().default(true),
});

/** Question d'entraînement non notée (la correction est affichée immédiatement, côté client). */
export const checkElement = z.object({
  ...base,
  kind: z.literal("check"),
  prompt: z.string().max(1_000),
  options: z.array(z.object({ id: elementId, text: z.string().max(300), correct: z.boolean() })).min(2).max(8),
  explanation: md.optional(),
});

export const deckElement = z.discriminatedUnion("kind", [
  textElement,
  imageElement,
  shapeElement,
  youtubeElement,
  accordionElement,
  calloutElement,
  chartElement,
  tableElement,
  sheetElement,
  inputElement,
  checkElement,
]);

export const slideSchema = z.object({
  order: z.number().int().min(0).max(10_000),
  background: z
    .object({ color: color.optional(), image: z.string().max(1024).optional() })
    .default({}),
  elements: z.array(deckElement).max(80),
  /** Script oral / notes du formateur (prompteur, export PPTX). */
  notes: md.default(""),
  hidden: z.boolean().default(false),
});

export const deckThemeSchema = z.object({
  primary: color.default("#0b1f3a"),
  accent: color.default("#0f9d75"),
  background: color.default("#ffffff"),
  text: color.default("#14213d"),
});

// Phase 2 — éditeur : thème par défaut (charte du site).
export const DEFAULT_DECK_THEME: DeckTheme = deckThemeSchema.parse({});

export const deckSchema = z.object({
  title: z.string().min(1).max(200),
  theme: deckThemeSchema.default({ primary: "#0b1f3a", accent: "#0f9d75", background: "#ffffff", text: "#14213d" }),
  slideCount: z.number().int().min(0).max(500),
});

export type DeckElement = z.infer<typeof deckElement>;
export type GridRow = z.infer<ReturnType<typeof gridRow>>;
export type DeckElementKind = DeckElement["kind"];
export type Slide = z.infer<typeof slideSchema>;
export type DeckTheme = z.infer<typeof deckThemeSchema>;
export type Deck = z.infer<typeof deckSchema>;

/** Nombre d'étapes de construction d'une slide (0 si tout est visible d'emblée). */
export function slideStepCount(slide: Pick<Slide, "elements">): number {
  return slide.elements.reduce((max, el) => Math.max(max, el.step ?? 0), 0);
}
