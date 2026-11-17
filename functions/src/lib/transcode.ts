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
// Phase 6 — DRM
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { buildFfmpegCmafArgs, buildPackagerArgs, generateDrmKeys, type DrmContentKey } from "./cmaf";
import { SHAKA_PACKAGER_PATH } from "./params";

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

/* ───────────── Phase 6 — DRM : CMAF CENC cbcs via Shaka Packager ───────────── */

/** Binaires du paquet npm officiel `shaka-packager` (BSD-3, publié par shaka-project, binaires inclus au paquet). */
const PACKAGER_BINARIES: Record<string, string> = {
  "linux-x64": "packager-linux-x64",
  "linux-arm64": "packager-linux-arm64",
  "darwin-x64": "packager-osx-x64",
  "darwin-arm64": "packager-osx-arm64",
  "win32-x64": "packager-win-x64.exe",
};

export interface PackagerLocation {
  path: string | null;
  source: "param" | "npm" | null;
}

/** SHAKA_PACKAGER_PATH, sinon node_modules/shaka-packager/bin/<plateforme>. Ne télécharge jamais rien. */
export function resolvePackager(): PackagerLocation {
  const configured = SHAKA_PACKAGER_PATH.value().trim();
  if (configured) return { path: existsSync(configured) ? configured : null, source: "param" };
  const bin = PACKAGER_BINARIES[`${process.platform}-${process.arch}`];
  if (!bin) return { path: null, source: null };
  try {
    // Bundle CommonJS (déploiement) : `require` natif ; exécution ESM (tests, scripts) : résolution depuis le cwd.
    const req = typeof require === "function" ? require : createRequire(path.join(process.cwd(), "index.js"));
    const full = path.join(path.dirname(req.resolve("shaka-packager/package.json")), "bin", bin);
    return existsSync(full) ? { path: full, source: "npm" } : { path: null, source: null };
  } catch {
    return { path: null, source: null };
  }
}

/** Erreur de configuration : message français affiché tel quel à l'admin, pas de nouvel essai. */
export class PipelineConfigError extends Error {}

let packagerChmodDone = false;
async function packagerPath(): Promise<string> {
  const loc = resolvePackager();
  if (!loc.path) {
    throw new PipelineConfigError(
      loc.source === "param"
        ? "Shaka Packager introuvable au chemin SHAKA_PACKAGER_PATH. Corrigez le paramètre puis renvoyez la vidéo."
        : "Shaka Packager introuvable (paquet npm « shaka-packager » absent pour cette plateforme). Voir docs/VIDEO_PIPELINE.md, section DRM.",
    );
  }
  if (!packagerChmodDone && process.platform !== "win32") {
    await chmod(loc.path, 0o755).catch(() => undefined);
    packagerChmodDone = true;
  }
  return loc.path;
}

function runProcess(bin: string, args: string[]): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr = (stderr + chunk).slice(-64 * 1024);
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stderr }));
  });
}

export interface EncodeDrmOptions {
  input: string;
  workDir: string; // MP4 intermédiaires
  outDir: string; // sorties publiées (CMAF + manifestes)
  info: SourceInfo;
  onProgress?: (fraction: number) => void; // 0 → 1 (encodage ffmpeg seul)
}

/**
 * Encode puis empaquette en CMAF chiffré cbcs. Les clés générées sont renvoyées à l'appelant
 * (stockées dans videoKeys/{id}, collection serveur uniquement) et ne sont jamais journalisées.
 */
export async function encodeCmafDrm(o: EncodeDrmOptions): Promise<{ keys: DrmContentKey[]; renditions: Rendition[] }> {
  const packager = await packagerPath(); // échoue tôt, avant l'encodage, si le binaire manque
  const renditions = pickRenditions(o.info.height);
  const ffArgs = buildFfmpegCmafArgs({ input: o.input, workDir: o.workDir, renditions, fps: o.info.fps, hasAudio: o.info.hasAudio, join: path.join });
  const ff = await runFfmpeg(ffArgs, (chunk) => {
    const t = parseProgressTime(chunk);
    if (t !== null && o.info.durationSec > 0) o.onProgress?.(Math.min(1, t / o.info.durationSec));
  });
  if (ff.code !== 0) throw new Error(`ffmpeg (CMAF) a échoué (code ${ff.code}) : ${ff.stderr.slice(-800)}`);

  const keys = generateDrmKeys(o.info.hasAudio);
  const pk = await runProcess(packager, buildPackagerArgs({ workDir: o.workDir, outDir: o.outDir, renditions, hasAudio: o.info.hasAudio, keys, join: path.join }));
  // stderr du packager : journal de démultiplexage, sans les clés (passées en argument, jamais affichées).
  if (pk.code !== 0) throw new Error(`Shaka Packager a échoué (code ${pk.code}) : ${pk.stderr.slice(-800)}`);
  return { keys, renditions };
}

/* ───────────── Phase 5 — retranscription : extraction audio (indépendante de l'encodage HLS) ───────────── */

/** Extrait la première piste audio en FLAC mono 16 kHz (format recommandé par Speech-to-Text). */
export async function extractAudioFlac(input: string, output: string): Promise<void> {
  const args = ["-hide_banner", "-nostdin", "-y", "-i", input, "-map", "0:a:0", "-vn", "-ac", "1", "-ar", "16000", "-sample_fmt", "s16", "-c:a", "flac", output];
  const { code, stderr } = await runFfmpeg(args);
  if (code !== 0) throw new Error(`Extraction audio impossible (code ${code}) : ${stderr.slice(-600)}`);
}
