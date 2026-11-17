/**
 * Phase 4 — statistiques : audience et ventes SIMULÉES pour les ÉMULATEURS Firebase (jamais la production).
 *
 *   npm run seed:stats               (après npm run seed, émulateurs démarrés)
 *   npm run seed:stats -- --dry-run  (aucune écriture : génère et affiche un résumé)
 *
 * Écrit (données déterministes, relançable sans doublon) :
 *  - stats/daily/days/{jour} sur 180 jours (ventes, inscriptions, remboursements, abonnements) ;
 *  - stats/summary (même calcul que rollupStats : functions/src/lib/statsCompute.ts) ;
 *  - videoStats/demo-video (+ days/ sur 90 jours) pour risk-management-conformite / m1-l1 :
 *    décrochage progressif et pics de revisionnage autour des repères de slides (DEMO_CUES) ;
 *  - quizStats/{courseId}__{lessonId} pour les quiz existants, uniquement s'ils n'existent pas encore.
 */
import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore, type WriteBatch } from "firebase-admin/firestore";
import { COURSES } from "../shared/src/catalog";
import { WATCH_BUCKET_SEC } from "../shared/src/models";
import {
  attentionCurve,
  averageWatchedPct,
  bucketCount,
  completionRate,
  mergeVideoStats,
  rankSlidesByRewatch,
  type QuizStatsLike,
} from "../shared/src/analytics";
import {
  addDays,
  buildSummary,
  dayKey,
  dayList,
  quizSummaryByCourse,
  type CourseInput,
  type FunnelCounts,
} from "../functions/src/lib/statsCompute";
import { DEMO_CUES } from "./demo-deck";

const PROJECT_ID = "demo-papa";
const DRY_RUN = process.argv.includes("--dry-run");

/* ───────────────────────────── Garde-fous (comme scripts/seed.ts) ───────────────────────────── */

function fail(msg: string): never {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  fail("GOOGLE_APPLICATION_CREDENTIALS est défini : le seed refuse de s'exécuter (risque d'écrire en production).");
}
process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
process.env.GCLOUD_PROJECT = PROJECT_ID;

const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\]):\d{2,5}$/;
if (!LOCAL_HOST.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) {
  fail(`FIRESTORE_EMULATOR_HOST=${process.env.FIRESTORE_EMULATOR_HOST} ne pointe pas vers un émulateur local.`);
}
try {
  if (!DRY_RUN) await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/`, { signal: AbortSignal.timeout(3000) });
} catch {
  fail(`L'émulateur Firestore ne répond pas sur ${process.env.FIRESTORE_EMULATOR_HOST}. Lancez d'abord : npm run dev (ou firebase emulators:start).`);
}

initializeApp({ projectId: PROJECT_ID });
const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });

/* ───────────────────────────── Aléa reproductible ───────────────────────────── */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261117);
/** Tirage de Poisson (Knuth) — suffisant pour de petites moyennes. */
function poisson(lambda: number): number {
  if (lambda <= 0) return 0;
  if (lambda > 40) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * (rand() + rand() + rand() - 1.5) * 2));
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rand();
  } while (p > L);
  return k - 1;
}
const gauss = (t: number, mu: number, sigma: number) => Math.exp(-((t - mu) ** 2) / (2 * sigma ** 2));

async function commitInBatches(writes: ((b: WriteBatch) => void)[]) {
  if (DRY_RUN) return;
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    writes.slice(i, i + 400).forEach((w) => w(batch));
    await batch.commit();
  }
}

const today = dayKey(Date.now());
const asOf = addDays(today, -1);

/* ───────────────────────────── Formations ───────────────────────────── */

const courseSnap = DRY_RUN ? null : await db.collection("courses").get();
const courses = !courseSnap || courseSnap.empty
  ? COURSES.map((c) => ({
      id: c.slug,
      title: c.title,
      lessonCount: c.curriculum.flatMap((m) => m.lessons).length,
      priceCents: c.priceEur * 100,
    }))
  : courseSnap.docs.map((d) => ({
      id: d.id,
      title: String(d.get("title") ?? d.id),
      lessonCount: Number(d.get("lessonCount") ?? 0),
      priceCents: (COURSES.find((c) => c.slug === d.id)?.priceEur ?? 199) * 100,
    }));
if (!courses.length) fail("Aucune formation : lancez d'abord npm run seed.");

const DEMO_COURSE = "risk-management-conformite";
// Popularité relative : la formation de démonstration se vend le mieux.
const weights = courses.map((c, i) => (c.id === DEMO_COURSE ? 4 : 1 + ((i * 7) % 5) / 2));
const weightSum = weights.reduce((s, w) => s + w, 0);
const pickCourse = () => {
  let r = rand() * weightSum;
  for (const [i, w] of weights.entries()) if ((r -= w) <= 0) return courses[i];
  return courses[courses.length - 1];
};

/* ───────────────────────────── Statistiques quotidiennes (180 jours) ───────────────────────────── */

const SUB_PRICE_CENTS = 3900;
const days = dayList(today, 180);
const campaignDays = new Set([addDays(today, -150), addDays(today, -149), addDays(today, -62), addDays(today, -61), addDays(today, -60)]);
const courseRevenue = new Map<string, number>();
const courseBuyers = new Map<string, number>();
let totalRevenue = 0;
let totalOrders = 0;
let totalNewUsers = 0;

const daily = days.map((day, idx) => {
  const progress = idx / (days.length - 1); // 0 → 1 : croissance progressive
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const weekFactor = weekday === 0 || weekday === 6 ? 0.65 : 1.15;
  const campaign = campaignDays.has(day) ? 2.6 : 1;
  const partial = day === today ? 0.3 : 1; // journée en cours
  const newUsers = poisson((5 + 7 * progress) * weekFactor * campaign * partial);
  const activeSubscriptions = Math.round(18 + 47 * progress + (rand() - 0.5) * 3);

  const buyers = new Map<string, number>();
  let revenueCents = 0;
  const courseOrders = poisson((0.9 + 2.2 * progress) * weekFactor * campaign * partial + newUsers * 0.08);
  for (let k = 0; k < courseOrders; k++) {
    const c = pickCourse();
    buyers.set(c.id, (buyers.get(c.id) ?? 0) + 1);
    revenueCents += c.priceCents;
    courseRevenue.set(c.id, (courseRevenue.get(c.id) ?? 0) + c.priceCents);
    courseBuyers.set(c.id, (courseBuyers.get(c.id) ?? 0) + 1);
  }
  const subOrders = poisson((activeSubscriptions / 30) * partial);
  revenueCents += subOrders * SUB_PRICE_CENTS;
  const refundsCents = rand() < 0.07 ? pickCourse().priceCents : 0;

  totalRevenue += revenueCents;
  totalOrders += courseOrders + subOrders;
  totalNewUsers += newUsers;
  return {
    day,
    newUsers,
    orders: courseOrders + subOrders,
    revenueCents,
    refundsCents,
    activeSubscriptions,
    buyersByCourse: Object.fromEntries(buyers),
  };
});

await commitInBatches(
  daily.map((d) => (b: WriteBatch) => b.set(db.doc(`stats/daily/days/${d.day}`), { ...d, computedAt: FieldValue.serverTimestamp() })),
);

/* ───────────────────────────── Quiz (si absents) ───────────────────────────── */

let quizCreated = 0;
for (const c of DRY_RUN ? [] : courses) {
  const quizzes = await db.collection(`courses/${c.id}/quizzes`).get();
  for (const q of quizzes.docs) {
    const questions = (q.get("questions") as { id: string }[] | undefined) ?? [];
    if (!questions.length) continue;
    const attempts = 20 + Math.floor(rand() * 120);
    const byQuestion: Record<string, { attempts: number; correct: number }> = {};
    for (const [i, question] of questions.entries()) {
      // Une question « piège » par quiz, les autres majoritairement réussies.
      const successRate = i === 1 ? 0.35 + rand() * 0.15 : 0.7 + rand() * 0.25;
      byQuestion[question.id] = { attempts, correct: Math.round(attempts * successRate) };
    }
    const passes = Math.round(attempts * (0.55 + rand() * 0.3));
    try {
      await db.doc(`quizStats/${c.id}__${q.id}`).create({ courseId: c.id, lessonId: q.id, attempts, passes, byQuestion });
      quizCreated++;
    } catch (err) {
      if ((err as { code?: number }).code !== 6) throw err; // 6 = ALREADY_EXISTS : on ne touche pas aux vraies données
    }
  }
}
const quizDocs = DRY_RUN ? [] : (await db.collection("quizStats").get()).docs.map((d) => d.data() as QuizStatsLike);

/* ───────────────────────────── Synthèse (même calcul que rollupStats) ───────────────────────────── */

const SUBSCRIBERS = daily[daily.length - 2]?.activeSubscriptions ?? 0;
const courseInputs: CourseInput[] = courses.map((c) => ({
  id: c.id,
  title: c.title,
  lessonCount: c.lessonCount,
  buyers: courseBuyers.get(c.id) ?? 0,
  revenueCents: courseRevenue.get(c.id) ?? 0,
}));
const funnel: Record<string, FunnelCounts> = Object.fromEntries(
  courseInputs.map((c) => {
    const access = c.buyers + Math.round(SUBSCRIBERS * (c.id === DEMO_COURSE ? 0.6 : 0.2));
    const started = Math.round(access * (0.75 + rand() * 0.15));
    const reached50 = Math.round(started * (0.45 + rand() * 0.2));
    const completed = Math.round(reached50 * (0.45 + rand() * 0.25));
    return [c.id, { started, reached50, completed }];
  }),
);
const summary = buildSummary({
  asOf,
  totals: {
    users: 380 + totalNewUsers,
    buyers: Math.round([...courseBuyers.values()].reduce((s, v) => s + v, 0) * 0.85) + SUBSCRIBERS,
    activeSubscriptions: SUBSCRIBERS,
    revenueCents: totalRevenue,
    orders: totalOrders,
  },
  daily,
  courses: courseInputs,
  funnel,
  quiz: quizSummaryByCourse(quizDocs),
});
if (!DRY_RUN) await db.doc("stats/summary").set({ ...summary, computedAt: FieldValue.serverTimestamp() });

/* ───────────────────────────── Audience vidéo : demo-video ───────────────────────────── */

const VIDEO_ID = "demo-video";
const DURATION = 660;
const N = bucketCount(DURATION);

// Survie : décrochage rapide sur l'introduction, érosion lente, légère chute aux changements de slide,
// départ d'une partie de l'audience pendant la conclusion.
const slideChanges = DEMO_CUES.filter((c, i) => i > 0 && c.slide !== DEMO_CUES[i - 1].slide).map((c) => c.t);
function survival(t: number): number {
  let s = 0.88 + 0.12 * Math.exp(-t / 25);
  s *= Math.exp(-t / 1400);
  for (const ct of slideChanges) if (t >= ct) s *= 0.96;
  if (t > 620) s *= 1 - (t - 620) / 140;
  return Math.max(0, Math.min(1, s));
}
// Revisionnages attendus par spectateur et par tranche : pics après chaque étape animée (cues).
const stepPeaks = DEMO_CUES.filter((c) => c.t > 0).map((c) => ({ t: c.t + 12, a: c.slide === 2 ? 0.7 : c.slide === 1 ? 0.05 : 0.03, w: 9 }));
const rewatchRate = (t: number) => 0.006 + stepPeaks.reduce((s, p) => s + p.a * gauss(t, p.t, p.w), 0);

const videoDays = dayList(today, 90);
const totals = { viewers: new Array<number>(N).fill(0), rewatches: new Array<number>(N).fill(0), uniqueViewers: 0, completions: 0, watchedSec: 0, plays: 0 };
const toMap = (arr: number[]) => Object.fromEntries(arr.flatMap((v, i) => (v > 0 ? [[String(i), v]] : [])));

const videoDayDocs = videoDays.map((day, idx) => {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const starters = poisson((3 + 5 * (idx / videoDays.length)) * (weekday === 0 || weekday === 6 ? 0.7 : 1.1) * (day === today ? 0.3 : 1));
  const d = { viewers: new Array<number>(N).fill(0), rewatches: new Array<number>(N).fill(0), uniqueViewers: starters, completions: 0, watchedSec: 0, plays: 0 };
  for (let v = 0; v < starters; v++) {
    const u = rand();
    let last = 0;
    while (last < N - 1 && survival((last + 1) * WATCH_BUCKET_SEC) > u) last++;
    for (let i = 0; i <= last; i++) {
      d.viewers[i]++;
      const r = poisson(rewatchRate(i * WATCH_BUCKET_SEC + WATCH_BUCKET_SEC / 2));
      d.rewatches[i] += r;
      d.watchedSec += (1 + r) * WATCH_BUCKET_SEC;
    }
    if (last >= Math.floor(N * 0.9)) d.completions++;
    d.plays += 1 + (rand() < 0.25 ? 1 : 0);
  }
  totals.uniqueViewers += d.uniqueViewers;
  totals.completions += d.completions;
  totals.watchedSec += d.watchedSec;
  totals.plays += d.plays;
  d.viewers.forEach((x, i) => (totals.viewers[i] += x));
  d.rewatches.forEach((x, i) => (totals.rewatches[i] += x));
  return { day, ...d };
});

const base = { courseId: DEMO_COURSE, lessonId: "m1-l1", durationSec: DURATION };
await commitInBatches([
  (b) =>
    b.set(db.doc(`videoStats/${VIDEO_ID}`), {
      ...base,
      viewers: toMap(totals.viewers),
      rewatches: toMap(totals.rewatches),
      uniqueViewers: totals.uniqueViewers,
      completions: totals.completions,
      watchedSec: totals.watchedSec,
      plays: totals.plays,
      updatedAt: FieldValue.serverTimestamp(),
    }),
  ...videoDayDocs.map(
    (d) => (b: WriteBatch) =>
      b.set(db.doc(`videoStats/${VIDEO_ID}/days/${d.day}`), {
        ...base,
        viewers: toMap(d.viewers),
        rewatches: toMap(d.rewatches),
        uniqueViewers: d.uniqueViewers,
        completions: d.completions,
        watchedSec: d.watchedSec,
        plays: d.plays,
        updatedAt: FieldValue.serverTimestamp(),
      }),
  ),
]);

if (DRY_RUN) {
  const merged = mergeVideoStats([{ ...totals, viewers: toMap(totals.viewers), rewatches: toMap(totals.rewatches) }], DURATION);
  const curve = attentionCurve(merged);
  console.log("Synthèse :", JSON.stringify({ asOf: summary.asOf, totals: summary.totals, d30: summary.windows.d30 }));
  console.log("Attention (toutes les 60 s, %) :", curve.filter((_, i) => i % 12 === 0).join(" · "));
  console.log("% moyen regardé :", averageWatchedPct(merged)?.toFixed(1), "· complétion :", completionRate(merged)?.toFixed(1));
  console.log("Slides les plus revues :", rankSlidesByRewatch(merged.rewatches, DEMO_CUES, DURATION).map((s) => `slide ${s.slide + 1} ${s.ratio?.toFixed(1)}×`).join(", "));
  process.exit(0);
}

console.log(`
✔ Statistiques simulées (émulateur ${process.env.FIRESTORE_EMULATOR_HOST}) :
  • ${daily.length} jours de stats quotidiennes, synthèse au ${asOf}
  • ${quizCreated} quizStats créés (existants conservés)
  • videoStats/${VIDEO_ID} : ${totals.uniqueViewers} spectateurs sur ${videoDays.length} jours
  → /admin, /admin/statistiques?formation=${DEMO_COURSE}, /admin/statistiques/${DEMO_COURSE}/m1-l1
`);
process.exit(0);
