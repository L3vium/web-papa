/**
 * Client Google Cloud Speech-to-Text v2 (BatchRecognize, modèles Chirp) — voir docs/VIDEO_PIPELINE.md.
 * Authentification : identifiants par défaut du compte de service des Functions (rôle roles/speech.client).
 */
import { v2, type protos } from "@google-cloud/speech";
import type { RecognitionResultLike } from "./speechSegments";

type BatchRecognizeResponse = protos.google.cloud.speech.v2.IBatchRecognizeResponse;

const clients = new Map<string, v2.SpeechClient>();

/** Un client par région : l'API v2 exige le point de terminaison régional (`{region}-speech.googleapis.com`). */
function client(location: string): v2.SpeechClient {
  let c = clients.get(location);
  if (!c) {
    const apiEndpoint = location === "global" ? "speech.googleapis.com" : `${location}-speech.googleapis.com`;
    c = new v2.SpeechClient({ apiEndpoint });
    clients.set(location, c);
  }
  return c;
}

export interface BatchJob {
  location: string;
  model: string;
  language: string;
  /** gs://bucket/objet */
  gcsUri: string;
  wordTimestamps: boolean;
}

/** Erreur définitive renvoyée par l'opération Speech (inutile de relancer la même opération). */
export class SpeechOperationError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
    this.name = "SpeechOperationError";
  }
}

/** Lance une reconnaissance par lot (réponse inline) et renvoie le nom de l'opération longue. */
export async function startBatchRecognize(job: BatchJob): Promise<string> {
  const c = client(job.location);
  const projectId = await c.getProjectId();
  const [operation] = await c.batchRecognize({
    recognizer: `projects/${projectId}/locations/${job.location}/recognizers/_`,
    config: {
      autoDecodingConfig: {},
      model: job.model,
      languageCodes: [job.language],
      features: { enableWordTimeOffsets: job.wordTimestamps, enableAutomaticPunctuation: true },
    },
    files: [{ uri: job.gcsUri }],
    recognitionOutputConfig: { inlineResponseConfig: {} },
  });
  if (!operation.name) throw new Error("Speech-to-Text n'a pas renvoyé d'identifiant d'opération.");
  return operation.name;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Suit l'opération jusqu'à `deadline` (epoch ms). Renvoie les résultats de reconnaissance,
 * ou `null` si l'opération tourne encore à l'échéance (la tâche sera réessayée et reprendra le suivi).
 */
export async function waitBatchRecognize(
  location: string,
  operationName: string,
  deadline: number,
  onProgress?: (percent: number) => void,
): Promise<RecognitionResultLike[] | null> {
  const c = client(location);
  let delay = 5_000;
  for (;;) {
    const op = await c.checkBatchRecognizeProgress(operationName);
    if (op.done) {
      if (op.error) {
        const e = op.error as { message?: string; code?: number };
        throw new SpeechOperationError(e.message || "Opération Speech-to-Text en échec.", e.code);
      }
      const response = op.result as BatchRecognizeResponse | null;
      const file = Object.values(response?.results ?? {})[0];
      if (!file) throw new SpeechOperationError("Réponse Speech-to-Text vide.");
      if (file.error?.code) throw new SpeechOperationError(file.error.message || "Fichier audio refusé par Speech-to-Text.", file.error.code);
      const transcript = file.inlineResult?.transcript ?? file.transcript;
      return (transcript?.results ?? []) as RecognitionResultLike[];
    }
    const pct = (op.metadata as { progressPercent?: number } | null)?.progressPercent;
    if (typeof pct === "number") onProgress?.(pct);
    if (Date.now() + delay > deadline) return null;
    await sleep(delay);
    delay = Math.min(30_000, Math.round(delay * 1.5));
  }
}
