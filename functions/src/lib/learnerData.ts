/**
 * Données personnelles hors de users/{uid} créées en Phase 3 — exercices (RGPD) :
 * avis (courses/{c}/reviews/{uid}) et attestations (certificates/{id}).
 * Les avis ne peuvent exister que pour une formation où l'élève a une progression : on les retrouve par là.
 */
import { paths, phase3Paths, type Course, type CourseReview } from "@shared/models";
import { db } from "./admin";
import { applyRatingChange } from "./ratings";

async function reviewRefs(uid: string) {
  const progress = await db.collection(`${paths.user(uid)}/progress`).select().get();
  if (progress.empty) return [];
  const snaps = await db.getAll(...progress.docs.map((d) => db.doc(phase3Paths.review(d.id, uid))));
  return snaps.filter((s) => s.exists);
}

export async function exportLearnerExtras(uid: string) {
  const [reviews, certificates] = await Promise.all([reviewRefs(uid), db.collection(phase3Paths.certificates()).where("uid", "==", uid).get()]);
  return {
    reviews: reviews.map((s) => ({ courseId: s.ref.parent.parent?.id ?? null, ...(s.data() as CourseReview) })),
    certificates: certificates.docs.map((d) => ({ id: d.id, ...d.data() })),
  };
}

/** Supprime avis (en mettant à jour l'agrégat de la formation) et attestations d'un compte supprimé. */
export async function purgeLearnerExtras(uid: string) {
  const reviews = await reviewRefs(uid);
  for (const snap of reviews) {
    const courseRef = snap.ref.parent.parent!;
    await db.runTransaction(async (tx) => {
      const [c, r] = await Promise.all([tx.get(courseRef), tx.get(snap.ref)]);
      const review = r.data() as CourseReview | undefined;
      if (!review) return;
      if (c.exists && !review.hidden) tx.update(courseRef, { ...applyRatingChange(c.data() as Course, review.rating, null) });
      tx.delete(snap.ref);
    });
  }
  const certificates = await db.collection(phase3Paths.certificates()).where("uid", "==", uid).get();
  const writer = db.bulkWriter();
  certificates.docs.forEach((d) => void writer.delete(d.ref));
  await writer.close();
  return { reviews: reviews.length, certificates: certificates.size };
}
