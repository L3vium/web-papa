/**
 * Utilitaires de retranscription partagés (lecteur, admin, pipeline).
 * Segments en secondes depuis le début de la vidéo ; voir TranscriptSegment dans models.ts.
 */
import type { TranscriptSegment } from "./models";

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
