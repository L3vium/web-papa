/**
 * Progression professionnelle (Phase 3 — exercices) : objectif hebdomadaire et attestations de fin de formation.
 */
import {
  isReadableCourse,
  paths,
  phase3Paths,
  type CertificatePointer,
  type Course,
  type CourseProgress,
  type Lesson,
  type UserDoc,
} from "@shared/models";
import { callable, HttpsError } from "./lib/callable";
import { db, FieldValue } from "./lib/admin";
import { hasCourseAccess } from "./lib/access";
import { rateLimit } from "./lib/rateLimit";

/** Objectif hebdomadaire (leçons par semaine) choisi par l'apprenant ; 0 = pas d'objectif. */
export const setWeeklyGoal = callable("setWeeklyGoal", {}, async ({ lessonsPerWeek }, ctx) => {
  await rateLimit(`weeklyGoal_${ctx.uid}`, { max: 20, windowSec: 3600 });
  await db.doc(paths.user(ctx.uid)).set({ weeklyGoal: lessonsPerWeek }, { merge: true });
  return { weeklyGoal: lessonsPerWeek };
});

/**
 * Attestation de fin de formation : vérifie côté serveur que toutes les leçons publiées sont terminées et que
 * tous les quiz ont été réussis (quizAttempts), puis crée certificates/{id} (lecture publique pour vérification).
 * Idempotent : une seule attestation par élève et par formation (pointeur users/{uid}/certificates/{courseId}).
 */
export const issueCertificate = callable("issueCertificate", {}, async ({ courseId }, ctx) => {
  await rateLimit(`certificate_${ctx.uid}`, { max: 10, windowSec: 3600 });

  const pointerRef = db.doc(phase3Paths.certificatePointer(ctx.uid, courseId));
  const existing = (await pointerRef.get()).data() as CertificatePointer | undefined;
  if (existing?.certificateId) return { certificateId: existing.certificateId, created: false };

  const [courseSnap, userSnap, progressSnap] = await db.getAll(
    db.doc(paths.course(courseId)),
    db.doc(paths.user(ctx.uid)),
    db.doc(paths.progress(ctx.uid, courseId)),
  );
  const course = courseSnap.data() as Course | undefined;
  if (!course || (!isReadableCourse(course) && !ctx.isAdmin)) throw new HttpsError("not-found", "Formation introuvable.");
  if (!ctx.isAdmin && !(await hasCourseAccess(ctx.uid, courseId))) {
    throw new HttpsError("permission-denied", "Cette formation ne fait pas partie de vos accès.");
  }

  const lessonsSnap = await db.collection(paths.lessons(courseId)).where("published", "==", true).get();
  const lessons = lessonsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Lesson) }));
  if (lessons.length === 0) throw new HttpsError("failed-precondition", "Cette formation ne comporte encore aucune leçon.");

  const completed = new Set((progressSnap.data() as CourseProgress | undefined)?.completedLessons ?? []);
  const remaining = lessons.filter((l) => !completed.has(l.id)).length;
  if (remaining > 0) {
    throw new HttpsError("failed-precondition", `Il vous reste ${remaining} leçon${remaining > 1 ? "s" : ""} à terminer avant d'obtenir l'attestation.`);
  }

  const quizLessons = lessons.filter((l) => l.type === "quiz");
  if (quizLessons.length) {
    const passedSnap = await db.collection(phase3Paths.quizAttempts(ctx.uid)).where("courseId", "==", courseId).where("passed", "==", true).get();
    const passed = new Set(passedSnap.docs.map((d) => String(d.get("lessonId"))));
    const missing = quizLessons.filter((l) => !passed.has(l.id)).length;
    if (missing > 0) {
      throw new HttpsError("failed-precondition", `Il vous reste ${missing} quiz à réussir avant d'obtenir l'attestation.`);
    }
  }

  const user = userSnap.data() as UserDoc | undefined;
  const displayName = (user?.displayName || String(ctx.token.name ?? "") || "Apprenant").slice(0, 80);

  return db.runTransaction(async (tx) => {
    const again = (await tx.get(pointerRef)).data() as CertificatePointer | undefined;
    if (again?.certificateId) return { certificateId: again.certificateId, created: false };
    const certRef = db.collection(phase3Paths.certificates()).doc();
    tx.create(certRef, {
      uid: ctx.uid,
      displayName,
      courseId,
      courseTitle: course.title,
      durationSec: course.totalDurationSec ?? 0,
      issuedAt: FieldValue.serverTimestamp(),
    });
    tx.set(pointerRef, { certificateId: certRef.id, issuedAt: FieldValue.serverTimestamp() });
    return { certificateId: certRef.id, created: true };
  });
});
