import { collection, orderBy, query } from "firebase/firestore";
import { Copy, Trash2 } from "lucide-react";
import { paths, type Video, type VideoStatus } from "@shared/models";
import { callFn, errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useQuery, type WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, Badge, EmptyState, formatDuration, Spinner, timeAgo } from "~/components/ui";
import { IconButton, PageHeader, Progress, Section, table, useAction, useConfirm, useToast } from "~/components/admin/ui";
import { VideoUploader } from "~/components/admin/VideoUploader";
// Phase 5 — retranscription
import { useState } from "react";
import { Captions } from "lucide-react";
import { TranscriptEditor } from "~/components/admin/TranscriptEditor";
// Phase 6 — DRM
import { ShieldCheck } from "lucide-react";
import { VideoReencodeDialog } from "~/components/admin/VideoReencodeDialog";

export const meta = () => privateMeta("Administration");

const STATUS: Record<VideoStatus, { label: string; tone: "neutral" | "brand" | "gold" | "red" | "dark" }> = {
  awaiting_upload: { label: "En attente d'envoi", tone: "neutral" },
  uploaded: { label: "Reçue — en file d'attente", tone: "gold" },
  processing: { label: "Encodage", tone: "gold" },
  ready: { label: "Prête", tone: "brand" },
  error: { label: "Erreur", tone: "red" },
};

export default function AdminVideos() {
  const videos = useQuery<Video>(() => query(collection(db(), paths.videos()), orderBy("createdAt", "desc")), []);
  const { run, isPending } = useAction();
  const confirm = useConfirm();
  const toast = useToast();
  const [transcriptOf, setTranscriptOf] = useState<WithId<Video> | null>(null); // Phase 5 — retranscription
  const [reencodeOf, setReencodeOf] = useState<WithId<Video> | null>(null); // Phase 6 — DRM

  const remove = async (v: WithId<Video>) => {
    const ok = await confirm({
      title: `Supprimer « ${v.title} » ?`,
      message: "Les fichiers encodés et la clé de chiffrement seront supprimés. Les leçons qui utilisent cette vidéo ne seront plus lisibles.",
      confirmLabel: "Supprimer la vidéo",
    });
    if (ok) await run(() => callFn("adminDeleteVideo", { videoId: v.id }), "Vidéo supprimée.", `rm-${v.id}`);
  };

  const copyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      toast.success("Identifiant copié.");
    } catch {
      toast.error("Copie impossible.");
    }
  };

  return (
    <>
      <PageHeader title="Vidéos" description="Médiathèque des vidéos de cours, encodées en streaming adaptatif chiffré." />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <VideoUploader />
        </div>
        <aside className="rounded-2xl bg-ink-900 p-5 text-sm text-ink-100">
          <h2 className="font-semibold text-white">Comment ça marche</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-ink-200">
            <li>Le fichier brut est envoyé de façon résumable (pause/reprise possibles) vers un espace privé.</li>
            <li>Le serveur l'encode en HLS 480p / 720p, chaque segment étant chiffré AES-128 avec une clé propre à la vidéo.</li>
            <li>Les segments sont publiés sur le CDN ; le fichier brut est supprimé. La clé n'est servie qu'aux ayants droit, avec un filigrane nominatif.</li>
          </ol>
          <h3 className="mt-4 font-semibold text-white">Recommandations</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-200">
            <li>MP4 H.264 + AAC, 1080p ou 720p, 30 i/s.</li>
            <li>Vidéos de 45 min maximum (au-delà, découpez en plusieurs leçons).</li>
            <li>Encodage : compter environ 0,5 à 1× la durée de la vidéo.</li>
          </ul>
        </aside>
      </div>

      <Section title="Médiathèque" className="mt-6" description="Mise à jour en temps réel.">
        {videos.loading ? (
          <Spinner />
        ) : videos.error ? (
          <Alert tone="error">{errorMessage(videos.error)}</Alert>
        ) : videos.data.length === 0 ? (
          <EmptyState title="Aucune vidéo" description="Envoyez votre première vidéo ci-dessus." />
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>Titre</th>
                  <th className={table.th}>Statut</th>
                  <th className={`${table.th} text-right`}>Durée</th>
                  <th className={table.th}>Qualités</th>
                  <th className={table.th}>Protection</th>
                  <th className={table.th}>Ajoutée</th>
                  <th className={table.th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {videos.data.map((v) => {
                  const s = STATUS[v.status] ?? STATUS.error;
                  return (
                    <tr key={v.id}>
                      <td className={table.td}>
                        <p className="font-medium text-ink-900">{v.title}</p>
                        <p className="font-mono text-xs text-ink-400">{v.id}</p>
                      </td>
                      <td className={`${table.td} min-w-48`}>
                        <Badge tone={s.tone}>
                          {s.label}
                          {v.status === "processing" && ` ${Math.round(v.progress ?? 0)} %`}
                        </Badge>
                        {v.status === "processing" && <Progress value={v.progress ?? 0} className="mt-1.5 h-1.5" />}
                        {v.status === "error" && v.error && <p className="mt-1 max-w-xs text-xs text-red-700">{v.error}</p>}
                        {v.status === "awaiting_upload" && Date.now() - (v.createdAt?.toMillis?.() ?? Date.now()) > 6 * 3600_000 && (
                          <p className="mt-1 text-xs text-ink-500">Envoi interrompu ? Supprimez et recommencez.</p>
                        )}
                      </td>
                      <td className={`${table.td} text-right tabular-nums`}>{v.durationSec ? formatDuration(v.durationSec) : "—"}</td>
                      <td className={table.td}>
                        <div className="flex flex-wrap gap-1">
                          {(v.renditions ?? []).map((r) => (
                            <Badge key={r}>{r}</Badge>
                          ))}
                          {!v.renditions?.length && <span className="text-ink-400">—</span>}
                        </div>
                      </td>
                      {/* Phase 6 — DRM */}
                      <td className={table.td}>
                        {v.status !== "ready" ? (
                          <span className="text-ink-400">—</span>
                        ) : v.protection === "drm" ? (
                          <Badge tone="brand">DRM {v.drm?.scheme ?? "cbcs"}</Badge>
                        ) : (
                          <Badge>AES-128</Badge>
                        )}
                        {v.requestedProtection && v.status === "ready" && (
                          <p className="mt-1 text-xs text-ink-500">Remplacement en attente de fichier ({v.requestedProtection === "drm" ? "DRM" : "AES-128"})</p>
                        )}
                      </td>
                      <td className={`${table.td} whitespace-nowrap text-ink-600`}>{timeAgo(v.createdAt)}</td>
                      <td className={`${table.td} text-right`}>
                        <div className="flex justify-end">
                          {/* Phase 5 — retranscription */}
                          <IconButton label={`Retranscription de ${v.title}`} onClick={() => setTranscriptOf(v)}>
                            <Captions className="size-4" />
                          </IconButton>
                          {/* Phase 6 — DRM */}
                          <IconButton
                            label={v.protection === "drm" ? `Remplacer la source de ${v.title}` : `Réencoder avec DRM : ${v.title}`}
                            onClick={() => setReencodeOf(v)}
                            disabled={v.status === "processing" || v.status === "uploaded"}
                          >
                            <ShieldCheck className="size-4" />
                          </IconButton>
                          <IconButton label="Copier l'identifiant" onClick={() => copyId(v.id)}>
                            <Copy className="size-4" />
                          </IconButton>
                          <IconButton label={`Supprimer ${v.title}`} tone="danger" onClick={() => remove(v)} disabled={isPending(`rm-${v.id}`)}>
                            <Trash2 className="size-4" />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      {/* Phase 5 — retranscription */}
      {transcriptOf && <TranscriptEditor video={transcriptOf} open onClose={() => setTranscriptOf(null)} />}
      {/* Phase 6 — DRM */}
      {reencodeOf && <VideoReencodeDialog video={reencodeOf} onClose={() => setReencodeOf(null)} />}
    </>
  );
}
