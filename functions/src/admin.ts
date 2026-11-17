/**
 * Callables d'administration (rôle admin + MFA, vérifiés par callable()).
 * Chaque mutation est journalisée dans auditLogs/ via audit().
 * Les écritures directes autorisées par les règles (cours, leçons, quiz, catégories forum) se font depuis /admin.
 */
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { AggregateField } from "firebase-admin/firestore";
import { ALL_ACCESS_ENTITLEMENT, FUNCTIONS_REGION } from "@shared/constants";
import { paths, type Entitlement, type Product } from "@shared/models";
import { callable, HttpsError } from "./lib/callable";
import { adminAuth, db, FieldValue, Timestamp } from "./lib/admin";
import { audit } from "./lib/audit";
import { mergeClaims, syncMemberClaim } from "./lib/access";
import { getStripe, STRIPE_SECRET_KEY } from "./lib/stripe";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Récupère un compte Auth ou lève une erreur « introuvable » lisible. */
async function getAuthUser(uid: string) {
  try {
    return await adminAuth.getUser(uid);
  } catch (err) {
    if ((err as { code?: string }).code === "auth/user-not-found") {
      throw new HttpsError("not-found", "Utilisateur introuvable.");
    }
    throw err;
  }
}

/* ───────────────────────────── Réglages ───────────────────────────── */

export const adminSetSettings = callable("adminSetSettings", { role: "admin" }, async (data, ctx) => {
  const announcement = data.announcement?.trim() ?? "";
  await db.doc(paths.siteConfig()).set(
    {
      forumAccess: data.forumAccess,
      maintenance: data.maintenance,
      announcement: announcement ? announcement : FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  await audit(ctx.uid, "settings.update", paths.siteConfig(), {
    forumAccess: data.forumAccess,
    maintenance: data.maintenance,
    announcement: announcement || null,
  });
  return { ok: true };
});

/* ───────────────────────────── Rôles ───────────────────────────── */

export const adminSetRole = callable("adminSetRole", { role: "admin" }, async ({ uid, role, enabled }, ctx) => {
  if (uid === ctx.uid && role === "admin" && !enabled) {
    throw new HttpsError("failed-precondition", "Vous ne pouvez pas retirer votre propre rôle administrateur.");
  }
  const user = await getAuthUser(uid);
  const claims = { ...(user.customClaims ?? {}), [role]: enabled } as Record<string, unknown>;

  await mergeClaims(uid, { [role]: enabled });
  await db.doc(paths.user(uid)).set({ roles: { [role]: enabled } }, { merge: true });

  const badge = claims.admin === true ? "admin" : claims.moderator === true ? "moderator" : claims.member === true ? "member" : null;
  const profile = db.doc(paths.profile(uid));
  if ((await profile.get()).exists) await profile.set({ badge }, { merge: true });

  // Rétrogradation : on invalide les sessions pour que le retrait prenne effet immédiatement.
  if (!enabled) await adminAuth.revokeRefreshTokens(uid);

  await audit(ctx.uid, enabled ? "user.role.grant" : "user.role.revoke", paths.user(uid), { role, email: user.email ?? null });
  return { ok: true };
});

/* ───────────────────────────── Droits d'accès ───────────────────────────── */

export const adminGrantAccess = callable("adminGrantAccess", { role: "admin" }, async ({ uid, entitlementId, active }, ctx) => {
  const user = await getAuthUser(uid);
  const isAll = entitlementId === ALL_ACCESS_ENTITLEMENT;

  if (!isAll) {
    const course = await db.doc(paths.course(entitlementId)).get();
    if (!course.exists) throw new HttpsError("not-found", "Formation introuvable.");
  }

  const ref = db.doc(paths.entitlement(uid, entitlementId));
  const snap = await ref.get();
  const existing = snap.data() as Entitlement | undefined;

  if (existing?.source === "stripe" && existing.active) {
    if (active) return { ok: true }; // déjà actif via un paiement : rien à faire
    if (isAll) {
      throw new HttpsError(
        "failed-precondition",
        "Cet accès total provient d'un abonnement Stripe actif. Résiliez l'abonnement depuis le tableau de bord Stripe : l'accès sera retiré automatiquement.",
      );
    }
  }

  await ref.set(
    {
      type: isAll ? "subscription" : "course",
      ...(isAll ? {} : { courseId: entitlementId }),
      active,
      source: "admin",
      status: active ? "active" : "revoked",
      ...(isAll ? { currentPeriodEnd: null, cancelAtPeriodEnd: false } : {}),
      ...(snap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  const member = await syncMemberClaim(uid);

  await audit(ctx.uid, active ? "access.grant" : "access.revoke", paths.entitlement(uid, entitlementId), {
    email: user.email ?? null,
    previousSource: existing?.source ?? null,
    member,
  });
  return { ok: true };
});

/* ───────────────────────────── Bannissement ───────────────────────────── */

export const adminBanUser = callable("adminBanUser", { role: "admin" }, async ({ uid, banned, days }, ctx) => {
  if (uid === ctx.uid) throw new HttpsError("failed-precondition", "Vous ne pouvez pas vous bannir vous-même.");
  const user = await getAuthUser(uid);
  if (banned && user.customClaims?.admin === true) {
    throw new HttpsError("failed-precondition", "Impossible de bannir un administrateur. Retirez-lui d'abord ce rôle.");
  }

  const bannedUntil = banned && days ? Timestamp.fromMillis(Date.now() + days * DAY_MS) : null;
  await mergeClaims(uid, { banned });
  await db.doc(paths.user(uid)).set({ banned, bannedUntil }, { merge: true });
  if (banned) await adminAuth.revokeRefreshTokens(uid);

  await audit(ctx.uid, banned ? "user.ban" : "user.unban", paths.user(uid), {
    email: user.email ?? null,
    days: banned ? (days ?? null) : null,
  });
  return { ok: true };
});

/** Lève automatiquement les bannissements temporaires arrivés à échéance. */
export const liftExpiredBans = onSchedule(
  { schedule: "every 60 minutes", region: FUNCTIONS_REGION, timeZone: "Europe/Paris" },
  async () => {
    const snap = await db
      .collection("users")
      .where("banned", "==", true)
      .where("bannedUntil", "<=", Timestamp.now())
      .limit(500)
      .get();
    for (const doc of snap.docs) {
      try {
        await mergeClaims(doc.id, { banned: false });
      } catch (err) {
        if ((err as { code?: string }).code !== "auth/user-not-found") {
          logger.error(`[liftExpiredBans] ${doc.id}`, err);
          continue;
        }
      }
      await doc.ref.set({ banned: false, bannedUntil: null }, { merge: true });
      await audit("system", "user.unban.auto", doc.ref.path);
    }
    if (snap.size) logger.info(`[liftExpiredBans] ${snap.size} bannissement(s) levé(s)`);
  },
);

/* ───────────────────────────── Tarifs (Stripe) ───────────────────────────── */

const isPlaceholder = (id: string | undefined, prefix: "prod" | "price") => !id || id.startsWith(`${prefix}_dev_`);
const isMissing = (err: unknown) => (err as { code?: string }).code === "resource_missing";

export const adminUpsertProduct = callable(
  "adminUpsertProduct",
  { role: "admin", fn: { secrets: [STRIPE_SECRET_KEY] } },
  async (data, ctx) => {
    const { kind } = data;
    const courseId = kind === "course" ? data.courseId : undefined;
    const interval = kind === "subscription" ? data.interval : undefined;

    if (kind === "course") {
      if (!courseId) throw new HttpsError("invalid-argument", "Choisissez la formation concernée.");
      if (!(await db.doc(paths.course(courseId)).get()).exists) throw new HttpsError("not-found", "Formation introuvable.");
    } else if (!interval) {
      throw new HttpsError("invalid-argument", "Choisissez la périodicité de l'abonnement.");
    }
    const compareAtAmount = data.compareAtAmount ? data.compareAtAmount : undefined;
    if (compareAtAmount !== undefined && compareAtAmount <= data.amount) {
      throw new HttpsError("invalid-argument", "Le prix barré doit être supérieur au prix de vente.");
    }

    const productId =
      data.productId ?? (kind === "course" ? `course-${courseId}` : interval === "month" ? "sub-monthly" : "sub-yearly");
    const ref = db.doc(paths.product(productId));
    const existing = (await ref.get()).data() as Product | undefined;
    if (existing && (existing.kind !== kind || (kind === "course" && existing.courseId !== courseId))) {
      throw new HttpsError("failed-precondition", "Le type ou la formation d'un tarif existant ne peut pas être modifié. Créez un nouveau tarif.");
    }

    const stripe = getStripe();
    const description = data.description?.trim() || undefined;
    const metadata = { productId, courseId: courseId ?? "" };

    // 1. Produit Stripe : création si absent / fictif (seed) / supprimé côté Stripe.
    let stripeProductId = existing?.stripeProductId;
    let productCreated = false;
    if (!isPlaceholder(stripeProductId, "prod")) {
      try {
        await stripe.products.retrieve(stripeProductId!);
      } catch (err) {
        if (!isMissing(err)) throw err;
        stripeProductId = undefined;
      }
    }
    if (isPlaceholder(stripeProductId, "prod")) {
      const created = await stripe.products.create({ name: data.label, description, active: data.active, metadata });
      stripeProductId = created.id;
      productCreated = true;
    }

    // 2. Prix Stripe (immuable) : nouveau prix si montant/périodicité changé ou prix absent.
    const oldPriceId = existing?.stripePriceId;
    const needsPrice =
      productCreated ||
      isPlaceholder(oldPriceId, "price") ||
      existing?.amount !== data.amount ||
      (kind === "subscription" && existing?.interval !== interval);
    let stripePriceId = oldPriceId!;
    if (needsPrice) {
      const price = await stripe.prices.create({
        product: stripeProductId!,
        currency: "eur",
        unit_amount: data.amount,
        tax_behavior: "inclusive",
        ...(interval ? { recurring: { interval } } : {}),
        metadata: { productId },
      });
      stripePriceId = price.id;
    }

    await stripe.products.update(stripeProductId!, {
      name: data.label,
      description: description ?? "",
      active: data.active,
      metadata,
      ...(needsPrice ? { default_price: stripePriceId } : {}),
    });

    // L'ancien prix est archivé après le changement de prix par défaut (Stripe refuse d'archiver le prix par défaut).
    if (needsPrice && oldPriceId && !isPlaceholder(oldPriceId, "price") && !productCreated) {
      try {
        await stripe.prices.update(oldPriceId, { active: false });
      } catch (err) {
        logger.warn(`[adminUpsertProduct] archivage du prix ${oldPriceId} impossible`, err);
      }
    }

    // 3. Miroir Firestore (lecture publique pour les pages de vente et le checkout).
    await ref.set({
      kind,
      label: data.label,
      description,
      courseId,
      interval,
      amount: data.amount,
      compareAtAmount,
      currency: "eur",
      active: data.active,
      highlight: data.highlight ?? false,
      order: data.order,
      stripeProductId,
      stripePriceId,
      updatedAt: FieldValue.serverTimestamp(),
    });

    await audit(ctx.uid, existing ? "product.update" : "product.create", paths.product(productId), {
      amount: data.amount,
      previousAmount: existing?.amount ?? null,
      active: data.active,
      newStripePrice: needsPrice ? stripePriceId : null,
    });
    return { productId };
  },
);

/* ───────────────────────────── Statistiques ───────────────────────────── */

export const adminStats = callable("adminStats", { role: "admin" }, async () => {
  const since = Timestamp.fromMillis(Date.now() - 30 * DAY_MS);
  const [users, members, subs, orders, reports] = await Promise.all([
    db.collection("users").count().get(),
    db.collection("users").where("member", "==", true).count().get(),
    db.collectionGroup("entitlements").where("type", "==", "subscription").where("active", "==", true).count().get(),
    db
      .collection(paths.orders())
      .where("status", "==", "paid")
      .where("createdAt", ">=", since)
      .aggregate({ count: AggregateField.count(), revenue: AggregateField.sum("amount") })
      .get(),
    db.collection(paths.reports()).where("status", "==", "open").count().get(),
  ]);
  return {
    users: users.data().count,
    members: members.data().count,
    activeSubscriptions: subs.data().count,
    revenue30dCents: orders.data().revenue ?? 0,
    orders30d: orders.data().count,
    openReports: reports.data().count,
  };
});
