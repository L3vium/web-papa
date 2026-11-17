/**
 * Utilitaires de retranscription partagés (lecteur, admin, pipeline).
 * Segments en secondes depuis le début de la vidéo ; voir TranscriptSegment dans models.ts.
 */
import type { SlideCue, TranscriptSegment } from "./models";

const pad = (n: number, w = 2) => String(Math.floor(n)).padStart(w, "0");

/** 83.5 → "00:01:23.500" (format WebVTT). */
export function formatVttTime(sec: number): string {
  const s = Math.max(0, sec);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${pad(s / 3600)}:${pad((s % 3600) / 60)}:${pad(s % 60)}.${pad(ms, 3)}`;
}

/** Génère un fichier WebVTT (sous-titres) à partir des segments. */
export function segmentsToVtt(segments: TranscriptSegment[]): string {
  const cues = segments
    .filter((s) => s.text.trim() && s.end > s.start)
    .map((s, i) => `${i + 1}\n${formatVttTime(s.start)} --> ${formatVttTime(s.end)}\n${s.text.trim().replace(/-->/g, "→")}`);
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}

/** "01:02:03.450", "02:03,450", "2:03" → secondes. NaN si invalide. */
export function parseTimestamp(raw: string): number {
  const m = raw.trim().replace(",", ".").match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
  if (!m) return NaN;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** Importe un fichier .vtt ou .srt en segments (balises et numéros de cue ignorés). */
export function parseSubtitles(text: string): TranscriptSegment[] {
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/);
  const out: TranscriptSegment[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").filter(Boolean);
    const idx = lines.findIndex((l) => l.includes("-->"));
    if (idx < 0) continue;
    const [a, b] = lines[idx].split("-->");
    const start = parseTimestamp(a);
    const end = parseTimestamp((b ?? "").trim().split(/\s+/)[0] ?? "");
    const body = lines
      .slice(idx + 1)
      .join(" ")
      .replace(/<[^>]+>/g, "")
      .trim();
    if (Number.isFinite(start) && Number.isFinite(end) && end > start && body) out.push({ start, end, text: body });
  }
  return out.sort((x, y) => x.start - y.start);
}

/** Index du segment actif à l'instant t (recherche binaire), -1 si aucun. */
export function activeSegmentIndex(segments: TranscriptSegment[], t: number): number {
  let lo = 0;
  let hi = segments.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].start <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/* ───────────── Phase 5 — retranscription : proposition de cues (alignement script ↔ retranscription) ───────────── */

// Mots outils français (déjà sans accents) ignorés par l'alignement.
const STOP_WORDS = new Set(
  (
    "les des une dans par pour sur sous avec sans cet cette ces son ses leur leurs mon mes ton tes notre nos votre vos " +
    "ils elle elles nous vous lui est sont etre avoir ont ete etait etaient fait faire plus moins tres bien aussi ainsi " +
    "alors comme cela ceci celui celle ceux meme deja encore puis peut peuvent doit doivent donc voila voici bon ben euh " +
    "hum maintenant ici que qui quoi dont car mais entre tout tous toute toutes autre autres avons avez sera seront aux " +
    "allons aller vais faut chose choses quand quel quelle quels quelles parce comment pourquoi oui non tant peu " +
    "avait cas fois etc vers chez lors ceci"
  ).split(" "),
);

/**
 * Normalise un texte pour l'alignement : minuscules, sans accents, ponctuation ni Markdown,
 * sans mots outils, avec une racinisation grossière (pluriel retiré, 6 premières lettres).
 */
export function alignmentTokens(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => (t.length >= 3 || /\d/.test(t)) && !STOP_WORDS.has(t))
    .map((t) => (t.length > 4 && /[sx]$/.test(t) ? t.slice(0, -1) : t))
    .map((t) => t.slice(0, 6));
}

export interface CueSlideInput {
  /** Script oral de la slide (notes du formateur). */
  notes: string;
  /** Nombre d'étapes de construction (slideStepCount) : 0 = tout visible d'emblée. */
  steps: number;
}

export interface SlideAlignment {
  /** Index de la slide dans la liste fournie. */
  slide: number;
  /** null si la slide n'a pas été retrouvée dans la retranscription. */
  start: number | null;
  end: number | null;
  /** Similarité 0..1 (Dice pondéré) entre le script et la fenêtre retenue. */
  score: number;
}

/** Au-delà, on regroupe les segments deux à deux (coût de l'alignement en O(slides × segments²)). */
const MAX_ALIGN_UNITS = 1200;

/**
 * Aligne le script de chaque slide sur la retranscription et en déduit des cues vidéo → slides.
 *
 * Chaque slide reçoit une fenêtre contiguë de segments, dans l'ordre (alignement monotone). Une
 * programmation dynamique maximise la somme des similarités script/fenêtre (Dice pondéré par l'IDF des
 * mots entre slides, ce qui favorise les mots propres à une slide). Une slide dont le script n'est jamais
 * prononcé reçoit une fenêtre vide ou sans mot commun : pas de cue, `start: null`. Les étapes d'une slide
 * sont réparties dans sa fenêtre, aux frontières de paragraphes du script s'il y en a exactement
 * `steps + 1`, sinon à intervalles réguliers. La première cue est toujours à t = 0.
 */
export function alignSlides(
  slides: CueSlideInput[],
  segments: TranscriptSegment[],
): { cues: SlideCue[]; slides: SlideAlignment[] } {
  const S = slides.length;
  let units = segments.filter((s) => s.end >= s.start).map((s) => ({ start: s.start, end: s.end, text: s.text }));
  while (units.length > MAX_ALIGN_UNITS) {
    const merged: typeof units = [];
    for (let i = 0; i < units.length; i += 2) {
      const a = units[i]!;
      const b = units[i + 1];
      merged.push(b ? { start: a.start, end: b.end, text: `${a.text} ${b.text}` } : a);
    }
    units = merged;
  }
  const N = units.length;
  if (!S || !N) return { cues: [], slides: slides.map((_, i) => ({ slide: i, start: null, end: null, score: 0 })) };

  const notesTokens = slides.map((s) => alignmentTokens(s.notes));
  const df = new Map<string, number>();
  for (const toks of notesTokens) for (const t of new Set(toks)) df.set(t, (df.get(t) ?? 0) + 1);
  const weight = (t: string) => {
    const d = df.get(t);
    return d ? 1 + Math.log(S / d) : 1;
  };

  const unitTokens = units.map((u) => alignmentTokens(u.text));
  // W[k] = poids cumulé des mots des k premiers segments.
  const W = new Float64Array(N + 1);
  for (let k = 0; k < N; k++) W[k + 1] = W[k]! + unitTokens[k]!.reduce((n, t) => n + weight(t), 0);

  // M[i][k] = poids cumulé des mots des k premiers segments présents dans le script de la slide i.
  const M: Float64Array[] = [];
  const notesWeight: number[] = [];
  for (let i = 0; i < S; i++) {
    const vocab = new Set(notesTokens[i]);
    notesWeight.push(notesTokens[i]!.reduce((n, t) => n + weight(t), 0));
    const m = new Float64Array(N + 1);
    for (let k = 0; k < N; k++) m[k + 1] = m[k]! + unitTokens[k]!.reduce((n, t) => n + (vocab.has(t) ? weight(t) : 0), 0);
    M.push(m);
  }
  const score = (i: number, a: number, b: number) => {
    if (b <= a || notesWeight[i] === 0) return 0;
    return (2 * (M[i]![b]! - M[i]![a]!)) / (W[b]! - W[a]! + notesWeight[i]!);
  };

  // prev[b] : meilleur total pour les slides déjà placées, couvrant exactement les segments [0, b).
  let prev = new Float64Array(N + 1).fill(-Infinity);
  prev[0] = 0;
  const from: Int32Array[] = [];
  for (let i = 0; i < S; i++) {
    const next = new Float64Array(N + 1).fill(-Infinity);
    const arg = new Int32Array(N + 1).fill(-1);
    for (let b = 0; b <= N; b++) {
      for (let a = 0; a <= b; a++) {
        if (prev[a] === -Infinity) continue;
        const v = prev[a]! + score(i, a, b);
        // Égalité : on garde le début le plus tardif (fenêtre la plus courte) → une slide absente reste vide.
        if (v >= next[b]! - 1e-12) {
          next[b] = v;
          arg[b] = a;
        }
      }
    }
    from.push(arg);
    prev = next;
  }

  const windows: [number, number][] = new Array(S);
  let end = N;
  for (let i = S - 1; i >= 0; i--) {
    const a = from[i]![end]!;
    windows[i] = [a, end];
    end = a;
  }

  const alignment: SlideAlignment[] = [];
  const cues: SlideCue[] = [];
  for (let i = 0; i < S; i++) {
    const [a, z] = windows[i]!;
    const matched = z > a ? M[i]![z]! - M[i]![a]! : 0;
    if (z <= a || (notesWeight[i]! > 0 && matched === 0)) {
      alignment.push({ slide: i, start: null, end: null, score: 0 });
      continue;
    }
    const start = cues.length === 0 ? 0 : units[a]!.start;
    const stop = Math.max(start, units[z - 1]!.end);
    alignment.push({ slide: i, start: round1(start), end: round1(stop), score: Math.round(score(i, a, z) * 1000) / 1000 });
    cues.push({ t: round1(start), slide: i, step: 0 });
    const steps = Math.max(0, Math.floor(slides[i]!.steps));
    const fractions = stepFractions(slides[i]!.notes, steps);
    for (let k = 1; k <= steps; k++) cues.push({ t: round1(start + fractions[k - 1]! * (stop - start)), slide: i, step: k });
  }
  for (let k = 1; k < cues.length; k++) if (cues[k]!.t < cues[k - 1]!.t) cues[k]!.t = cues[k - 1]!.t;
  return { cues, slides: alignment };
}

/** Propose des cues (voir alignSlides) : `slide` = index dans la liste fournie (slides visibles, triées). */
export function proposeCues(slides: CueSlideInput[], segments: TranscriptSegment[]): SlideCue[] {
  return alignSlides(slides, segments).cues;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Position relative (0..1) du début de chaque étape 1..steps dans le script d'une slide. */
function stepFractions(notes: string, steps: number): number[] {
  if (steps <= 0) return [];
  const paragraphs = notes
    .split(/\n+/)
    .map((p) => alignmentTokens(p).length)
    .filter((n) => n > 0);
  const total = paragraphs.reduce((a, n) => a + n, 0);
  if (paragraphs.length === steps + 1 && total > 0) {
    const out: number[] = [];
    let acc = 0;
    for (let k = 0; k < steps; k++) {
      acc += paragraphs[k]!;
      out.push(acc / total);
    }
    return out;
  }
  return Array.from({ length: steps }, (_, k) => (k + 1) / (steps + 1));
}
