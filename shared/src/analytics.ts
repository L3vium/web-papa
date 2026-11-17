/**
 * Phase 4 — statistiques : calculs purs sur l'audience vidéo (videoStats) et les quiz (quizStats).
 * Partagés entre le tableau de bord (web/), les tests (functions/test) et le script de démo (scripts/).
 * Aucune dépendance Firebase.
 */
import { WATCH_BUCKET_SEC, type SlideCue } from "./models";

/** Forme minimale d'un document videoStats/{id} ou videoStats/{id}/days/{jour}. */
export interface VideoStatsLike {
  durationSec?: number;
  viewers?: Record<string, number>;
  rewatches?: Record<string, number>;
  uniqueViewers?: number;
  completions?: number;
  watchedSec?: number;
  /** Lectures (si le collecteur les compte). */
  plays?: number;
}

export interface MergedVideoStats {
  durationSec: number;
  buckets: number;
  /** viewers[i] : élèves distincts ayant vu la tranche i. */
  viewers: number[];
  /** rewatches[i] : revisionnages de la tranche i. */
  rewatches: number[];
  uniqueViewers: number;
  completions: number;
  watchedSec: number;
  /** null si aucun document ne fournit de compteur de lectures. */
  plays: number | null;
}

export const bucketCount = (durationSec: number) => Math.max(1, Math.ceil(Math.max(0, durationSec) / WATCH_BUCKET_SEC));

/** Map { "12": 3 } → tableau dense de longueur n (clés invalides ou hors bornes ignorées). */
export function bucketMapToArray(map: Record<string, number> | undefined, n: number): number[] {
  const out = new Array<number>(n).fill(0);
  if (!map) return out;
  for (const [k, v] of Object.entries(map)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i >= n || typeof v !== "number" || !Number.isFinite(v)) continue;
    out[i] += v;
  }
  return out;
}

/** Somme de plusieurs documents (totaux ou jours) sur une durée donnée. */
export function mergeVideoStats(docs: VideoStatsLike[], durationSec: number): MergedVideoStats {
  const buckets = bucketCount(durationSec);
  const viewers = new Array<number>(buckets).fill(0);
  const rewatches = new Array<number>(buckets).fill(0);
  let uniqueViewers = 0;
  let completions = 0;
  let watchedSec = 0;
  let plays: number | null = null;
  for (const d of docs) {
    bucketMapToArray(d.viewers, buckets).forEach((v, i) => (viewers[i] += v));
    bucketMapToArray(d.rewatches, buckets).forEach((v, i) => (rewatches[i] += v));
    uniqueViewers += d.uniqueViewers ?? 0;
    completions += d.completions ?? 0;
    watchedSec += d.watchedSec ?? 0;
    if (typeof d.plays === "number") plays = (plays ?? 0) + d.plays;
  }
  return { durationSec, buckets, viewers, rewatches, uniqueViewers, completions, watchedSec, plays };
}

/** Base des pourcentages : élèves distincts, à défaut le pic de la courbe. */
const audienceBase = (m: Pick<MergedVideoStats, "uniqueViewers" | "viewers">) =>
  m.uniqueViewers > 0 ? m.uniqueViewers : Math.max(0, ...m.viewers);

/** Courbe d'attention : % des spectateurs ayant vu chaque tranche (0..100, 1 décimale). */
export function attentionCurve(m: Pick<MergedVideoStats, "uniqueViewers" | "viewers">): number[] {
  const base = audienceBase(m);
  return m.viewers.map((v) => (base > 0 ? Math.round(Math.min(100, (v / base) * 100) * 10) / 10 : 0));
}

/** Pourcentage moyen de la vidéo vu par spectateur (tranches distinctes), null sans audience. */
export function averageWatchedPct(m: Pick<MergedVideoStats, "uniqueViewers" | "viewers" | "buckets">): number | null {
  const base = audienceBase(m);
  if (base <= 0 || m.buckets <= 0) return null;
  const seen = m.viewers.reduce((s, v) => s + v, 0);
  return Math.min(100, (seen / (base * m.buckets)) * 100);
}

/** Taux de complétion (0..100), null sans audience. */
export function completionRate(m: Pick<MergedVideoStats, "uniqueViewers" | "completions">): number | null {
  return m.uniqueViewers > 0 ? Math.min(100, (m.completions / m.uniqueViewers) * 100) : null;
}

export interface SlideWindow {
  /** Index de slide (0 = première slide). */
  slide: number;
  start: number;
  end: number;
}

/**
 * Fenêtres temporelles de chaque slide d'après les cues : les cues consécutives d'une même slide
 * (étapes d'animation) sont fusionnées ; une slide revue plus tard produit une seconde fenêtre.
 */
export function slideWindows(cues: readonly SlideCue[] | undefined, durationSec: number): SlideWindow[] {
  if (!cues?.length || durationSec <= 0) return [];
  const sorted = [...cues]
    .filter((c) => Number.isFinite(c.t) && c.t < durationSec)
    .map((c) => ({ ...c, t: Math.max(0, c.t) }))
    .sort((a, b) => a.t - b.t);
  const out: SlideWindow[] = [];
  for (const c of sorted) {
    const last = out[out.length - 1];
    if (last && last.slide === c.slide) continue;
    if (last) last.end = c.t;
    out.push({ slide: c.slide, start: c.t, end: durationSec });
  }
  return out.filter((w) => w.end > w.start);
}

export interface SlideRewatch {
  slide: number;
  /** Durée cumulée de la slide à l'écran (secondes). */
  seconds: number;
  /** Revisionnages attribués à la slide (au prorata du recouvrement des tranches). */
  rewatches: number;
  perSecond: number;
  /** perSecond / moyenne de la vidéo ; null si aucun revisionnage. */
  ratio: number | null;
}

/** Classement des slides par densité de revisionnage (revisionnages par seconde), décroissant. */
export function rankSlidesByRewatch(rewatches: readonly number[], cues: readonly SlideCue[] | undefined, durationSec: number): SlideRewatch[] {
  const windows = slideWindows(cues, durationSec);
  if (!windows.length) return [];
  const B = WATCH_BUCKET_SEC;
  const bySlide = new Map<number, { seconds: number; rewatches: number }>();
  for (const w of windows) {
    const acc = bySlide.get(w.slide) ?? { seconds: 0, rewatches: 0 };
    acc.seconds += w.end - w.start;
    const first = Math.floor(w.start / B);
    const last = Math.min(rewatches.length - 1, Math.ceil(w.end / B) - 1);
    for (let i = first; i <= last; i++) {
      const bStart = i * B;
      const bEnd = Math.min((i + 1) * B, durationSec);
      const overlap = Math.min(w.end, bEnd) - Math.max(w.start, bStart);
      if (overlap > 0 && bEnd > bStart) acc.rewatches += (rewatches[i] ?? 0) * (overlap / (bEnd - bStart));
    }
    bySlide.set(w.slide, acc);
  }
  const total = rewatches.reduce((s, v) => s + v, 0);
  const mean = durationSec > 0 ? total / durationSec : 0;
  return [...bySlide.entries()]
    .map(([slide, { seconds, rewatches: r }]) => {
      const perSecond = seconds > 0 ? r / seconds : 0;
      return { slide, seconds, rewatches: r, perSecond, ratio: mean > 0 ? perSecond / mean : null };
    })
    .sort((a, b) => b.perSecond - a.perSecond || a.slide - b.slide);
}

/* ───────────────────────────── Quiz ───────────────────────────── */

export interface QuizStatsLike {
  courseId: string;
  lessonId: string;
  attempts?: number;
  passes?: number;
  byQuestion?: Record<string, { attempts?: number; correct?: number }>;
}

export interface MissedQuestion {
  lessonId: string;
  questionId: string;
  attempts: number;
  correct: number;
  /** Part de réponses fausses (0..1). */
  errorRate: number;
}

/** Questions les plus ratées (au moins `minAttempts` réponses), taux d'erreur décroissant. */
export function mostMissedQuestions(docs: readonly QuizStatsLike[], { minAttempts = 5, limit = 10 } = {}): MissedQuestion[] {
  const out: MissedQuestion[] = [];
  for (const d of docs) {
    for (const [questionId, q] of Object.entries(d.byQuestion ?? {})) {
      const attempts = q.attempts ?? 0;
      const correct = Math.min(attempts, q.correct ?? 0);
      if (attempts < Math.max(1, minAttempts)) continue;
      out.push({ lessonId: d.lessonId, questionId, attempts, correct, errorRate: 1 - correct / attempts });
    }
  }
  return out.sort((a, b) => b.errorRate - a.errorRate || b.attempts - a.attempts).slice(0, limit);
}

/** Taux de réussite d'un quiz (0..1), null sans tentative. */
export const quizPassRate = (d: Pick<QuizStatsLike, "attempts" | "passes">): number | null =>
  d.attempts && d.attempts > 0 ? Math.min(1, (d.passes ?? 0) / d.attempts) : null;

/** Variation relative (en %) entre deux périodes ; null si la période précédente est vide. */
export const trendPct = (current: number, previous: number): number | null =>
  previous > 0 ? ((current - previous) / previous) * 100 : null;

/** 754 → « 12:34 » ; 3725 → « 1:02:05 ». */
export function formatTimecode(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = (s % 60).toString().padStart(2, "0");
  return h ? `${h}:${m.toString().padStart(2, "0")}:${r}` : `${m}:${r}`;
}
