/**
 * Phase 4 — statistiques : agrégation des indicateurs du tableau de bord admin.
 *
 *  - rollupStats (planifiée, 03:00 Europe/Paris) et adminRefreshStats (callable admin + MFA) recalculent
 *    stats/daily/days/{jour} à partir des sources, puis stats/summary (un seul document lu par /admin).
 *  - Requêtes d'agrégation (count/sum) autant que possible ; les rares lectures de documents sont bornées.
 *  - Recalcul idempotent : un jour recalculé remplace intégralement le précédent.
 *
 * Les calculs purs sont dans lib/statsCompute.ts (testés).
 */
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { AggregateField, FieldPath, type Query, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { FUNCTIONS_REGION } from "@shared/constants";
import { paths, statsPaths, type DailyStats, type QuizStatsDoc } from "@shared/models";
import { callable } from "./lib/callable";
import { db, FieldValue, Timestamp } from "./lib/admin";
import { audit } from "./lib/audit";
import { rateLimit } from "./lib/rateLimit";
import {
  addDays,
  buildSummary,
  buyersByCourse,
  courseFunnel,
  dayKey,
  dayList,
  dayRange,
  quizSummaryByCourse,
  shouldSnapshotSubscriptions,
  type CourseInput,
  type DailyPoint,
  type OrderLite,
  type ProgressLite,
} from "./lib/statsCompute";

/** Bornes de lecture (documents) — au-delà, le calcul est tronqué et signalé dans les logs. */
const MAX_DAY_ORDERS = 5_000;
const MAX_BUYER_ORDERS = 50_000;
const MAX_PROGRESS_DOCS = 50_000;
const MAX_QUIZ_STATS = 2_000;
const PROGRESS_PAGE = 1_000;
/** Jours de stats quotidiennes relus pour la synthèse (fenêtre 90 j + période précédente). */
const SUMMARY_LOOKBACK_DAYS = 180;

const activeSubscriptionsCount = async () =>
  (await db.collectionGroup("entitlements").where("type", "==", "subscription").where("active", "==", true).count().get()).data().count;

/** Recalcule stats/daily/days/{day} (jour Europe/Paris). */
export async function computeDay(day: string, today: string): Promise<DailyStats> {
  const { startMs, endMs } = dayRange(day);
  const start = Timestamp.fromMillis(startMs);
  const end = Timestamp.fromMillis(endMs);
  const ordersOfDay = db.collection(paths.orders()).where("createdAt", ">=", start).where("createdAt", "<", end);
  const ref = db.doc(statsPaths.day(day));
  const snapshot = shouldSnapshotSubscriptions(day, today);

  const [users, totals, refunds, dayOrders, subs, previous] = await Promise.all([
    db.collection("users").where("createdAt", ">=", start).where("createdAt", "<", end).count().get(),
    ordersOfDay.aggregate({ count: AggregateField.count(), revenue: AggregateField.sum("amount") }).get(),
    db
      .collection(paths.orders())
      .where("refundedAt", ">=", start)
      .where("refundedAt", "<", end)
      .aggregate({ refunds: AggregateField.sum("amountRefunded") })
      .get(),
    ordersOfDay.select("uid", "kind", "courseId").limit(MAX_DAY_ORDERS).get(),
    snapshot ? activeSubscriptionsCount() : Promise.resolve(null),
    snapshot ? Promise.resolve(null) : ref.get(),
  ]);
  if (dayOrders.size >= MAX_DAY_ORDERS) logger.warn(`[stats] ${day} : plus de ${MAX_DAY_ORDERS} commandes, acheteurs par formation tronqués.`);

  const stats: DailyStats = {
    day,
    newUsers: users.data().count,
    orders: totals.data().count,
    revenueCents: totals.data().revenue ?? 0,
    refundsCents: refunds.data().refunds ?? 0,
    activeSubscriptions: subs ?? Number(previous?.data()?.activeSubscriptions ?? 0),
    buyersByCourse: buyersByCourse(dayOrders.docs.map((d) => d.data() as OrderLite)),
  };
  // set() sans merge : un recalcul remplace intégralement le jour (pas de clé obsolète dans buyersByCourse).
  await ref.set({ ...stats, computedAt: FieldValue.serverTimestamp() });
  return stats;
}

/** Lit au plus `max` documents d'une requête par pages, ordonnées par chemin. */
async function readPaged(q: Query, max: number, onDoc: (doc: QueryDocumentSnapshot) => void): Promise<number> {
  let read = 0;
  let cursor: QueryDocumentSnapshot | undefined;
  while (read < max) {
    let page = q.orderBy(FieldPath.documentId()).limit(Math.min(PROGRESS_PAGE, max - read));
    if (cursor) page = page.startAfter(cursor);
    const snap = await page.get();
    snap.docs.forEach(onDoc);
    read += snap.size;
    if (snap.size < PROGRESS_PAGE) break;
    cursor = snap.docs[snap.docs.length - 1];
  }
  return read;
}

/** Recalcule stats/summary ; `asOf` = dernier jour complet inclus dans les fenêtres. */
export async function computeSummary(asOf: string) {
  const ordersCol = db.collection(paths.orders());
  const paid = ordersCol.where("status", "==", "paid");

  const [dailySnap, users, paidAgg, subs, buyerSnap, coursesSnap, quizSnap] = await Promise.all([
    db
      .collection(statsPaths.days())
      .where(FieldPath.documentId(), ">=", addDays(asOf, -(SUMMARY_LOOKBACK_DAYS - 1)))
      .where(FieldPath.documentId(), "<=", asOf)
      .get(),
    db.collection("users").count().get(),
    paid.aggregate({ count: AggregateField.count(), revenue: AggregateField.sum("amount") }).get(),
    activeSubscriptionsCount(),
    paid.select("uid").limit(MAX_BUYER_ORDERS).get(),
    db.collection(paths.courses()).select("title", "lessonCount").get(),
    db.collection(statsPaths.quizStats()).select("courseId", "lessonId", "attempts", "passes").limit(MAX_QUIZ_STATS).get(),
  ]);
  if (buyerSnap.size >= MAX_BUYER_ORDERS) logger.warn(`[stats] acheteurs distincts calculés sur ${MAX_BUYER_ORDERS} commandes au plus.`);

  const daily = dailySnap.docs.map((d) => ({ ...(d.data() as DailyPoint), day: d.id }));

  // Par formation : droits actifs (collection group) et CA des commandes payées — 2 agrégations par formation.
  const courses: CourseInput[] = await Promise.all(
    coursesSnap.docs.map(async (c) => {
      const [buyers, revenue] = await Promise.all([
        db.collectionGroup("entitlements").where("courseId", "==", c.id).where("active", "==", true).count().get(),
        ordersCol.where("courseId", "==", c.id).where("status", "==", "paid").aggregate({ revenue: AggregateField.sum("amount") }).get(),
      ]);
      return {
        id: c.id,
        title: String(c.get("title") ?? c.id),
        lessonCount: Number(c.get("lessonCount") ?? 0),
        buyers: buyers.data().count,
        revenueCents: revenue.data().revenue ?? 0,
      };
    }),
  );

  // Progression : users/{uid}/progress/{courseId} (l'identifiant du document est la formation).
  const progress: ProgressLite[] = [];
  const read = await readPaged(db.collectionGroup("progress").select("completedLessons"), MAX_PROGRESS_DOCS, (doc) => {
    if (doc.ref.parent.parent?.parent.id !== "users") return;
    const completed = doc.get("completedLessons");
    progress.push({ courseId: doc.id, completedLessons: Array.isArray(completed) ? completed.map(String) : [] });
  });
  if (read >= MAX_PROGRESS_DOCS) logger.warn(`[stats] entonnoir calculé sur ${MAX_PROGRESS_DOCS} progressions au plus.`);

  const summary = buildSummary({
    asOf,
    totals: {
      users: users.data().count,
      buyers: new Set(buyerSnap.docs.map((d) => String(d.get("uid") ?? ""))).size,
      activeSubscriptions: subs,
      revenueCents: paidAgg.data().revenue ?? 0,
      orders: paidAgg.data().count,
    },
    daily,
    courses,
    funnel: courseFunnel(progress, Object.fromEntries(courses.map((c) => [c.id, c.lessonCount]))),
    quiz: quizSummaryByCourse(quizSnap.docs.map((d) => d.data() as QuizStatsDoc)),
  });
  await db.doc(statsPaths.summary()).set({ ...summary, computedAt: FieldValue.serverTimestamp() });
  return summary;
}

/** Recalcule les jours donnés (par lots, pour borner le parallélisme) puis la synthèse. */
async function refresh(days: string[], now = Date.now()) {
  const today = dayKey(now);
  for (let i = 0; i < days.length; i += 5) {
    await Promise.all(days.slice(i, i + 5).map((d) => computeDay(d, today)));
  }
  const asOf = addDays(today, -1);
  await computeSummary(asOf);
  return { daysComputed: days.length, asOf };
}

/** Chaque nuit : avant-veille, veille (désormais complète) et jour en cours, puis synthèse. */
export const rollupStats = onSchedule(
  { schedule: "0 3 * * *", timeZone: "Europe/Paris", region: FUNCTIONS_REGION, timeoutSeconds: 540, memory: "512MiB" },
  async () => {
    const res = await refresh(dayList(dayKey(Date.now()), 3));
    logger.info(`[rollupStats] ${res.daysComputed} jour(s) recalculé(s), synthèse au ${res.asOf}`);
  },
);

/** Recalcul à la demande depuis /admin (aujourd'hui + `backfillDays` jours passés, 2 par défaut). */
export const adminRefreshStats = callable(
  "adminRefreshStats",
  { role: "admin", fn: { timeoutSeconds: 540, memory: "512MiB" } },
  async ({ backfillDays }, ctx) => {
    await rateLimit(`adminRefreshStats_${ctx.uid}`, { max: 10, windowSec: 3600, cooldownSec: 10 });
    const days = dayList(dayKey(Date.now()), (backfillDays ?? 2) + 1);
    const res = await refresh(days);
    await audit(ctx.uid, "stats.refresh", statsPaths.summary(), { days: res.daysComputed, asOf: res.asOf });
    return res;
  },
);
