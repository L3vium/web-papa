import { describe, expect, it } from "vitest";
import type { Quiz, QuizAnswers } from "@shared/models";
import { gradeQuiz } from "../src/lib/grading";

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
