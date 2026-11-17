/**
 * Pipeline vidéo (voir docs/VIDEO_PIPELINE.md) :
 *   adminCreateVideo → upload brut Storage `uploads/raw/{id}/source` → onRawVideoUploaded
 *   → file de tâches transcodeVideo (ffmpeg → HLS AES-128 → R2 ou repli Firebase Storage)
 *   → getPlayback (droits + appareils + jeton HMAC) → videoKey (/api/video-key, clé AES).
 */
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { logger } from "firebase-functions";
import { onRequest } from "firebase-functions/v2/https";
import { onObjectFinalized } from "firebase-functions/v2/storage";
import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { getFunctions } from "firebase-admin/functions";
import type { HttpsError as HttpsErrorType } from "firebase-functions/v2/https";
import { FUNCTIONS_REGION, LIMITS } from "@shared/constants";
import { isReadableCourse, paths, storagePaths, type Course, type Lesson, type Transcript, type Video } from "@shared/models";
import type { PlaybackTokenPayload } from "@shared/api";
import { callable, HttpsError } from "./lib/callable";
import { adminAuth, bucket, db, FieldValue, IS_EMULATOR } from "./lib/admin";
import { audit } from "./lib/audit";
import { hasCourseAccess } from "./lib/access";
import { rateLimit } from "./lib/rateLimit";
import { PUBLIC_SITE_URL, R2_SECRET_ACCESS_KEY, VIDEO_TOKEN_SECRET } from "./lib/params";
import { signPlaybackToken, verifyPlaybackToken } from "./lib/playbackToken";
import { deleteVideoAssets, uploadHls } from "./lib/videoStore";
import { encodeHls, probe } from "./lib/transcode";
// Phase 5 — retranscription
import { deleteTranscriptionData, enqueueTranscription, prepareTranscriptionAudio } from "./transcribe";
// Phase 6 — DRM
import type { VideoProtection } from "@shared/drm";
import type { VideoKey } from "@shared/models";
import type { DrmContentKey } from "./lib/cmaf";
import { drmRuntime, DRM_LICENSE_DURATION_SEC } from "./lib/drm";
import { buildPlaybackResponse } from "./lib/drm/playback";
import type { Rendition } from "./lib/hls";
import { drmSecretsForDeploy } from "./lib/params";
import { encodeCmafDrm, PipelineConfigError } from "./lib/transcode";
import { objectUrlFor } from "./lib/videoStore";

const TRANSCODE_MAX_ATTEMPTS = 2;
const RAW_RE = /^uploads\/raw\/([A-Za-z0-9_-]{1,128})\/source$/;

/* ───────────────────────────── Admin ───────────────────────────── */

export const adminCreateVideo = callable("adminCreateVideo", { role: "admin" }, async ({ title }, ctx) => {
  const ref = db.collection(paths.videos()).doc();
  await ref.set({
    title,
    status: "awaiting_upload",
    progress: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createdBy: ctx.uid,
  });
  await audit(ctx.uid, "video.create", paths.video(ref.id), { title });
  return { videoId: ref.id, uploadPath: storagePaths.rawVideo(ref.id) };
});

export const adminDeleteVideo = callable(
  "adminDeleteVideo",
  { role: "admin", fn: { secrets: [R2_SECRET_ACCESS_KEY], timeoutSeconds: 300 } },
  async ({ videoId }, ctx) => {
    const ref = db.doc(paths.video(videoId));
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError("not-found", "Vidéo introuvable.");
    if (snap.data()?.status === "processing") {
      throw new HttpsError("failed-precondition", "Encodage en cours : réessayez une fois l'encodage terminé.");
    }
    await deleteVideoAssets(videoId);
    await bucket().file(storagePaths.rawVideo(videoId)).delete({ ignoreNotFound: true });
    await db.doc(paths.videoKey(videoId)).delete();
    await deleteTranscriptionData(videoId); // Phase 5 — retranscription
    await ref.delete();
    await audit(ctx.uid, "video.delete", paths.video(videoId), { title: snap.data()?.title ?? null });
    return { ok: true };
  },
);

/* ───────────────────────────── Upload → file d'encodage ───────────────────────────── */

/**
 * Le bucket par défaut doit être dans une région UE compatible avec europe-west1
 * (ex. EUROPE-WEST1 ou multi-région EU) — voir docs/VIDEO_PIPELINE.md.
 */
export const onRawVideoUploaded = onObjectFinalized(
  { region: FUNCTIONS_REGION, memory: "256MiB", timeoutSeconds: 60 },
  async (event) => {
    const name = event.data.name ?? "";
    const m = RAW_RE.exec(name);
    if (!m) return;
    const videoId = m[1]!;
    const ref = db.doc(paths.video(videoId));
    const snap = await ref.get();
    if (!snap.exists) {
      logger.warn("Brut déposé pour une vidéo inconnue : suppression", { videoId });
      await bucket().file(name).delete({ ignoreNotFound: true });
      return;
    }
    if (snap.data()?.status === "processing") {
      logger.warn("Nouvelle source pendant un encodage : ignorée", { videoId });
      return;
    }
    await ref.update({
      status: "uploaded",
      progress: 0,
      error: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    const queue = getFunctions().taskQueue<{ videoId: string }>(
      `locations/${FUNCTIONS_REGION}/functions/transcodeVideo`,
    );
    await queue.enqueue({ videoId }, { dispatchDeadlineSeconds: 1800 });
    logger.info("Encodage mis en file", { videoId });
  },
);

/* ───────────────────────────── Encodage ───────────────────────────── */

export const transcodeVideo = onTaskDispatched<{ videoId: string }>(
  {
    region: FUNCTIONS_REGION,
    retryConfig: { maxAttempts: TRANSCODE_MAX_ATTEMPTS, minBackoffSeconds: 60 },
    rateLimits: { maxConcurrentDispatches: 2 },
    timeoutSeconds: 1800,
    memory: "8GiB",
    cpu: 4,
    maxInstances: 2,
    secrets: [R2_SECRET_ACCESS_KEY],
  },
  async (req) => {
    const videoId = String(req.data?.videoId ?? "");
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(videoId)) {
      logger.error("Tâche d'encodage invalide", { data: req.data });
      return; // ne pas réessayer
    }
    const ref = db.doc(paths.video(videoId));
    const snap = await ref.get();
    if (!snap.exists) {
      logger.warn("Vidéo supprimée avant encodage", { videoId });
      return;
    }
    const rawPath = storagePaths.rawVideo(videoId);
    const rawFile = bucket().file(rawPath);
    const [rawExists] = await rawFile.exists();
    if (!rawExists) {
      if ((snap.data() as Video).status !== "ready") {
        await ref.update({ status: "error", error: "Fichier source introuvable. Renvoyez la vidéo.", updatedAt: FieldValue.serverTimestamp() });
      }
      return;
    }

    const isFinalAttempt = req.retryCount >= TRANSCODE_MAX_ATTEMPTS - 1;
    const tmp = await mkdtemp(path.join(os.tmpdir(), `tc-${videoId}-`));
    const outDir = path.join(tmp, "out");
    const input = path.join(tmp, "source");
    let lastPct = -1;
    const setProgress = async (pct: number) => {
      const p = Math.max(0, Math.min(99, Math.floor(pct)));
      if (p - lastPct < 5 && p !== 99) return;
      lastPct = p;
      await ref.update({ progress: p, updatedAt: FieldValue.serverTimestamp() }).catch(() => undefined);
    };

    try {
      await ref.update({ status: "processing", progress: 0, error: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
      await mkdir(outDir, { recursive: true });
      await rawFile.download({ destination: input });

      const info = await probe(input);
      logger.info("Source analysée", { videoId, ...info });

      // Phase 6 — DRM : protection demandée (adminReencodeVideo) ou, à défaut, DRM dès qu'un fournisseur est configuré.
      const drmCfg = drmRuntime({ secrets: false });
      const protection: VideoProtection = (snap.data() as Video).requestedProtection ?? (drmCfg.ready ? "drm" : "aes128");
      if (protection === "drm" && !drmCfg.ready) {
        throw new PipelineConfigError(
          `DRM non configuré (${drmCfg.missing.join(" ; ") || "DRM_PROVIDER=none"}). Configurez le fournisseur ou réencodez en AES-128.`,
        );
      }

      let pending: Promise<unknown> = Promise.resolve();
      let renditions: Rendition[];
      let key: Buffer | null = null;
      let drmKeys: DrmContentKey[] | null = null;
      if (protection === "drm") {
        const cmafWork = path.join(tmp, "cmaf");
        await mkdir(cmafWork, { recursive: true });
        ({ keys: drmKeys, renditions } = await encodeCmafDrm({
          input,
          workDir: cmafWork,
          outDir,
          info,
          // 0 → 80 % pendant l'encodage, puis empaquetage (→ 88 %).
          onProgress: (f) => {
            pending = pending.then(() => setProgress(f * 80));
          },
        }));
        await pending;
        await rm(cmafWork, { recursive: true, force: true }); // MP4 intermédiaires (RAM)
        await setProgress(88);
      } else {
        const keyUri = `${PUBLIC_SITE_URL.value().replace(/\/+$/, "")}/api/video-key?v=${encodeURIComponent(videoId)}`;
        ({ key, renditions } = await encodeHls({
          input,
          workDir: tmp,
          outDir,
          keyUri,
          info,
          // 0 → 90 % pendant l'encodage (mises à jour sérialisées, ≥ 5 % d'écart).
          onProgress: (f) => {
            pending = pending.then(() => setProgress(f * 90));
          },
        }));
        await pending;
      }
      // Phase 5 — retranscription : audio extrait avant la suppression de la source (n'échoue jamais).
      const transcriptionAudio = await prepareTranscriptionAudio(videoId, input, tmp, info.hasAudio);
      await rm(input, { force: true }); // libère la mémoire (/tmp est en RAM sur Cloud Functions)

      await deleteVideoAssets(videoId); // ré-encodage : on repart d'un préfixe propre
      const uploaded = await uploadHls(videoId, outDir, (done, total) => setProgress(90 + (done / total) * 9));

      // Phase 6 — DRM : clés de contenu dans la collection serveur uniquement (jamais dans videos/{id}).
      if (drmKeys) await db.doc(paths.videoKey(videoId)).set({ drm: drmKeys, createdAt: FieldValue.serverTimestamp() });
      else await db.doc(paths.videoKey(videoId)).set({ keyB64: key!.toString("base64"), createdAt: FieldValue.serverTimestamp() });
      const videoKid = drmKeys?.find((k) => k.label === "VIDEO")?.kidHex;
      await ref.update({
        status: "ready",
        progress: 100,
        durationSec: Math.round(info.durationSec),
        renditions: renditions.map((r) => r.name),
        hlsPrefix: uploaded.hlsPrefix,
        storage: uploaded.storage,
        error: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
        // Phase 6 — DRM
        protection,
        requestedProtection: FieldValue.delete(),
        drm:
          drmKeys && videoKid && drmCfg.provider !== "none"
            ? { scheme: "cbcs", kid: videoKid, audioKid: drmKeys.find((k) => k.label === "AUDIO")?.kidHex ?? null, provider: drmCfg.provider }
            : FieldValue.delete(),
      });
      await rawFile.delete({ ignoreNotFound: true });
      if (transcriptionAudio) await enqueueTranscription(videoId); // Phase 5 — retranscription
      logger.info("Vidéo prête", { videoId, renditions: renditions.map((r) => r.name), storage: uploaded.storage });
    } catch (err) {
      logger.error("Échec de l'encodage", { videoId, attempt: req.retryCount + 1, err: String(err).slice(0, 2000) });
      // Phase 6 — DRM : erreur de configuration (packager absent, DRM non configuré) → message explicite, sans nouvel essai.
      if (err instanceof PipelineConfigError) {
        await ref.update({ status: "error", error: err.message, updatedAt: FieldValue.serverTimestamp() }).catch(() => undefined);
        return;
      }
      if (isFinalAttempt) {
        await ref
          .update({
            status: "error",
            error: "L'encodage a échoué. Vérifiez le fichier (MP4 H.264/AAC conseillé, ≤ 45 min) puis renvoyez-le.",
            updatedAt: FieldValue.serverTimestamp(),
          })
          .catch(() => undefined);
        return; // dernier essai : on clôt la tâche
      }
      await ref
        .update({ status: "uploaded", error: "Échec de l'encodage, nouvelle tentative automatique…", updatedAt: FieldValue.serverTimestamp() })
        .catch(() => undefined);
      throw err; // Cloud Tasks réessaiera
    } finally {
      await rm(tmp, { recursive: true, force: true }).catch(() => undefined);
    }
  },
);

/* ───────────────────────────── Lecture ───────────────────────────── */

export const getPlayback = callable(
  "getPlayback",
  { fn: { secrets: [VIDEO_TOKEN_SECRET, ...drmSecretsForDeploy()] } }, // Phase 6 — DRM : secrets du fournisseur s'il est choisi
  async ({ courseId, lessonId, deviceId }, ctx) => {
    await rateLimit(`playback_${ctx.uid}`, { max: 120, windowSec: 3600 });

    const [courseSnap, lessonSnap] = await db.getAll(db.doc(paths.course(courseId)), db.doc(paths.lesson(courseId, lessonId)));
    const course = courseSnap.data() as Course | undefined;
    const lesson = lessonSnap.data() as Lesson | undefined;
    if (!course || !lesson || ((!isReadableCourse(course) || !lesson.published) && !ctx.isAdmin)) {
      throw new HttpsError("not-found", "Leçon introuvable.");
    }
    if (lesson.type !== "video" || !lesson.videoId) throw new HttpsError("failed-precondition", "Cette leçon ne contient pas de vidéo.");

    const allowed = ctx.isAdmin || lesson.freePreview === true || (await hasCourseAccess(ctx.uid, courseId));
    if (!allowed) throw new HttpsError("permission-denied", "Cette leçon est réservée aux élèves de la formation.");

    // Phase 1 — lecteur : la retranscription (prête) est servie avec la lecture, après le contrôle d'accès.
    const [videoSnap, transcriptSnap] = await db.getAll(db.doc(paths.video(lesson.videoId)), db.doc(paths.transcript(lesson.videoId)));
    const video = videoSnap.data() as Video | undefined;
    const transcriptDoc = transcriptSnap.data() as Transcript | undefined;
    if (!video || video.status !== "ready" || !video.hlsPrefix) {
      throw new HttpsError("unavailable", "La vidéo est en cours de préparation. Réessayez dans quelques minutes.");
    }
    // Phase 6 — DRM : configuration vérifiée AVANT d'enregistrer l'appareil (aucun effet de bord si la lecture est impossible).
    const drmCfg = video.protection === "drm" ? drmRuntime({ secrets: true }) : null;
    if (drmCfg && (!drmCfg.ready || drmCfg.provider === "none")) {
      logger.error("Vidéo DRM mais fournisseur non configuré", { videoId: lesson.videoId, provider: drmCfg.provider, missing: drmCfg.missing });
      throw new HttpsError("unavailable", "La lecture protégée de cette vidéo est momentanément indisponible. Réessayez plus tard ou prévenez le support.");
    }

    // Registre des appareils (anti-partage de compte).
    const now = Date.now();
    const windowMs = LIMITS.deviceActiveWindowSec * 1000;
    const sessionRef = db.collection("playbackSessions").doc(ctx.uid);
    await db.runTransaction(async (tx) => {
      const s = await tx.get(sessionRef);
      const devices: Record<string, number> = { ...((s.data()?.devices as Record<string, number> | undefined) ?? {}) };
      for (const [id, seen] of Object.entries(devices)) if (typeof seen !== "number" || now - seen > windowMs) delete devices[id];
      if (!(deviceId in devices) && Object.keys(devices).length >= LIMITS.maxConcurrentDevices && !ctx.isAdmin) {
        throw new HttpsError(
          "resource-exhausted",
          `Ce compte est déjà utilisé sur trop d'appareils (${LIMITS.maxConcurrentDevices} maximum). Arrêtez la lecture sur un autre appareil ou réessayez plus tard.`,
        );
      }
      devices[deviceId] = now;
      tx.set(sessionRef, { devices, updatedAt: FieldValue.serverTimestamp() });
    });

    const exp = Math.floor(now / 1000) + LIMITS.playbackTokenTtlSec;
    const payload: PlaybackTokenPayload = { uid: ctx.uid, videoId: lesson.videoId, deviceId, exp };
    const token = signPlaybackToken(payload, VIDEO_TOKEN_SECRET.value());
    const transcript =
      transcriptDoc?.status === "ready" && Array.isArray(transcriptDoc.segments)
        ? transcriptDoc.segments.map((s) => ({ start: Number(s.start), end: Number(s.end), text: String(s.text ?? "") }))
        : null;

    // Phase 6 — DRM : jetons de licence du fournisseur (mêmes contrôles d'accès, appareils et filigrane que l'AES).
    let drm: Parameters<typeof buildPlaybackResponse>[0]["drm"] = null;
    if (drmCfg && drmCfg.provider !== "none") {
      const keys = ((await db.doc(paths.videoKey(lesson.videoId)).get()).data() as VideoKey | undefined)?.drm;
      if (!keys?.length) {
        logger.error("Clés DRM introuvables", { videoId: lesson.videoId });
        throw new HttpsError("unavailable", "La vidéo est momentanément indisponible. Réessayez plus tard ou prévenez le support.");
      }
      drm = {
        provider: drmCfg.provider,
        requireHardware: drmCfg.requireHardware,
        servers: drmCfg.licenseServers({
          uid: ctx.uid,
          contentId: lesson.videoId,
          keys,
          requireHardware: drmCfg.requireHardware,
          requireHdcp: drmCfg.requireHdcp,
          now: new Date(now),
          licenseDurationSec: DRM_LICENSE_DURATION_SEC,
        }),
      };
    }
    const hlsPrefix = video.hlsPrefix;
    return buildPlaybackResponse({
      protection: video.protection,
      objectUrl: (name) => objectUrlFor(hlsPrefix, name),
      token,
      expiresAt: exp * 1000,
      watermark: `${ctx.email || "élève"} · ${ctx.uid.slice(0, 8)}`,
      transcript,
      drm,
    });
  },
);

/* ───────────────────────────── Serveur de clés ───────────────────────────── */

const bannedCache = new Map<string, { banned: boolean; at: number }>();
const BAN_CACHE_MS = 60_000;

async function isBanned(uid: string): Promise<boolean> {
  const hit = bannedCache.get(uid);
  if (hit && Date.now() - hit.at < BAN_CACHE_MS) return hit.banned;
  let banned = true; // compte supprimé/introuvable → refus
  try {
    const user = await adminAuth.getUser(uid);
    banned = user.disabled || user.customClaims?.banned === true;
  } catch (err) {
    if ((err as { code?: string }).code !== "auth/user-not-found") throw err;
  }
  if (bannedCache.size > 5000) bannedCache.clear();
  bannedCache.set(uid, { banned, at: Date.now() });
  return banned;
}

function allowedOrigins(): string[] {
  const list = [PUBLIC_SITE_URL.value().replace(/\/+$/, "")];
  if (IS_EMULATOR) list.push("http://localhost:5173", "http://127.0.0.1:5173");
  return list;
}

/**
 * GET /api/video-key?v={videoId} — Authorization: Bearer {jeton getPlayback}.
 * Réponses volontairement muettes (401/403/404/429 sans détail).
 */
export const videoKey = onRequest(
  { region: FUNCTIONS_REGION, secrets: [VIDEO_TOKEN_SECRET], memory: "256MiB", concurrency: 80, maxInstances: 20 },
  async (req, res) => {
    const origin = req.get("origin");
    if (origin && allowedOrigins().includes(origin)) {
      res.set("Access-Control-Allow-Origin", origin);
      res.set("Access-Control-Allow-Credentials", "false");
    }
    res.set("Vary", "Origin");
    res.set("Cache-Control", "no-store, private");
    res.set("X-Content-Type-Options", "nosniff");

    if (req.method === "OPTIONS") {
      res.set("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.set("Access-Control-Allow-Headers", "Authorization");
      res.set("Access-Control-Max-Age", "600");
      res.status(204).end();
      return;
    }
    if (req.method !== "GET") {
      res.set("Allow", "GET, OPTIONS").status(405).end();
      return;
    }

    try {
      const auth = req.get("authorization") ?? "";
      const m = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(auth.trim());
      const payload = verifyPlaybackToken(m?.[1], VIDEO_TOKEN_SECRET.value());
      if (!payload) {
        res.status(401).end();
        return;
      }
      const v = typeof req.query.v === "string" ? req.query.v : "";
      if (!v || v !== payload.videoId) {
        res.status(403).end();
        return;
      }

      const session = await db.collection("playbackSessions").doc(payload.uid).get();
      const seen = (session.data()?.devices as Record<string, number> | undefined)?.[payload.deviceId];
      if (typeof seen !== "number" || Date.now() - seen > LIMITS.deviceActiveWindowSec * 1000) {
        res.status(403).end();
        return;
      }
      if (await isBanned(payload.uid)) {
        res.status(403).end();
        return;
      }

      try {
        await rateLimit(`vkey_${payload.uid}`, { max: LIMITS.videoKeysPerHour, windowSec: 3600 });
      } catch (err) {
        if ((err as HttpsErrorType).code === "resource-exhausted") {
          logger.warn("Limite de clés vidéo atteinte", { uid: payload.uid });
          res.status(429).end();
          return;
        }
        throw err;
      }

      const keyDoc = await db.doc(paths.videoKey(payload.videoId)).get();
      const keyB64 = keyDoc.data()?.keyB64 as string | undefined;
      if (!keyB64) {
        res.status(404).end();
        return;
      }
      const key = Buffer.from(keyB64, "base64");
      res.set("Content-Type", "application/octet-stream");
      res.set("Content-Length", String(key.length));
      res.status(200).send(key);
    } catch (err) {
      logger.error("videoKey : erreur", err);
      res.status(500).end();
    }
  },
);
