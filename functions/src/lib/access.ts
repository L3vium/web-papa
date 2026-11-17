import { ALL_ACCESS_ENTITLEMENT } from "@shared/constants";
import { paths } from "@shared/models";
import { adminAuth, db } from "./admin";

/** Vrai si l'utilisateur possède la formation ou un abonnement « Accès total » actif. */
export async function hasCourseAccess(uid: string, courseId: string): Promise<boolean> {
  const [course, all] = await db.getAll(
    db.doc(paths.entitlement(uid, courseId)),
    db.doc(paths.entitlement(uid, ALL_ACCESS_ENTITLEMENT)),
  );
  return course.data()?.active === true || all.data()?.active === true;
}

/** Fusionne des custom claims sans écraser les autres (admin, moderator, member, banned, mfaExempt). */
export async function mergeClaims(uid: string, patch: Record<string, unknown>) {
  const user = await adminAuth.getUser(uid);
  const next: Record<string, unknown> = { ...(user.customClaims ?? {}), ...patch };
  for (const k of Object.keys(next)) if (next[k] === false || next[k] === null || next[k] === undefined) delete next[k];
  await adminAuth.setCustomUserClaims(uid, next);
}

/**
 * Recalcule le claim `member` (= au moins un droit actif) et ses miroirs Firestore.
 * À appeler après chaque changement d'entitlement (webhook Stripe, admin).
 */
export async function syncMemberClaim(uid: string): Promise<boolean> {
  const snap = await db.collection(paths.entitlements(uid)).where("active", "==", true).limit(1).get();
  const member = !snap.empty;
  await mergeClaims(uid, { member });
  await db.doc(paths.user(uid)).set({ member }, { merge: true });
  const profile = db.doc(paths.profile(uid));
  const p = await profile.get();
  if (p.exists && !["admin", "moderator"].includes(p.data()?.badge)) {
    await profile.set({ badge: member ? "member" : null }, { merge: true });
  }
  return member;
}
