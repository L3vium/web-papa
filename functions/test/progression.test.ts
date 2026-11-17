import { describe, expect, it } from "vitest";
import { groupProgress, isLessonUnlocked, weeklyStreak, weeklySummary, weekStart } from "@shared/progression";

const groups = [
  { id: "m1", lessons: [{ id: "a" }, { id: "b" }] },
  { id: "m2", lessons: [{ id: "c" }, { id: "d" }] },
  { id: "m3", lessons: [{ id: "e" }] },
];

describe("isLessonUnlocked", () => {
  it("tout est débloqué hors parcours séquentiel ou en contournement (admin)", () => {
    expect(isLessonUnlocked({ sequential: false, groups, completed: [], lessonId: "e" })).toBe(true);
    expect(isLessonUnlocked({ sequential: undefined, groups, completed: [], lessonId: "e" })).toBe(true);
    expect(isLessonUnlocked({ sequential: true, groups, completed: [], lessonId: "e", bypass: true })).toBe(true);
  });

  it("le premier module est toujours ouvert, ses leçons sont libres entre elles", () => {
    expect(isLessonUnlocked({ sequential: true, groups, completed: [], lessonId: "a" })).toBe(true);
    expect(isLessonUnlocked({ sequential: true, groups, completed: [], lessonId: "b" })).toBe(true);
  });

  it("un module s'ouvre quand tous les précédents sont terminés", () => {
    expect(isLessonUnlocked({ sequential: true, groups, completed: ["a"], lessonId: "c" })).toBe(false);
    expect(isLessonUnlocked({ sequential: true, groups, completed: new Set(["a", "b"]), lessonId: "c" })).toBe(true);
    expect(isLessonUnlocked({ sequential: true, groups, completed: ["a", "b", "c"], lessonId: "e" })).toBe(false);
    expect(isLessonUnlocked({ sequential: true, groups, completed: ["a", "b", "c", "d"], lessonId: "e" })).toBe(true);
  });

  it("leçon hors plan : débloquée", () => {
    expect(isLessonUnlocked({ sequential: true, groups, completed: [], lessonId: "zz" })).toBe(true);
  });

  it("avancement d'un module", () => {
    expect(groupProgress(groups[0]!, ["a"])).toEqual({ done: 1, total: 2, percent: 50 });
    expect(groupProgress({ id: "x", lessons: [] }, [])).toEqual({ done: 0, total: 0, percent: 0 });
  });
});

describe("objectif hebdomadaire", () => {
  // Mercredi 18 novembre 2026, 12:00 (heure locale).
  const now = new Date(2026, 10, 18, 12).getTime();
  const day = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).getTime();

  it("les semaines commencent le lundi", () => {
    expect(new Date(weekStart(now)).getDay()).toBe(1);
    expect(new Date(weekStart(now)).getDate()).toBe(16);
    expect(weekStart(day(2026, 11, 22, 23))).toBe(weekStart(now)); // dimanche soir = même semaine
    expect(weekStart(day(2026, 11, 23, 0))).not.toBe(weekStart(now));
  });

  it("série : semaine en cours comptée seulement si l'objectif est atteint", () => {
    const ts = [day(2026, 11, 3), day(2026, 11, 5), day(2026, 11, 10), day(2026, 11, 12), day(2026, 11, 17)];
    expect(weeklyStreak(ts, 2, now)).toBe(2); // semaines du 2 et du 9 ; en cours : 1/2
    expect(weeklyStreak([...ts, day(2026, 11, 18, 9)], 2, now)).toBe(3);
    expect(weeklyStreak(ts, 1, now)).toBe(3);
    expect(weeklyStreak(ts, 0, now)).toBe(0);
  });

  it("une semaine manquée interrompt la série", () => {
    const ts = [day(2026, 10, 20), day(2026, 11, 10), day(2026, 11, 17)];
    expect(weeklyStreak(ts, 1, now)).toBe(2);
  });

  it("résumé : semaine en cours et historique sur 8 semaines", () => {
    const s = weeklySummary([day(2026, 11, 16), day(2026, 11, 17), day(2026, 11, 2)], 2, now);
    expect(s).toMatchObject({ thisWeek: 2, goal: 2, reached: true, streak: 1 });
    expect(s.history).toHaveLength(8);
    expect(s.history[7]).toEqual({ start: weekStart(now), count: 2 });
    expect(s.history[5]!.count).toBe(1);
  });
});
