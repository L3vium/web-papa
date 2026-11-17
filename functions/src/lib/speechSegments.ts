/**
 * Mise en forme d'une reconnaissance vocale (Speech-to-Text v2) en segments lisibles.
 * Module pur (aucune dépendance Google) : testé dans functions/test/speechSegments.test.ts.
 */
import type { TranscriptSegment } from "@shared/models";

/** Mot horodaté (secondes depuis le début de l'audio). */
export interface TimedWord {
  text: string;
  start: number;
  end: number;
}

export interface SegmentOptions {
  /** Durée maximale d'un segment (secondes). */
  maxSec?: number;
  /** Longueur maximale d'un segment (caractères). */
  maxChars?: number;
  /** En dessous de cette longueur, une fin de phrase ne coupe pas encore (évite les segments « Bonjour. »). */
  minChars?: number;
  /** Silence entre deux mots qui justifie une coupure (secondes). */
  pauseSec?: number;
}

const DEFAULTS: Required<SegmentOptions> = { maxSec: 12, maxChars: 140, minChars: 20, pauseSec: 1.5 };

const SENTENCE_END = /[.!?…]["»”)]*$/;
const SOFT_BREAK = /[,;:]["»”)]*$/;
const PUNCT_ONLY = /^[.,;:!?…»”)\]]+$/;

/** Durée protobuf `{seconds, nanos}` (seconds éventuellement Long/string) → secondes. */
export function durationToSec(d: { seconds?: unknown; nanos?: unknown } | null | undefined): number {
  if (!d) return 0;
  const s = Number(typeof d.seconds === "object" && d.seconds !== null ? String(d.seconds) : (d.seconds ?? 0));
  const n = Number(d.nanos ?? 0);
  const v = (Number.isFinite(s) ? s : 0) + (Number.isFinite(n) ? n / 1e9 : 0);
  return Math.max(0, v);
}

/** Recolle la ponctuation isolée au mot précédent, ignore les mots vides. */
function normalizeWords(words: TimedWord[]): TimedWord[] {
  const out: TimedWord[] = [];
  for (const w of words) {
    const text = w.text.trim();
    if (!text) continue;
    const prev = out[out.length - 1];
    if (prev && PUNCT_ONLY.test(text)) {
      const thin = /^[;:!?]/.test(text) ? " " : ""; // typographie française : espace fine avant ; : ! ?
      prev.text += thin + text;
      prev.end = Math.max(prev.end, w.end);
      continue;
    }
    const start = Math.max(0, w.start);
    out.push({ text, start, end: Math.max(start, w.end) });
  }
  return out;
}

const joinLen = (ws: TimedWord[]) => ws.reduce((n, w, i) => n + w.text.length + (i ? 1 : 0), 0);

function toSegment(ws: TimedWord[]): TranscriptSegment {
  const start = ws[0]!.start;
  let end = ws[ws.length - 1]!.end;
  if (end <= start) end = start + 0.3;
  return { start: round3(start), end: round3(end), text: ws.map((w) => w.text).join(" ") };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Regroupe des mots horodatés en segments lisibles :
 *  - coupe après une fin de phrase (. ! ? …) dès que le segment a une longueur raisonnable ;
 *  - coupe sur un long silence ;
 *  - ne dépasse jamais ~maxSec ni ~maxChars : on coupe alors de préférence après une virgule
 *    (dans la seconde moitié du segment), sinon entre deux mots — jamais au milieu d'un mot.
 * Un mot seul plus long que maxChars forme son propre segment.
 */
export function segmentWords(input: TimedWord[], opts: SegmentOptions = {}): TranscriptSegment[] {
  const o = { ...DEFAULTS, ...opts };
  const words = normalizeWords(input);
  const segments: TranscriptSegment[] = [];
  let cur: TimedWord[] = [];

  const flush = (upTo = cur.length) => {
    if (upTo > 0) segments.push(toSegment(cur.slice(0, upTo)));
    cur = cur.slice(upTo);
  };

  for (const w of words) {
    if (cur.length) {
      const last = cur[cur.length - 1]!;
      const tooLong = joinLen(cur) + 1 + w.text.length > o.maxChars || w.end - cur[0]!.start > o.maxSec;
      if (w.start - last.end >= o.pauseSec && joinLen(cur) >= o.minChars / 2) {
        flush();
      } else if (tooLong) {
        // Meilleur point de coupure : dernière virgule de la seconde moitié, sinon tout le segment.
        let cut = cur.length;
        for (let i = cur.length - 1; i >= Math.ceil(cur.length / 2); i--) {
          if (SOFT_BREAK.test(cur[i]!.text) || SENTENCE_END.test(cur[i]!.text)) {
            cut = i + 1;
            break;
          }
        }
        flush(cut);
        // Le reste peut encore être trop long avec le nouveau mot (cas extrême) : on vide.
        if (cur.length && (joinLen(cur) + 1 + w.text.length > o.maxChars || w.end - cur[0]!.start > o.maxSec)) flush();
      }
    }
    cur.push(w);
    if (SENTENCE_END.test(w.text) && joinLen(cur) >= o.minChars) flush();
  }
  flush();
  return segments;
}

/* ───────────────────────────── Lecture de la réponse BatchRecognize ───────────────────────────── */

/** Sous-ensemble structurel de google.cloud.speech.v2.ISpeechRecognitionResult. */
export interface RecognitionResultLike {
  alternatives?: { transcript?: string | null; words?: { word?: string | null; startOffset?: DurationLike; endOffset?: DurationLike }[] | null }[] | null;
  resultEndOffset?: DurationLike;
  languageCode?: string | null;
}
type DurationLike = { seconds?: unknown; nanos?: unknown } | null | undefined;

/**
 * Extrait les mots horodatés d'une liste de résultats. Si le modèle n'a pas renvoyé d'horodatage par mot
 * (ex. chirp_3 sur un audio long), on répartit le texte de chaque résultat entre la fin du précédent et
 * `resultEndOffset`, proportionnellement à la longueur des mots.
 */
export function wordsFromResults(results: RecognitionResultLike[]): TimedWord[] {
  const out: TimedWord[] = [];
  let prevEnd = 0;
  for (const r of results) {
    const alt = r.alternatives?.[0];
    const resultEnd = durationToSec(r.resultEndOffset);
    const words = alt?.words ?? [];
    if (words.length && words.some((w) => w.endOffset || w.startOffset)) {
      for (const w of words) {
        const text = (w.word ?? "").trim();
        if (!text) continue;
        out.push({ text, start: durationToSec(w.startOffset), end: durationToSec(w.endOffset) });
      }
    } else {
      const tokens = (alt?.transcript ?? "").trim().split(/\s+/).filter(Boolean);
      const end = resultEnd > prevEnd ? resultEnd : prevEnd + tokens.length * 0.35;
      const total = tokens.reduce((n, t) => n + t.length + 1, 0) || 1;
      let acc = 0;
      for (const t of tokens) {
        const s = prevEnd + ((end - prevEnd) * acc) / total;
        acc += t.length + 1;
        out.push({ text: t, start: s, end: prevEnd + ((end - prevEnd) * acc) / total });
      }
    }
    prevEnd = Math.max(prevEnd, resultEnd, out[out.length - 1]?.end ?? 0);
  }
  return out.sort((a, b) => a.start - b.start);
}
