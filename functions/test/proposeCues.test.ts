import { describe, expect, it } from "vitest";
import { alignSlides, alignmentTokens, proposeCues } from "@shared/transcript";
import type { TranscriptSegment } from "@shared/models";

const SCRIPTS = [
  "Bienvenue dans ce module consacré au risque de crédit. Nous verrons comment la banque évalue un emprunteur.",
  "Le ratio de solvabilité Bâle III impose un niveau minimal de fonds propres CET1 rapporté aux actifs pondérés.",
  "La lutte contre le blanchiment de capitaux, LCB-FT, exige une vigilance constante sur les clients et les opérations suspectes.",
  "Enfin, la directive CSRD oblige les entreprises à publier des informations de durabilité auditées.",
];

/** Découpe un texte en segments d'environ 8 mots, 0,4 s par mot, à partir de `t0`. */
function toSegments(texts: string[], t0 = 0, gap = 0): TranscriptSegment[] {
  const out: TranscriptSegment[] = [];
  let t = t0;
  for (const text of texts) {
    const w = text.split(/\s+/);
    for (let i = 0; i < w.length; i += 8) {
      const chunk = w.slice(i, i + 8);
      out.push({ start: t, end: t + chunk.length * 0.4, text: chunk.join(" ") });
      t += chunk.length * 0.4;
    }
    t += gap;
  }
  return out;
}

/** Début (secondes) du texte n°k dans toSegments(texts). */
function startOf(texts: string[], k: number, gap = 0): number {
  return texts.slice(0, k).reduce((t, s) => t + s.split(/\s+/).length * 0.4 + gap, 0);
}

describe("alignmentTokens", () => {
  it("normalise accents, casse, pluriels et mots outils", () => {
    expect(alignmentTokens("Les Règles **prudentielles** de Bâle III")).toEqual(["regle", "pruden", "bale", "iii"]);
  });
});

describe("proposeCues", () => {
  it("script lu à l'identique : chaque slide démarre au bon segment", () => {
    const segs = toSegments(SCRIPTS, 0, 2);
    const cues = proposeCues(
      SCRIPTS.map((notes) => ({ notes, steps: 0 })),
      segs,
    );
    expect(cues.map((c) => c.slide)).toEqual([0, 1, 2, 3]);
    expect(cues[0]!.t).toBe(0);
    for (let k = 1; k < SCRIPTS.length; k++) expect(cues[k]!.t).toBeCloseTo(startOf(SCRIPTS, k, 2), 1);
  });

  it("script paraphrasé, avec introduction hors script : ordre et positions approximatives conservés", () => {
    const spoken = [
      "Bonjour à tous, merci d'être là, on commence tout de suite.",
      "Dans ce module on parle du risque de crédit, c'est-à-dire comment une banque évalue la capacité d'un emprunteur à rembourser.",
      "Passons à Bâle III : le ratio de solvabilité exige un minimum de fonds propres CET1 par rapport aux actifs pondérés par les risques.",
      "Autre sujet majeur, le blanchiment de capitaux. La LCB-FT impose une vigilance sur chaque client et de signaler les opérations suspectes.",
      "Pour finir, la CSRD : les entreprises doivent publier des informations de durabilité, et elles sont auditées.",
    ];
    const segs = toSegments(spoken);
    const { cues, slides } = alignSlides(
      SCRIPTS.map((notes) => ({ notes, steps: 0 })),
      segs,
    );
    expect(cues.map((c) => c.slide)).toEqual([0, 1, 2, 3]);
    expect(cues[0]!.t).toBe(0); // l'introduction reste sur la première slide
    // Chaque slide démarre à ±1 segment (≈ 3,2 s) du passage correspondant.
    for (let k = 1; k < SCRIPTS.length; k++) expect(Math.abs(cues[k]!.t - startOf(spoken, k + 1))).toBeLessThanOrEqual(3.3);
    expect(slides.every((s) => s.score > 0.2)).toBe(true);
  });

  it("slide absente de la vidéo : pas de cue, les autres restent alignées", () => {
    const spoken = [SCRIPTS[0]!, SCRIPTS[1]!, SCRIPTS[3]!]; // la slide 2 (LCB-FT) n'est jamais prononcée
    const segs = toSegments(spoken);
    const { cues, slides } = alignSlides(
      SCRIPTS.map((notes) => ({ notes, steps: 0 })),
      segs,
    );
    expect(cues.map((c) => c.slide)).toEqual([0, 1, 3]);
    expect(slides[2]).toMatchObject({ slide: 2, start: null, end: null });
    expect(cues[1]!.t).toBeCloseTo(startOf(spoken, 1), 1);
    expect(cues[2]!.t).toBeCloseTo(startOf(spoken, 2), 1);
  });

  it("répartit les étapes dans la fenêtre de la slide (paragraphes du script)", () => {
    const notes = ["Premier point : la liquidité des banques.", "Deuxième point : le ratio LCR.", "Troisième point : le ratio NSFR."];
    const slides = [
      { notes: "Introduction générale du cours de gestion actif passif.", steps: 0 },
      { notes: notes.join("\n\n"), steps: 2 },
    ];
    const spoken = [slides[0]!.notes, ...notes];
    const segs = toSegments(spoken);
    const cues = proposeCues(slides, segs);
    expect(cues.map((c) => [c.slide, c.step])).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
      [1, 2],
    ]);
    const s1 = cues[1]!.t;
    expect(cues[2]!.t).toBeGreaterThan(s1);
    expect(cues[3]!.t).toBeGreaterThan(cues[2]!.t);
    // Les étapes tombent près du début des paragraphes correspondants (±2 s).
    expect(Math.abs(cues[2]!.t - startOf(spoken, 2))).toBeLessThanOrEqual(2);
    expect(Math.abs(cues[3]!.t - startOf(spoken, 3))).toBeLessThanOrEqual(2);
  });

  it("entrées vides", () => {
    expect(proposeCues([], toSegments(SCRIPTS))).toEqual([]);
    expect(proposeCues([{ notes: "x", steps: 0 }], [])).toEqual([]);
  });

  it("reste rapide sur une longue vidéo (60 slides, 1 h de retranscription)", () => {
    const slides = Array.from({ length: 60 }, (_, i) => ({ notes: `Notion ${i} : thème${i} concept${i} exemple${i} chiffre${i}.`, steps: 1 }));
    const segs = Array.from({ length: 900 }, (_, k) => ({ start: k * 4, end: k * 4 + 4, text: `On détaille thème${Math.floor(k / 15)} et concept${Math.floor(k / 15)}.` }));
    const t0 = Date.now();
    const cues = proposeCues(slides, segs);
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(cues.filter((c) => c.step === 0).map((c) => c.slide)).toEqual(slides.map((_, i) => i));
    for (let i = 1; i < cues.length; i++) expect(cues[i]!.t).toBeGreaterThanOrEqual(cues[i - 1]!.t);
  });
});
