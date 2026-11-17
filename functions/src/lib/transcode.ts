/**
 * Exécution de ffmpeg (binaire fourni par le paquet npm ffmpeg-static, téléchargé pour Linux x64
 * lors du `npm ci` de Cloud Build — il doit rester une dépendance EXTERNE du bundle tsup).
 */
import { spawn } from "node:child_process";
import { chmod, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import ffmpegStatic from "ffmpeg-static";
import { buildFfmpegHlsArgs, parseProgressTime, parseSourceInfo, pickRenditions, type Rendition, type SourceInfo } from "./hls";

let chmodDone = false;

export async function ffmpegPath(): Promise<string> {
  const p = (ffmpegStatic as unknown as string | null) ?? process.env.FFMPEG_PATH ?? null;
  if (!p) throw new Error("Binaire ffmpeg introuvable (ffmpeg-static)");
  if (!chmodDone && process.platform !== "win32") {
    // Certains déploiements perdent le bit exécutable : on le repose (sans effet si déjà présent).
    await chmod(p, 0o755).catch(() => undefined);
    chmodDone = true;
  }
  return p;
}

interface RunResult {
  code: number | null;
  stderr: string;
}

/** Lance ffmpeg ; `onStderr` reçoit chaque fragment (progression). Conserve les 64 derniers Ko de stderr. */
export async function runFfmpeg(args: string[], onStderr?: (chunk: string) => void): Promise<RunResult> {
  const bin = await ffmpegPath();
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr = (stderr + chunk).slice(-64 * 1024);
      onStderr?.(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stderr }));
  });
}

/** Sonde la source via `ffmpeg -i` (code de sortie ≠ 0 attendu : aucune sortie spécifiée). */
export async function probe(input: string): Promise<SourceInfo> {
  const { stderr } = await runFfmpeg(["-hide_banner", "-nostdin", "-i", input]);
  const info = parseSourceInfo(stderr);
  if (!Number.isFinite(info.durationSec) || info.durationSec <= 0 || !info.height) {
    throw new Error(`Fichier vidéo illisible : ${stderr.slice(-400)}`);
  }
  return info;
}

export interface EncodeOptions {
  input: string;
  workDir: string; // dossier de travail (clé + infos clé)
  outDir: string; // sorties HLS
  keyUri: string; // URI absolue de la clé (…/api/video-key?v=ID)
  info: SourceInfo;
  onProgress?: (fraction: number) => void;
}

export interface EncodeResult {
  key: Buffer;
  renditions: Rendition[];
}

/** Encode en HLS multi-débit chiffré AES-128 (clé + IV aléatoires propres à la vidéo). */
export async function encodeHls(o: EncodeOptions): Promise<EncodeResult> {
  const key = randomBytes(16);
  const iv = randomBytes(16).toString("hex");
  const keyFile = path.join(o.workDir, "enc.key");
  const keyInfoFile = path.join(o.workDir, "enc.keyinfo");
  await writeFile(keyFile, key, { mode: 0o600 });
  await writeFile(keyInfoFile, `${o.keyUri}\n${keyFile}\n${iv}\n`, { mode: 0o600 });

  const renditions = pickRenditions(o.info.height);
  const args = buildFfmpegHlsArgs({
    input: o.input,
    outDir: o.outDir,
    keyInfoFile,
    renditions,
    fps: o.info.fps,
    hasAudio: o.info.hasAudio,
    join: path.join,
  });
  const { code, stderr } = await runFfmpeg(args, (chunk) => {
    const t = parseProgressTime(chunk);
    if (t !== null && o.info.durationSec > 0) o.onProgress?.(Math.min(1, t / o.info.durationSec));
  });
  if (code !== 0) throw new Error(`ffmpeg a échoué (code ${code}) : ${stderr.slice(-800)}`);
  return { key, renditions };
}

/* ───────────── Phase 5 — retranscription : extraction audio (indépendante de l'encodage HLS) ───────────── */

/** Extrait la première piste audio en FLAC mono 16 kHz (format recommandé par Speech-to-Text). */
export async function extractAudioFlac(input: string, output: string): Promise<void> {
  const args = ["-hide_banner", "-nostdin", "-y", "-i", input, "-map", "0:a:0", "-vn", "-ac", "1", "-ar", "16000", "-sample_fmt", "s16", "-c:a", "flac", output];
  const { code, stderr } = await runFfmpeg(args);
  if (code !== 0) throw new Error(`Extraction audio impossible (code ${code}) : ${stderr.slice(-600)}`);
}
