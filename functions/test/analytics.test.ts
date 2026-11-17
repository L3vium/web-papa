import { describe, expect, it } from "vitest";
import {
  attentionCurve,
  averageWatchedPct,
  bucketCount,
  bucketMapToArray,
  completionRate,
  formatTimecode,
  mergeVideoStats,
  mostMissedQuestions,
  quizPassRate,
  rankSlidesByRewatch,
  slideWindows,
  trendPct,
} from "@shared/analytics";

describe("audience vidéo", () => {
  it("tranches de 5 s et conversion des maps", () => {
    expect(bucketCount(660)).toBe(132);
    expect(bucketCount(661)).toBe(133);
    expect(bucketCount(0)).toBe(1);
    expect(bucketMapToArray({ "0": 2, "2": 1, "9": 4, x: 3, "-1": 1 }, 3)).toEqual([2, 0, 1]);
  });

  it("fusion des jours, courbe d'attention et moyennes", () => {
    const m = mergeVideoStats(
      [
        { viewers: { "0": 6, "1": 4, "2": 2 }, rewatches: { "1": 3 }, uniqueViewers: 6, completions: 2, watchedSec: 60 },
        { viewers: { "0": 4, "1": 4, "2": 3 }, rewatches: { "1": 1, "2": 2 }, uniqueViewers: 4, completions: 1, watchedSec: 40, plays: 5 },
      ],
      15,
    );
    expect(m).toMatchObject({ buckets: 3, viewers: [10, 8, 5], rewatches: [0, 4, 2], uniqueViewers: 10, completions: 3, plays: 5 });
    expect(attentionCurve(m)).toEqual([100, 80, 50]);
    expect(averageWatchedPct(m)).toBeCloseTo((23 / 30) * 100);
    expect(completionRate(m)).toBe(30);
  });

  it("sans audience : pas de division par zéro", () => {
    const m = mergeVideoStats([], 10);
    expect(m.plays).toBeNull();
    expect(attentionCurve(m)).toEqual([0, 0]);
    expect(averageWatchedPct(m)).toBeNull();
    expect(completionRate(m)).toBeNull();
    // uniqueViewers absent : base = pic de la courbe
    expect(attentionCurve({ uniqueViewers: 0, viewers: [4, 2] })).toEqual([100, 50]);
  });
});

describe("slides", () => {
  const cues = [
    { t: 0, slide: 0, step: 0 },
    { t: 10, slide: 1, step: 0 },
    { t: 15, slide: 1, step: 1 }, // étape : même fenêtre
    { t: 20, slide: 2, step: 0 },
    { t: 25, slide: 1, step: 0 }, // retour sur la slide 2
  ];

  it("fenêtres par slide, étapes fusionnées", () => {
    expect(slideWindows(cues, 30)).toEqual([
      { slide: 0, start: 0, end: 10 },
      { slide: 1, start: 10, end: 20 },
      { slide: 2, start: 20, end: 25 },
      { slide: 1, start: 25, end: 30 },
    ]);
    expect(slideWindows([{ t: 40, slide: 0, step: 0 }], 30)).toEqual([]);
    expect(slideWindows(undefined, 30)).toEqual([]);
  });

  it("classement par revisionnages par seconde, ratio vs moyenne", () => {
    // 6 tranches de 5 s ; pic sur la slide 2 (10–20 s)
    const rewatches = [0, 0, 6, 6, 0, 0];
    const r = rankSlidesByRewatch(rewatches, cues, 30);
    expect(r[0]).toMatchObject({ slide: 1, seconds: 15, rewatches: 12 });
    expect(r[0].perSecond).toBeCloseTo(0.8);
    expect(r[0].ratio).toBeCloseTo(0.8 / (12 / 30));
    expect(r.find((s) => s.slide === 0)?.rewatches).toBe(0);
  });

  it("recouvrement partiel d'une tranche", () => {
    const r = rankSlidesByRewatch([10], [{ t: 0, slide: 0, step: 0 }, { t: 2, slide: 1, step: 0 }], 5);
    expect(r.find((s) => s.slide === 0)?.rewatches).toBeCloseTo(4);
    expect(r.find((s) => s.slide === 1)?.rewatches).toBeCloseTo(6);
  });

  it("aucun revisionnage : ratio null", () => {
    expect(rankSlidesByRewatch([0, 0], [{ t: 0, slide: 0, step: 0 }], 10)[0].ratio).toBeNull();
  });
});

describe("quiz et formats", () => {
  it("questions les plus ratées", () => {
    const missed = mostMissedQuestions(
      [
        { courseId: "c", lessonId: "l1", byQuestion: { q1: { attempts: 10, correct: 2 }, q2: { attempts: 10, correct: 9 }, q3: { attempts: 2, correct: 0 } } },
        { courseId: "c", lessonId: "l2", byQuestion: { q1: { attempts: 20, correct: 4 } } },
      ],
      { minAttempts: 5, limit: 2 },
    );
    expect(missed.map((m) => `${m.lessonId}/${m.questionId}`)).toEqual(["l2/q1", "l1/q1"]);
    expect(missed[0].errorRate).toBeCloseTo(0.8);
  });

  it("taux, tendances et timecodes", () => {
    expect(quizPassRate({ attempts: 4, passes: 3 })).toBe(0.75);
    expect(quizPassRate({ attempts: 0, passes: 0 })).toBeNull();
    expect(trendPct(120, 100)).toBeCloseTo(20);
    expect(trendPct(5, 0)).toBeNull();
    expect(formatTimecode(754)).toBe("12:34");
    expect(formatTimecode(3725)).toBe("1:02:05");
  });
});
