/**
 * Correction des quiz — fonction PURE (testée dans functions/test/grading.test.ts).
 * Règle : une question est juste si l'ensemble des options cochées est EXACTEMENT l'ensemble attendu.
 * Les identifiants de questions inconnus dans la copie sont ignorés ; une question sans corrigé n'est pas notée.
 */
import type { FnOutputs } from "@shared/api";
import type { Quiz, QuizAnswers } from "@shared/models";

export type GradeResult = FnOutputs["submitQuiz"];

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  if (sa.size !== sb.size) return false;
  for (const x of sa) if (!sb.has(x)) return false;
  return true;
}

export function gradeQuiz(quiz: Quiz, key: QuizAnswers, submitted: Record<string, string[]>): GradeResult {
  const corrections: GradeResult["corrections"] = [];
  let score = 0;

  for (const q of quiz.questions ?? []) {
    const expected = key.answers?.[q.id];
    if (!Array.isArray(expected) || expected.length === 0) continue; // question sans corrigé : non notée
    const given = Object.prototype.hasOwnProperty.call(submitted, q.id) ? (submitted[q.id] ?? []) : [];
    const correct = sameSet(given, expected);
    if (correct) score++;
    const explanation = key.explanations?.[q.id];
    corrections.push({
      questionId: q.id,
      correct,
      correctOptionIds: [...expected],
      ...(explanation ? { explanation } : {}),
    });
  }

  const total = corrections.length;
  const passPercent = Number.isFinite(quiz.passPercent) ? quiz.passPercent : 70;
  const passed = total > 0 && (score / total) * 100 >= passPercent;
  return { score, total, passed, corrections };
}
