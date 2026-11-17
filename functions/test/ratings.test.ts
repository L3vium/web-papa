import { describe, expect, it } from "vitest";
import { Timestamp } from "firebase-admin/firestore";
import { applyRatingChange } from "../src/lib/ratings";
import { checkAttempt } from "../src/lib/quizTimer";

describe("applyRatingChange", () => {
  it("premier avis, ajout, modification", () => {
    const a = applyRatingChange({}, null, 4);
    expect(a).toEqual({ ratingSum: 4, ratingCount: 1, ratingAvg: 4 });
    const b = applyRatingChange(a, null, 5);
    expect(b).toEqual({ ratingSum: 9, ratingCount: 2, ratingAvg: 4.5 });
    const c = applyRatingChange(b, 5, 2);
    expect(c).toEqual({ ratingSum: 6, ratingCount: 2, ratingAvg: 3 });
  });

  it("masquage et réaffichage", () => {
    const hidden = applyRatingChange({ ratingSum: 9, ratingCount: 2 }, 5, null);
    expect(hidden).toEqual({ ratingSum: 4, ratingCount: 1, ratingAvg: 4 });
    expect(applyRatingChange(hidden, 4, null)).toEqual({ ratingSum: 0, ratingCount: 0, ratingAvg: 0 });
    expect(applyRatingChange(hidden, null, 5)).toEqual({ ratingSum: 9, ratingCount: 2, ratingAvg: 4.5 });
  });

  it("reconstitue la somme depuis la moyenne et arrondit à 2 décimales", () => {
    expect(applyRatingChange({ ratingAvg: 4.33, ratingCount: 3 }, null, 5)).toEqual({ ratingSum: 18, ratingCount: 4, ratingAvg: 4.5 });
    expect(applyRatingChange({ ratingSum: 13, ratingCount: 3 }, null, null).ratingAvg).toBe(4.33);
  });
});

describe("checkAttempt (minuteur serveur)", () => {
  const start = Date.UTC(2026, 10, 17, 10);
  const session = { courseId: "c", lessonId: "l", expiresAt: Timestamp.fromMillis(start + 60_000), usedAt: null };

  it("accepte dans le délai et pendant la marge de 10 s", () => {
    expect(checkAttempt(session, "c", "l", start + 30_000)).toBe("ok");
    expect(checkAttempt(session, "c", "l", start + 70_000)).toBe("ok");
  });
  it("refuse après la limite + marge", () => {
    expect(checkAttempt(session, "c", "l", start + 70_001)).toBe("late");
  });
  it("usage unique et rattachement à la leçon", () => {
    expect(checkAttempt({ ...session, usedAt: Timestamp.fromMillis(start) }, "c", "l", start)).toBe("used");
    expect(checkAttempt(session, "c", "autre", start)).toBe("missing");
    expect(checkAttempt(undefined, "c", "l", start)).toBe("missing");
  });
  it("sans minuteur : pas de limite", () => {
    expect(checkAttempt({ ...session, expiresAt: null }, "c", "l", start + 86_400_000)).toBe("ok");
  });
});
