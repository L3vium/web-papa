/**
 * Agrégat des avis d'une formation (Phase 3 — exercices) — fonction PURE testée dans functions/test/ratings.test.ts.
 * Seuls les avis visibles comptent : `before` / `after` = note visible avant / après l'opération (null = non comptée).
 */
export interface RatingAggregate {
  ratingSum: number;
  ratingCount: number;
  ratingAvg: number;
}

export function applyRatingChange(
  current: { ratingSum?: number; ratingCount?: number; ratingAvg?: number },
  before: number | null,
  after: number | null,
): RatingAggregate {
  let count = Math.max(0, Math.floor(current.ratingCount ?? 0));
  // Documents antérieurs sans ratingSum : on le reconstitue depuis la moyenne.
  let sum = Number.isFinite(current.ratingSum) ? current.ratingSum! : Math.round((current.ratingAvg ?? 0) * count);
  if (before !== null) {
    sum -= before;
    count--;
  }
  if (after !== null) {
    sum += after;
    count++;
  }
  if (count <= 0) return { ratingSum: 0, ratingCount: 0, ratingAvg: 0 };
  sum = Math.max(0, sum);
  return { ratingSum: sum, ratingCount: count, ratingAvg: Math.round((sum / count) * 100) / 100 };
}
