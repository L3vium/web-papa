/**
 * Paiements Stripe : Checkout (achat unitaire + abonnement « Accès total »), portail client, webhook.
 * Les droits (users/{uid}/entitlements) ne sont écrits QUE par le webhook (signature vérifiée, idempotent).
 */
import type Stripe from "stripe";
import { logger } from "firebase-functions";
import { onRequest } from "firebase-functions/v2/https";
import { ALL_ACCESS_ENTITLEMENT, FUNCTIONS_REGION } from "@shared/constants";
import { catalogProduct } from "@shared/catalog";
import { isPurchasableCourse, paths, type Course, type Entitlement, type Product } from "@shared/models";
import { callable, HttpsError } from "./lib/callable";
import { adminAuth, db, FieldValue, Timestamp } from "./lib/admin";
import { audit } from "./lib/audit";
import { hasCourseAccess, syncMemberClaim } from "./lib/access";
import { rateLimit } from "./lib/rateLimit";
import { getStripe, STRIPE_SECRET_KEY } from "./lib/stripe";
import { PUBLIC_SITE_URL, STRIPE_TAX_ENABLED, STRIPE_WEBHOOK_SECRET } from "./lib/params";

const siteUrl = () => PUBLIC_SITE_URL.value().replace(/\/+$/, "");
const ACTIVE_SUB_STATUSES = new Set(["active", "trialing", "past_due"]);

/** Récupère (ou crée) le client Stripe lié à l'uid, avec la table inverse stripeCustomers/{customerId}. */
async function getOrCreateCustomer(uid: string, email: string): Promise<string> {
  const ref = db.doc(paths.stripeCustomer(uid));
  const existing = (await ref.get()).data()?.customerId as string | undefined;
  if (existing) return existing;
  const customer = await getStripe().customers.create(
    { email: email || undefined, metadata: { uid } },
    // Clé d'idempotence : deux appels simultanés ne créent qu'un seul client (fenêtre de 24 h côté Stripe).
    { idempotencyKey: `customer-create-${uid}` },
  );
  await Promise.all([
    ref.set({ customerId: customer.id, createdAt: FieldValue.serverTimestamp() }, { merge: true }),
    db.collection("stripeCustomers").doc(customer.id).set({ uid, createdAt: FieldValue.serverTimestamp() }),
  ]);
  return customer.id;
}

function clientIp(raw: unknown): string | null {
  const req = raw as { headers?: Record<string, string | string[] | undefined>; ip?: string } | undefined;
  const fwd = req?.headers?.["x-forwarded-for"];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(",")[0]?.trim();
  return (first || req?.ip || null)?.slice(0, 64) ?? null;
}

/**
 * Crée products/{productId} (et le produit + prix Stripe) à partir du catalogue si ce tarif n'existe pas encore.
 * Clés d'idempotence : deux premières commandes simultanées ne créent qu'un seul produit et un seul prix Stripe.
 */
async function ensureCatalogProduct(productId: string): Promise<Product | undefined> {
  const base = catalogProduct(productId);
  if (!base) return undefined;
  const stripe = getStripe();
  const metadata = { productId, courseId: base.courseId ?? "" };
  const sp = await stripe.products.create(
    { name: base.label, active: true, metadata },
    { idempotencyKey: `catalog-product-${productId}` },
  );
  const price = await stripe.prices.create(
    { product: sp.id, currency: "eur", unit_amount: base.amount, tax_behavior: "inclusive", metadata: { productId } },
    { idempotencyKey: `catalog-price-${productId}-${base.amount}` },
  );
  await stripe.products.update(sp.id, { default_price: price.id });
  const product: Product = { ...base, stripeProductId: sp.id, stripePriceId: price.id };
  const ref = db.doc(paths.product(productId));
  await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return; // créé entre-temps (admin ou autre commande) : on le garde
    tx.set(ref, { ...product, updatedAt: FieldValue.serverTimestamp() });
  });
  logger.info(`[checkout] tarif ${productId} créé depuis le catalogue (${base.amount} c)`);
  return ((await ref.get()).data() as Product | undefined) ?? product;
}

/* ───────────────────────────── Checkout ───────────────────────────── */

export const createCheckoutSession = callable(
  "createCheckoutSession",
  { fn: { secrets: [STRIPE_SECRET_KEY] } },
  async ({ productId }, ctx) => {
    await rateLimit(`checkout_${ctx.uid}`, { max: 10, windowSec: 600 });

    const snap = await db.doc(paths.product(productId)).get();
    let product = snap.data() as Product | undefined;
    // Formation du catalogue sans tarif enregistré : création du produit et du prix Stripe au prix du catalogue.
    if (!snap.exists) product = await ensureCatalogProduct(productId);
    if (!product || !product.active || !product.stripePriceId) {
      throw new HttpsError("not-found", "Cette offre n'est pas disponible.");
    }

    if (product.kind === "course") {
      if (!product.courseId) throw new HttpsError("failed-precondition", "Cette offre est mal configurée.");
      const course = (await db.doc(paths.course(product.courseId)).get()).data() as Course | undefined;
      if (!isPurchasableCourse(course)) throw new HttpsError("not-found", "Cette formation n'est plus proposée à la vente.");
      if (await hasCourseAccess(ctx.uid, product.courseId)) {
        throw new HttpsError("already-exists", "Vous avez déjà accès à cette formation : retrouvez-la dans votre espace.");
      }
    } else {
      const all = await db.doc(paths.entitlement(ctx.uid, ALL_ACCESS_ENTITLEMENT)).get();
      if (all.data()?.active === true) {
        throw new HttpsError(
          "already-exists",
          "Votre abonnement Accès total est déjà actif. Vous pouvez le gérer depuis la page « Mon compte ».",
        );
      }
    }

    // Preuve de la renonciation expresse au droit de rétractation (art. L221-28 13° C. conso).
    const raw = ctx.raw.rawRequest as unknown as { headers?: Record<string, string | string[] | undefined> };
    const consentRef = db.collection(`${paths.user(ctx.uid)}/consents`).doc();
    await consentRef.set({
      kind: "withdrawal_waiver",
      productId,
      courseId: product.courseId ?? null,
      text:
        "Je demande l'accès immédiat au contenu numérique et renonce expressément à mon droit de rétractation.",
      ip: clientIp(ctx.raw.rawRequest),
      userAgent: String(raw?.headers?.["user-agent"] ?? "").slice(0, 300) || null,
      createdAt: FieldValue.serverTimestamp(),
    });

    const customer = await getOrCreateCustomer(ctx.uid, ctx.email);
    const metadata: Record<string, string> = {
      uid: ctx.uid,
      productId,
      kind: product.kind,
      courseId: product.courseId ?? "",
      consentId: consentRef.id,
    };
    const tos =
      `J'accepte les [conditions générales de vente](${siteUrl()}/cgv) et je demande l'accès immédiat au contenu numérique : ` +
      "je reconnais renoncer expressément à mon droit de rétractation de 14 jours (art. L221-28 13° du Code de la consommation).";

    const params: Stripe.Checkout.SessionCreateParams = {
      mode: product.kind === "course" ? "payment" : "subscription",
      customer,
      client_reference_id: ctx.uid,
      locale: "fr",
      line_items: [{ price: product.stripePriceId, quantity: 1 }],
      allow_promotion_codes: true,
      consent_collection: { terms_of_service: "required" },
      custom_text: { terms_of_service_acceptance: { message: tos } },
      metadata,
      success_url: `${siteUrl()}/app/paiement/succes?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: product.courseId ? `${siteUrl()}/formations/${product.courseId}` : `${siteUrl()}/formations`,
    };
    if (STRIPE_TAX_ENABLED.value() === "true") {
      params.automatic_tax = { enabled: true };
      params.customer_update = { address: "auto" };
    }
    if (product.kind === "course") params.payment_intent_data = { metadata };
    else params.subscription_data = { metadata };

    const session = await getStripe().checkout.sessions.create(params);
    if (!session.url) throw new HttpsError("internal", "Impossible d'ouvrir la page de paiement. Réessayez.");
    await consentRef.update({ stripeSessionId: session.id });
    return { url: session.url };
  },
);

export const createPortalSession = callable(
  "createPortalSession",
  { fn: { secrets: [STRIPE_SECRET_KEY] } },
  async (_data, ctx) => {
    await rateLimit(`portal_${ctx.uid}`, { max: 10, windowSec: 600 });
    const customerId = (await db.doc(paths.stripeCustomer(ctx.uid)).get()).data()?.customerId as string | undefined;
    if (!customerId) {
      throw new HttpsError("failed-precondition", "Aucun paiement n'est associé à votre compte pour le moment.");
    }
    const portal = await getStripe().billingPortal.sessions.create({
      customer: customerId,
      locale: "fr",
      return_url: `${siteUrl()}/app/compte`,
    });
    return { url: portal.url };
  },
);

/* ───────────────────────────── Webhook ───────────────────────────── */

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

/** uid depuis les métadonnées, sinon via la table inverse stripeCustomers/{customerId}. */
async function resolveUid(metadata: Stripe.Metadata | null | undefined, customer: string | null): Promise<string | null> {
  const fromMeta = metadata?.uid;
  if (fromMeta) return fromMeta;
  if (!customer) return null;
  return ((await db.collection("stripeCustomers").doc(customer).get()).data()?.uid as string | undefined) ?? null;
}

/** Le compte existe-t-il encore ? (compte supprimé → on n'écrit plus de droits, mais on garde les commandes). */
async function userExists(uid: string): Promise<boolean> {
  try {
    await adminAuth.getUser(uid);
    return true;
  } catch (err) {
    if ((err as { code?: string }).code === "auth/user-not-found") return false;
    throw err;
  }
}

async function afterEntitlementChange(uid: string, action: string, target: string, details: Record<string, unknown>) {
  const member = await syncMemberClaim(uid);
  await audit("stripe", action, target, { ...details, uid, member });
}

/** Fin de période = max des current_period_end des items (le champ a quitté l'objet Subscription). */
function periodEnd(sub: Stripe.Subscription): Timestamp | null {
  const ends = (sub.items?.data ?? []).map((i) => i.current_period_end).filter((n): n is number => typeof n === "number");
  return ends.length ? Timestamp.fromMillis(Math.max(...ends) * 1000) : null;
}

/** Synchronise le droit « all » à partir de l'état ACTUEL de l'abonnement (robuste à l'ordre des événements). */
async function syncSubscription(subscriptionId: string, eventType: string) {
  const sub = await getStripe().subscriptions.retrieve(subscriptionId);
  const uid = await resolveUid(sub.metadata, idOf(sub.customer));
  if (!uid) {
    logger.warn("Abonnement sans uid résolu", { subscriptionId });
    return;
  }
  if (!(await userExists(uid))) {
    logger.info("Abonnement d'un compte supprimé : ignoré", { subscriptionId, uid });
    return;
  }
  const active = ACTIVE_SUB_STATUSES.has(sub.status);
  const ref = db.doc(paths.entitlement(uid, ALL_ACCESS_ENTITLEMENT));
  const changed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const cur = snap.data() as Entitlement | undefined;
    // Un accès offert par un admin n'est pas retiré par la fin d'un abonnement.
    if (cur?.active && cur.source === "admin" && !active) return false;
    // Un ancien abonnement terminé ne doit pas écraser un abonnement plus récent encore actif.
    if (cur?.active && cur.subscriptionId && cur.subscriptionId !== sub.id && !active) return false;
    tx.set(
      ref,
      {
        type: "subscription",
        active,
        source: "stripe",
        status: sub.status,
        currentPeriodEnd: periodEnd(sub),
        cancelAtPeriodEnd: sub.cancel_at_period_end || sub.cancel_at != null,
        subscriptionId: sub.id,
        productId: sub.metadata?.productId || cur?.productId || null,
        ...(snap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return true;
  });
  if (changed) {
    await afterEntitlementChange(uid, "stripe.subscription.sync", paths.entitlement(uid, ALL_ACCESS_ENTITLEMENT), {
      event: eventType,
      subscriptionId: sub.id,
      status: sub.status,
      active,
    });
  }
}

/** Achat unitaire payé → commande + droit sur la formation. */
async function fulfillCoursePayment(session: Stripe.Checkout.Session, eventType: string) {
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
    logger.info("Paiement asynchrone en attente", { session: session.id, status: session.payment_status });
    return;
  }
  const md = session.metadata ?? {};
  const uid = (await resolveUid(md, idOf(session.customer))) ?? session.client_reference_id;
  const courseId = md.courseId;
  if (!uid || !courseId) throw new Error(`Session ${session.id} sans uid/courseId`);

  let waiverAt: Timestamp | null = null;
  if (md.consentId) {
    const c = await db.doc(`${paths.user(uid)}/consents/${md.consentId}`).get();
    waiverAt = (c.data()?.createdAt as Timestamp | undefined) ?? null;
  }
  const orderRef = db.collection(paths.orders()).doc(session.id);
  await orderRef.set(
    {
      uid,
      productId: md.productId ?? "",
      kind: "course",
      courseId,
      amount: session.amount_total ?? 0,
      currency: session.currency ?? "eur",
      status: "paid",
      stripeSessionId: session.id,
      paymentIntentId: idOf(session.payment_intent),
      customerId: idOf(session.customer),
      termsAccepted: session.consent?.terms_of_service === "accepted",
      withdrawalWaiverAt: waiverAt,
      createdAt: Timestamp.fromMillis(session.created * 1000),
    },
    { merge: true },
  );

  if (!(await userExists(uid))) {
    logger.warn("Paiement d'un compte supprimé : commande enregistrée, droit non créé", { uid, session: session.id });
    return;
  }
  const entRef = db.doc(paths.entitlement(uid, courseId));
  const ent = await entRef.get();
  await entRef.set(
    {
      type: "course",
      courseId,
      active: true,
      source: "stripe",
      status: "paid",
      orderId: orderRef.id,
      productId: md.productId ?? null,
      ...(ent.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  await afterEntitlementChange(uid, "stripe.course.grant", paths.entitlement(uid, courseId), {
    event: eventType,
    orderId: orderRef.id,
    amount: session.amount_total,
  });
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session, eventType: string) {
  if (session.mode === "payment") return fulfillCoursePayment(session, eventType);
  if (session.mode === "subscription") {
    const subId = idOf(session.subscription);
    if (subId) await syncSubscription(subId, eventType);
  }
}

/** Facture d'abonnement payée (création + renouvellements) → commande, idempotente par id de facture. */
async function handleInvoicePaid(invoice: Stripe.Invoice) {
  const details = invoice.parent?.subscription_details ?? null;
  const subId = idOf(details?.subscription ?? null);
  if (!subId) return; // facture hors abonnement
  if ((invoice.amount_paid ?? 0) > 0) {
    const uid = await resolveUid(details?.metadata ?? invoice.metadata, idOf(invoice.customer));
    if (!uid) throw new Error(`Facture ${invoice.id} sans uid résolu`);
    let paymentIntentId: string | null = null;
    try {
      const payments = await getStripe().invoicePayments.list({ invoice: invoice.id, limit: 10 });
      const paid = payments.data.find((p) => p.status === "paid") ?? payments.data[0];
      paymentIntentId = idOf(paid?.payment?.payment_intent ?? null);
    } catch (err) {
      logger.warn("Paiements de facture non récupérés", { invoice: invoice.id, err: String(err) });
    }
    await db
      .collection(paths.orders())
      .doc(invoice.id)
      .set(
        {
          uid,
          productId: details?.metadata?.productId ?? "",
          kind: "subscription",
          courseId: null,
          amount: invoice.amount_paid,
          currency: invoice.currency,
          status: "paid",
          stripeSessionId: "",
          stripeInvoiceId: invoice.id,
          paymentIntentId,
          customerId: idOf(invoice.customer),
          billingReason: invoice.billing_reason ?? null,
          createdAt: Timestamp.fromMillis((invoice.status_transitions?.paid_at ?? invoice.created) * 1000),
        },
        { merge: true },
      );
  }
  await syncSubscription(subId, "invoice.paid");
}

/** Remboursement : commande marquée remboursée ; droit sur la formation retiré si remboursement total. */
async function handleChargeRefunded(charge: Stripe.Charge) {
  const pi = idOf(charge.payment_intent);
  if (!pi) return;
  const q = await db.collection(paths.orders()).where("paymentIntentId", "==", pi).limit(1).get();
  const orderDoc = q.docs[0];
  if (!orderDoc) {
    logger.warn("Remboursement sans commande correspondante", { charge: charge.id, pi });
    return;
  }
  const order = orderDoc.data();
  const full = charge.refunded === true || charge.amount_refunded >= charge.amount;
  await orderDoc.ref.update({
    status: full ? "refunded" : order.status,
    amountRefunded: charge.amount_refunded,
    refundedAt: FieldValue.serverTimestamp(),
  });

  const uid = order.uid as string;
  if (full && order.kind === "course" && order.courseId && (await userExists(uid))) {
    const entRef = db.doc(paths.entitlement(uid, order.courseId as string));
    const ent = (await entRef.get()).data() as Entitlement | undefined;
    // On ne retire que le droit issu de CETTE commande (pas un accès offert par un admin).
    if (ent?.active && ent.source === "stripe" && (!ent.orderId || ent.orderId === orderDoc.id)) {
      await entRef.update({ active: false, status: "refunded", updatedAt: FieldValue.serverTimestamp() });
      await afterEntitlementChange(uid, "stripe.course.revoke", entRef.path, { orderId: orderDoc.id, charge: charge.id });
      return;
    }
  }
  await audit("stripe", full ? "stripe.refund.full" : "stripe.refund.partial", orderDoc.ref.path, {
    uid,
    amountRefunded: charge.amount_refunded,
  });
}

async function handleEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      return handleCheckoutCompleted(event.data.object, event.type);
    case "checkout.session.async_payment_failed":
      logger.warn("Paiement asynchrone échoué", { session: event.data.object.id });
      return;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      return syncSubscription(event.data.object.id, event.type);
    case "invoice.paid":
      return handleInvoicePaid(event.data.object);
    case "charge.refunded":
      return handleChargeRefunded(event.data.object);
    default:
      logger.debug("Événement Stripe ignoré", { type: event.type });
  }
}

export const stripeWebhook = onRequest(
  {
    region: FUNCTIONS_REGION,
    secrets: [STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET],
    memory: "256MiB",
    maxInstances: 10,
    timeoutSeconds: 60,
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.set("Allow", "POST").status(405).send("Method Not Allowed");
      return;
    }
    const signature = req.get("stripe-signature");
    let event: Stripe.Event;
    try {
      if (!signature || !req.rawBody) throw new Error("signature absente");
      event = getStripe().webhooks.constructEvent(req.rawBody, signature, STRIPE_WEBHOOK_SECRET.value());
    } catch (err) {
      logger.warn("Webhook Stripe : signature invalide", { err: String(err).slice(0, 300) });
      res.status(400).send("Invalid signature");
      return;
    }

    const evRef = db.collection("stripeEvents").doc(event.id);
    try {
      await evRef.create({
        type: event.type,
        livemode: event.livemode,
        created: Timestamp.fromMillis(event.created * 1000),
        receivedAt: FieldValue.serverTimestamp(),
        // TTL Firestore conseillée sur expiresAt (90 jours).
        expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 3600 * 1000),
      });
    } catch (err) {
      if ((err as { code?: number }).code === 6) {
        res.status(200).json({ received: true, duplicate: true });
        return;
      }
      logger.error("Webhook Stripe : enregistrement de l'événement impossible", err);
      res.status(500).send("Error");
      return;
    }

    try {
      await handleEvent(event);
      await evRef.update({ processedAt: FieldValue.serverTimestamp() });
      res.status(200).json({ received: true });
    } catch (err) {
      logger.error(`Webhook Stripe : échec du traitement de ${event.type} (${event.id})`, err);
      await evRef.delete().catch(() => undefined); // le renvoi par Stripe sera retraité
      res.status(500).send("Processing error");
    }
  },
);
