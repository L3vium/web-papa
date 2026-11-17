/**
 * Fusion pure (sans Firestore) d'un envoi trackWatch dans l'état d'audience d'un élève pour une vidéo.
 *
 * Vocabulaire :
 *  - tranche (bucket) : intervalle de WATCH_BUCKET_SEC secondes de la vidéo ;
 *  - segment : plage lue d'un seul tenant (sans saut) ; les plages d'un envoi qui se suivent
 *    (from ≈ to précédent) forment un seul segment ;
 *  - passage : un segment « visite » une tranche s'il en couvre au moins 50 %.
 *
 * Premier passage d'un élève sur une tranche → viewers[i] +1 ; passages suivants → rewatches[i] +1.
 * Un envoi qui prolonge le segment en cours de l'envoi précédent (même séance, reprise à `lastEnd`)
 * n'est pas un revisionnage : seules les tranches qui franchissent le seuil grâce au prolongement comptent.
 */
import { WATCH_BUCKET_SEC } from "@shared/models";

export interface WatchRange {
  from: number;
  to: number;
}

/** État persistant (users/{uid}/watch/{videoId}) utile à la fusion. */
export interface WatchState {
  counts: number[];
  watchedSec: number;
  completed: boolean;
  sessionId?: string;
  segStart?: number;
  lastEnd?: number;
  lastSeq?: number;
}

export interface MergeInput {
  prev: WatchState | null;
  ranges: WatchRange[];
  durationSec: number;
  sessionId: string;
  seq?: number;
  bucketSec?: number;
  /** Part des tranches vues à partir de laquelle la vidéo est « terminée » (défaut 0,9). */
  completeRatio?: number;
  /** Secondes lues acceptées au maximum par envoi (anti-abus). */
  maxSecPerReport?: number;
}

export interface MergeResult {
  /** false : rien à enregistrer (plages vides après bornage, ou envoi en double). */
  changed: boolean;
  next: WatchState;
  /** Tranches vues pour la première fois par l'élève (une entrée par tranche). */
  firstViews: number[];
  /** Tranches revues (une entrée par passage supplémentaire ; une tranche peut apparaître plusieurs fois). */
  rewatches: number[];
  /** Premier document d'audience de cet élève pour cette vidéo. */
  newViewer: boolean;
  /** Premier envoi d'une nouvelle séance de lecture. */
  newSession: boolean;
  /** Seuil de complétion atteint lors de cet envoi (une seule fois par élève). */
  newCompletion: boolean;
  /** Secondes de contenu lues dans cet envoi. */
  watchedSec: number;
}

/** Tolérance (s) pour considérer qu'une plage prolonge la précédente. */
export const CONTINUATION_EPS = 1;
export const COMPLETE_RATIO = 0.9;
export const MAX_SEC_PER_REPORT = 900;

export const bucketCount = (durationSec: number, bucketSec = WATCH_BUCKET_SEC) =>
  durationSec > 0 ? Math.ceil(durationSec / bucketSec) : 0;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Borne les plages à [0, durée], écarte les vides, tronque au-delà de `maxSec` cumulées (ordre conservé). */
export function clampRanges(ranges: WatchRange[], durationSec: number, maxSec = MAX_SEC_PER_REPORT): WatchRange[] {
  const out: WatchRange[] = [];
  let total = 0;
  for (const r of ranges) {
    if (!Number.isFinite(r.from) || !Number.isFinite(r.to)) continue;
    const from = Math.max(0, Math.min(durationSec, r.from));
    let to = Math.max(0, Math.min(durationSec, r.to));
    if (to - from <= 0) continue;
    if (total + (to - from) > maxSec) to = from + (maxSec - total);
    if (to - from <= 0) break;
    out.push({ from, to });
    total += to - from;
  }
  return out;
}

/** Regroupe les plages consécutives (from ≈ to précédent) en segments continus. */
export function toSegments(ranges: WatchRange[], eps = CONTINUATION_EPS): WatchRange[] {
  const segs: WatchRange[] = [];
  for (const r of ranges) {
    const last = segs[segs.length - 1];
    if (last && r.from >= last.to - eps && r.from <= last.to + eps && r.to > last.to) last.to = r.to;
    else segs.push({ ...r });
  }
  return segs;
}

/** Tranches visitées (couverture ≥ 50 %) par un segment. */
export function visitedBuckets(seg: WatchRange, durationSec: number, bucketSec = WATCH_BUCKET_SEC): Set<number> {
  const out = new Set<number>();
  const n = bucketCount(durationSec, bucketSec);
  if (seg.to <= seg.from || n === 0) return out;
  const first = Math.max(0, Math.floor(seg.from / bucketSec));
  const last = Math.min(n - 1, Math.floor((seg.to - 1e-9) / bucketSec));
  for (let i = first; i <= last; i++) {
    const start = i * bucketSec;
    const end = Math.min(durationSec, start + bucketSec);
    const len = end - start;
    if (len <= 0) continue;
    const covered = Math.min(seg.to, end) - Math.max(seg.from, start);
    if (covered >= len / 2 - 1e-9) out.add(i);
  }
  return out;
}

export function mergeWatch(input: MergeInput): MergeResult {
  const bucketSec = input.bucketSec ?? WATCH_BUCKET_SEC;
  const ratio = input.completeRatio ?? COMPLETE_RATIO;
  const duration = input.durationSec;
  const n = bucketCount(duration, bucketSec);
  const prev = input.prev;

  const counts = Array.from({ length: n }, (_, i) => prev?.counts?.[i] ?? 0);
  const base: WatchState = {
    counts,
    watchedSec: prev?.watchedSec ?? 0,
    completed: prev?.completed ?? false,
    sessionId: prev?.sessionId,
    segStart: prev?.segStart,
    lastEnd: prev?.lastEnd,
    lastSeq: prev?.lastSeq,
  };
  const noop = (): MergeResult => ({
    changed: false,
    next: base,
    firstViews: [],
    rewatches: [],
    newViewer: false,
    newSession: false,
    newCompletion: false,
    watchedSec: 0,
  });

  const sameSession = !!prev && prev.sessionId === input.sessionId;
  // Envoi déjà traité (nouvel essai après une réponse perdue) : ignoré.
  if (sameSession && input.seq !== undefined && prev.lastSeq !== undefined && input.seq <= prev.lastSeq) return noop();
  if (n === 0) return noop();

  const ranges = clampRanges(input.ranges, duration, input.maxSecPerReport ?? MAX_SEC_PER_REPORT);
  if (ranges.length === 0) return noop();
  const segs = toSegments(ranges);

  const firstViews: number[] = [];
  const rewatches: number[] = [];
  const visit = (i: number) => {
    if (counts[i] === 0) firstViews.push(i);
    else rewatches.push(i);
    counts[i]++;
  };

  segs.forEach((seg, k) => {
    const continues =
      k === 0 &&
      sameSession &&
      prev.lastEnd !== undefined &&
      prev.segStart !== undefined &&
      Math.abs(seg.from - prev.lastEnd) <= CONTINUATION_EPS;
    if (continues) {
      // Le segment réel est [segStart, to] ; les tranches déjà comptées avec [segStart, lastEnd] ne recomptent pas.
      const before = visitedBuckets({ from: prev.segStart!, to: prev.lastEnd! }, duration, bucketSec);
      const after = visitedBuckets({ from: prev.segStart!, to: seg.to }, duration, bucketSec);
      for (const i of after) if (!before.has(i)) visit(i);
      seg.from = prev.segStart!; // pour la mémorisation de segStart ci-dessous
    } else {
      for (const i of visitedBuckets(seg, duration, bucketSec)) visit(i);
    }
  });

  const lastSeg = segs[segs.length - 1]!;
  const watchedSec = round2(ranges.reduce((s, r) => s + (r.to - r.from), 0));
  const seen = counts.filter((c) => c > 0).length;
  const newCompletion = !base.completed && seen / n >= ratio;

  return {
    changed: true,
    next: {
      counts,
      watchedSec: round2(base.watchedSec + watchedSec),
      completed: base.completed || newCompletion,
      sessionId: input.sessionId,
      segStart: round2(lastSeg.from),
      lastEnd: round2(lastSeg.to),
      lastSeq: input.seq ?? (sameSession ? prev.lastSeq : undefined),
    },
    firstViews,
    rewatches,
    newViewer: !prev,
    newSession: !sameSession,
    newCompletion,
    watchedSec,
  };
}

/** Compte les occurrences par tranche : [3, 3, 4] → { "3": 2, "4": 1 } (clés de map Firestore). */
export function tally(indices: number[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of indices) out[String(i)] = (out[String(i)] ?? 0) + 1;
  return out;
}

/** Jour calendaire Europe/Paris au format yyyy-mm-dd. */
export function parisDay(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
