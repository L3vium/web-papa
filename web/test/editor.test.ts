import { describe, expect, it } from "vitest";
import { slideSchema, deckElement, type DeckElementKind } from "@shared/deck";
import { draftKey } from "@shared/drafts";
import { cloneElement, createElement, parseYoutube, SLIDE_TEMPLATES, type SlideTemplate } from "~/components/deck/editor/factory";
import { buildSaveOps, validateDoc, type EditorDoc } from "~/components/deck/editor/persist";
import { DEFAULT_THEME, type SlideWithId } from "~/components/deck/model";
import { applyFormat } from "~/components/edit/format";
import { moveCue, recordCue, undoCue } from "~/components/edit/lesson/sync";

const text = (id: string, step = 0) => ({ id, kind: "text" as const, x: 0, y: 0, w: 100, h: 50, md: id, step, anim: "none" as const, style: { font: "body" as const, size: 36, weight: "regular" as const, align: "left" as const, valign: "top" as const } });
const slide = (id: string, extra: Partial<SlideWithId> = {}): SlideWithId => ({ id, order: 0, background: {}, notes: "", hidden: false, elements: [text(`t${id}`)], ...extra });
const lesson = { id: "L1", moduleId: "m", title: "Leçon", order: 0, type: "video" as const, durationSec: 100, freePreview: false, published: true };

describe("fabrique d'éléments", () => {
  it("chaque type et chaque modèle passent le schéma partagé", () => {
    const kinds: DeckElementKind[] = ["text", "image", "shape", "table", "chart", "youtube", "accordion", "callout", "sheet", "input", "check"];
    for (const k of kinds) {
      const el = createElement(k, DEFAULT_THEME);
      if (k === "image") (el as { src: string }).src = "deck-assets/c/l/x.png";
      expect(deckElement.safeParse(el).success, k).toBe(true);
    }
    for (const t of Object.keys(SLIDE_TEMPLATES) as SlideTemplate[]) {
      expect(slideSchema.safeParse({ order: 0, elements: SLIDE_TEMPLATES[t].build(DEFAULT_THEME) }).success, t).toBe(true);
    }
  });
  it("duplication : nouveaux identifiants (options comprises), décalage", () => {
    const el = createElement("check", DEFAULT_THEME);
    const copy = cloneElement(el);
    expect(copy.id).not.toBe(el.id);
    expect(copy.x).toBe(el.x + 32);
    if (copy.kind === "check" && el.kind === "check") expect(copy.options[0]!.id).not.toBe(el.options[0]!.id);
  });
  it("liens YouTube", () => {
    expect(parseYoutube("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s")).toEqual({ videoId: "dQw4w9WgXcQ", start: 90 });
    expect(parseYoutube("youtu.be/dQw4w9WgXcQ?t=42")).toEqual({ videoId: "dQw4w9WgXcQ", start: 42 });
    expect(parseYoutube("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toEqual({ videoId: "dQw4w9WgXcQ" });
    expect(parseYoutube("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")).toEqual({ videoId: "dQw4w9WgXcQ" });
    expect(parseYoutube("dQw4w9WgXcQ")).toEqual({ videoId: "dQw4w9WgXcQ" });
    expect(parseYoutube("https://vimeo.com/123")).toBeNull();
    expect(parseYoutube("https://youtube.com/watch?v=short")).toBeNull();
  });
});

describe("sauvegarde du support", () => {
  const base: EditorDoc = { title: "Support", theme: DEFAULT_THEME, slides: [slide("A"), slide("B"), slide("C")] };

  it("premier enregistrement : toutes les slides, le support et hasDeck", () => {
    const { ops } = buildSaveOps("L1", null, base, lesson);
    expect(ops.filter((o) => o.target.includes("/slides/")).map((o) => o.target)).toEqual(["decks/L1/slides/A", "decks/L1/slides/B", "decks/L1/slides/C"]);
    expect(ops.find((o) => o.target === "decks/L1")?.data).toMatchObject({ title: "Support", slideCount: 3 });
    expect(ops.find((o) => o.target === "lessons/L1")?.data).toMatchObject({ hasDeck: true });
    // Les cibles produites sont des cibles de brouillon valides.
    for (const o of ops) expect(() => draftKey(o.target)).not.toThrow();
  });

  it("ne réécrit que ce qui change", () => {
    const edited: EditorDoc = { ...base, slides: base.slides.map((s) => (s.id === "B" ? { ...s, notes: "Script" } : s)) };
    const { ops } = buildSaveOps("L1", base, edited, { ...lesson, hasDeck: true });
    expect(ops.map((o) => o.target)).toEqual(["decks/L1/slides/B"]);
    expect(buildSaveOps("L1", base, base, { ...lesson, hasDeck: true }).ops).toEqual([]);
  });

  it("réordonnancement / suppression : ordres réécrits, cues recalés", () => {
    const withCues = { ...lesson, hasDeck: true, cues: [{ t: 0, slide: 0, step: 0 }, { t: 10, slide: 1, step: 0 }, { t: 20, slide: 2, step: 0 }] };
    const edited: EditorDoc = { ...base, slides: [base.slides[2]!, base.slides[0]!] }; // C, A — B supprimée
    const { ops } = buildSaveOps("L1", base, edited, withCues);
    expect(ops.find((o) => o.target === "decks/L1/slides/B")?.op).toBe("delete");
    expect(ops.find((o) => o.target === "decks/L1/slides/C")?.data).toMatchObject({ order: 0 });
    expect(ops.find((o) => o.target === "decks/L1")?.data).toMatchObject({ slideCount: 2 });
    expect(ops.find((o) => o.target === "lessons/L1")?.data).toMatchObject({
      cues: [
        { t: 0, slide: 1, step: 0 },
        { t: 20, slide: 0, step: 0 },
      ],
    });
  });

  it("slide invalide : non enregistrée, version précédente conservée", () => {
    const broken = slide("B", { elements: [{ ...text("x"), w: 0 }] });
    const edited: EditorDoc = { ...base, slides: [base.slides[0]!, broken, base.slides[2]!] };
    const v = validateDoc(edited);
    expect(v.slides.has("B")).toBe(true);
    expect(v.elements.has("x")).toBe(true);
    const { ops, nextSaved } = buildSaveOps("L1", base, edited, { ...lesson, hasDeck: true }, new Set(v.slides.keys()));
    expect(ops.some((o) => o.target === "decks/L1/slides/B")).toBe(false);
    expect(nextSaved.slides[1]).toBe(base.slides[1]);
  });
});

describe("enregistreur de synchronisation", () => {
  const slides = [{ elements: [text("a"), text("b", 1)] }, { elements: [text("c")] }];
  it("chaque appui pose l'étape ou la slide suivante", () => {
    let r = recordCue([], 5, slides);
    expect(r.cues).toEqual([{ t: 0, slide: 0, step: 0 }, { t: 5, slide: 0, step: 1 }]);
    r = recordCue(r.cues, 9.123, slides);
    expect(r.recorded).toEqual({ t: 9.12, slide: 1, step: 0 });
    expect(recordCue(r.cues, 12, slides).recorded).toBeNull();
  });
  it("réenregistrer remplace les repères suivants ; retirer et déplacer", () => {
    const cues = [{ t: 0, slide: 0, step: 0 }, { t: 5, slide: 0, step: 1 }, { t: 9, slide: 1, step: 0 }];
    expect(recordCue(cues, 7, slides).cues).toEqual([{ t: 0, slide: 0, step: 0 }, { t: 5, slide: 0, step: 1 }, { t: 7, slide: 1, step: 0 }]);
    expect(undoCue(cues, 8)).toEqual([cues[0], cues[2]]);
    expect(undoCue([cues[0]!], 8)).toEqual([cues[0]]);
    expect(moveCue(cues, 1, 20, 60)[1]!.t).toBe(8.95);
    expect(moveCue(cues, 1, -3, 60)[1]!.t).toBe(0.05);
  });
});

describe("mise en forme Markdown", () => {
  it("gras autour de la sélection ou d'un texte d'exemple", () => {
    expect(applyFormat("un mot ici", 3, 6, { before: "**" })).toEqual({ text: "un **mot** ici", start: 5, end: 8 });
    expect(applyFormat("", 0, 0, { before: "*", placeholder: "texte" }).text).toBe("*texte*");
  });
  it("listes : préfixe ajouté puis retiré", () => {
    const r = applyFormat("a\nb", 0, 3, { before: "- ", line: true });
    expect(r.text).toBe("- a\n- b");
    expect(applyFormat(r.text, 0, r.text.length, { before: "- ", line: true }).text).toBe("a\nb");
    expect(applyFormat("a\nb", 0, 3, { before: "1. ", line: true }).text).toBe("1. a\n2. b");
  });
});
