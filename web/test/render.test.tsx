/**
 * Phase 2 — éditeur : rendu (serveur, sans navigateur) des écrans d'édition — détecte les erreurs de rendu
 * de chaque panneau (un par type d'élément), de la barre d'édition, du programme, du prompteur et de la synchro.
 */
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { DeckElementKind } from "@shared/deck";
import type { DraftDoc } from "@shared/drafts";

const commits: unknown[] = [];
const session = {
  courseId: "c1",
  course: null,
  direct: false,
  drafts: new Map<string, DraftDoc>([["lessons/l1", { target: "lessons/l1", op: "set", data: {} }]]),
  commit: async (ops: unknown[]) => void commits.push(...ops),
  read: async () => null,
};
vi.mock("~/components/edit/session", () => ({
  useRequiredEditSession: () => session,
  useEditSession: () => session,
  EditSessionProvider: ({ children }: { children: unknown }) => children,
}));

const { EditorShell } = await import("~/components/deck/editor/DeckEditor");
const { EditorStore } = await import("~/components/deck/editor/store");
const { createElement } = await import("~/components/deck/editor/factory");
const { DEFAULT_THEME } = await import("~/components/deck/model");
const { default: EditBar } = await import("~/components/edit/EditBar");
const { default: CurriculumBoard } = await import("~/components/edit/CurriculumBoard");
const { LessonToolbar } = await import("~/components/edit/lesson/LessonEditTools");
const { Teleprompter } = await import("~/components/edit/lesson/Teleprompter");
const { SyncPanel } = await import("~/components/edit/lesson/SyncPanel");
const { PlayerStore } = await import("~/components/player/store");

const lesson = { id: "l1", moduleId: "m1", title: "Le LCR", order: 0, type: "video" as const, durationSec: 600, freePreview: false, published: false, videoId: "v1", hasDeck: true, hasExercise: true, cues: [{ t: 0, slide: 0, step: 0 }] };
const kinds: DeckElementKind[] = ["text", "image", "shape", "table", "chart", "youtube", "accordion", "callout", "sheet", "input", "check"];

function doc() {
  const elements = kinds.map((k) => {
    const el = createElement(k, DEFAULT_THEME);
    if (el.kind === "image") el.src = "https://example.org/x.png";
    return el;
  });
  return { title: "Support", theme: DEFAULT_THEME, slides: [{ id: "s1", order: 0, background: {}, notes: "Script", hidden: false, elements }, { id: "s2", order: 1, background: {}, notes: "", hidden: true, elements: [] }] };
}

const html = (node: React.ReactNode) => renderToString(<MemoryRouter>{node}</MemoryRouter>);

describe("rendu de l'éditeur de slides", () => {
  it("sans sélection : propriétés de la slide, vignettes, script", () => {
    const d = doc();
    const out = html(<EditorShell courseId="c1" lessonId="l1" lesson={lesson} onClose={() => {}} store={new EditorStore(d)} initialSaved={d} />);
    expect(out).toContain("Arrière-plan");
    expect(out).toContain("Script oral");
    expect(out).toContain("Nouvelle slide");
  });

  it.each(kinds)("panneau de propriétés : %s", (kind) => {
    const d = doc();
    const store = new EditorStore(d);
    store.setUi({ selection: [d.slides[0]!.elements.find((e) => e.kind === kind)!.id] });
    const out = html(<EditorShell courseId="c1" lessonId="l1" lesson={lesson} onClose={() => {}} store={store} initialSaved={d} />);
    expect(out).toContain("Construction et animation");
  });

  it("sélection multiple : alignement", () => {
    const d = doc();
    const store = new EditorStore(d);
    store.selectAll();
    expect(html(<EditorShell courseId="c1" lessonId="l1" lesson={lesson} onClose={() => {}} store={store} initialSaved={d} />)).toContain("Répartir horizontalement");
  });
});

describe("rendu de l'édition sur la page", () => {
  it("barre d'édition", () => {
    expect(html(<EditBar courseId="c1" status="published" />)).toContain("Mode édition");
  });
  it("programme (glisser-déposer)", () => {
    const out = html(<CurriculumBoard courseId="c1" modules={[{ id: "m1", title: "Liquidité", order: 0 }, { id: "m2", title: "Vide", order: 1 }]} lessons={[lesson]} />);
    expect(out).toContain("Liquidité");
    expect(out).toContain("Non publiée");
    expect(out).toContain("Module vide");
  });
  it("outils de la leçon", () => {
    const out = html(<LessonToolbar lesson={lesson} hasSlides onTool={() => {}} />);
    for (const label of ["Modifier le support", "Modifier l&#x27;exercice", "Retranscription", "Prompteur", "Synchroniser", "Modifications en brouillon"]) expect(out).toContain(label);
  });
  it("prompteur et synchronisation", () => {
    const d = doc();
    expect(html(<Teleprompter slides={d.slides} theme={DEFAULT_THEME} title="LCR" onClose={() => {}} />)).toContain("Script");
    expect(html(<SyncPanel courseId="c1" lesson={lesson} slides={d.slides} theme={DEFAULT_THEME} store={new PlayerStore()} onClose={() => {}} />)).toContain("Proposer automatiquement");
  });
});
