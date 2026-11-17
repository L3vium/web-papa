/**
 * Correction des quiz côté serveur : les réponses (courses/{c}/quizAnswers/{l}) ne quittent jamais le serveur
 * avant la soumission ; la copie est notée par gradeQuiz (fonction pure, testée).
 */
import { isReadableCourse, paths, type Course, type Lesson, type Quiz, type QuizAnswers } from "@shared/models";
import { callable, HttpsError } from "./lib/callable";
import { db, FieldValue } from "./lib/admin";
import { hasCourseAccess } from "./lib/access";
import { rateLimit } from "./lib/rateLimit";
import { gradeQuiz } from "./lib/grading";

export const submitQuiz = callable("submitQuiz", {}, async ({ courseId, lessonId, answers }, ctx) => {
  await rateLimit(`quiz_${ctx.uid}_${courseId}_${lessonId}`, { max: 20, windowSec: 3600 });

  const [courseSnap, lessonSnap] = await db.getAll(db.doc(paths.course(courseId)), db.doc(paths.lesson(courseId, lessonId)));
  const course = courseSnap.data() as Course | undefined;
  const lesson = lessonSnap.data() as Lesson | undefined;
  if (!course || !lesson || ((!isReadableCourse(course) || !lesson.published) && !ctx.isAdmin)) {
    throw new HttpsError("not-found", "Quiz introuvable.");
  }
  if (lesson.type !== "quiz") throw new HttpsError("failed-precondition", "Cette leçon n'est pas un quiz.");

  const allowed = ctx.isAdmin || lesson.freePreview === true || (await hasCourseAccess(ctx.uid, courseId));
  if (!allowed) throw new HttpsError("permission-denied", "Ce quiz est réservé aux élèves de la formation.");

  const [quizSnap, keySnap] = await db.getAll(db.doc(paths.quiz(courseId, lessonId)), db.doc(paths.quizAnswers(courseId, lessonId)));
  const quiz = quizSnap.data() as Quiz | undefined;
  const key = keySnap.data() as QuizAnswers | undefined;
  if (!quiz || !key || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    throw new HttpsError("failed-precondition", "Ce quiz n'est pas encore disponible.");
  }

  const result = gradeQuiz(quiz, key, answers);
  if (result.total === 0) throw new HttpsError("failed-precondition", "Ce quiz n'est pas encore disponible.");

  const batch = db.batch();
  batch.set(db.collection(`${paths.user(ctx.uid)}/quizAttempts`).doc(), {
    courseId,
    lessonId,
    score: result.score,
    total: result.total,
    passed: result.passed,
    createdAt: FieldValue.serverTimestamp(),
  });
  if (result.passed) {
    const progressRef = db.doc(paths.progress(ctx.uid, courseId));
    const exists = (await progressRef.get()).exists;
    batch.set(
      progressRef,
      {
        completedLessons: FieldValue.arrayUnion(lessonId),
        // Les règles exigent `positions` (map) lors des écritures client : on l'initialise si besoin.
        ...(exists ? {} : { positions: {} }),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }
  await batch.commit();
  return result;
});
