/**
 * Correction des quiz côté serveur : les réponses (courses/{c}/quizAnswers/{l}) ne quittent jamais le serveur
 * avant la soumission ; la copie est notée par gradeQuiz (fonction pure, testée).
 *
 * Phase 3 — exercices :
 *  - minuteur appliqué côté serveur : startQuizAttempt ouvre users/{uid}/quizSessions/{id} ; pour un quiz minuté,
 *    submitQuiz exige cette tentative (usage unique) et refuse une copie reçue après la limite + QUIZ_TIMER_GRACE_SEC ;
 *  - statistiques par question pour l'analytique (quizStats/{courseId}__{lessonId}, admin uniquement) ;
 *  - maîtrise par compétence (users/{uid}/stats/mastery) ;
 *  - date de complétion (progress.completedAt) pour l'objectif hebdomadaire.
 */
import {
  isReadableCourse,
  paths,
  phase3Paths,
  type Course,
  type CourseProgress,
  type Lesson,
  type Quiz,
  type QuizAnswers,
  type QuizSession,
} from "@shared/models";
import { callable, HttpsError, type AuthedContext } from "./lib/callable";
import { db, FieldValue, Timestamp } from "./lib/admin";
import { hasCourseAccess } from "./lib/access";
import { rateLimit } from "./lib/rateLimit";
import { gradeQuiz, masteryDelta } from "./lib/grading";
import { checkAttempt } from "./lib/quizTimer";

/** Leçon évaluée : quiz, ou exercice proposé en fin de vidéo. */
const isGradedLesson = (lesson: Lesson) => lesson.type === "quiz" || lesson.hasExercise === true;

/** Charge la formation, la leçon et le quiz après contrôle d'accès (mêmes règles pour démarrer et soumettre). */
async function loadQuizForLearner(courseId: string, lessonId: string, ctx: AuthedContext) {
  const [courseSnap, lessonSnap] = await db.getAll(db.doc(paths.course(courseId)), db.doc(paths.lesson(courseId, lessonId)));
  const course = courseSnap.data() as Course | undefined;
  const lesson = lessonSnap.data() as Lesson | undefined;
  if (!course || !lesson || ((!isReadableCourse(course) || !lesson.published) && !ctx.isAdmin)) {
    throw new HttpsError("not-found", "Quiz introuvable.");
  }
  if (!isGradedLesson(lesson)) throw new HttpsError("failed-precondition", "Cette leçon n'est pas un quiz.");

  const allowed = ctx.isAdmin || lesson.freePreview === true || (await hasCourseAccess(ctx.uid, courseId));
  if (!allowed) throw new HttpsError("permission-denied", "Ce quiz est réservé aux élèves de la formation.");

  const [quizSnap, keySnap] = await db.getAll(db.doc(paths.quiz(courseId, lessonId)), db.doc(paths.quizAnswers(courseId, lessonId)));
  const quiz = quizSnap.data() as Quiz | undefined;
  const key = keySnap.data() as QuizAnswers | undefined;
  if (!quiz || !key || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    throw new HttpsError("failed-precondition", "Ce quiz n'est pas encore disponible.");
  }
  return { course, lesson, quiz, key };
}

const timeLimitOf = (quiz: Quiz) => (typeof quiz.timeLimitSec === "number" && quiz.timeLimitSec > 0 ? Math.floor(quiz.timeLimitSec) : null);

export const startQuizAttempt = callable("startQuizAttempt", {}, async ({ courseId, lessonId }, ctx) => {
  await rateLimit(`quizStart_${ctx.uid}_${courseId}_${lessonId}`, { max: 20, windowSec: 3600 });
  const { quiz } = await loadQuizForLearner(courseId, lessonId, ctx);
  const limit = timeLimitOf(quiz);
  const now = Date.now();
  const ref = db.collection(phase3Paths.quizSessions(ctx.uid)).doc();
  await ref.set({
    courseId,
    lessonId,
    startedAt: Timestamp.fromMillis(now),
    expiresAt: limit ? Timestamp.fromMillis(now + limit * 1000) : null,
    usedAt: null,
  });
  return { attemptId: ref.id, startedAt: now, expiresAt: limit ? now + limit * 1000 : null, timeLimitSec: limit };
});

/** Consomme la tentative (usage unique) et vérifie le délai. */
async function consumeAttempt(uid: string, attemptId: string, courseId: string, lessonId: string) {
  const ref = db.doc(phase3Paths.quizSession(uid, attemptId));
  const outcome = await db.runTransaction(async (tx) => {
    const res = checkAttempt((await tx.get(ref)).data() as QuizSession | undefined, courseId, lessonId, Date.now());
    if (res === "ok" || res === "late") tx.update(ref, { usedAt: FieldValue.serverTimestamp(), ...(res === "late" ? { expired: true } : {}) });
    return res;
  });
  if (outcome === "missing") throw new HttpsError("failed-precondition", "Tentative introuvable. Relancez le quiz.");
  if (outcome === "used") throw new HttpsError("failed-precondition", "Cette tentative a déjà été soumise. Relancez le quiz.");
  if (outcome === "late") throw new HttpsError("deadline-exceeded", "Le temps imparti est écoulé : cette copie n'a pas été prise en compte.");
}

export const submitQuiz = callable("submitQuiz", {}, async ({ courseId, lessonId, answers, attemptId }, ctx) => {
  await rateLimit(`quiz_${ctx.uid}_${courseId}_${lessonId}`, { max: 20, windowSec: 3600 });

  const { course, quiz, key } = await loadQuizForLearner(courseId, lessonId, ctx);

  if (timeLimitOf(quiz) && !attemptId) {
    throw new HttpsError("failed-precondition", "Ce quiz est chronométré : démarrez-le avant de soumettre vos réponses.");
  }
  if (attemptId) await consumeAttempt(ctx.uid, attemptId, courseId, lessonId);

  const result = gradeQuiz(quiz, key, answers);
  if (result.total === 0) throw new HttpsError("failed-precondition", "Ce quiz n'est pas encore disponible.");

  const byQuestion = Object.fromEntries(result.corrections.map((c) => [c.questionId, c.correct]));
  const batch = db.batch();
  batch.set(db.collection(phase3Paths.quizAttempts(ctx.uid)).doc(), {
    courseId,
    lessonId,
    score: result.score,
    total: result.total,
    passed: result.passed,
    byQuestion,
    ...(attemptId ? { attemptId } : {}),
    createdAt: FieldValue.serverTimestamp(),
  });

  if (result.passed) {
    const progressRef = db.doc(paths.progress(ctx.uid, courseId));
    const progressSnap = await progressRef.get();
    const progress = progressSnap.data() as CourseProgress | undefined;
    batch.set(
      progressRef,
      {
        completedLessons: FieldValue.arrayUnion(lessonId),
        // Première réussite seulement : la date de complétion alimente l'objectif hebdomadaire.
        ...(progress?.completedAt?.[lessonId] ? {} : { completedAt: { [lessonId]: FieldValue.serverTimestamp() } }),
        // Les règles exigent `positions` (map) lors des écritures client : on l'initialise si besoin.
        ...(progressSnap.exists ? {} : { positions: {} }),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }

  // Statistiques par question (analytique admin) — incréments atomiques, jamais lisibles par un élève.
  batch.set(
    db.doc(phase3Paths.quizStats(courseId, lessonId)),
    {
      courseId,
      lessonId,
      attempts: FieldValue.increment(1),
      passes: FieldValue.increment(result.passed ? 1 : 0),
      byQuestion: Object.fromEntries(
        result.corrections.map((c) => [c.questionId, { attempts: FieldValue.increment(1), correct: FieldValue.increment(c.correct ? 1 : 0) }]),
      ),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  // Maîtrise par compétence.
  const delta = masteryDelta(quiz, result, course.competencies ?? []);
  if (Object.keys(delta).length) {
    batch.set(
      db.doc(phase3Paths.mastery(ctx.uid)),
      {
        byCompetency: Object.fromEntries(
          Object.entries(delta).map(([name, d]) => [name, { correct: FieldValue.increment(d.correct), total: FieldValue.increment(d.total) }]),
        ),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }

  await batch.commit();
  return result;
});
