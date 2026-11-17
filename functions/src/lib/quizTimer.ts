/**
 * Minuteur des quiz (Phase 3 — exercices) — fonction PURE testée dans functions/test/quizTimer.test.ts.
 * Une tentative est valable une seule fois, pour la leçon qui l'a ouverte, jusqu'à expiresAt + QUIZ_TIMER_GRACE_SEC.
 */
import { QUIZ_TIMER_GRACE_SEC, type QuizSession } from "@shared/models";

export type AttemptOutcome = "ok" | "missing" | "used" | "late";

export function checkAttempt(
  session: Pick<QuizSession, "courseId" | "lessonId" | "expiresAt" | "usedAt"> | undefined,
  courseId: string,
  lessonId: string,
  nowMs: number,
): AttemptOutcome {
  if (!session || session.courseId !== courseId || session.lessonId !== lessonId) return "missing";
  if (session.usedAt) return "used";
  if (session.expiresAt && nowMs > session.expiresAt.toMillis() + QUIZ_TIMER_GRACE_SEC * 1000) return "late";
  return "ok";
}
