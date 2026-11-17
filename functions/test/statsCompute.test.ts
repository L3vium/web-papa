import { describe, expect, it } from "vitest";
import {
  addDays,
  buildSeries,
  buildSummary,
  buyersByCourse,
  courseFunnel,
  dayKey,
  dayList,
  dayRange,
  dayStartMs,
  isDayKey,
  quizSummaryByCourse,
  shouldSnapshotSubscriptions,
  windowStats,
  type DailyPoint,
} from "../src/lib/statsCompute";

const H = 3_600_000;

describe("jours Europe/Paris", () => {
  it("minuit de Paris en hiver (UTC+1) et en été (UTC+2)", () => {
    expect(new Date(dayStartMs("2026-01-15")).toISOString()).toBe("2026-01-14T23:00:00.000Z");
    expect(new Date(dayStartMs("2026-07-15")).toISOString()).toBe("2026-07-14T22:00:00.000Z");
  });

  it("jours de changement d'heure : 23 h au printemps, 25 h à l'automne", () => {
    const spring = dayRange("2026-03-29");
    expect(spring.endMs - spring.startMs).toBe(23 * H);
    const autumn = dayRange("2026-10-25");
    expect(autumn.endMs - autumn.startMs).toBe(25 * H);
    const normal = dayRange("2026-11-17");
    expect(normal.endMs - normal.startMs).toBe(24 * H);
  });

  it("dayKey suit le fuseau de Paris, pas UTC", () => {
    expect(dayKey(Date.parse("2026-11-16T23:30:00Z"))).toBe("2026-11-17");
    expect(dayKey(Date.parse("2026-11-16T22:59:59Z"))).toBe("2026-11-16");
    const { startMs, endMs } = dayRange("2026-11-17");
    expect(dayKey(startMs)).toBe("2026-11-17");
    expect(dayKey(endMs - 1)).toBe("2026-11-17");
    expect(dayKey(endMs)).toBe("2026-11-18");
  });

  it("arithmétique et listes de jours", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(dayList("2026-11-17", 3)).toEqual(["2026-11-15", "2026-11-16", "2026-11-17"]);
    expect(dayList("2026-11-17", 0)).toEqual([]);
    expect(isDayKey("2026-11-17")).toBe(true);
    expect(isDayKey("2026-13-01")).toBe(false);
    expect(isDayKey("17/11/2026")).toBe(false);
  });

  it("instantané des abonnements : jours récents uniquement", () => {
    expect(shouldSnapshotSubscriptions("2026-11-17", "2026-11-17")).toBe(true);
    expect(shouldSnapshotSubscriptions("2026-11-16", "2026-11-17")).toBe(true);
    expect(shouldSnapshotSubscriptions("2026-11-15", "2026-11-17")).toBe(false);
  });
});

describe("statistiques quotidiennes", () => {
  it("acheteurs distincts par formation (abonnements ignorés)", () => {
    expect(
      buyersByCourse([
        { uid: "a", kind: "course", courseId: "c1" },
        { uid: "a", kind: "course", courseId: "c1" },
        { uid: "b", kind: "course", courseId: "c1" },
        { uid: "b", kind: "course", courseId: "c2" },
        { uid: "c", kind: "subscription", courseId: null },
        { uid: "d", kind: "course" },
      ]),
    ).toEqual({ c1: 2, c2: 1 });
  });

  const points: DailyPoint[] = dayList("2026-11-16", 20).map((day, i) => ({
    day,
    newUsers: 1,
    orders: i % 2,
    revenueCents: 1000,
    refundsCents: i === 19 ? 500 : 0,
  }));

  it("fenêtre glissante et période précédente", () => {
    const w = windowStats(points, "2026-11-16", 7);
    expect(w).toMatchObject({ days: 7, revenueCents: 7000, prevRevenueCents: 7000, newUsers: 7, prevNewUsers: 7, refundsCents: 500 });
    const w30 = windowStats(points, "2026-11-16", 30);
    expect(w30.revenueCents).toBe(20_000); // jours manquants = 0
    expect(w30.prevRevenueCents).toBe(0);
  });

  it("série dense, jours manquants à zéro", () => {
    const s = buildSeries(points, "2026-11-18", 5);
    expect(s.map((p) => p.day)).toEqual(["2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18"]);
    expect(s[4]).toEqual({ day: "2026-11-18", newUsers: 0, orders: 0, revenueCents: 0 });
    expect(s[0].revenueCents).toBe(1000);
  });
});

describe("formations", () => {
  it("entonnoir commencé → 50 % → terminé", () => {
    const f = courseFunnel(
      [
        { courseId: "c1", completedLessons: [] },
        { courseId: "c1", completedLessons: ["a", "b"] },
        { courseId: "c1", completedLessons: ["a", "a", "b"] }, // doublons ignorés
        { courseId: "c1", completedLessons: ["a", "b", "c", "d"] },
        { courseId: "c2", completedLessons: ["x"] },
        { courseId: "c3", completedLessons: null },
      ],
      { c1: 4, c2: 0 },
    );
    expect(f.c1).toEqual({ started: 4, reached50: 3, completed: 1 });
    expect(f.c2).toEqual({ started: 1, reached50: 0, completed: 0 });
    expect(f.c3).toEqual({ started: 1, reached50: 0, completed: 0 });
  });

  it("taux de réussite moyen des quiz tentés", () => {
    const q = quizSummaryByCourse([
      { courseId: "c1", lessonId: "q1", attempts: 10, passes: 8 },
      { courseId: "c1", lessonId: "q2", attempts: 5, passes: 1 },
      { courseId: "c1", lessonId: "q3", attempts: 0, passes: 0 },
      { courseId: "c2", lessonId: "q1" },
    ]);
    expect(q.c1).toEqual({ quizCount: 3, attempts: 15, passes: 9, passRate: 0.5 });
    expect(q.c2).toEqual({ quizCount: 1, attempts: 0, passes: 0, passRate: null });
  });

  it("synthèse : formations sans données à zéro, fenêtres 7/30/90", () => {
    const s = buildSummary({
      asOf: "2026-11-16",
      totals: { users: 10, buyers: 3, activeSubscriptions: 1, revenueCents: 5000, orders: 4 },
      daily: [{ day: "2026-11-16", newUsers: 2, orders: 1, revenueCents: 4900, refundsCents: 0 }],
      courses: [
        { id: "c1", title: "Cours 1", lessonCount: 4, buyers: 2, revenueCents: 9800 },
        { id: "c2", title: "Cours 2", lessonCount: 3, buyers: 0, revenueCents: 0 },
      ],
      funnel: { c1: { started: 2, reached50: 1, completed: 0 } },
      quiz: {},
    });
    expect(Object.keys(s.windows)).toEqual(["d7", "d30", "d90"]);
    expect(s.windows.d90.revenueCents).toBe(4900);
    expect(s.series).toHaveLength(90);
    expect(s.series.at(-1)?.day).toBe("2026-11-16");
    expect(s.courses.c1).toMatchObject({ buyers: 2, started: 2, reached50: 1, quizPassRate: null });
    expect(s.courses.c2).toMatchObject({ started: 0, quizCount: 0 });
  });
});
