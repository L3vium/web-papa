/**
 * Hooks de progression professionnelle (Phase 3 — exercices) : tentatives de quiz, maîtrise par compétence,
 * objectif hebdomadaire, attestations, avis.
 */
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { useMemo } from "react";
import { paths, phase3Paths, type CertificatePointer, type CourseProgress, type CourseReview, type MasteryStats, type QuizAttempt, type UserDoc } from "@shared/models";
import { useAuth } from "~/lib/auth";
import { db } from "~/lib/firebase";
import { useDocument, useQuery, type WithId } from "~/lib/firestore-hooks";

export { groupProgress, isLessonUnlocked, weeklySummary } from "@shared/progression";

/** 20 dernières tentatives d'un quiz (index : courseId, lessonId, createdAt desc). */
export function useQuizAttempts(courseId: string, lessonId: string) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  return useQuery<QuizAttempt>(
    () =>
      uid
        ? query(
            collection(db(), phase3Paths.quizAttempts(uid)),
            where("courseId", "==", courseId),
            where("lessonId", "==", lessonId),
            orderBy("createdAt", "desc"),
            limit(20),
          )
        : null,
    [uid, courseId, lessonId],
  );
}

export function bestAttempt(attempts: readonly WithId<QuizAttempt>[]) {
  let best: WithId<QuizAttempt> | null = null;
  for (const a of attempts) {
    const r = a.total > 0 ? a.score / a.total : 0;
    if (!best || r > (best.total > 0 ? best.score / best.total : 0)) best = a;
  }
  return best;
}

export function useMastery() {
  const { user } = useAuth();
  return useDocument<MasteryStats>(user ? phase3Paths.mastery(user.uid) : null);
}

export function useUserDoc() {
  const { user } = useAuth();
  return useDocument<UserDoc>(user ? paths.user(user.uid) : null);
}

export function useCertificatePointer(courseId: string | null) {
  const { user } = useAuth();
  return useDocument<CertificatePointer>(user && courseId ? phase3Paths.certificatePointer(user.uid, courseId) : null);
}

/** Dates de complétion (ms) de toutes les leçons, toutes formations confondues. */
export function useCompletionTimes(progress: readonly WithId<CourseProgress>[]) {
  return useMemo(
    () =>
      progress.flatMap((p) =>
        Object.values(p.completedAt ?? {})
          .map((t) => (t && typeof t.toMillis === "function" ? t.toMillis() : NaN))
          .filter(Number.isFinite),
      ),
    [progress],
  );
}

/** Avis visibles d'une formation (l'admin voit aussi les avis masqués). */
export function useReviews(courseId: string | null, includeHidden: boolean) {
  return useQuery<CourseReview>(
    () =>
      courseId
        ? includeHidden
          ? query(collection(db(), phase3Paths.reviews(courseId)), orderBy("updatedAt", "desc"), limit(50))
          : query(collection(db(), phase3Paths.reviews(courseId)), where("hidden", "==", false), orderBy("updatedAt", "desc"), limit(50))
        : null,
    [courseId, includeHidden],
  );
}
