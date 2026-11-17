/**
 * Phase 2 — éditeur : clés de brouillon, superposition, cues et plan de publication (adminPublishDrafts).
 */
import { describe, expect, it } from "vitest";
import {
  courseCounters,
  cueErrors,
  draftKey,
  draftTarget,
  isDraftKey,
  overlayCollection,
  overlayDoc,
  parseTarget,
  remapCues,
  targetPath,
  type DraftDoc,
} from "@shared/drafts";
import type { Lesson } from "@shared/models";
import { buildPublishPlan, lessonsNeedingSlides, type DraftEntry } from "../src/lib/drafts";

const text = (id: string, step = 0) => ({ id, kind: "text", x: 0, y: 0, w: 100, h: 50, md: "x", step });
const slide = (order: number, extra: Record<string, unknown> = {}) => ({ order, elements: [text(`t${order}`)], notes: "", hidden: false, background: {}, ...extra });
const lesson = (extra: Partial<Lesson> = {}): Lesson => ({
  moduleId: "m1",
  title: "Leçon",
  order: 0,
  type: "video",
  durationSec: 120,
  freePreview: false,
  published: true,
  ...extra,
});
const entry = (target: string, op: DraftEntry["op"], data?: Record<string, unknown> | null): DraftEntry => ({ key: draftKey(target), target, op, data });

describe("clés de brouillon", () => {
  it("reflètent le chemin cible et se décodent", () => {
    expect(draftKey("course")).toBe("course");
    expect(draftKey("lessons/L1")).toBe("lessons~L1");
    expect(draftKey("decks/L1/slides/s_01")).toBe("decks~L1~slides~s_01");
    expect(draftTarget("decks~L1~slides~s_01")).toBe("decks/L1/slides/s_01");
    expect(targetPath("c1", "course")).toBe("courses/c1");
    expect(targetPath("c1", "quizAnswers/L1")).toBe("courses/c1/quizAnswers/L1");
  });

  it("refusent les cibles hors formation ou mal formées", () => {
    for (const t of ["users/alice", "lessons/a/b", "lessons/", "decks/L1/slides", "reviews/u1", "lessons/a.b"]) expect(() => draftKey(t)).toThrow();
    expect(isDraftKey("lessons~L1~x")).toBe(false);
    expect(draftTarget("orders~o1")).toBeNull();
  });

  it("identifient le type de document et la leçon", () => {
    expect(parseTarget("decks/L1/slides/S1")).toEqual({ kind: "slide", id: "S1", lessonId: "L1" });
    expect(parseTarget("quizzes/L2")).toEqual({ kind: "quiz", id: "L2", lessonId: "L2" });
    expect(parseTarget("modules/M1")).toEqual({ kind: "module", id: "M1", lessonId: undefined });
  });
});

describe("superposition des brouillons", () => {
  const d = (op: DraftDoc["op"], data?: Record<string, unknown>): DraftDoc => ({ target: "x", op, data });
  it("set remplace, merge fusionne, delete masque", () => {
    expect(overlayDoc({ a: 1, b: 2 }, d("set", { a: 3 }))).toEqual({ a: 3 });
    expect(overlayDoc({ a: 1, b: 2 }, d("merge", { a: 3 }))).toEqual({ a: 3, b: 2 });
    expect(overlayDoc({ a: 1 }, d("delete"))).toBeNull();
    expect(overlayDoc({ a: 1 }, undefined)).toEqual({ a: 1 });
  });

  it("ajoute les documents créés en brouillon et ignore les sous-collections", () => {
    const drafts = new Map<string, DraftDoc>([
      ["lessons/L1", { target: "lessons/L1", op: "delete" }],
      ["lessons/L3", { target: "lessons/L3", op: "set", data: { title: "Nouvelle" } }],
      ["lessons/L2", { target: "lessons/L2", op: "set", data: { title: "Modifiée" } }],
      ["decks/L2/slides/S1", { target: "decks/L2/slides/S1", op: "set", data: { order: 0 } }],
    ]);
    const out = overlayCollection([{ id: "L1", title: "A" }, { id: "L2", title: "B" }], drafts, "lessons");
    expect(out).toEqual([
      { id: "L2", title: "Modifiée" },
      { id: "L3", title: "Nouvelle" },
    ]);
  });
});

describe("cues", () => {
  const slides = [{ elements: [] }, { elements: [text("a", 2) as never] }];
  it("valides dans les bornes", () => {
    expect(cueErrors([{ t: 0, slide: 0, step: 0 }, { t: 10, slide: 1, step: 2 }], slides, 60)).toEqual([]);
  });
  it("hors bornes : slide, étape, durée, ordre", () => {
    const errs = cueErrors(
      [
        { t: 5, slide: 2, step: 0 },
        { t: 3, slide: 1, step: 3 },
        { t: 99, slide: 0, step: 0 },
      ],
      slides,
      60,
    );
    expect(errs.join("\n")).toMatch(/slide 3 n'existe pas/);
    expect(errs.join("\n")).toMatch(/étape 3/);
    expect(errs.join("\n")).toMatch(/triés/);
    expect(errs.join("\n")).toMatch(/dépasse la durée/);
  });
  it("sont recalés par identifiant de slide après réorganisation", () => {
    const after = [
      { id: "B", elements: [] },
      { id: "C", hidden: true, elements: [] },
      { id: "A", elements: [text("x", 1) as never] },
    ];
    expect(remapCues([{ t: 0, slide: 0, step: 3 }, { t: 5, slide: 1, step: 0 }, { t: 9, slide: 2, step: 0 }], ["A", "B", "C"], after)).toEqual([
      { t: 0, slide: 1, step: 1 },
      { t: 5, slide: 0, step: 0 },
    ]);
  });
  it("compteurs de formation : leçons publiées uniquement", () => {
    expect(courseCounters([lesson({ durationSec: 60 }), lesson({ durationSec: 30, published: false }), lesson({ durationSec: 15.4 })])).toEqual({
      lessonCount: 2,
      totalDurationSec: 75,
    });
  });
});

describe("plan de publication", () => {
  const base = (drafts: DraftEntry[], opts: { lessons?: [string, Lesson][]; slides?: [string, [string, Record<string, unknown>][]][]; decks?: string[] } = {}) =>
    buildPublishPlan({
      courseId: "c1",
      drafts,
      liveLessons: new Map(opts.lessons ?? [["L1", lesson()]]),
      liveSlides: new Map((opts.slides ?? []).map(([l, s]) => [l, new Map(s)])),
      liveDecks: new Set(opts.decks ?? []),
    });

  it("valide les slides avec slideSchema", () => {
    const plan = base([entry("decks/L1/slides/S1", "set", { order: 0, elements: [{ id: "bad id!", kind: "text" }] })]);
    expect(plan.ops).toEqual([]);
    expect(plan.errors[0]).toMatchObject({ key: "decks~L1~slides~S1" });
  });

  it("refuse une fiche de formation hors champs autorisés ou en remplacement", () => {
    expect(base([entry("course", "merge", { status: "published" })]).errors).toHaveLength(1);
    expect(base([entry("course", "set", { title: "X" })]).errors).toHaveLength(1);
    expect(base([entry("course", "delete")]).errors).toHaveLength(1);
  });

  it("applique slides et support : slideCount recalculé, leçon marquée hasDeck, support créé", () => {
    const plan = base([entry("decks/L1/slides/S1", "set", slide(0)), entry("decks/L1/slides/S2", "set", slide(1))]);
    expect(plan.errors).toEqual([]);
    const byPath = new Map(plan.ops.map((o) => [o.path, o]));
    expect(byPath.get("courses/c1/decks/L1/slides/S1")?.op).toBe("set");
    expect(byPath.get("courses/c1/decks/L1")).toMatchObject({ op: "set", data: { title: "Leçon", slideCount: 2 } });
    expect(byPath.get("courses/c1/lessons/L1")).toMatchObject({ op: "merge", data: { hasDeck: true } });
    expect(byPath.get("courses/c1")).toMatchObject({ op: "merge", touch: true });
  });

  it("refuse des cues hors du support final", () => {
    const plan = base(
      [entry("decks/L1/slides/S2", "delete")],
      {
        lessons: [["L1", lesson({ hasDeck: true, cues: [{ t: 0, slide: 0, step: 0 }, { t: 30, slide: 1, step: 0 }] })]],
        slides: [["L1", [["S1", slide(0)], ["S2", slide(1)]]]],
        decks: ["L1"],
      },
    );
    expect(plan.ops).toEqual([]);
    expect(plan.errors[0]?.message).toMatch(/slide 2 n'existe pas/);
  });

  it("accepte des cues recalés envoyés avec la suppression", () => {
    const plan = base(
      [entry("decks/L1/slides/S2", "delete"), entry("lessons/L1", "set", { ...lesson({ hasDeck: true, cues: [{ t: 0, slide: 0, step: 0 }] }) })],
      {
        lessons: [["L1", lesson({ hasDeck: true, cues: [{ t: 0, slide: 0, step: 0 }, { t: 30, slide: 1, step: 0 }] })]],
        slides: [["L1", [["S1", slide(0)], ["S2", slide(1)]]]],
        decks: ["L1"],
      },
    );
    expect(plan.errors).toEqual([]);
    expect(plan.ops.find((o) => o.path === "courses/c1/decks/L1")).toMatchObject({ op: "merge", data: { slideCount: 1 } });
  });

  it("supprime une leçon avec ses dépendances et recalcule les compteurs", () => {
    const drafts = [entry("lessons/L1", "delete"), entry("content/L1", "set", { body: "x", resources: [] })];
    expect(lessonsNeedingSlides(drafts)).toEqual(["L1"]);
    const plan = base(drafts, {
      lessons: [
        ["L1", lesson({ durationSec: 100 })],
        ["L2", lesson({ durationSec: 40 })],
      ],
      slides: [["L1", [["S1", slide(0)]]]],
      decks: ["L1"],
    });
    expect(plan.errors).toEqual([]);
    const deleted = plan.ops.filter((o) => o.op === "delete").map((o) => o.path).sort();
    expect(deleted).toEqual(
      ["courses/c1/content/L1", "courses/c1/decks/L1", "courses/c1/decks/L1/slides/S1", "courses/c1/lessons/L1", "courses/c1/quizAnswers/L1", "courses/c1/quizzes/L1"].sort(),
    );
    expect(plan.ops.find((o) => o.path === "courses/c1")).toMatchObject({ data: { lessonCount: 1, totalDurationSec: 40 } });
  });

  it("signale un contenu rattaché à une leçon inexistante", () => {
    const plan = base([entry("content/L9", "set", { body: "x", resources: [] })]);
    expect(plan.errors[0]?.message).toMatch(/Leçon introuvable/);
  });

  it("chaque document n'est écrit qu'une fois", () => {
    const plan = base([entry("lessons/L2", "set", { ...lesson({ title: "Nouvelle" }) }), entry("decks/L2/slides/S1", "set", slide(0))], { lessons: [] });
    expect(plan.errors).toEqual([]);
    const paths = plan.ops.map((o) => o.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(plan.ops.find((o) => o.path === "courses/c1/lessons/L2")).toMatchObject({ op: "set", data: { title: "Nouvelle", hasDeck: true } });
  });
});
