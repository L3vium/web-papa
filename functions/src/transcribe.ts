/**
 * Phase 5 — retranscription automatique (voir docs/VIDEO_PIPELINE.md, section « Retranscription ») :
 *   transcodeVideo → prepareTranscriptionAudio (FLAC mono 16 kHz → Storage transcription-audio/{id}.flac)
 *   → enqueueTranscription → file de tâches transcribeVideo (Speech-to-Text v2 BatchRecognize, Chirp, UE)
 *   → segments lisibles → transcripts/{videoId} → suppression du FLAC.
 * Une retranscription corrigée à la main (edited) n'est jamais écrasée : le résultat va dans autoSegments.
 */
import { rm } from "node:fs/promises";
import path from "node:path";
import { logger } from "firebase-functions";
import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { getFunctions } from "firebase-admin/functions";
import { FUNCTIONS_REGION } from "@shared/constants";
import { paths, storagePaths, type Lesson, type Transcript, type Video } from "@shared/models";
import { slideStepCount, type Slide } from "@shared/deck";
import { alignSlides } from "@shared/transcript";
import { callable, HttpsError } from "./lib/callable";
import { bucket, db, FieldValue, IS_EMULATOR, Timestamp } from "./lib/admin";
import { audit } from "./lib/audit";
import { SPEECH_LOCATION, SPEECH_MODEL, TRANSCRIBE_ENABLED } from "./lib/params";
import { extractAudioFlac } from "./lib/transcode";
import { SpeechOperationError, startBatchRecognize, waitBatchRecognize } from "./lib/speech";
import { segmentWords, wordsFromResults } from "./lib/speechSegments";

const LANGUAGE = "fr-FR";
const TRANSCRIBE_MAX_ATTEMPTS = 4;
const TRANSCRIBE_TIMEOUT_SEC = 1800;
/** Au-delà, un job « en cours » est considéré comme abandonné (relance autorisée). */
const JOB_STALE_MS = 3 * 3600_000;
/** chirp_3 : BatchRecognize limité à 20 min d'audio avec l'horodatage par mot. */
const CHIRP3_WORD_TS_MAX_SEC = 19 * 60;

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

/* ───────────────────────────── État du document transcripts/{videoId} ───────────────────────────── */

/** Message (français) si la retranscription automatique est indisponible, sinon null. */
export function transcriptionDisabledReason(): string | null {
  if (IS_EMULATOR) {
    return "La retranscription automatique n'est pas disponible dans l'émulateur. Importez un fichier de sous-titres (.vtt ou .srt).";
  }
  if (TRANSCRIBE_ENABLED.value().trim().toLowerCase() === "false") {
    return "La retranscription automatique est désactivée (paramètre TRANSCRIBE_ENABLED). Importez un fichier de sous-titres (.vtt ou .srt).";
  }
  return null;
}

/** Une version servie aux élèves existe (corrigée à la main, ou automatique prête) : on ne la masque pas. */
const hasUsableVersion = (t: Partial<Transcript> | undefined) => !!t && (t.edited === true || (t.status === "ready" && (t.segments?.length ?? 0) > 0));

type JobUpdate =
  | { kind: "pending" }
  | { kind: "processing"; operation: string; progress?: number }
  | { kind: "error"; message: string };

/** Met à jour l'état du job en respectant la règle : une version utilisable reste « ready ». */
async function updateJob(videoId: string, u: JobUpdate): Promise<void> {
  const ref = db.doc(paths.transcript(videoId));
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const t = snap.data() as Transcript | undefined;
    const usable = hasUsableVersion(t);
    const base = { updatedAt: FieldValue.serverTimestamp(), ...(snap.exists ? {} : { language: LANGUAGE, segments: [] }) };
    if (u.kind === "error") {
      tx.set(
        ref,
        usable
          ? { ...base, job: null, autoError: u.message }
          : { ...base, job: null, status: "error", error: u.message },
        { merge: true },
      );
      return;
    }
    const job =
      u.kind === "pending"
        ? { state: "pending", startedAt: Timestamp.now() }
        : { state: "processing", operation: u.operation, startedAt: t?.job?.startedAt ?? Timestamp.now(), ...(u.progress != null ? { progress: u.progress } : {}) };
    tx.set(
      ref,
      {
        ...base,
        job,
        autoError: FieldValue.delete(),
        ...(usable ? {} : { status: u.kind, error: FieldValue.delete() }),
      },
      { merge: true },
    );
  });
}

/* ───────────────────────────── Préparation (appelée par transcodeVideo) ───────────────────────────── */

/**
 * Extrait l'audio de la source (avant sa suppression) et le dépose dans Storage.
 * Ne lève jamais d'exception : un échec ici ne doit pas faire échouer l'encodage vidéo.
 * Renvoie true si l'audio est prêt à être retranscrit.
 */
export async function prepareTranscriptionAudio(videoId: string, input: string, workDir: string, hasAudio: boolean): Promise<boolean> {
  try {
    if (!hasAudio) {
      await updateJob(videoId, { kind: "error", message: "La vidéo ne contient pas de piste audio : rien à retranscrire." });
      return false;
    }
    const out = path.join(workDir, "transcription.flac");
    await extractAudioFlac(input, out);
    await bucket().upload(out, {
      destination: storagePaths.transcriptionAudio(videoId),
      resumable: false,
      contentType: "audio/flac",
      metadata: { cacheControl: "private, no-store" },
    });
    await rm(out, { force: true });
    return true;
  } catch (err) {
    logger.error("Extraction audio pour la retranscription impossible", { videoId, err: String(err).slice(0, 1500) });
    await updateJob(videoId, {
      kind: "error",
      message: "L'audio n'a pas pu être extrait : retranscription automatique impossible. Importez un fichier de sous-titres (.vtt ou .srt).",
    }).catch(() => undefined);
    return false;
  }
}

/** Met la retranscription en file (statut « pending »). Ne lève pas d'exception si `safe`. */
export async function enqueueTranscription(videoId: string, safe = true): Promise<void> {
  try {
    await updateJob(videoId, { kind: "pending" });
    const queue = getFunctions().taskQueue<{ videoId: string }>(`locations/${FUNCTIONS_REGION}/functions/transcribeVideo`);
    await queue.enqueue({ videoId }, { dispatchDeadlineSeconds: TRANSCRIBE_TIMEOUT_SEC });
    logger.info("Retranscription mise en file", { videoId });
  } catch (err) {
    logger.error("Mise en file de la retranscription impossible", { videoId, err: String(err).slice(0, 1500) });
    await updateJob(videoId, { kind: "error", message: "La retranscription n'a pas pu être mise en file. Relancez-la depuis la médiathèque." }).catch(
      () => undefined,
    );
    if (!safe) throw err;
  }
}

/** Nettoyage à la suppression d'une vidéo (audio temporaire + retranscription). */
export async function deleteTranscriptionData(videoId: string): Promise<void> {
  await bucket().file(storagePaths.transcriptionAudio(videoId)).delete({ ignoreNotFound: true });
  await db.doc(paths.transcript(videoId)).delete();
}

/* ───────────────────────────── Tâche transcribeVideo ───────────────────────────── */

/** Message d'erreur lisible + caractère définitif (inutile de réessayer). */
function describeError(err: unknown): { message: string; permanent: boolean } {
  const code = (err as { code?: number }).code;
  const raw = String((err as Error)?.message ?? err).slice(0, 300);
  if (code === 7 || /PERMISSION_DENIED|has not been used|is disabled/i.test(raw)) {
    return {
      message:
        "Accès refusé par Speech-to-Text : activez l'API et accordez le rôle « Cloud Speech Client » au compte de service des Functions (voir docs/VIDEO_PIPELINE.md).",
      permanent: true,
    };
  }
  if (code === 3 || /INVALID_ARGUMENT|not supported|unsupported/i.test(raw)) {
    return {
      message: `Requête refusée par Speech-to-Text (modèle « ${SPEECH_MODEL.value()} », région « ${SPEECH_LOCATION.value()} ») : ${raw}`,
      permanent: true,
    };
  }
  return { message: `La retranscription a échoué : ${raw}`, permanent: err instanceof SpeechOperationError };
}

export const transcribeVideo = onTaskDispatched<{ videoId: string }>(
  {
    region: FUNCTIONS_REGION,
    retryConfig: { maxAttempts: TRANSCRIBE_MAX_ATTEMPTS, minBackoffSeconds: 60 },
    rateLimits: { maxConcurrentDispatches: 4 },
    timeoutSeconds: TRANSCRIBE_TIMEOUT_SEC,
    memory: "1GiB",
    maxInstances: 4,
  },
  async (req) => {
    const videoId = String(req.data?.videoId ?? "");
    if (!ID_RE.test(videoId)) {
      logger.error("Tâche de retranscription invalide", { data: req.data });
      return;
    }
    const video = (await db.doc(paths.video(videoId)).get()).data() as Video | undefined;
    if (!video) {
      logger.warn("Vidéo supprimée avant la retranscription", { videoId });
      return;
    }
    const disabled = transcriptionDisabledReason();
    if (disabled) {
      // On conserve le FLAC : la retranscription pourra être relancée une fois activée.
      await updateJob(videoId, { kind: "error", message: disabled });
      return;
    }
    const audioPath = storagePaths.transcriptionAudio(videoId);
    const audio = bucket().file(audioPath);
    const [exists] = await audio.exists();
    if (!exists) {
      await updateJob(videoId, {
        kind: "error",
        message: "Fichier audio introuvable : renvoyez la vidéo ou importez un fichier de sous-titres (.vtt ou .srt).",
      });
      return;
    }

    const ref = db.doc(paths.transcript(videoId));
    const isFinalAttempt = req.retryCount >= TRANSCRIBE_MAX_ATTEMPTS - 1;
    const location = SPEECH_LOCATION.value().trim() || "europe-west4";
    const model = SPEECH_MODEL.value().trim() || "chirp_2";
    let operation = ((await ref.get()).data() as Transcript | undefined)?.job?.operation;
    let progressWrites: Promise<unknown> = Promise.resolve();

    try {
      if (!operation) {
        const wordTimestamps = !(model.startsWith("chirp_3") && (video.durationSec ?? 0) > CHIRP3_WORD_TS_MAX_SEC);
        operation = await startBatchRecognize({ location, model, language: LANGUAGE, gcsUri: `gs://${audio.bucket.name}/${audioPath}`, wordTimestamps });
        await updateJob(videoId, { kind: "processing", operation });
        logger.info("Retranscription lancée", { videoId, operation, model, location, wordTimestamps });
      }
      // Progression : écritures sérialisées et attendues avant l'écriture finale (sinon un job périmé pourrait réapparaître).
      let lastPct = -10;
      const results = await waitBatchRecognize(location, operation, Date.now() + (TRANSCRIBE_TIMEOUT_SEC - 90) * 1000, (pct) => {
        if (pct - lastPct < 10) return;
        lastPct = pct;
        const op = operation!;
        progressWrites = progressWrites.then(() => updateJob(videoId, { kind: "processing", operation: op, progress: Math.round(pct) })).catch(() => undefined);
      });
      await progressWrites;
      if (results === null) throw new Error("Retranscription toujours en cours : suivi repris au prochain essai.");

      const segments = segmentWords(wordsFromResults(results));
      if (!segments.length) throw new SpeechOperationError("Aucune parole détectée dans l'audio.");

      await db.runTransaction(async (tx) => {
        const t = (await tx.get(ref)).data() as Transcript | undefined;
        const common = { job: null, autoError: FieldValue.delete(), engine: `${model} @ ${location}`, updatedAt: FieldValue.serverTimestamp() };
        if (t?.edited) {
          tx.set(ref, { ...common, autoSegments: segments, autoUpdatedAt: FieldValue.serverTimestamp() }, { merge: true });
        } else {
          tx.set(
            ref,
            {
              ...common,
              status: "ready",
              language: LANGUAGE,
              segments,
              edited: false,
              error: FieldValue.delete(),
              autoSegments: FieldValue.delete(),
              autoUpdatedAt: FieldValue.delete(),
            },
            { merge: true },
          );
        }
      });
      await audio.delete({ ignoreNotFound: true });
      logger.info("Retranscription prête", { videoId, segments: segments.length });
    } catch (err) {
      await progressWrites;
      const { message, permanent } = describeError(err);
      logger.error("Échec de la retranscription", { videoId, attempt: req.retryCount + 1, operation, err: String(err).slice(0, 2000) });
      if (permanent || isFinalAttempt) {
        await updateJob(videoId, { kind: "error", message }).catch(() => undefined);
        return; // on clôt la tâche ; le FLAC est conservé pour une relance manuelle
      }
      throw err; // Cloud Tasks réessaiera (et reprendra l'opération en cours si elle existe)
    }
  },
);

/* ───────────────────────────── Callables admin ───────────────────────────── */

export const adminTranscribeVideo = callable("adminTranscribeVideo", { role: "admin" }, async ({ videoId }, ctx) => {
  const video = (await db.doc(paths.video(videoId)).get()).data() as Video | undefined;
  if (!video) throw new HttpsError("not-found", "Vidéo introuvable.");
  if (video.status === "uploaded" || video.status === "processing") {
    throw new HttpsError("failed-precondition", "Encodage en cours : la retranscription démarrera automatiquement ensuite.");
  }
  const disabled = transcriptionDisabledReason();
  if (disabled) throw new HttpsError("failed-precondition", disabled);

  const t = (await db.doc(paths.transcript(videoId)).get()).data() as Transcript | undefined;
  const startedAt = t?.job?.startedAt?.toMillis?.() ?? 0;
  if (t?.job && Date.now() - startedAt < JOB_STALE_MS) {
    throw new HttpsError("failed-precondition", "Une retranscription est déjà en cours pour cette vidéo.");
  }
  const [exists] = await bucket().file(storagePaths.transcriptionAudio(videoId)).exists();
  if (!exists) {
    throw new HttpsError(
      "failed-precondition",
      "L'audio de cette vidéo n'est plus disponible (il est supprimé après une retranscription réussie). Importez un fichier de sous-titres (.vtt ou .srt), ou renvoyez la vidéo pour la ré-encoder.",
    );
  }
  await enqueueTranscription(videoId, false);
  await audit(ctx.uid, "transcript.relaunch", paths.transcript(videoId), { edited: t?.edited === true });
  return { queued: true };
});

/** Taille max sérialisée (le document Firestore est limité à 1 Mio, autoSegments compris). */
const MAX_TRANSCRIPT_BYTES = 700_000;

export const adminSaveTranscript = callable("adminSaveTranscript", { role: "admin" }, async ({ videoId, language, segments, dropAuto }, ctx) => {
  const videoSnap = await db.doc(paths.video(videoId)).get();
  if (!videoSnap.exists) throw new HttpsError("not-found", "Vidéo introuvable.");
  const sorted = [...segments]
    .map((s) => ({ start: Math.round(s.start * 1000) / 1000, end: Math.round(s.end * 1000) / 1000, text: s.text }))
    .sort((a, b) => a.start - b.start);
  if (Buffer.byteLength(JSON.stringify(sorted)) > MAX_TRANSCRIPT_BYTES) {
    throw new HttpsError("invalid-argument", "Retranscription trop volumineuse : découpez la vidéo en plusieurs leçons.");
  }
  await db.doc(paths.transcript(videoId)).set(
    {
      status: "ready",
      language,
      segments: sorted,
      edited: true,
      error: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
      ...(dropAuto ? { autoSegments: FieldValue.delete(), autoUpdatedAt: FieldValue.delete(), autoError: FieldValue.delete() } : {}),
    },
    { merge: true },
  );
  await audit(ctx.uid, "transcript.edit", paths.transcript(videoId), { segments: sorted.length, dropAuto });
  return { ok: true, segments: sorted.length };
});

export const adminProposeCues = callable("adminProposeCues", { role: "admin" }, async ({ courseId, lessonId, apply }, ctx) => {
  const lessonRef = db.doc(paths.lesson(courseId, lessonId));
  const lesson = (await lessonRef.get()).data() as Lesson | undefined;
  if (!lesson) throw new HttpsError("not-found", "Leçon introuvable.");
  if (!lesson.videoId) throw new HttpsError("failed-precondition", "Cette leçon n'a pas de vidéo associée.");

  const [transcriptSnap, slidesSnap] = await Promise.all([
    db.doc(paths.transcript(lesson.videoId)).get(),
    db.collection(paths.slides(courseId, lessonId)).orderBy("order").get(),
  ]);
  const segments = (transcriptSnap.data() as Transcript | undefined)?.segments ?? [];
  if (!segments.length) {
    throw new HttpsError(
      "failed-precondition",
      "Aucune retranscription disponible pour cette vidéo : lancez la retranscription ou importez des sous-titres.",
    );
  }
  // Index des cues = position parmi les slides visibles, dans l'ordre du deck.
  const slides = slidesSnap.docs.map((d) => d.data() as Partial<Slide>).filter((s) => s.hidden !== true);
  if (!slides.length) throw new HttpsError("failed-precondition", "Ce support ne contient aucune slide visible.");
  if (!slides.some((s) => (s.notes ?? "").trim())) {
    throw new HttpsError("failed-precondition", "Aucune slide n'a de script (notes) : impossible d'aligner le support sur la vidéo.");
  }

  const result = alignSlides(
    slides.map((s) => ({ notes: s.notes ?? "", steps: slideStepCount({ elements: s.elements ?? [] }) })),
    segments,
  );
  if (apply) {
    if (!result.cues.length) throw new HttpsError("failed-precondition", "Aucune slide n'a pu être alignée : rien à appliquer.");
    await lessonRef.update({ cues: result.cues });
    await audit(ctx.uid, "lesson.cues.propose", paths.lesson(courseId, lessonId), {
      cues: result.cues.length,
      unmatched: result.slides.filter((s) => s.start === null).map((s) => s.slide),
    });
  }
  return { cues: result.cues, slides: result.slides, applied: apply };
});
