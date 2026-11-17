import { describe, expect, it } from "vitest";
import {
  bucketCount,
  clampRanges,
  mergeWatch,
  parisDay,
  tally,
  toSegments,
  visitedBuckets,
  type WatchState,
} from "../src/lib/watchMerge";

const S = "session-aaaa";
const merge = (prev: WatchState | null, ranges: { from: number; to: number }[], extra: Partial<Parameters<typeof mergeWatch>[0]> = {}) =>
  mergeWatch({ prev, ranges, durationSec: 60, sessionId: S, ...extra });

describe("helpers", () => {
  it("bucketCount arrondit au supérieur", () => {
    expect(bucketCount(60)).toBe(12);
    expect(bucketCount(61)).toBe(13);
    expect(bucketCount(0)).toBe(0);
  });

  it("clampRanges borne, écarte les vides et plafonne le total", () => {
    expect(clampRanges([{ from: -5, to: 3 }, { from: 50, to: 90 }, { from: 10, to: 10 }, { from: 8, to: 4 }], 60)).toEqual([
      { from: 0, to: 3 },
      { from: 50, to: 60 },
    ]);
    expect(clampRanges([{ from: 0, to: 40 }, { from: 40, to: 60 }], 60, 50)).toEqual([
      { from: 0, to: 40 },
      { from: 40, to: 50 },
    ]);
    expect(clampRanges([{ from: Number.NaN, to: 5 }], 60)).toEqual([]);
  });

  it("toSegments fusionne les plages consécutives seulement", () => {
    expect(toSegments([{ from: 0, to: 7 }, { from: 7.2, to: 14 }, { from: 2, to: 6 }])).toEqual([
      { from: 0, to: 14 },
      { from: 2, to: 6 },
    ]);
  });

  it("visitedBuckets : seuil de 50 % (y compris la dernière tranche partielle)", () => {
    expect([...visitedBuckets({ from: 0, to: 12.4 }, 60)]).toEqual([0, 1]); // 2,4 s sur la tranche 2 < 2,5 s
    expect([...visitedBuckets({ from: 0, to: 12.5 }, 60)]).toEqual([0, 1, 2]);
    expect([...visitedBuckets({ from: 2.6, to: 5 }, 60)]).toEqual([]); // 2,4 s
    // Durée 62 s : dernière tranche [60, 62] → 1 s suffit.
    expect([...visitedBuckets({ from: 61, to: 62 }, 62)]).toEqual([12]);
  });

  it("tally compte les occurrences", () => {
    expect(tally([3, 3, 4])).toEqual({ "3": 2, "4": 1 });
  });

  it("parisDay utilise le fuseau Europe/Paris", () => {
    expect(parisDay(new Date("2026-11-17T23:30:00Z"))).toBe("2026-11-18"); // UTC+1 en hiver
    expect(parisDay(new Date("2026-07-01T21:59:00Z"))).toBe("2026-07-01"); // UTC+2 en été
    expect(parisDay(new Date("2026-07-01T22:00:00Z"))).toBe("2026-07-02");
  });
});

describe("mergeWatch", () => {
  it("premier envoi : nouvel élève, premières vues, secondes lues", () => {
    const r = merge(null, [{ from: 0, to: 15 }]);
    expect(r.changed).toBe(true);
    expect(r.newViewer).toBe(true);
    expect(r.newSession).toBe(true);
    expect(r.firstViews).toEqual([0, 1, 2]);
    expect(r.rewatches).toEqual([]);
    expect(r.watchedSec).toBe(15);
    expect(r.next.counts.slice(0, 4)).toEqual([1, 1, 1, 0]);
    expect(r.next.counts).toHaveLength(12);
    expect(r.next).toMatchObject({ sessionId: S, segStart: 0, lastEnd: 15, watchedSec: 15, completed: false });
  });

  it("la suite d'un envoi dans la même séance n'est pas un revisionnage", () => {
    const a = merge(null, [{ from: 0, to: 12 }]); // tranches 0, 1 (tranche 2 : 2 s < 50 %)
    expect(a.firstViews).toEqual([0, 1]);
    const b = merge(a.next, [{ from: 12, to: 25 }]);
    expect(b.newViewer).toBe(false);
    expect(b.newSession).toBe(false);
    expect(b.rewatches).toEqual([]);
    expect(b.firstViews).toEqual([2, 3, 4]); // la tranche 2 franchit le seuil grâce au prolongement
    expect(b.next.segStart).toBe(0);
    expect(b.next.lastEnd).toBe(25);
  });

  it("une tranche coupée par un envoi n'est comptée qu'une fois", () => {
    const a = merge(null, [{ from: 0, to: 13 }]); // tranche 2 couverte à 60 % → comptée
    expect(a.firstViews).toEqual([0, 1, 2]);
    const b = merge(a.next, [{ from: 13, to: 20 }]);
    expect(b.firstViews).toEqual([3]);
    expect(b.rewatches).toEqual([]);
    expect(b.next.counts.slice(0, 5)).toEqual([1, 1, 1, 1, 0]);
  });

  it("retour en arrière : revisionnage", () => {
    const a = merge(null, [{ from: 0, to: 20 }]);
    const b = merge(a.next, [{ from: 5, to: 15 }]); // saut en arrière : nouveau segment
    expect(b.firstViews).toEqual([]);
    expect(b.rewatches).toEqual([1, 2]);
    expect(b.next.counts.slice(0, 4)).toEqual([1, 2, 2, 1]);
  });

  it("revisionnage à l'intérieur d'un même envoi", () => {
    const r = merge(null, [
      { from: 0, to: 10 },
      { from: 0, to: 10 },
    ]);
    expect(r.firstViews).toEqual([0, 1]);
    expect(r.rewatches).toEqual([0, 1]);
    expect(r.next.counts.slice(0, 2)).toEqual([2, 2]);
    expect(r.watchedSec).toBe(20);
  });

  it("nouvelle séance reprenant exactement au même point : revisionnage possible, nouvelle lecture", () => {
    const a = merge(null, [{ from: 0, to: 10 }]);
    const b = mergeWatch({ prev: a.next, ranges: [{ from: 10, to: 20 }], durationSec: 60, sessionId: "session-bbbb" });
    expect(b.newSession).toBe(true);
    expect(b.newViewer).toBe(false);
    expect(b.firstViews).toEqual([2, 3]);
    const c = mergeWatch({ prev: b.next, ranges: [{ from: 0, to: 10 }], durationSec: 60, sessionId: "session-cccc" });
    expect(c.rewatches).toEqual([0, 1]);
  });

  it("même séance mais saut en avant : pas de prolongement", () => {
    const a = merge(null, [{ from: 0, to: 10 }]);
    const b = merge(a.next, [{ from: 30, to: 40 }]);
    expect(b.firstViews).toEqual([6, 7]);
    expect(b.next.segStart).toBe(30);
  });

  it("borne les plages à la durée de la vidéo", () => {
    const r = merge(null, [{ from: 55, to: 500 }]);
    expect(r.watchedSec).toBe(5);
    expect(r.firstViews).toEqual([11]);
    expect(r.next.counts).toHaveLength(12);
  });

  it("complétion à 90 % des tranches, une seule fois", () => {
    const a = merge(null, [{ from: 0, to: 50 }]); // 10/12 tranches
    expect(a.newCompletion).toBe(false);
    const b = merge(a.next, [{ from: 50, to: 55 }]); // 11/12 ≥ 90 %
    expect(b.newCompletion).toBe(true);
    expect(b.next.completed).toBe(true);
    const c = merge(b.next, [{ from: 0, to: 60 }]);
    expect(c.newCompletion).toBe(false);
    expect(c.next.completed).toBe(true);
  });

  it("envoi en double (même seq) ignoré, seq croissant accepté", () => {
    const a = merge(null, [{ from: 0, to: 10 }], { seq: 0 });
    expect(a.next.lastSeq).toBe(0);
    const dup = merge(a.next, [{ from: 0, to: 10 }], { seq: 0 });
    expect(dup.changed).toBe(false);
    expect(dup.firstViews).toEqual([]);
    const b = merge(a.next, [{ from: 10, to: 20 }], { seq: 1 });
    expect(b.changed).toBe(true);
    expect(b.next.lastSeq).toBe(1);
    // seq propre à la séance : une autre séance repart de 0.
    const other = mergeWatch({ prev: b.next, ranges: [{ from: 20, to: 30 }], durationSec: 60, sessionId: "session-zzzz", seq: 0 });
    expect(other.changed).toBe(true);
  });

  it("plages vides ou durée inconnue : rien à enregistrer", () => {
    expect(merge(null, [{ from: 70, to: 80 }]).changed).toBe(false);
    expect(mergeWatch({ prev: null, ranges: [{ from: 0, to: 10 }], durationSec: 0, sessionId: S }).changed).toBe(false);
  });

  it("redimensionne l'état si la durée de la vidéo change", () => {
    const prev: WatchState = { counts: [1, 1, 3], watchedSec: 15, completed: false };
    const r = merge(prev, [{ from: 40, to: 45 }]);
    expect(r.next.counts).toHaveLength(12);
    expect(r.next.counts.slice(0, 3)).toEqual([1, 1, 3]);
    expect(r.firstViews).toEqual([8]);
    expect(r.next.watchedSec).toBe(20);
  });

  it("plafonne les secondes acceptées par envoi", () => {
    const r = mergeWatch({ prev: null, ranges: [{ from: 0, to: 3000 }], durationSec: 3600, sessionId: S });
    expect(r.watchedSec).toBe(900);
  });

  it("vitesse ×3 : les plages sont en temps média, comptées normalement", () => {
    // 15 s réelles à ×3 = 45 s de contenu, en plusieurs plages contiguës (changement de vitesse en cours).
    const r = merge(null, [
      { from: 0, to: 20 },
      { from: 20, to: 45 },
    ]);
    expect(r.firstViews).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r.watchedSec).toBe(45);
  });
});
