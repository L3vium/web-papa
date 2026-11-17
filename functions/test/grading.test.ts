import { describe, expect, it } from "vitest";
import type { Quiz, QuizAnswers, QuizQuestion } from "@shared/models";
import { gradeQuiz, masteryDelta } from "../src/lib/grading";

const quiz: Quiz = {
  passPercent: 70,
  questions: [
    { id: "q1", prompt: "?", multiple: false, options: [{ id: "a", text: "A" }, { id: "b", text: "B" }] },
    { id: "q2", prompt: "?", multiple: true, options: [{ id: "a", text: "A" }, { id: "b", text: "B" }, { id: "c", text: "C" }] },
    { id: "q3", prompt: "?", multiple: false, options: [{ id: "a", text: "A" }, { id: "b", text: "B" }] },
  ],
};
const key: QuizAnswers = {
  answers: { q1: ["a"], q2: ["a", "c"], q3: ["b"] },
  explanations: { q1: "Parce que A.", q2: "A et C." },
};

describe("gradeQuiz", () => {
  it("note une copie parfaite", () => {
    const r = gradeQuiz(quiz, key, { q1: ["a"], q2: ["c", "a"], q3: ["b"] });
    expect(r).toMatchObject({ score: 3, total: 3, passed: true });
    expect(r.corrections.every((c) => c.correct)).toBe(true);
    expect(r.corrections[0]).toEqual({ questionId: "q1", correct: true, correctOptionIds: ["a"], explanation: "Parce que A." });
    expect(r.corrections[2]).not.toHaveProperty("explanation");
  });

  it("exige l'ensemble exact pour les questions à choix multiple", () => {
    const partial = gradeQuiz(quiz, key, { q1: ["a"], q2: ["a"], q3: ["b"] });
    expect(partial.score).toBe(2);
    const extra = gradeQuiz(quiz, key, { q1: ["a"], q2: ["a", "b", "c"], q3: ["b"] });
    expect(extra.score).toBe(2);
    const dup = gradeQuiz(quiz, key, { q1: ["a", "a"], q2: ["a", "c", "c"], q3: ["b"] });
    expect(dup.score).toBe(3);
  });

  it("applique le seuil de réussite", () => {
    expect(gradeQuiz(quiz, key, { q1: ["a"], q2: ["a"], q3: ["b"] }).passed).toBe(false); // 66,7 % < 70 %
    expect(gradeQuiz({ ...quiz, passPercent: 60 }, key, { q1: ["a"], q2: ["a"], q3: ["b"] }).passed).toBe(true);
  });

  it("ignore les questions inconnues et compte les absentes comme fausses", () => {
    const r = gradeQuiz(quiz, key, { zzz: ["a"], q1: ["a"] });
    expect(r).toMatchObject({ score: 1, total: 3, passed: false });
    expect(r.corrections.map((c) => c.questionId)).toEqual(["q1", "q2", "q3"]);
  });

  it("ne note pas une question sans corrigé", () => {
    const r = gradeQuiz(quiz, { answers: { q1: ["a"] }, explanations: {} }, { q1: ["a"], q2: ["a"] });
    expect(r).toMatchObject({ score: 1, total: 1, passed: true });
  });

  it("une copie vide échoue ; un quiz sans corrigé n'est jamais réussi", () => {
    expect(gradeQuiz(quiz, key, {})).toMatchObject({ score: 0, total: 3, passed: false });
    expect(gradeQuiz(quiz, { answers: {}, explanations: {} }, {})).toMatchObject({ total: 0, passed: false });
  });
});

/* ───────────── Phase 3 — exercices : types de question ───────────── */

const q = (id: string, extra: Partial<QuizQuestion>): QuizQuestion => ({ id, prompt: "?", options: [], multiple: false, ...extra });
const one = (question: QuizQuestion, key: QuizAnswers, answer: Parameters<typeof gradeQuiz>[2][string] | undefined) =>
  gradeQuiz({ passPercent: 100, questions: [question] }, key, answer === undefined ? {} : { [question.id]: answer });

describe("vrai / faux et choix explicites", () => {
  const tf = q("tf", { kind: "truefalse", options: [{ id: "true", text: "Vrai" }, { id: "false", text: "Faux" }] });
  const key: QuizAnswers = { answers: { tf: ["false"] }, explanations: {} };
  it("note vrai/faux", () => {
    expect(one(tf, key, ["false"]).score).toBe(1);
    expect(one(tf, key, ["true"]).score).toBe(0);
    expect(one(tf, key, ["true", "false"]).score).toBe(0);
    expect(one(tf, key, undefined).score).toBe(0);
  });
  it("kind explicite prioritaire sur multiple", () => {
    const single = q("s", { kind: "single", multiple: true, options: [{ id: "a", text: "A" }] });
    expect(one(single, { answers: { s: ["a"] }, explanations: {} }, ["a"]).corrections[0]).toMatchObject({ correct: true, correctOptionIds: ["a"] });
  });
  it("une réponse sous forme de map est fausse pour un QCM", () => {
    expect(one(tf, key, { x: "false" }).score).toBe(0);
  });
});

describe("numérique", () => {
  const num = q("n", { kind: "numeric", unit: "%" });
  const abs: QuizAnswers = { answers: {}, explanations: { n: "LCR = 150/120." }, keys: { n: { kind: "numeric", value: 125, tolerance: 0.5, toleranceMode: "abs" } } };
  const pct: QuizAnswers = { answers: {}, explanations: {}, keys: { n: { kind: "numeric", value: 2000, tolerance: 1, toleranceMode: "pct" } } };
  it("tolérance absolue", () => {
    expect(one(num, abs, ["125"]).score).toBe(1);
    expect(one(num, abs, ["125,5"]).score).toBe(1);
    expect(one(num, abs, ["124.5"]).score).toBe(1);
    expect(one(num, abs, ["125,51"]).score).toBe(0);
    expect(one(num, abs, ["125 %"]).score).toBe(1);
  });
  it("tolérance en pourcentage de la valeur attendue", () => {
    expect(one(num, pct, ["2 020"]).score).toBe(1);
    expect(one(num, pct, ["1980"]).score).toBe(1);
    expect(one(num, pct, ["2021"]).score).toBe(0);
  });
  it("tolérance nulle : égalité exacte (aux arrondis flottants près)", () => {
    const k: QuizAnswers = { answers: {}, explanations: {}, keys: { n: { kind: "numeric", value: 0.3, tolerance: 0, toleranceMode: "abs" } } };
    expect(one(num, k, ["0,3"]).score).toBe(1);
    expect(one(num, k, ["0.30001"]).score).toBe(0);
  });
  it("saisie invalide ou absente : fausse ; solution renvoyée", () => {
    expect(one(num, abs, ["cent vingt-cinq"]).score).toBe(0);
    expect(one(num, abs, []).score).toBe(0);
    const r = one(num, abs, undefined);
    expect(r.corrections[0]).toEqual({
      questionId: "n",
      correct: false,
      correctOptionIds: [],
      explanation: "LCR = 150/120.",
      solution: { kind: "numeric", value: 125, tolerance: 0.5, toleranceMode: "abs" },
    });
  });
  it("corrigé d'un autre type : question non notée", () => {
    const wrong: QuizAnswers = { answers: {}, explanations: {}, keys: { n: { kind: "ordering", order: ["a"] } } };
    expect(one(num, wrong, ["1"]).total).toBe(0);
  });
});

describe("remise dans l'ordre", () => {
  const ord = q("o", { kind: "ordering", items: [{ id: "c", text: "C" }, { id: "a", text: "A" }, { id: "b", text: "B" }] });
  const key: QuizAnswers = { answers: {}, explanations: {}, keys: { o: { kind: "ordering", order: ["a", "b", "c"] } } };
  it("exige l'ordre exact", () => {
    expect(one(ord, key, ["a", "b", "c"]).score).toBe(1);
    expect(one(ord, key, ["a", "c", "b"]).score).toBe(0);
    expect(one(ord, key, ["a", "b"]).score).toBe(0);
    expect(one(ord, key, ["a", "b", "c", "c"]).score).toBe(0);
    expect(one(ord, key, ["c", "a", "b"]).corrections[0]!.solution).toEqual({ kind: "ordering", order: ["a", "b", "c"] });
  });
  it("ordre vide : non noté", () => {
    expect(one(ord, { answers: {}, explanations: {}, keys: { o: { kind: "ordering", order: [] } } }, []).total).toBe(0);
  });
});

describe("association", () => {
  const m = q("m", {
    kind: "matching",
    left: [{ id: "l1", text: "LCR" }, { id: "l2", text: "NSFR" }],
    right: [{ id: "r2", text: "1 an" }, { id: "r1", text: "30 jours" }],
  });
  const key: QuizAnswers = { answers: {}, explanations: {}, keys: { m: { kind: "matching", pairs: { l1: "r1", l2: "r2" } } } };
  it("toutes les paires doivent être justes", () => {
    expect(one(m, key, { l1: "r1", l2: "r2" }).score).toBe(1);
    expect(one(m, key, { l1: "r1", l2: "r2", extra: "r1" }).score).toBe(1);
    expect(one(m, key, { l1: "r2", l2: "r1" }).score).toBe(0);
    expect(one(m, key, { l1: "r1" }).score).toBe(0);
    expect(one(m, key, ["r1", "r2"]).score).toBe(0);
    expect(one(m, key, {}).corrections[0]!.solution).toEqual({ kind: "matching", pairs: { l1: "r1", l2: "r2" } });
  });
});

describe("texte à trous", () => {
  const c = q("c", { kind: "cloze", clozeText: "Le ratio {{b1}} couvre {{b2}} jours de sorties de trésorerie." });
  const key: QuizAnswers = { answers: {}, explanations: {}, keys: { c: { kind: "cloze", blanks: { b1: ["LCR", "liquidity coverage ratio"], b2: ["30", "trente"] } } } };
  it("accepte les variantes sans accents ni casse", () => {
    expect(one(c, key, { b1: "lcr", b2: "30" }).score).toBe(1);
    expect(one(c, key, { b1: "  Liquidity   Coverage Ratio ", b2: "Trente" }).score).toBe(1);
    expect(one(c, key, { b1: "LCR", b2: "30,0" }).score).toBe(1); // équivalence numérique
  });
  it("chaque blanc doit être juste ; détail par blanc", () => {
    const r = one(c, key, { b1: "NSFR", b2: "30" });
    expect(r.score).toBe(0);
    expect(r.corrections[0]!.parts).toEqual({ b1: false, b2: true });
    expect(r.corrections[0]!.solution).toEqual({ kind: "cloze", blanks: { b1: "LCR", b2: "30" } });
    expect(one(c, key, { b1: "LCR" }).score).toBe(0);
    expect(one(c, key, { b1: "LCR", b2: "" }).score).toBe(0);
  });
  it("accents : « liquidité » = « liquidite »", () => {
    const k: QuizAnswers = { answers: {}, explanations: {}, keys: { c: { kind: "cloze", blanks: { b1: ["liquidité"], b2: ["30"] } } } };
    expect(one(c, k, { b1: "LIQUIDITE", b2: "30" }).score).toBe(1);
  });
  it("blancs sans réponse admise ignorés ; aucun blanc noté = question non notée", () => {
    const k: QuizAnswers = { answers: {}, explanations: {}, keys: { c: { kind: "cloze", blanks: { b1: ["LCR"], b2: [] } } } };
    expect(one(c, k, { b1: "LCR" }).score).toBe(1);
    expect(one(q("c", { kind: "cloze", clozeText: "Sans blanc." }), key, {}).total).toBe(0);
  });
});

describe("exercice tableur", () => {
  const sheet = q("s", {
    kind: "sheet",
    sheet: {
      rows: [
        { cells: ["Poste", "Montant"] },
        { cells: ["Actifs liquides (HQLA)", "150"] },
        { cells: ["Sorties nettes à 30 jours", ""] },
        { cells: ["LCR", ""] },
        { cells: ["Conforme ?", '=SI(B4>=1;"Oui";"Non")'] },
      ],
      editable: ["B3", "B4"],
      targets: ["B3", "B4", "B5"],
    },
  });
  const key: QuizAnswers = {
    answers: {},
    explanations: {},
    keys: {
      s: {
        kind: "sheet",
        cells: {
          B3: { value: 120 },
          B4: { value: 1.25, tolerance: 0.001, requireFormula: true },
          B5: { value: "oui" },
        },
      },
    },
  };

  it("recalcule les formules soumises", () => {
    expect(one(sheet, key, { B3: "120", B4: "=B2/B3" }).score).toBe(1);
    expect(one(sheet, key, { B3: "120", B4: "=ARRONDI(B2/B3;2)" }).score).toBe(1);
  });

  it("formule exigée : une valeur saisie en dur est refusée", () => {
    const r = one(sheet, key, { B3: "120", B4: "1,25" });
    expect(r.score).toBe(0);
    expect(r.corrections[0]!.parts).toEqual({ B3: true, B4: false, B5: true });
  });

  it("tolérance numérique par cellule (défaut 0,005)", () => {
    expect(one(sheet, key, { B3: "120,004", B4: "=B2/B3" }).corrections[0]!.parts!.B3).toBe(true);
    expect(one(sheet, key, { B3: "120,01", B4: "=B2/120" }).corrections[0]!.parts!.B3).toBe(false);
  });

  it("propage les erreurs de calcul et ignore les cellules non éditables", () => {
    const r = one(sheet, key, { B3: "0", B4: "=B2/B3", B2: "999", B5: "Oui" });
    expect(r.score).toBe(0);
    expect(r.corrections[0]!.parts).toEqual({ B3: false, B4: false, B5: false });
    const cells = (r.corrections[0]!.solution as { cells: Record<string, { got: string; expected: string }> }).cells;
    expect(cells.B4!.got).toBe("#DIV/0!");
    expect(cells.B5!.got).toBe("#DIV/0!");
    expect(cells.B3!.expected).toBe("120");
  });

  it("formules invalides ou circulaires : fausses, sans exception", () => {
    expect(one(sheet, key, { B3: "120", B4: "=B2/(B3" }).score).toBe(0);
    expect(one(sheet, key, { B3: "=B4", B4: "=B2/B3" }).score).toBe(0);
    expect(one(sheet, key, { B3: "=INCONNUE(1)", B4: "=B2/B3" }).score).toBe(0);
  });

  it("références en minuscules acceptées ; copie vide fausse", () => {
    expect(one(sheet, key, { b3: "120", b4: "=b2/b3" }).score).toBe(1);
    expect(one(sheet, key, {}).score).toBe(0);
  });

  it("cible texte comparée sans casse ni accents", () => {
    const k: QuizAnswers = { answers: {}, explanations: {}, keys: { s: { kind: "sheet", cells: { B5: { value: "NON" } } } } };
    expect(one(sheet, k, { B3: "200", B4: "=B2/B3" }).score).toBe(1);
  });
});

describe("quiz mixte et maîtrise par compétence", () => {
  const mixed: Quiz = {
    passPercent: 50,
    questions: [
      q("a", { kind: "truefalse", competency: "LCB-FT", options: [{ id: "true", text: "Vrai" }, { id: "false", text: "Faux" }] }),
      q("b", { kind: "numeric", competency: " Bâle   III " }),
      q("c", { kind: "ordering", items: [{ id: "x", text: "X" }, { id: "y", text: "Y" }] }),
    ],
  };
  const key: QuizAnswers = {
    answers: { a: ["true"] },
    explanations: {},
    keys: { b: { kind: "numeric", value: 8, tolerance: 0, toleranceMode: "abs" }, c: { kind: "ordering", order: ["x", "y"] } },
  };

  it("note chaque type dans un même quiz", () => {
    const r = gradeQuiz(mixed, key, { a: ["true"], b: ["8"], c: ["y", "x"] });
    expect(r).toMatchObject({ score: 2, total: 3, passed: true });
  });

  it("crédite la compétence de la question, sinon celles de la formation", () => {
    const r = gradeQuiz(mixed, key, { a: ["true"], b: ["7"], c: ["x", "y"] });
    expect(masteryDelta(mixed, r, ["Liquidité", "Liquidité", "__x__"])).toEqual({
      "LCB-FT": { correct: 1, total: 1 },
      "Bâle III": { correct: 0, total: 1 },
      Liquidité: { correct: 1, total: 1 },
    });
    expect(masteryDelta(mixed, r, [])).toEqual({ "LCB-FT": { correct: 1, total: 1 }, "Bâle III": { correct: 0, total: 1 } });
  });
});
