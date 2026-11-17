/**
 * Avis d'apprenants vérifiés (Phase 3 — exercices).
 *  - submitReview : accès à la formation (achat ou abonnement) ET au moins une leçon publiée terminée ;
 *    un avis par élève (courses/{c}/reviews/{uid}), modifiable ; un avis masqué par la modération le reste.
 *  - adminModerateReview : masquer / réafficher (audité).
 * L'agrégat ratingAvg / ratingCount (avis visibles uniquement) est maintenu sur courses/{c} en transaction ;
 * il alimente le JSON-LD aggregateRating de la fiche publique.
 */
import { isReadableCourse, paths, phase3Paths, type Course, type CourseProgress, type CourseReview, type UserDoc } from "@shared/models";
import { callable, HttpsError } from "./lib/callable";
import { db, FieldValue } from "./lib/admin";
import { hasCourseAccess } from "./lib/access";
import { audit } from "./lib/audit";
import { rateLimit } from "./lib/rateLimit";
import { applyRatingChange } from "./lib/ratings";

export const submitReview = callable("submitReview", {}, async ({ courseId, rating, text }, ctx) => {
  await rateLimit(`review_${ctx.uid}`, { max: 10, windowSec: 3600, cooldownSec: 10 });

  const courseRef = db.doc(paths.course(courseId));
  const [courseSnap, progressSnap, userSnap] = await db.getAll(courseRef, db.doc(paths.progress(ctx.uid, courseId)), db.doc(paths.user(ctx.uid)));
  const course = courseSnap.data() as Course | undefined;
  if (!course || !isReadableCourse(course)) throw new HttpsError("not-found", "Formation introuvable.");
  if (!(await hasCourseAccess(ctx.uid, courseId))) {
    throw new HttpsError("permission-denied", "Seuls les apprenants inscrits à cette formation peuvent publier un avis.");
  }

  const completed = new Set((progressSnap.data() as CourseProgress | undefined)?.completedLessons ?? []);
  const published = await db.collection(paths.lessons(courseId)).where("published", "==", true).select().get();
  if (!published.docs.some((d) => completed.has(d.id))) {
    throw new HttpsError("failed-precondition", "Terminez au moins une leçon avant de donner votre avis.");
  }

  const displayName = ((userSnap.data() as UserDoc | undefined)?.displayName || "Apprenant").slice(0, 80);
  const reviewRef = db.doc(phase3Paths.review(courseId, ctx.uid));

  return db.runTransaction(async (tx) => {
    const [c, r] = await Promise.all([tx.get(courseRef), tx.get(reviewRef)]);
    const prev = r.data() as CourseReview | undefined;
    const hidden = prev?.hidden === true; // un avis masqué par la modération reste masqué
    const agg = applyRatingChange(c.data() as Course, prev && !hidden ? prev.rating : null, hidden ? null : rating);
    tx.set(reviewRef, {
      rating,
      text,
      displayName,
      createdAt: prev?.createdAt ?? FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      hidden,
    });
    tx.update(courseRef, { ...agg });
    return { ratingAvg: agg.ratingAvg, ratingCount: agg.ratingCount };
  });
});

export const adminModerateReview = callable("adminModerateReview", { role: "admin" }, async ({ courseId, uid, hidden }, ctx) => {
  const courseRef = db.doc(paths.course(courseId));
  const reviewRef = db.doc(phase3Paths.review(courseId, uid));
  const changed = await db.runTransaction(async (tx) => {
    const [c, r] = await Promise.all([tx.get(courseRef), tx.get(reviewRef)]);
    const review = r.data() as CourseReview | undefined;
    if (!c.exists || !review) throw new HttpsError("not-found", "Avis introuvable.");
    if ((review.hidden === true) === hidden) return false;
    const agg = applyRatingChange(c.data() as Course, hidden ? review.rating : null, hidden ? null : review.rating);
    tx.update(reviewRef, { hidden });
    tx.update(courseRef, { ...agg });
    return true;
  });
  if (changed) await audit(ctx.uid, hidden ? "review.hide" : "review.unhide", `${courseId}/${uid}`);
  return { ok: true as const };
});
