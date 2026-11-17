import { describe, expect, it } from "vitest";
import { bounds, handleEdges, intersects, rectFromPoints, resizeBox, rotationAngle, snapBox, snapTargets } from "~/components/deck/editor/snap";

const canvas = { w: 1920, h: 1080 };

describe("repères magnétiques", () => {
  it("lignes d'accroche : canevas et autres éléments", () => {
    const t = snapTargets([{ x: 100, y: 200, w: 300, h: 100 }], canvas);
    expect(t.x.sort((a, b) => a - b)).toEqual([0, 100, 250, 400, 960, 1920]);
    expect(t.y.sort((a, b) => a - b)).toEqual([0, 200, 250, 300, 540, 1080]);
  });

  it("accroche le bord le plus proche sous le seuil", () => {
    const t = snapTargets([{ x: 100, y: 200, w: 300, h: 100 }], canvas);
    // Bord gauche à 404 → bord droit de l'autre (400) : -4.
    expect(snapBox({ x: 404, y: 700, w: 50, h: 50 }, t, 6)).toEqual({ dx: -4, dy: 0, guides: [{ axis: "x", pos: 400 }] });
    // Centre vertical du canevas.
    const r = snapBox({ x: 700, y: 512, w: 200, h: 60 }, t, 6);
    expect(r.dy).toBe(-2);
    expect(r.guides).toContainEqual({ axis: "y", pos: 540 });
  });

  it("n'accroche pas au-delà du seuil", () => {
    expect(snapBox({ x: 700, y: 700, w: 50, h: 50 }, snapTargets([], canvas), 6)).toEqual({ dx: 0, dy: 0, guides: [] });
  });

  it("préfère l'écart le plus faible entre plusieurs lignes", () => {
    const t = { x: [100, 103], y: [] };
    expect(snapBox({ x: 104, y: 0, w: 10, h: 10 }, t, 6, { x: [0], y: [] }).dx).toBe(-1);
  });
});

describe("redimensionnement", () => {
  const b = { x: 100, y: 100, w: 200, h: 100 };
  it("coin sud-est", () => expect(resizeBox(b, "se", 50, 20)).toEqual({ x: 100, y: 100, w: 250, h: 120 }));
  it("bord ouest : x suit", () => expect(resizeBox(b, "w", 30, 0)).toEqual({ x: 130, y: 100, w: 170, h: 100 }));
  it("coin nord-ouest", () => expect(resizeBox(b, "nw", -20, -10)).toEqual({ x: 80, y: 90, w: 220, h: 110 }));
  it("taille minimale, bord opposé fixe", () => expect(resizeBox(b, "w", 500, 0, { min: 8 })).toEqual({ x: 292, y: 100, w: 8, h: 100 }));
  it("proportions conservées (Maj)", () => {
    const r = resizeBox(b, "se", 100, 0, { keepRatio: true });
    expect(r.w / r.h).toBeCloseTo(2);
    expect(r.w).toBe(300);
  });
  it("seul le bord tiré s'accroche", () => {
    expect(handleEdges("ne")).toEqual({ x: [1], y: [0] });
    expect(handleEdges("s")).toEqual({ x: [], y: [1] });
  });
});

describe("rotation et sélection", () => {
  it("angle autour du centre (0 = vers le haut)", () => {
    const c = { x: 0, y: 0 };
    expect(rotationAngle(c, { x: 0, y: -10 })).toBe(0);
    expect(rotationAngle(c, { x: 10, y: 0 })).toBe(90);
    expect(rotationAngle(c, { x: -10, y: 0 })).toBe(-90);
    expect(Math.abs(rotationAngle(c, { x: 0, y: 10 }))).toBe(180);
    expect(rotationAngle(c, { x: 10, y: -9 }, 15)).toBe(45);
  });
  it("lasso et boîte englobante", () => {
    const lasso = rectFromPoints({ x: 50, y: 60 }, { x: 10, y: 20 });
    expect(lasso).toEqual({ x: 10, y: 20, w: 40, h: 40 });
    expect(intersects(lasso, { x: 45, y: 55, w: 100, h: 100 })).toBe(true);
    expect(intersects(lasso, { x: 51, y: 0, w: 10, h: 10 })).toBe(false);
    expect(bounds([{ x: 0, y: 10, w: 10, h: 10 }, { x: 30, y: 0, w: 5, h: 5 }])).toEqual({ x: 0, y: 0, w: 35, h: 20 });
  });
});
