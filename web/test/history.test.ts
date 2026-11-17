import { describe, expect, it } from "vitest";
import { canRedo, canUndo, createHistory, pushHistory, redoHistory, sealHistory, undoHistory } from "~/components/deck/editor/history";
import { EditorStore } from "~/components/deck/editor/store";
import type { EditorDoc } from "~/components/deck/editor/persist";
import { DEFAULT_THEME } from "~/components/deck/model";

describe("historique annuler / rétablir", () => {
  it("empile, annule et rétablit", () => {
    let h = createHistory(1);
    h = pushHistory(h, 2, { now: 0 });
    h = pushHistory(h, 3, { now: 10_000 });
    expect(h.present).toBe(3);
    h = undoHistory(h);
    expect(h.present).toBe(2);
    expect(canRedo(h)).toBe(true);
    h = redoHistory(h);
    expect(h.present).toBe(3);
    h = undoHistory(undoHistory(h));
    expect(h.present).toBe(1);
    expect(canUndo(h)).toBe(false);
    expect(undoHistory(h)).toBe(h);
  });

  it("une nouvelle modification efface le futur", () => {
    let h = pushHistory(pushHistory(createHistory("a"), "b", { now: 0 }), "c", { now: 5000 });
    h = undoHistory(h);
    h = pushHistory(h, "d", { now: 9000 });
    expect(h.future).toEqual([]);
    expect(h.past).toEqual(["a", "b"]);
  });

  it("fusionne les modifications rapprochées d'une même clé", () => {
    let h = createHistory(0);
    h = pushHistory(h, 1, { key: "move", now: 0 });
    h = pushHistory(h, 2, { key: "move", now: 300 });
    h = pushHistory(h, 3, { key: "move", now: 600 });
    expect(h.past).toEqual([0]);
    h = pushHistory(h, 4, { key: "move", now: 5000 });
    expect(h.past).toEqual([0, 3]);
    h = pushHistory(sealHistory(h), 5, { key: "move", now: 5100 });
    expect(h.past).toEqual([0, 3, 4]);
  });

  it("limite la profondeur", () => {
    let h = createHistory(0);
    for (let i = 1; i <= 10; i++) h = pushHistory(h, i, { now: i * 10_000, limit: 3 });
    expect(h.past).toEqual([7, 8, 9]);
  });

  it("le store regroupe un geste (clé g:) et l'annule d'un coup", () => {
    const doc: EditorDoc = {
      title: "T",
      theme: DEFAULT_THEME,
      slides: [{ id: "s1", order: 0, background: {}, notes: "", hidden: false, elements: [{ id: "e1", kind: "shape", shape: "rect", x: 0, y: 0, w: 10, h: 10, step: 0, anim: "none", strokeWidth: 0 }] }],
    };
    const store = new EditorStore(doc);
    for (let i = 1; i <= 5; i++) store.updateElements(["e1"], (e) => ({ ...e, x: i * 10 }), "g:move:1");
    store.seal();
    expect(store.snap.doc.slides[0]!.elements[0]!.x).toBe(50);
    store.undo();
    expect(store.snap.doc.slides[0]!.elements[0]!.x).toBe(0);
    store.redo();
    expect(store.snap.doc.slides[0]!.elements[0]!.x).toBe(50);
  });

  it("store : z-order, copier-coller, suppression, slides", () => {
    const el = (id: string) => ({ id, kind: "shape" as const, shape: "rect" as const, x: 0, y: 0, w: 10, h: 10, step: 0, anim: "none" as const, strokeWidth: 0 });
    const store = new EditorStore({ title: "T", theme: DEFAULT_THEME, slides: [{ id: "s1", order: 0, background: {}, notes: "", hidden: false, elements: [el("a"), el("b"), el("c")] }] });
    const ids = () => store.snap.doc.slides[0]!.elements.map((e) => e.id);
    store.setUi({ selection: ["a"] });
    store.zOrder("front");
    expect(ids()).toEqual(["b", "c", "a"]);
    store.zOrder("backward");
    expect(ids()).toEqual(["b", "a", "c"]);
    store.copy();
    store.paste();
    expect(ids()).toHaveLength(4);
    expect(store.snap.ui.selection).toHaveLength(1);
    expect(store.snap.ui.selection[0]).not.toBe("a");
    store.removeSelection();
    expect(ids()).toEqual(["b", "a", "c"]);
    store.addSlide("blank");
    expect(store.snap.doc.slides).toHaveLength(2);
    expect(store.snap.ui.slideId).toBe(store.snap.doc.slides[1]!.id);
    store.moveSlide(1, 0);
    expect(store.snap.doc.slides[1]!.id).toBe("s1");
    store.removeSlide("s1");
    expect(store.snap.doc.slides).toHaveLength(1);
  });
});
