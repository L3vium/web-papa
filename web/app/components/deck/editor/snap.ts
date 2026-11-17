/**
 * Phase 2 — éditeur : géométrie du canevas (fonctions pures, testées dans web/test/snap.test.ts) —
 * repères magnétiques, redimensionnement par poignée, rotation, sélection au lasso.
 * Unités : pixels virtuels du canevas 1920×1080.
 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Guide {
  axis: "x" | "y";
  /** Position de la ligne (x pour un repère vertical, y pour un repère horizontal). */
  pos: number;
}

export interface SnapTargets {
  x: number[];
  y: number[];
}

/** Lignes d'accroche : bords et centre du canevas, bords et centres des autres éléments. */
export function snapTargets(others: readonly Box[], canvas: { w: number; h: number }): SnapTargets {
  const x = new Set([0, canvas.w / 2, canvas.w]);
  const y = new Set([0, canvas.h / 2, canvas.h]);
  for (const b of others) {
    x.add(b.x).add(b.x + b.w / 2).add(b.x + b.w);
    y.add(b.y).add(b.y + b.h / 2).add(b.y + b.h);
  }
  return { x: [...x], y: [...y] };
}

type Edge = 0 | 0.5 | 1;

function bestSnap(edges: number[], lines: number[], threshold: number): { delta: number; line: number } | null {
  let best: { delta: number; line: number } | null = null;
  for (const e of edges)
    for (const l of lines) {
      const d = l - e;
      if (Math.abs(d) <= threshold && (!best || Math.abs(d) < Math.abs(best.delta))) best = { delta: d, line: l };
    }
  return best;
}

/**
 * Accroche une boîte déplacée : renvoie le décalage à appliquer (≤ seuil sur chaque axe) et les repères à afficher.
 * `edges` limite les bords considérés (redimensionnement : seul le bord tiré s'accroche).
 */
export function snapBox(
  box: Box,
  targets: SnapTargets,
  threshold: number,
  edges: { x: readonly Edge[]; y: readonly Edge[] } = { x: [0, 0.5, 1], y: [0, 0.5, 1] },
): { dx: number; dy: number; guides: Guide[] } {
  const sx = bestSnap(edges.x.map((f) => box.x + box.w * f), targets.x, threshold);
  const sy = bestSnap(edges.y.map((f) => box.y + box.h * f), targets.y, threshold);
  const guides: Guide[] = [];
  if (sx) guides.push({ axis: "x", pos: sx.line });
  if (sy) guides.push({ axis: "y", pos: sy.line });
  return { dx: sx?.delta ?? 0, dy: sy?.delta ?? 0, guides };
}

export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/**
 * Nouvelle boîte après avoir tiré une poignée de (dx, dy). `keepRatio` (Maj, coins) conserve les proportions ;
 * la taille ne descend jamais sous `min`.
 */
export function resizeBox(start: Box, handle: Handle, dx: number, dy: number, { keepRatio = false, min = 8 }: { keepRatio?: boolean; min?: number } = {}): Box {
  let { x, y, w, h } = start;
  const east = handle.includes("e");
  const west = handle.includes("w");
  const north = handle.includes("n");
  const south = handle.includes("s");
  if (east) w = start.w + dx;
  if (west) w = start.w - dx;
  if (south) h = start.h + dy;
  if (north) h = start.h - dy;
  if (keepRatio && (east || west) && (north || south) && start.w > 0 && start.h > 0) {
    const ratio = start.w / start.h;
    if (Math.abs(w / start.w) > Math.abs(h / start.h)) h = w / ratio;
    else w = h * ratio;
  }
  w = Math.max(min, w);
  h = Math.max(min, h);
  if (west) x = start.x + start.w - w;
  if (north) y = start.y + start.h - h;
  return { x, y, w, h };
}

/** Bords d'accroche d'une poignée (le bord tiré uniquement). */
export function handleEdges(handle: Handle): { x: Edge[]; y: Edge[] } {
  return {
    x: handle.includes("e") ? [1] : handle.includes("w") ? [0] : [],
    y: handle.includes("s") ? [1] : handle.includes("n") ? [0] : [],
  };
}

/** Angle (degrés, 0 = poignée en haut) d'un pointeur autour d'un centre ; arrondi au pas `step` si fourni. */
export function rotationAngle(center: { x: number; y: number }, pointer: { x: number; y: number }, step?: number): number {
  let deg = (Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180) / Math.PI + 90;
  if (step) deg = Math.round(deg / step) * step;
  deg = ((deg % 360) + 360) % 360;
  if (deg > 180) deg -= 360;
  return Math.round(deg * 10) / 10;
}

export const intersects = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Rectangle normalisé entre deux points (lasso). */
export function rectFromPoints(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

/** Boîte englobante d'une sélection. */
export function bounds(boxes: readonly Box[]): Box | null {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const btm = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: btm - y };
}

export const round = (n: number) => Math.round(n);
