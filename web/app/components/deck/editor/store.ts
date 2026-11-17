/**
 * Phase 2 — éditeur : état de l'éditeur de slides (document + historique + interface).
 * Store externe minimal (useSyncExternalStore) : le document est immuable, chaque action produit une nouvelle
 * version enregistrée dans l'historique (annuler / rétablir) ; l'interface (slide courante, sélection) n'y est pas.
 */
import { useSyncExternalStore } from "react";
import type { DeckElement, DeckTheme } from "@shared/deck";
import type { SlideWithId } from "../model";
import { cloneElement, duplicateSlide, newSlide, type SlideTemplate } from "./factory";
import { canRedo, canUndo, createHistory, pushHistory, redoHistory, sealHistory, undoHistory, type History } from "./history";
import type { EditorDoc } from "./persist";

export interface EditorUi {
  slideId: string | null;
  selection: string[];
  /** Étape affichée sur le canevas (null = toutes les étapes, éléments masqués en transparence). */
  previewStep: number | null;
  /** Élément texte en cours d'édition directe sur le canevas. */
  editingText: string | null;
}

export interface EditorSnapshot {
  doc: EditorDoc;
  ui: EditorUi;
  canUndo: boolean;
  canRedo: boolean;
  /** Incrémenté à chaque modification du document (sauvegarde automatique). */
  revision: number;
}

/** Presse-papiers partagé entre slides (et entre supports pendant la session). */
let clipboard: DeckElement[] = [];

export class EditorStore {
  private history: History<EditorDoc>;
  private listeners = new Set<() => void>();
  snap: EditorSnapshot;

  constructor(doc: EditorDoc) {
    this.history = createHistory(doc);
    this.snap = { doc, ui: { slideId: doc.slides[0]?.id ?? null, selection: [], previewStep: null, editingText: null }, canUndo: false, canRedo: false, revision: 0 };
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.snap;

  private emit(next: Partial<EditorSnapshot>) {
    this.snap = { ...this.snap, ...next };
    for (const l of this.listeners) l();
  }

  private sync(history: History<EditorDoc>, bump = true) {
    this.history = history;
    const doc = history.present;
    let ui = this.snap.ui;
    // La slide courante et la sélection doivent exister dans le document.
    if (!doc.slides.some((s) => s.id === ui.slideId)) ui = { ...ui, slideId: doc.slides[0]?.id ?? null, selection: [], editingText: null };
    const slide = doc.slides.find((s) => s.id === ui.slideId);
    const sel = ui.selection.filter((id) => slide?.elements.some((e) => e.id === id));
    if (sel.length !== ui.selection.length) ui = { ...ui, selection: sel };
    this.emit({ doc, ui, canUndo: canUndo(history), canRedo: canRedo(history), revision: this.snap.revision + (bump ? 1 : 0) });
  }

  /** Modifie le document. `key` regroupe les modifications rapprochées (glisser, saisie) en une entrée d'historique. */
  update(fn: (doc: EditorDoc) => EditorDoc, key?: string) {
    const next = fn(this.history.present);
    if (next === this.history.present) return;
    // Clé « g:… » = un geste (glisser, redimensionner) : fusionné quelle que soit sa durée, scellé au relâchement.
    this.sync(pushHistory(this.history, next, { key, mergeWindowMs: key?.startsWith("g:") ? Number.POSITIVE_INFINITY : undefined }));
  }
  seal() {
    this.history = sealHistory(this.history);
  }
  undo() {
    this.sync(undoHistory(this.history));
  }
  redo() {
    this.sync(redoHistory(this.history));
  }

  setUi(patch: Partial<EditorUi>) {
    this.emit({ ui: { ...this.snap.ui, ...patch } });
  }

  get slide(): SlideWithId | undefined {
    return this.snap.doc.slides.find((s) => s.id === this.snap.ui.slideId);
  }

  /* ── Slides ── */
  private mapSlide(id: string, fn: (s: SlideWithId) => SlideWithId) {
    return (doc: EditorDoc) => ({ ...doc, slides: doc.slides.map((s) => (s.id === id ? fn(s) : s)) });
  }
  updateSlide(id: string, fn: (s: SlideWithId) => SlideWithId, key?: string) {
    this.update(this.mapSlide(id, fn), key);
  }
  addSlide(template: SlideTemplate = "content", after = this.snap.ui.slideId) {
    const s = newSlide(this.snap.doc.theme, template);
    this.update((doc) => {
      const i = doc.slides.findIndex((x) => x.id === after);
      const slides = [...doc.slides];
      slides.splice(i < 0 ? slides.length : i + 1, 0, s);
      return { ...doc, slides };
    });
    this.setUi({ slideId: s.id, selection: [], previewStep: null });
  }
  duplicateSlide(id: string) {
    const src = this.snap.doc.slides.find((s) => s.id === id);
    if (!src) return;
    const copy = duplicateSlide(src);
    this.update((doc) => {
      const slides = [...doc.slides];
      slides.splice(slides.findIndex((s) => s.id === id) + 1, 0, copy);
      return { ...doc, slides };
    });
    this.setUi({ slideId: copy.id, selection: [] });
  }
  removeSlide(id: string) {
    const i = this.snap.doc.slides.findIndex((s) => s.id === id);
    if (i < 0) return;
    const neighbour = this.snap.doc.slides[i + 1] ?? this.snap.doc.slides[i - 1];
    this.update((doc) => ({ ...doc, slides: doc.slides.filter((s) => s.id !== id) }));
    if (this.snap.ui.slideId === id) this.setUi({ slideId: neighbour?.id ?? null, selection: [] });
  }
  moveSlide(from: number, to: number) {
    this.update((doc) => {
      const slides = [...doc.slides];
      const [s] = slides.splice(from, 1);
      if (!s) return doc;
      slides.splice(Math.max(0, Math.min(slides.length, to)), 0, s);
      return { ...doc, slides };
    });
  }
  toggleHidden(id: string) {
    this.updateSlide(id, (s) => ({ ...s, hidden: !s.hidden }));
  }
  /** Remplace ou complète les slides (import PPTX). */
  insertSlides(slides: SlideWithId[], mode: "append" | "replace") {
    this.update((doc) => ({ ...doc, slides: mode === "replace" ? slides : [...doc.slides, ...slides] }));
    this.setUi({ slideId: slides[0]?.id ?? this.snap.ui.slideId, selection: [] });
  }

  /* ── Éléments de la slide courante ── */
  private mapElements(fn: (els: DeckElement[]) => DeckElement[], key?: string) {
    const id = this.snap.ui.slideId;
    if (id) this.updateSlide(id, (s) => ({ ...s, elements: fn(s.elements) }), key);
  }
  updateElements(ids: readonly string[], fn: (el: DeckElement) => DeckElement, key?: string) {
    const set = new Set(ids);
    this.mapElements((els) => els.map((e) => (set.has(e.id) ? fn(e) : e)), key);
  }
  patchElement<K extends DeckElement>(id: string, patch: Partial<K>, key?: string) {
    this.updateElements([id], (e) => ({ ...e, ...patch }) as DeckElement, key ?? `patch:${id}:${Object.keys(patch).join(",")}`);
  }
  addElements(els: DeckElement[]) {
    this.mapElements((list) => [...list, ...els]);
    this.setUi({ selection: els.map((e) => e.id) });
  }
  removeSelection() {
    const sel = new Set(this.snap.ui.selection);
    if (!sel.size) return;
    this.mapElements((els) => els.filter((e) => !sel.has(e.id)));
    this.setUi({ selection: [], editingText: null });
  }
  selected(): DeckElement[] {
    const sel = new Set(this.snap.ui.selection);
    return this.slide?.elements.filter((e) => sel.has(e.id)) ?? [];
  }
  duplicateSelection() {
    const copies = this.selected().map((e) => cloneElement(e));
    if (copies.length) this.addElements(copies);
  }
  copy() {
    clipboard = this.selected().map((e) => structuredClone(e));
    return clipboard.length;
  }
  cut() {
    this.copy();
    this.removeSelection();
  }
  paste() {
    if (!clipboard.length) return 0;
    const onSlide = new Set(this.slide?.elements.map((e) => e.id));
    // Collé sur la même slide : décalé ; sur une autre : même position.
    const copies = clipboard.map((e) => (onSlide.has(e.id) ? cloneElement(e) : { ...cloneElement(e, 0) }));
    this.addElements(copies);
    clipboard = copies.map((e) => structuredClone(e));
    return copies.length;
  }
  hasClipboard() {
    return clipboard.length > 0;
  }
  selectAll() {
    this.setUi({ selection: this.slide?.elements.map((e) => e.id) ?? [] });
  }
  nudge(dx: number, dy: number) {
    this.updateElements(this.snap.ui.selection, (e) => ({ ...e, x: Math.round(e.x + dx), y: Math.round(e.y + dy) }), "nudge");
  }
  /** Ordre d'empilement (l'ordre du tableau = ordre d'affichage). */
  zOrder(dir: "front" | "back" | "forward" | "backward") {
    const sel = new Set(this.snap.ui.selection);
    if (!sel.size) return;
    this.mapElements((els) => {
      const picked = els.filter((e) => sel.has(e.id));
      const rest = els.filter((e) => !sel.has(e.id));
      if (dir === "front") return [...rest, ...picked];
      if (dir === "back") return [...picked, ...rest];
      const out = [...els];
      const order = dir === "forward" ? [...out.keys()].reverse() : [...out.keys()];
      for (const i of order) {
        if (!sel.has(out[i]!.id)) continue;
        const j = dir === "forward" ? i + 1 : i - 1;
        if (j < 0 || j >= out.length || sel.has(out[j]!.id)) continue;
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    });
  }

  /* ── Support ── */
  setTheme(theme: DeckTheme) {
    this.update((doc) => ({ ...doc, theme }), "theme");
  }
  setTitle(title: string) {
    this.update((doc) => ({ ...doc, title }), "title");
  }
}

export function useEditor<T>(store: EditorStore, select: (s: EditorSnapshot) => T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => select(store.snap),
    () => select(store.snap),
  );
}
