/**
 * Phase 6 — DRM : « Réencoder avec DRM » = remplacer la source d'une vidéo existante.
 * La source brute est supprimée après chaque encodage : il faut renvoyer le fichier d'origine.
 * Le videoId est conservé, donc les leçons liées restent liées. La vidéo actuelle reste lisible
 * jusqu'à la fin de l'envoi, puis indisponible pendant l'encodage (≈ 0,5 à 1× sa durée).
 */
import { ref, uploadBytesResumable, type UploadTask } from "firebase/storage";
import { Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DrmStatus, VideoProtection } from "@shared/drm";
import { LIMITS } from "@shared/constants";
import type { Video } from "@shared/models";
import { callFn, errorMessage } from "~/lib/api";
import { storage } from "~/lib/firebase";
import type { WithId } from "~/lib/firestore-hooks";
import { Alert, Button, Field, Spinner } from "~/components/ui";
import { formatBytes, Modal, Progress, useToast } from "./ui";

export function VideoReencodeDialog({ video, onClose }: { video: WithId<Video>; onClose: () => void }) {
  const [status, setStatus] = useState<DrmStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [protection, setProtection] = useState<VideoProtection>("drm");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "starting" | "uploading">("idle");
  const [pct, setPct] = useState(0);
  const task = useRef<UploadTask | null>(null);
  const toast = useToast();

  const drmReady = !!status?.licensingReady && !!status?.packagingReady;

  useEffect(() => {
    let alive = true;
    callFn("adminDrmStatus", {})
      .then((s) => {
        if (!alive) return;
        setStatus(s);
        if (!(s.licensingReady && s.packagingReady)) setProtection("aes128");
      })
      .catch((err) => alive && setStatusError(errorMessage(err)));
    return () => {
      alive = false;
      task.current?.cancel();
    };
  }, []);

  const start = async () => {
    setError(null);
    if (!file) return setError("Choisissez le fichier vidéo d'origine.");
    if (file.type && !file.type.startsWith("video/")) return setError("Ce fichier n'est pas une vidéo reconnue (MP4 recommandé).");
    if (file.size > LIMITS.videoMaxBytes) return setError(`Fichier trop volumineux : ${formatBytes(LIMITS.videoMaxBytes)} maximum.`);
    setPhase("starting");
    try {
      const { uploadPath } = await callFn("adminReencodeVideo", { videoId: video.id, protection });
      const up = uploadBytesResumable(ref(storage(), uploadPath), file, { contentType: file.type || "video/mp4" });
      task.current = up;
      setPhase("uploading");
      up.on(
        "state_changed",
        (s) => setPct(s.totalBytes ? (s.bytesTransferred / s.totalBytes) * 100 : 0),
        (err) => {
          task.current = null;
          setPhase("idle");
          if ((err as { code?: string }).code !== "storage/canceled") setError("L'envoi a échoué. Vérifiez votre connexion puis réessayez.");
        },
        () => {
          task.current = null;
          toast.success("Fichier envoyé : le réencodage démarre automatiquement.");
          onClose();
        },
      );
    } catch (err) {
      setPhase("idle");
      setError(errorMessage(err));
    }
  };

  const busy = phase !== "idle";
  return (
    <Modal
      open
      onClose={() => (busy ? undefined : onClose())}
      title={`Réencoder « ${video.title} »`}
      description="Le fichier source est supprimé après chaque encodage : renvoyez le fichier d'origine. Les leçons qui utilisent cette vidéo restent liées."
      footer={
        <>
          {phase === "uploading" ? (
            <Button variant="ghost" onClick={() => task.current?.cancel()}>
              <X className="size-4" aria-hidden /> Annuler l'envoi
            </Button>
          ) : (
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Fermer
            </Button>
          )}
          <Button onClick={start} loading={phase === "starting"} disabled={busy || !file}>
            <Upload className="size-4" aria-hidden /> Envoyer et réencoder
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {error && <Alert tone="error">{error}</Alert>}
        {statusError && <Alert tone="warning">État du DRM indisponible : {statusError}</Alert>}
        {!status && !statusError ? (
          <Spinner />
        ) : (
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="mb-1 font-medium text-ink-900">Protection</legend>
            <label className="flex items-start gap-2">
              <input type="radio" name="protection" checked={protection === "drm"} onChange={() => setProtection("drm")} disabled={!drmReady} className="mt-1" />
              <span>
                <span className="font-medium">DRM multi-DRM (Widevine, PlayReady, FairPlay)</span>
                <span className="block text-ink-500">
                  Écran noir lors d'un enregistrement là où le DRM matériel est disponible (Safari, Edge sous Windows, Android…).
                  {!drmReady && " Indisponible : configurez d'abord le fournisseur (Réglages → DRM)."}
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input type="radio" name="protection" checked={protection === "aes128"} onChange={() => setProtection("aes128")} className="mt-1" />
              <span>
                <span className="font-medium">HLS chiffré AES-128 (historique)</span>
                <span className="block text-ink-500">Lecture partout, sans écran noir : filigrane nominatif uniquement.</span>
              </span>
            </label>
          </fieldset>
        )}
        <Field label="Fichier d'origine" htmlFor="reencode-file" hint={file ? `${file.name} — ${formatBytes(file.size)}` : undefined}>
          <input
            id="reencode-file"
            type="file"
            accept="video/*"
            disabled={busy}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-ink-700 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-900 file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-white hover:file:bg-ink-800 disabled:opacity-60"
          />
        </Field>
        {phase === "uploading" && (
          <div className="space-y-1">
            <p className="font-medium">Envoi en cours — {Math.floor(pct)} %</p>
            <Progress value={pct} />
            <p className="text-xs text-ink-500">Gardez cette fenêtre ouverte. La vidéo actuelle reste lisible jusqu'à la fin de l'envoi, puis pendant l'encodage elle est indisponible.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
