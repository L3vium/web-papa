/**
 * Envoi résumable d'une vidéo brute : adminCreateVideo → uploads/raw/{videoId}/source (Storage),
 * puis le pipeline serveur encode en HLS chiffré. Prévient la fermeture/navigation pendant l'envoi.
 */
import { ref, uploadBytesResumable, type UploadTask } from "firebase/storage";
import { Pause, Play, Upload, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useBlocker } from "react-router";
import { LIMITS } from "@shared/constants";
import { callFn } from "~/lib/api";
import { storage } from "~/lib/firebase";
import { Alert, Button, Field, Input } from "~/components/ui";
import { formatBytes, Progress, Section, useConfirm, useToast } from "./ui";

type Phase = "idle" | "creating" | "running" | "paused" | "done";

const VIDEO_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/x-m4v",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  webm: "video/webm",
  avi: "video/x-msvideo",
};
const contentTypeOf = (file: File) =>
  file.type.startsWith("video/") ? file.type : (VIDEO_TYPES[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? "video/mp4");

export function VideoUploader() {
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState({ bytes: 0, total: 0 });
  const [speed, setSpeed] = useState(0);
  const task = useRef<UploadTask | null>(null);
  const videoIdRef = useRef<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const active = phase === "creating" || phase === "running" || phase === "paused";

  // Avertit avant de quitter l'onglet pendant l'envoi.
  useEffect(() => {
    if (!active) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [active]);

  // Avertit avant une navigation interne (SPA).
  const blocker = useBlocker(({ currentLocation, nextLocation }) => active && currentLocation.pathname !== nextLocation.pathname);
  const blockerRef = useRef(blocker);
  blockerRef.current = blocker;
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    void confirm({
      title: "Envoi en cours",
      message: "Quitter cette page interrompra l'envoi de la vidéo. Continuer ?",
      confirmLabel: "Quitter et annuler l'envoi",
      cancelLabel: "Rester",
    }).then((leave) => {
      const b = blockerRef.current;
      if (b.state !== "blocked") return;
      if (leave) {
        task.current?.cancel();
        b.proceed();
      } else b.reset();
    });
  }, [blocker.state, confirm]);

  // Débit moyen glissant (affichage du temps restant).
  const lastSample = useRef<{ t: number; bytes: number } | null>(null);

  const reset = () => {
    setTitle("");
    setFile(null);
    setPhase("idle");
    setProgress({ bytes: 0, total: 0 });
    setSpeed(0);
    task.current = null;
    videoIdRef.current = null;
    lastSample.current = null;
    if (fileInput.current) fileInput.current.value = "";
  };

  const pickFile = (f: File | undefined) => {
    setError(null);
    if (!f) return setFile(null);
    if (!f.type.startsWith("video/") && !VIDEO_TYPES[f.name.split(".").pop()?.toLowerCase() ?? ""]) {
      setFile(null);
      return setError("Ce fichier n'est pas une vidéo reconnue (MP4 recommandé).");
    }
    if (f.size > LIMITS.videoMaxBytes) {
      setFile(null);
      return setError(`Fichier trop volumineux (${formatBytes(f.size)}) : ${formatBytes(LIMITS.videoMaxBytes)} maximum.`);
    }
    setFile(f);
    if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 140));
  };

  const start = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!file) return setError("Choisissez un fichier vidéo.");
    const t = title.trim();
    if (t.length < 2) return setError("Donnez un titre à la vidéo (2 caractères minimum).");

    setPhase("creating");
    try {
      const { videoId, uploadPath } = await callFn("adminCreateVideo", { title: t });
      videoIdRef.current = videoId;
      const up = uploadBytesResumable(ref(storage(), uploadPath), file, { contentType: contentTypeOf(file) });
      task.current = up;
      setPhase("running");
      up.on(
        "state_changed",
        (s) => {
          setProgress({ bytes: s.bytesTransferred, total: s.totalBytes });
          const now = Date.now();
          const prev = lastSample.current;
          if (!prev) lastSample.current = { t: now, bytes: s.bytesTransferred };
          else if (now - prev.t > 2000) {
            const inst = ((s.bytesTransferred - prev.bytes) / (now - prev.t)) * 1000;
            setSpeed((v) => (v ? v * 0.6 + inst * 0.4 : inst));
            lastSample.current = { t: now, bytes: s.bytesTransferred };
          }
        },
        async (err) => {
          const canceled = (err as { code?: string }).code === "storage/canceled";
          const id = videoIdRef.current;
          reset();
          // Nettoie la fiche vidéo restée « en attente d'envoi ».
          if (id) await callFn("adminDeleteVideo", { videoId: id }).catch(() => {});
          if (canceled) toast.success("Envoi annulé.");
          else setError("L'envoi a échoué. Vérifiez votre connexion puis réessayez.");
        },
        () => {
          setPhase("done");
          toast.success("Vidéo envoyée : l'encodage démarre automatiquement.");
          setTimeout(reset, 1500);
        },
      );
    } catch (err) {
      setPhase("idle");
      toast.error(err);
    }
  };

  const cancel = async () => {
    if (await confirm({ title: "Annuler l'envoi ?", message: "La progression sera perdue.", confirmLabel: "Annuler l'envoi", cancelLabel: "Continuer l'envoi" })) {
      task.current?.cancel();
    }
  };

  const pct = progress.total ? (progress.bytes / progress.total) * 100 : 0;
  const remainingSec = speed > 0 ? (progress.total - progress.bytes) / speed : 0;

  return (
    <Section title="Nouvelle vidéo" description={`Fichier vidéo jusqu'à ${formatBytes(LIMITS.videoMaxBytes)} — MP4 (H.264 + AAC) recommandé.`}>
      <form onSubmit={start} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Titre (interne)" htmlFor="video-title" hint="Sert à retrouver la vidéo lors de l'association à une leçon.">
            <Input id="video-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} disabled={active} />
          </Field>
          <Field label="Fichier" htmlFor="video-file" hint={file ? `${file.name} — ${formatBytes(file.size)}` : undefined}>
            <input
              ref={fileInput}
              id="video-file"
              type="file"
              accept="video/*"
              disabled={active}
              onChange={(e) => pickFile(e.target.files?.[0])}
              className="block w-full text-sm text-ink-700 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-900 file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-white hover:file:bg-ink-800 disabled:opacity-60"
            />
          </Field>
        </div>

        {phase === "idle" || phase === "creating" ? (
          <Button type="submit" loading={phase === "creating"} disabled={!file}>
            <Upload className="size-4" aria-hidden /> Envoyer la vidéo
          </Button>
        ) : (
          <div className="space-y-2 rounded-xl bg-ink-50 p-4 ring-1 ring-inset ring-ink-100">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-medium">
                {phase === "done" ? "Envoi terminé" : phase === "paused" ? "En pause" : "Envoi en cours…"} — {Math.floor(pct)} %
              </span>
              <span className="tabular-nums text-ink-500">
                {formatBytes(progress.bytes)} / {formatBytes(progress.total)}
                {phase === "running" && speed > 0 && ` · ${formatBytes(speed)}/s · ~${Math.max(1, Math.ceil(remainingSec / 60))} min restantes`}
              </span>
            </div>
            <Progress value={pct} />
            {phase !== "done" && (
              <div className="flex flex-wrap gap-2 pt-1">
                {phase === "running" ? (
                  <Button size="sm" variant="secondary" onClick={() => task.current?.pause() && setPhase("paused")}>
                    <Pause className="size-4" aria-hidden /> Pause
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => task.current?.resume() && setPhase("running")}>
                    <Play className="size-4" aria-hidden /> Reprendre
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={cancel}>
                  <X className="size-4" aria-hidden /> Annuler
                </Button>
              </div>
            )}
            <p className="text-xs text-ink-500">Gardez cet onglet ouvert jusqu'à la fin de l'envoi. L'encodage se poursuit ensuite côté serveur.</p>
          </div>
        )}
      </form>
    </Section>
  );
}
