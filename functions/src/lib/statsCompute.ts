/**
 * Phase 4 — statistiques : calculs purs de l'agrégation nocturne (rollupStats / adminRefreshStats).
 * Aucune dépendance Firebase : testé par vitest et réutilisé par scripts/seed-stats.ts.
 */
import { quizPassRate, type QuizStatsLike } from "@shared/analytics";
import type { CourseStatsSummary, DailyStats, StatsSummary, StatsWindow } from "@shared/models";

/** Fuseau des « jours » statistiques (formateur et clientèle en France). */
export const STATS_TIME_ZONE = "Europe/Paris";
/** Longueur de la série quotidienne stockée dans stats/summary. */
export const SUMMARY_SERIES_DAYS = 90;
/** Fenêtres des indicateurs clés. */
export const WINDOWS = [7, 30, 90] as const;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDayKey = (s: string) => DAY_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

const partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: STATS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function zonedParts(ms: number) {
  const p: Record<string, number> = {};
  for (const { type, value } of partsFormatter.formatToParts(new Date(ms))) {
    if (type !== "literal") p[type] = Number(value);
  }
  return p as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** Décalage (ms) du fuseau statistique par rapport à UTC à l'instant `ms`. */
function tzOffsetMs(ms: number): number {
  const p = zonedParts(ms);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** Jour calendaire (Europe/Paris) contenant l'instant `ms`, au format yyyy-mm-dd. */
export function dayKey(ms: number): string {
  const p = zonedParts(ms);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Ajoute `n` jours calendaires à un jour yyyy-mm-dd. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Instant UTC (ms) de minuit, heure de Paris, pour le jour donné (gère les changements d'heure). */
export function dayStartMs(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  const first = guess - tzOffsetMs(guess);
  const second = guess - tzOffsetMs(first);
  return second;
}

/** Intervalle [startMs, endMs[ d'un jour (23 h ou 25 h les jours de changement d'heure). */
export function dayRange(day: string): { startMs: number; endMs: number } {
  return { startMs: dayStartMs(day), endMs: dayStartMs(addDays(day, 1)) };
}

/** `n` jours consécutifs se terminant par `endDay` inclus, ordre chronologique. */
export function dayList(endDay: string, n: number): string[] {
  return Array.from({ length: Math.max(0, n) }, (_, i) => addDays(endDay, i - n + 1));
}

/* ───────────────────────────── Statistiques quotidiennes ───────────────────────────── */

export interface OrderLite {
  uid: string;
  kind?: string;
  courseId?: string | null;
}

/** Acheteurs distincts par formation parmi les commandes « formation » d'un jour. */
export function buyersByCourse(orders: readonly OrderLite[]): Record<string, number> {
  const sets = new Map<string, Set<string>>();
  for (const o of orders) {
    if (o.kind !== "course" || !o.courseId || !o.uid) continue;
    const s = sets.get(o.courseId) ?? new Set<string>();
    s.add(o.uid);
    sets.set(o.courseId, s);
  }
  return Object.fromEntries([...sets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([c, s]) => [c, s.size]));
}

/**
 * Le nombre d'abonnements actifs est un instantané : on ne le (re)mesure que pour les jours récents
 * (aujourd'hui, hier). Un recalcul d'un jour plus ancien conserve la valeur déjà enregistrée.
 */
export const shouldSnapshotSubscriptions = (day: string, today: string) => day >= addDays(today, -1);

export type DailyPoint = Pick<DailyStats, "day" | "newUsers" | "orders" | "revenueCents" | "refundsCents">;

function indexByDay(points: readonly DailyPoint[]): Map<string, DailyPoint> {
  return new Map(points.map((p) => [p.day, p]));
}

function sumRange(byDay: Map<string, DailyPoint>, days: string[]) {
  const acc = { revenueCents: 0, refundsCents: 0, orders: 0, newUsers: 0 };
  for (const d of days) {
    const p = byDay.get(d);
    if (!p) continue;
    acc.revenueCents += p.revenueCents ?? 0;
    acc.refundsCents += p.refundsCents ?? 0;
    acc.orders += p.orders ?? 0;
    acc.newUsers += p.newUsers ?? 0;
  }
  return acc;
}

/** Fenêtre des `days` jours se terminant à `asOf` inclus, comparée aux `days` jours précédents. */
export function windowStats(points: readonly DailyPoint[], asOf: string, days: number): StatsWindow {
  const byDay = indexByDay(points);
  const cur = sumRange(byDay, dayList(asOf, days));
  const prev = sumRange(byDay, dayList(addDays(asOf, -days), days));
  return {
    days,
    revenueCents: cur.revenueCents,
    prevRevenueCents: prev.revenueCents,
    refundsCents: cur.refundsCents,
    orders: cur.orders,
    prevOrders: prev.orders,
    newUsers: cur.newUsers,
    prevNewUsers: prev.newUsers,
  };
}

/** Série quotidienne dense (jours manquants = 0) des `n` jours se terminant à `asOf`. */
export function buildSeries(points: readonly DailyPoint[], asOf: string, n = SUMMARY_SERIES_DAYS): StatsSummary["series"] {
  const byDay = indexByDay(points);
  return dayList(asOf, n).map((day) => {
    const p = byDay.get(day);
    return { day, newUsers: p?.newUsers ?? 0, orders: p?.orders ?? 0, revenueCents: p?.revenueCents ?? 0 };
  });
}

/* ───────────────────────────── Formations ───────────────────────────── */

export interface ProgressLite {
  courseId: string;
  completedLessons?: readonly string[] | null;
}

export interface FunnelCounts {
  started: number;
  reached50: number;
  completed: number;
}

/**
 * Entonnoir par formation à partir des documents users/{uid}/progress/{courseId} :
 * commencé = document présent ; 50 % / terminé = leçons terminées distinctes rapportées au nombre de leçons.
 */
export function courseFunnel(progress: Iterable<ProgressLite>, lessonCounts: Record<string, number>): Record<string, FunnelCounts> {
  const out: Record<string, FunnelCounts> = {};
  for (const p of progress) {
    const f = (out[p.courseId] ??= { started: 0, reached50: 0, completed: 0 });
    f.started++;
    const total = lessonCounts[p.courseId] ?? 0;
    if (total <= 0) continue;
    const done = new Set(p.completedLessons ?? []).size;
    if (done / total >= 0.5) f.reached50++;
    if (done >= total) f.completed++;
  }
  return out;
}

export interface CourseQuizSummary {
  quizCount: number;
  attempts: number;
  passes: number;
  passRate: number | null;
}

/** Agrégat des quizStats par formation ; passRate = moyenne des taux des quiz tentés. */
export function quizSummaryByCourse(docs: readonly QuizStatsLike[]): Record<string, CourseQuizSummary> {
  const acc = new Map<string, { quizCount: number; attempts: number; passes: number; rates: number[] }>();
  for (const d of docs) {
    const a = acc.get(d.courseId) ?? { quizCount: 0, attempts: 0, passes: 0, rates: [] };
    a.quizCount++;
    a.attempts += d.attempts ?? 0;
    a.passes += d.passes ?? 0;
    const r = quizPassRate(d);
    if (r !== null) a.rates.push(r);
    acc.set(d.courseId, a);
  }
  return Object.fromEntries(
    [...acc.entries()].map(([c, a]) => [
      c,
      {
        quizCount: a.quizCount,
        attempts: a.attempts,
        passes: a.passes,
        passRate: a.rates.length ? a.rates.reduce((s, r) => s + r, 0) / a.rates.length : null,
      },
    ]),
  );
}

/* ───────────────────────────── Synthèse ───────────────────────────── */

export interface CourseInput {
  id: string;
  title: string;
  lessonCount: number;
  buyers: number;
  revenueCents: number;
}

export interface SummaryInput {
  asOf: string;
  totals: StatsSummary["totals"];
  daily: readonly DailyPoint[];
  courses: readonly CourseInput[];
  funnel: Record<string, FunnelCounts>;
  quiz: Record<string, CourseQuizSummary>;
}

/** Assemble le document stats/summary (sans horodatage serveur). */
export function buildSummary(input: SummaryInput): Omit<StatsSummary, "computedAt"> {
  const courses: Record<string, CourseStatsSummary> = {};
  for (const c of input.courses) {
    const f = input.funnel[c.id] ?? { started: 0, reached50: 0, completed: 0 };
    const q = input.quiz[c.id] ?? { quizCount: 0, attempts: 0, passes: 0, passRate: null };
    courses[c.id] = {
      title: c.title,
      lessonCount: c.lessonCount,
      buyers: c.buyers,
      revenueCents: c.revenueCents,
      started: f.started,
      reached50: f.reached50,
      completed: f.completed,
      quizCount: q.quizCount,
      quizAttempts: q.attempts,
      quizPasses: q.passes,
      quizPassRate: q.passRate,
    };
  }
  const [d7, d30, d90] = WINDOWS.map((n) => windowStats(input.daily, input.asOf, n));
  return {
    asOf: input.asOf,
    totals: input.totals,
    windows: { d7, d30, d90 },
    series: buildSeries(input.daily, input.asOf),
    courses,
  };
}
