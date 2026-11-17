/**
 * Stockage des sorties HLS.
 *  - Cloudflare R2 (API S3) si R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY et R2_PUBLIC_BASE_URL
 *    sont renseignés → objets sous `videos/{videoId}/…`, playlists avec URI relatives.
 *  - Sinon REPLI Firebase Storage → `hls/{videoId}/…` (lecture publique, segments chiffrés AES-128).
 *    Les URL de téléchargement Firebase encodent le chemin (%2F) : les URI relatives casseraient,
 *    donc chaque playlist est réécrite avec des URL absolues.
 *
 * La fonction qui appelle uploadHls/deleteVideoAssets doit déclarer `secrets: [R2_SECRET_ACCESS_KEY]`.
 * Le préfixe stocké dans videos/{id}.hlsPrefix (`videos/` = R2, `hls/` = Firebase) permet de
 * reconstruire l'URL du master sans le secret (getPlayback).
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { bucket } from "./admin";
import { hlsFileMeta, rewritePlaylist } from "./hls";
import { R2_ACCESS_KEY_ID, R2_ACCOUNT_ID, R2_BUCKET, R2_PUBLIC_BASE_URL, R2_SECRET_ACCESS_KEY } from "./params";
import { encodeTemplatePath, rewriteMpd } from "./cmaf"; // Phase 6 — DRM

const R2_PREFIX = "videos";
const FIREBASE_PREFIX = "hls";

function safeSecret(): string {
  try {
    return R2_SECRET_ACCESS_KEY.value() ?? "";
  } catch {
    return "";
  }
}

/** Vrai si les 4 paramètres R2 sont présents (le secret doit être déclaré par la fonction appelante). */
export function r2Configured(): boolean {
  return Boolean(R2_ACCOUNT_ID.value() && R2_ACCESS_KEY_ID.value() && R2_PUBLIC_BASE_URL.value() && safeSecret().trim());
}

let s3: S3Client | null = null;
function r2(): S3Client {
  return (s3 ??= new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID.value()}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID.value(), secretAccessKey: safeSecret().trim() },
    // R2 : on n'envoie les sommes de contrôle que lorsque l'API l'exige.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  }));
}

/** URL publique (lecture via règle Storage `hls/**`) d'un objet Firebase Storage. */
export function firebaseObjectUrl(objectPath: string, bucketName = bucket().name): string {
  const enc = encodeURIComponent(objectPath);
  const emu = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  if (emu) {
    const host = emu.replace(/^https?:\/\//, "");
    return `http://${host}/v0/b/${bucketName}/o/${enc}?alt=media`;
  }
  return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${enc}?alt=media`;
}

// Phase 6 — DRM
/** Comme firebaseObjectUrl, pour un gabarit DASH (`…_$Number$.m4s`) : le gabarit reste non encodé. */
function firebaseTemplateUrl(objectPath: string, bucketName: string): string {
  const url = firebaseObjectUrl(objectPath, bucketName);
  return url.replace(encodeURIComponent(objectPath), encodeTemplatePath(objectPath));
}

/** URL du master playlist à partir du préfixe enregistré dans videos/{id}.hlsPrefix. */
export function masterUrlFor(hlsPrefix: string): string {
  return objectUrlFor(hlsPrefix, "master.m3u8"); // Phase 6 — DRM : factorisé (comportement identique)
}

// Phase 6 — DRM
/** URL publique d'un fichier publié (master.m3u8, manifest.mpd…) à partir de videos/{id}.hlsPrefix. */
export function objectUrlFor(hlsPrefix: string, name: string): string {
  const prefix = hlsPrefix.endsWith("/") ? hlsPrefix : `${hlsPrefix}/`;
  if (prefix.startsWith(`${FIREBASE_PREFIX}/`)) return firebaseObjectUrl(`${prefix}${name}`);
  const base = R2_PUBLIC_BASE_URL.value().replace(/\/+$/, "");
  return `${base}/${prefix}${name}`;
}

/** Fichiers publiables : HLS AES-128 (.m3u8/.ts) et, Phase 6 — DRM, CMAF (.mpd/.m4s/.mp4 d'initialisation). */
const PUBLISHABLE = /\.(m3u8|ts|mpd|m4s|mp4)$/;
const isManifest = (n: string) => n.endsWith(".m3u8") || n.endsWith(".mpd");

/** Exécute `fn` sur `items` avec au plus `limit` promesses simultanées. */
async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++]!;
      await fn(item);
    }
  });
  await Promise.all(workers);
}

export interface UploadResult {
  hlsPrefix: string;
  storage: "r2" | "firebase";
  files: number;
}

/**
 * Envoie le contenu de `localDir` (sorties ffmpeg : *.m3u8 + *.ts) vers R2 ou Firebase Storage.
 * `onProgress(done, total)` est appelé après chaque fichier.
 */
export async function uploadHls(
  videoId: string,
  localDir: string,
  onProgress?: (done: number, total: number) => void | Promise<void>,
): Promise<UploadResult> {
  const names = (await readdir(localDir)).filter((n) => PUBLISHABLE.test(n));
  if (!names.includes("master.m3u8")) throw new Error("master.m3u8 absent de la sortie ffmpeg");
  // Segments d'abord, playlists ensuite : un lecteur ne voit jamais une playlist pointant vers un segment absent.
  names.sort((a, b) => Number(isManifest(a)) - Number(isManifest(b)) || a.localeCompare(b));
  let done = 0;
  const tick = async () => {
    done++;
    if (onProgress) await onProgress(done, names.length);
  };

  if (r2Configured()) {
    const prefix = `${R2_PREFIX}/${videoId}/`;
    const client = r2();
    await pool(names, 8, async (name) => {
      const meta = hlsFileMeta(name);
      await client.send(
        new PutObjectCommand({
          Bucket: R2_BUCKET.value(),
          Key: prefix + name,
          Body: await readFile(path.join(localDir, name)),
          ContentType: meta.contentType,
          CacheControl: meta.cacheControl,
        }),
      );
      await tick();
    });
    return { hlsPrefix: prefix, storage: "r2", files: names.length };
  }

  const prefix = `${FIREBASE_PREFIX}/${videoId}/`;
  const b = bucket();
  await pool(names, 8, async (name) => {
    const meta = hlsFileMeta(name);
    let body = await readFile(path.join(localDir, name));
    if (name.endsWith(".m3u8")) {
      const text = rewritePlaylist(body.toString("utf8"), (rel) => firebaseObjectUrl(prefix + rel, b.name));
      body = Buffer.from(text, "utf8");
    } else if (name.endsWith(".mpd")) {
      // Phase 6 — DRM : URL absolues dans le MPD, gabarits $Number$ conservés.
      const text = rewriteMpd(body.toString("utf8"), (rel) => firebaseTemplateUrl(prefix + rel, b.name));
      body = Buffer.from(text, "utf8");
    }
    await b.file(prefix + name).save(body, {
      resumable: false,
      contentType: meta.contentType,
      metadata: { cacheControl: meta.cacheControl },
    });
    await tick();
  });
  return { hlsPrefix: prefix, storage: "firebase", files: names.length };
}

/** Supprime toutes les sorties HLS d'une vidéo (R2 si configuré, et toujours le repli Firebase). */
export async function deleteVideoAssets(videoId: string): Promise<void> {
  if (r2Configured()) {
    const client = r2();
    const Bucket = R2_BUCKET.value();
    const Prefix = `${R2_PREFIX}/${videoId}/`;
    let ContinuationToken: string | undefined;
    do {
      const page = await client.send(new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }));
      const keys = (page.Contents ?? []).map((o) => o.Key).filter((k): k is string => Boolean(k));
      if (keys.length) {
        await client.send(
          new DeleteObjectsCommand({ Bucket, Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true } }),
        );
      }
      ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (ContinuationToken);
  }
  await bucket().deleteFiles({ prefix: `${FIREBASE_PREFIX}/${videoId}/`, force: true });
}
