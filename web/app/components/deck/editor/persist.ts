/**
 * Phase 2 — éditeur : sauvegarde du support (fonctions pures, testées dans web/test/persist.test.ts).
 * Compare la dernière version enregistrée à la version éditée et produit les opérations minimales :
 * slides modifiées / ajoutées / supprimées, métadonnées du support, leçon (hasDeck, cues recalés).
 * Les slides invalides (schéma) ne sont pas enregistrées : l'erreur est affichée dans l'éditeur.
 */
import { deckElement, slideSchema, type DeckTheme, type Slide } from "@shared/deck";
import { draftTargets, remapCues } from "@shared/drafts";
import type { Lesson } from "@shared/models";
import type { WithId } from "~/lib/firestore-hooks";
import type { SlideWithId } from "../model";

export interface EditorDoc {
  title: string;
  theme: DeckTheme;
  slides: SlideWithId[];
}

export interface SaveOp {
  target: string;
  op: "set" | "delete";
  data?: Record<string, unknown>;
}

/** Document Firestore d'une slide (sans identifiant, `order` = position). */
export function storedSlide(s: SlideWithId, order: number): Slide {
  const { id: _id, ...rest } = s;
  return JSON.parse(JSON.stringify({ ...rest, order })) as Slide;
}

export interface Validation {
  /** slideId → message (slide non enregistrable). */
  slides: Map<string, string>;
  /** elementId → message. */
  elements: Map<string, string>;
}

const issue = (e: { issues: { path: PropertyKey[]; message: string }[] }) => {
  const i = e.issues[0];
  return i ? `${i.path.map(String).join(".") || "valeur"} : ${i.message}` : "Données invalides";
};

export function validateDoc(doc: EditorDoc): Validation {
  const slides = new Map<string, string>();
  const elements = new Map<string, string>();
  doc.slides.forEach((s, i) => {
    for (const el of s.elements) {
      const p = deckElement.safeParse(el);
      if (!p.success) elements.set(el.id, issue(p.error));
    }
    const p = slideSchema.safeParse(storedSlide(s, i));
    if (!p.success) slides.set(s.id, `Slide ${i + 1} — ${issue(p.error)}`);
    else if (JSON.stringify(p.data).length > 900_000) slides.set(s.id, `Slide ${i + 1} — trop volumineuse (900 Ko max).`);
  });
  return { slides, elements };
}

const visibleIds = (slides: readonly SlideWithId[]) => slides.filter((s) => !s.hidden).map((s) => s.id);

/**
 * Opérations de sauvegarde. `saved` = dernière version enregistrée (null au premier enregistrement d'un support neuf).
 * Renvoie aussi la nouvelle version de référence (les slides invalides gardent leur version enregistrée).
 */
export function buildSaveOps(
  lessonId: string,
  saved: EditorDoc | null,
  current: EditorDoc,
  lesson: WithId<Lesson> | null,
  invalid: ReadonlySet<string> = new Set(),
): { ops: SaveOp[]; nextSaved: EditorDoc } {
  const ops: SaveOp[] = [];
  const before = new Map((saved?.slides ?? []).map((s, i) => [s.id, JSON.stringify(storedSlide(s, i))]));
  const savedById = new Map((saved?.slides ?? []).map((s) => [s.id, s]));
  const nextSlides: SlideWithId[] = [];

  current.slides.forEach((s, i) => {
    if (invalid.has(s.id)) {
      const old = savedById.get(s.id);
      if (old) nextSlides.push(old);
      return;
    }
    nextSlides.push(s);
    const data = storedSlide(s, i);
    if (before.get(s.id) !== JSON.stringify(data)) ops.push({ target: draftTargets.slide(lessonId, s.id), op: "set", data: data as unknown as Record<string, unknown> });
  });
  const keep = new Set(current.slides.map((s) => s.id));
  for (const id of before.keys()) if (!keep.has(id)) ops.push({ target: draftTargets.slide(lessonId, id), op: "delete" });

  const countChanged = (saved?.slides.length ?? -1) !== nextSlides.length;
  if (!saved || countChanged || saved.title !== current.title || JSON.stringify(saved.theme) !== JSON.stringify(current.theme)) {
    ops.push({ target: draftTargets.deck(lessonId), op: "set", data: { title: current.title.trim() || "Support", theme: { ...current.theme }, slideCount: nextSlides.length } });
  }

  // Leçon : support présent + cues recalés sur les nouvelles positions des slides (s'il n'y a pas de slide en erreur).
  if (lesson) {
    const patch: Partial<Lesson> = {};
    if (lesson.hasDeck !== true && nextSlides.length > 0) patch.hasDeck = true;
    if (lesson.cues?.length && saved && invalid.size === 0 && ops.some((o) => o.target.includes("/slides/"))) {
      // Remap par identifiant : inchangé si l'ordre et les étapes des slides visibles n'ont pas bougé.
      const cues = remapCues(lesson.cues, visibleIds(saved.slides), nextSlides);
      if (JSON.stringify(cues) !== JSON.stringify(lesson.cues)) patch.cues = cues;
    }
    if (Object.keys(patch).length) {
      const { id: _id, ...data } = lesson;
      ops.push({ target: draftTargets.lesson(lessonId), op: "set", data: JSON.parse(JSON.stringify({ ...data, ...patch })) });
    }
  }
  return { ops, nextSaved: { title: current.title, theme: current.theme, slides: nextSlides } };
}
