/**
 * Compte utilisateur : profil public, export RGPD, suppression self-service, rafraîchissement des claims.
 *
 * Conservation légale : les commandes (orders/) sont CONSERVÉES après suppression du compte
 * (obligation comptable de 10 ans, art. L123-22 C. com.). Elles gardent l'uid (désormais orphelin),
 * le montant et les identifiants Stripe — aucune autre donnée personnelle n'y figure.
 */
import { Timestamp, DocumentReference, GeoPoint, type DocumentSnapshot } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { paths, storagePaths } from "@shared/models";
import { callable, HttpsError } from "./lib/callable";
import { adminAuth, bucket, db, FieldValue } from "./lib/admin";
import { audit } from "./lib/audit";
import { syncMemberClaim } from "./lib/access";
import { rateLimit } from "./lib/rateLimit";
import { isReservedName } from "./lib/names";
import { getStripe, STRIPE_SECRET_KEY } from "./lib/stripe";
import { exportLearnerExtras, purgeLearnerExtras } from "./lib/learnerData"; // Phase 3 — exercices

const DELETED_NAME = "Compte supprimé";
const RECENT_LOGIN_SEC = 10 * 60;

/* ───────────────────────────── Profil ───────────────────────────── */

export const updateProfile = callable("updateProfile", { requireVerifiedEmail: false }, async ({ displayName, bio }, ctx) => {
  await rateLimit(`profile_${ctx.uid}`, { max: 10, windowSec: 3600 });
  const name = displayName.replace(/\s+/g, " ").trim();
  if (!ctx.isModerator && isReservedName(name)) {
    throw new HttpsError("invalid-argument", "Ce pseudo est réservé à l'équipe. Choisissez-en un autre.");
  }
  if (/[<>]|https?:|www\./i.test(name)) {
    throw new HttpsError("invalid-argument", "Le pseudo ne doit contenir ni lien ni caractères spéciaux.");
  }

  const batch = db.batch();
  batch.set(db.doc(paths.user(ctx.uid)), { displayName: name, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  batch.set(
    db.doc(paths.profile(ctx.uid)),
    { displayName: name, ...(bio !== undefined ? { bio } : {}), updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  await batch.commit();
  await adminAuth.updateUser(ctx.uid, { displayName: name });
  return { ok: true };
});

/* ───────────────────────────── Export RGPD ───────────────────────────── */

function serialize(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (value instanceof DocumentReference) return value.path;
  if (value instanceof GeoPoint) return { latitude: value.latitude, longitude: value.longitude };
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  if (Array.isArray(value)) return value.map(serialize);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = serialize(v);
    return out;
  }
  return value;
}

const docOut = (d: DocumentSnapshot) => ({ id: d.id, ...(serialize(d.data() ?? {}) as Record<string, unknown>) });

export const exportMyData = callable("exportMyData", {}, async (_data, ctx) => {
  await rateLimit(`export_${ctx.uid}`, { max: 5, windowSec: 3600 });
  const uid = ctx.uid;
  const userPath = paths.user(uid);
  const [user, profile, stripe, entitlements, progress, attempts, notifications, consents, orders, threads, posts] =
    await Promise.all([
      db.doc(userPath).get(),
      db.doc(paths.profile(uid)).get(),
      db.doc(paths.stripeCustomer(uid)).get(),
      db.collection(paths.entitlements(uid)).get(),
      db.collection(`${userPath}/progress`).get(),
      db.collection(`${userPath}/quizAttempts`).get(),
      db.collection(paths.notifications(uid)).get(),
      db.collection(`${userPath}/consents`).get(),
      db.collection(paths.orders()).where("uid", "==", uid).get(),
      db.collection(paths.threads()).where("authorId", "==", uid).get(),
      db.collectionGroup("posts").where("authorId", "==", uid).get(),
    ]);

  const authUser = await adminAuth.getUser(uid);
  const phase3 = await exportLearnerExtras(uid); // Phase 3 — exercices : avis et attestations
  return {
    data: {
      exportedAt: new Date().toISOString(),
      account: {
        uid,
        email: authUser.email ?? null,
        emailVerified: authUser.emailVerified,
        displayName: authUser.displayName ?? null,
        createdAt: authUser.metadata.creationTime ?? null,
        lastSignInAt: authUser.metadata.lastSignInTime ?? null,
        providers: authUser.providerData.map((p) => p.providerId),
        mfaEnrolled: (authUser.multiFactor?.enrolledFactors?.length ?? 0) > 0,
      },
      user: user.exists ? serialize(user.data()) : null,
      profile: profile.exists ? serialize(profile.data()) : null,
      stripeCustomerId: (stripe.data()?.customerId as string | undefined) ?? null,
      entitlements: entitlements.docs.map(docOut),
      progress: progress.docs.map(docOut),
      quizAttempts: attempts.docs.map(docOut),
      notifications: notifications.docs.map(docOut),
      consents: consents.docs.map(docOut),
      orders: orders.docs.map(docOut),
      forumThreads: threads.docs.map(docOut),
      forumPosts: posts.docs.map((d) => ({ threadId: d.ref.parent.parent?.id ?? null, ...docOut(d) })),
      reviews: phase3.reviews.map((r) => serialize(r)),
      certificates: phase3.certificates.map((c) => serialize(c)),
    },
  };
});

/* ───────────────────────────── Suppression du compte ───────────────────────────── */

async function cancelStripeSubscriptions(uid: string): Promise<number> {
  const customerId = (await db.doc(paths.stripeCustomer(uid)).get()).data()?.customerId as string | undefined;
  if (!customerId) return 0;
  const stripe = getStripe();
  let canceled = 0;
  for await (const sub of stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 })) {
    if (["canceled", "incomplete_expired"].includes(sub.status)) continue;
    await stripe.subscriptions.cancel(sub.id, { invoice_now: false, prorate: false });
    canceled++;
  }
  return canceled;
}

async function anonymizeForumContent(uid: string): Promise<{ posts: number; threads: number }> {
  const writer = db.bulkWriter();
  const [posts, threads] = await Promise.all([
    db.collectionGroup("posts").where("authorId", "==", uid).get(),
    db.collection(paths.threads()).where("authorId", "==", uid).get(),
  ]);
  posts.docs.forEach((d) => void writer.update(d.ref, { authorName: DELETED_NAME }));
  threads.docs.forEach((d) => void writer.update(d.ref, { authorName: DELETED_NAME }));
  await writer.close();
  return { posts: posts.size, threads: threads.size };
}

export const deleteMyAccount = callable(
  "deleteMyAccount",
  { requireVerifiedEmail: false, fn: { secrets: [STRIPE_SECRET_KEY], timeoutSeconds: 300 } },
  async (_data, ctx) => {
    const authTime = Number(ctx.token.auth_time ?? 0);
    if (!authTime || Date.now() / 1000 - authTime > RECENT_LOGIN_SEC) {
      throw new HttpsError(
        "failed-precondition",
        "Reconnectez-vous puis réessayez : une connexion récente (moins de 10 minutes) est requise pour supprimer votre compte.",
      );
    }
    const uid = ctx.uid;
    await rateLimit(`delete_${uid}`, { max: 5, windowSec: 3600 });

    // 1. Plus aucun prélèvement après la suppression (en cas d'échec : on s'arrête, rien n'est supprimé).
    let canceled = 0;
    try {
      canceled = await cancelStripeSubscriptions(uid);
    } catch (err) {
      logger.error("Résiliation Stripe impossible lors de la suppression de compte", { uid, err: String(err) });
      throw new HttpsError(
        "internal",
        "Impossible de résilier votre abonnement pour le moment. Réessayez plus tard ou contactez le support.",
      );
    }

    // 2. Forum : contenus conservés (cohérence des discussions) mais anonymisés.
    const forum = await anonymizeForumContent(uid);

    // 3. Fichiers et données personnelles (Phase 3 — exercices : avis et attestations, hors de users/{uid}).
    await purgeLearnerExtras(uid);
    await bucket().file(storagePaths.avatar(uid)).delete({ ignoreNotFound: true });
    await db.recursiveDelete(db.doc(paths.user(uid)));
    await db.doc(paths.profile(uid)).delete();
    await db.collection("playbackSessions").doc(uid).delete();

    // 4. Compte d'authentification en dernier (permet de relancer l'opération si une étape a échoué).
    await adminAuth.deleteUser(uid);
    await audit(uid, "account.delete", paths.user(uid), { canceledSubscriptions: canceled, ...forum });
    return { ok: true };
  },
);

/* ───────────────────────────── Claims ───────────────────────────── */

export const refreshClaims = callable("refreshClaims", { requireVerifiedEmail: false }, async (_data, ctx) => {
  await rateLimit(`claims_${ctx.uid}`, { max: 30, windowSec: 3600 });
  const member = await syncMemberClaim(ctx.uid);
  return { member };
});
