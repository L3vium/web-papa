/**
 * Phase 2 — éditeur : logique pure de l'enregistreur de synchronisation (testée dans web/test/sync.test.ts).
 * Pendant la lecture, chaque appui sur → / Espace pose un repère « étape suivante » à l'instant courant ;
 * enregistrer à nouveau depuis un instant remplace les repères situés après.
 */
import type { Slide } from "@shared/deck";
import type { SlideCue } from "@shared/models";
import { cueAt, nextPosition, sortCues } from "~/components/deck/model";

const round = (t: number) => Math.round(t * 100) / 100;

export function recordCue(cues: readonly SlideCue[], t: number, slides: readonly Pick<Slide, "elements">[]): { cues: SlideCue[]; recorded: SlideCue | null } {
  let kept = sortCues([...cues]).filter((c) => c.t < t - 0.05);
  if (!kept.length) kept = [{ t: 0, slide: 0, step: 0 }];
  const current = cueAt(kept, t) ?? { slide: 0, step: 0 };
  const next = nextPosition(slides as Slide[], current);
  if (!next) return { cues: kept, recorded: null };
  const recorded = { t: round(t), slide: next.slide, step: next.step };
  return { cues: [...kept, recorded], recorded };
}

/** Retire le dernier repère posé avant `t` (le repère initial à 0 s est conservé). */
export function undoCue(cues: readonly SlideCue[], t: number): SlideCue[] {
  const sorted = sortCues([...cues]);
  let i = -1;
  sorted.forEach((c, j) => {
    if (c.t <= t + 0.05 && c.t > 0) i = j;
  });
  return i < 0 ? sorted : sorted.filter((_, j) => j !== i);
}

/** Déplace un repère dans le temps, sans dépasser ses voisins (ordre conservé). */
export function moveCue(cues: readonly SlideCue[], index: number, t: number, duration: number): SlideCue[] {
  const sorted = sortCues([...cues]);
  const lo = index > 0 ? sorted[index - 1]!.t + 0.05 : 0;
  const hi = index < sorted.length - 1 ? sorted[index + 1]!.t - 0.05 : Math.max(lo, duration || Number.POSITIVE_INFINITY);
  return sorted.map((c, i) => (i === index ? { ...c, t: round(Math.min(hi, Math.max(lo, t))) } : c));
}

export function formatTime(t: number): string {
  const s = Math.max(0, t);
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`;
}
