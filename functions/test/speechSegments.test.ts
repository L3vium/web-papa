import { describe, expect, it } from "vitest";
import { durationToSec, segmentWords, wordsFromResults, type TimedWord } from "../src/lib/speechSegments";

/** Fabrique des mots réguliers (0,4 s chacun, sans silence) à partir d'un texte. */
function words(text: string, start = 0, step = 0.4): TimedWord[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((t, i) => ({ text: t, start: start + i * step, end: start + (i + 1) * step - 0.05 }));
}

describe("segmentWords", () => {
  it("coupe sur les fins de phrase", () => {
    const segs = segmentWords(words("Bonjour à tous et bienvenue. Aujourd'hui nous parlons du risque de crédit. C'est essentiel."));
    expect(segs.map((s) => s.text)).toEqual([
      "Bonjour à tous et bienvenue.",
      "Aujourd'hui nous parlons du risque de crédit.",
      "C'est essentiel.",
    ]);
    expect(segs[0]!.start).toBe(0);
    for (let i = 1; i < segs.length; i++) expect(segs[i]!.start).toBeGreaterThanOrEqual(segs[i - 1]!.end);
  });

  it("ne crée pas de segment minuscule pour une phrase très courte", () => {
    const segs = segmentWords(words("Bonjour. Voici le programme de la formation sur la conformité."));
    expect(segs).toHaveLength(1);
  });

  it("respecte la durée et la longueur maximales sans couper de mot", () => {
    const text = Array.from({ length: 120 }, (_, i) => `mot${i}`).join(" ");
    const input = words(text);
    const segs = segmentWords(input, { maxSec: 12, maxChars: 140 });
    for (const s of segs) {
      expect(s.end - s.start).toBeLessThanOrEqual(12);
      expect(s.text.length).toBeLessThanOrEqual(140);
    }
    // Aucun mot perdu ni coupé.
    expect(segs.map((s) => s.text).join(" ")).toBe(text);
  });

  it("préfère couper après une virgule quand le segment est trop long", () => {
    const text =
      "Le ratio de liquidité à court terme mesure la capacité de la banque à survivre trente jours, en situation de stress sévère sur les marchés interbancaires et les dépôts";
    const segs = segmentWords(words(text, 0, 0.2), { maxChars: 140, maxSec: 60 });
    expect(segs[0]!.text.endsWith("jours,")).toBe(true);
    expect(segs.map((s) => s.text).join(" ")).toBe(text);
  });

  it("coupe sur un long silence et recolle la ponctuation isolée", () => {
    const input: TimedWord[] = [
      { text: "Première", start: 0, end: 0.5 },
      { text: "partie", start: 0.5, end: 1 },
      { text: "importante", start: 1, end: 1.6 },
      { text: "Deuxième", start: 5, end: 5.5 },
      { text: "partie", start: 5.5, end: 6 },
      { text: "?", start: 6, end: 6.1 },
    ];
    const segs = segmentWords(input);
    expect(segs).toHaveLength(2);
    expect(segs[0]).toEqual({ start: 0, end: 1.6, text: "Première partie importante" });
    expect(segs[1]!.text).toBe("Deuxième partie ?");
  });

  it("gère une entrée vide", () => {
    expect(segmentWords([])).toEqual([]);
  });
});

describe("lecture de la réponse Speech-to-Text v2", () => {
  it("convertit les durées protobuf", () => {
    expect(durationToSec({ seconds: "12", nanos: 500_000_000 })).toBe(12.5);
    expect(durationToSec({ nanos: 100_000_000 })).toBeCloseTo(0.1);
    expect(durationToSec(null)).toBe(0);
  });

  it("utilise les horodatages par mot", () => {
    const w = wordsFromResults([
      {
        alternatives: [
          {
            transcript: "Bonjour à tous.",
            words: [
              { word: "Bonjour", startOffset: { seconds: 1 }, endOffset: { seconds: 1, nanos: 400_000_000 } },
              { word: "à", startOffset: { seconds: 1, nanos: 400_000_000 }, endOffset: { seconds: 1, nanos: 500_000_000 } },
              { word: "tous.", startOffset: { seconds: 1, nanos: 500_000_000 }, endOffset: { seconds: 2 } },
            ],
          },
        ],
        resultEndOffset: { seconds: 2 },
      },
    ]);
    expect(w.map((x) => x.text)).toEqual(["Bonjour", "à", "tous."]);
    expect(w[0]).toEqual({ text: "Bonjour", start: 1, end: 1.4 });
  });

  it("interpole les temps quand le modèle ne renvoie pas de mots", () => {
    const w = wordsFromResults([
      { alternatives: [{ transcript: "un deux trois" }], resultEndOffset: { seconds: 3 } },
      { alternatives: [{ transcript: "quatre" }], resultEndOffset: { seconds: 5 } },
      { alternatives: [] },
    ]);
    expect(w.map((x) => x.text)).toEqual(["un", "deux", "trois", "quatre"]);
    expect(w[0]!.start).toBe(0);
    expect(w[2]!.end).toBeCloseTo(3);
    expect(w[3]!.start).toBeCloseTo(3);
    expect(w[3]!.end).toBeCloseTo(5);
  });
});
