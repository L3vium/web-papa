/**
 * Utilitaires HLS / ffmpeg PURS (aucune dépendance Firebase) → testables unitairement.
 *  - analyse de la sortie stderr de `ffmpeg -i` (ffmpeg-static ne fournit pas ffprobe) ;
 *  - choix des rendus et construction de la ligne de commande d'encodage ;
 *  - réécriture des playlists en URL absolues (repli Firebase Storage).
 */

export const SEGMENT_SECONDS = 6;

export interface SourceInfo {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
}

export interface Rendition {
  name: string; // "480p"
  height: number;
  videoKbps: number;
  audioKbps: number;
}

const LADDER: Rendition[] = [
  { name: "480p", height: 480, videoKbps: 700, audioKbps: 96 },
  { name: "720p", height: 720, videoKbps: 1500, audioKbps: 128 },
  { name: "1080p", height: 1080, videoKbps: 3000, audioKbps: 128 },
];

/** "01:02:03.45" → secondes. */
export function hmsToSeconds(hms: string): number {
  const m = /^(\d+):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(hms.trim());
  if (!m) return NaN;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** Analyse la sortie stderr de `ffmpeg -hide_banner -i source`. */
export function parseSourceInfo(stderr: string): SourceInfo {
  const dur = /Duration:\s*(\d+:\d{2}:\d{2}(?:\.\d+)?)/.exec(stderr);
  const durationSec = dur ? hmsToSeconds(dur[1]!) : NaN;

  // Première piste vidéo (on ignore les vignettes "attached pic").
  let width = 0;
  let height = 0;
  let fps = 30;
  for (const line of stderr.split(/\r?\n/)) {
    if (!/Stream #\d+:\d+.*Video:/.test(line) || /attached pic/.test(line)) continue;
    const size = /,\s*(\d{2,5})x(\d{2,5})[\s,[]/.exec(line);
    if (size) {
      width = Number(size[1]);
      height = Number(size[2]);
    }
    const f = /,\s*(\d+(?:\.\d+)?)\s*fps/.exec(line) ?? /,\s*(\d+(?:\.\d+)?)\s*tbr/.exec(line);
    if (f) {
      const v = Number(f[1]);
      if (v > 1 && v <= 120) fps = v;
    }
    // Vidéo tournée (smartphone) : ffmpeg applique la rotation automatiquement → on inverse.
    if (/rotate\s*:\s*-?(90|270)/.test(stderr) || /rotation of -?(90|270)/.test(stderr)) {
      [width, height] = [height, width];
    }
    break;
  }
  const hasAudio = /Stream #\d+:\d+.*Audio:/.test(stderr);
  return { durationSec, width, height, fps, hasAudio };
}

/** Extrait le dernier `time=HH:MM:SS.xx` d'un fragment de stderr (progression). */
export function parseProgressTime(chunk: string): number | null {
  let last: string | null = null;
  const re = /time=\s*(\d+:\d{2}:\d{2}(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(chunk))) last = m[1]!;
  if (!last) return null;
  const s = hmsToSeconds(last);
  return Number.isFinite(s) ? s : null;
}

/** 480p toujours (ou la hauteur source si plus petite), 720p si source ≥ 720, 1080p si source ≥ 1080. */
export function pickRenditions(sourceHeight: number): Rendition[] {
  const h = sourceHeight > 0 ? sourceHeight : 720;
  const out: Rendition[] = [];
  if (h < 480) {
    const even = Math.max(144, h - (h % 2));
    out.push({ ...LADDER[0]!, name: `${even}p`, height: even });
  } else {
    out.push(LADDER[0]!);
  }
  if (h >= 720) out.push(LADDER[1]!);
  if (h >= 1080) out.push(LADDER[2]!);
  return out;
}

export interface FfmpegHlsArgs {
  input: string;
  outDir: string; // chemin du dossier de sortie (existant)
  keyInfoFile: string;
  renditions: Rendition[];
  fps: number;
  hasAudio: boolean;
  join: (...p: string[]) => string; // path.join (injecté pour rester pur/testable)
}

/** Une seule passe ffmpeg : split + scale → N rendus H.264/AAC, segments TS de 6 s chiffrés AES-128. */
export function buildFfmpegHlsArgs(o: FfmpegHlsArgs): string[] {
  const n = o.renditions.length;
  const gop = Math.max(1, Math.round(o.fps * SEGMENT_SECONDS));
  const split = `[0:v]split=${n}${o.renditions.map((_, i) => `[s${i}]`).join("")}`;
  const scales = o.renditions.map((r, i) => `[s${i}]scale=-2:${r.height}:flags=bicubic,format=yuv420p[v${i}]`);
  const args: string[] = [
    "-hide_banner",
    "-nostdin",
    "-y",
    "-i",
    o.input,
    "-filter_complex",
    [split, ...scales].join(";"),
  ];
  o.renditions.forEach((r, i) => {
    args.push("-map", `[v${i}]`);
    if (o.hasAudio) args.push("-map", "0:a:0");
    args.push(
      `-c:v:${i}`, "libx264",
      `-b:v:${i}`, `${r.videoKbps}k`,
      `-maxrate:v:${i}`, `${Math.round(r.videoKbps * 1.1)}k`,
      `-bufsize:v:${i}`, `${r.videoKbps * 2}k`,
    );
    if (o.hasAudio) args.push(`-c:a:${i}`, "aac", `-b:a:${i}`, `${r.audioKbps}k`);
  });
  args.push(
    "-preset", "veryfast",
    "-profile:v", "main",
    "-g", String(gop),
    "-keyint_min", String(gop),
    "-sc_threshold", "0",
    "-force_key_frames", `expr:gte(t,n_forced*${SEGMENT_SECONDS})`,
  );
  if (o.hasAudio) args.push("-ac", "2", "-ar", "48000");
  const varMap = o.renditions
    .map((r, i) => (o.hasAudio ? `v:${i},a:${i},name:${r.name}` : `v:${i},name:${r.name}`))
    .join(" ");
  args.push(
    "-f", "hls",
    "-hls_time", String(SEGMENT_SECONDS),
    "-hls_playlist_type", "vod",
    "-hls_flags", "independent_segments",
    "-hls_segment_type", "mpegts",
    "-hls_key_info_file", o.keyInfoFile,
    "-hls_segment_filename", o.join(o.outDir, "%v_%04d.ts"),
    "-master_pl_name", "master.m3u8",
    "-var_stream_map", varMap,
    o.join(o.outDir, "%v.m3u8"),
  );
  return args;
}

const isAbsoluteUrl = (u: string) => /^[a-z][a-z0-9+.-]*:/i.test(u);

/**
 * Réécrit les URI relatives d'une playlist (lignes URI et attributs URI="…") via `resolve`.
 * Les URI absolues (ex. clé AES servie par /api/video-key) sont conservées telles quelles.
 */
export function rewritePlaylist(text: string, resolve: (relative: string) => string): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const t = line.trim();
      if (!t) return line;
      if (t.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (all, uri: string) => (isAbsoluteUrl(uri) ? all : `URI="${resolve(uri)}"`));
      }
      return isAbsoluteUrl(t) ? line : resolve(t);
    })
    .join("\n");
}

/** Type MIME et Cache-Control des fichiers HLS. */
export function hlsFileMeta(name: string): { contentType: string; cacheControl: string } {
  if (name.endsWith(".m3u8")) return { contentType: "application/vnd.apple.mpegurl", cacheControl: "public, max-age=300" };
  if (name.endsWith(".ts")) return { contentType: "video/mp2t", cacheControl: "public, max-age=31536000, immutable" };
  // Phase 6 — DRM : sorties CMAF (Shaka Packager)
  if (name.endsWith(".mpd")) return { contentType: "application/dash+xml", cacheControl: "public, max-age=300" };
  if (name.endsWith(".m4s")) return { contentType: "video/iso.segment", cacheControl: "public, max-age=31536000, immutable" };
  if (name.endsWith(".mp4")) return { contentType: "video/mp4", cacheControl: "public, max-age=31536000, immutable" };
  return { contentType: "application/octet-stream", cacheControl: "public, max-age=300" };
}
