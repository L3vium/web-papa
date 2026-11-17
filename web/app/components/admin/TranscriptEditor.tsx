/**
 * Phase 5 — retranscription : panneau admin par vidéo (statut, relance, éditeur de segments,
 * import .vtt/.srt, export .vtt). L'enregistrement passe par adminSaveTranscript (edited: true).
 */
import { Download, Merge, Plus, RefreshCw, Save, Scissors, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { paths, type Transcript, type TranscriptSegment, type Video } from "@shared/models";
import { parseSubtitles, parseTimestamp, segmentsToVtt } from "@shared/transcript";
import { callFn } from "~/lib/api";
import { useDocument, type WithId } from "~/lib/firestore-hooks";
import { Alert, Badge, Button, Spinner, cx, timeAgo } from "~/components/ui";
import { IconButton, Modal, Progress, slugify, useAction, useConfirm, useToast } from "./ui";

interface Row {
  key: string;
  start: string;
  end: string;
  text: string;
}

const STATUS: Record<Transcript["status"], { label: string; tone: "neutral" | "brand" | "gold" | "red" }> = {
  pending: { label: "En file d'attente", tone: "gold" },
  processing: { label: "Retranscription en cours", tone: "gold" },
  ready: { label: "Prête", tone: "brand" },
  error: { label: "Erreur", tone: "red" },
};

/** 83.5 → "1:23.50" (minutes:secondes.centièmes). */
export function formatClock(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, "0")}`;
}

/** "1:23.5", "01:02:03,4" ou "83.5" → secondes ; NaN si invalide. */
export function parseClock(raw: string): number {
  const v = raw.trim().replace(",", ".");
  if (/^\d+(\.\d+)?$/.test(v)) return Number(v);
  return parseTimestamp(v);
}

let keySeq = 0;
const newKey = () => `r${++keySeq}`;
const toRows = (segs: TranscriptSegment[]): Row[] => segs.map((s) => ({ key: newKey(), start: formatClock(s.start), end: formatClock(s.end), text: s.text }));

interface RowCheck {
  error?: string;
  warning?: string;
  seg?: TranscriptSegment;
}

function checkRows(rows: Row[]): RowCheck[] {
  let prevEnd = -Infinity;
  return rows.map((r) => {
    const start = parseClock(r.start);
    const end = parseClock(r.end);
    const text = r.text.trim();
    let out: RowCheck;
    if (!Number.isFinite(start) || !Number.isFinite(end)) out = { error: "Horodatage invalide (format m:ss.cc)." };
    else if (end <= start) out = { error: "La fin doit être après le début." };
    else if (!text) out = { error: "Texte vide." };
    else if (text.length > 2000) out = { error: "Texte trop long (2 000 caractères max)." };
    else out = { seg: { start, end, text }, warning: start < prevEnd - 0.01 ? "Chevauche le segment précédent." : undefined };
    if (Number.isFinite(end)) prevEnd = Math.max(prevEnd, end);
    return out;
  });
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TranscriptEditor({ video, open, onClose }: { video: WithId<Video>; open: boolean; onClose: () => void }) {
  const transcript = useDocument<Transcript>(open ? paths.transcript(video.id) : null);
  const t = transcript.data;
  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState(false);
  const [dropAuto, setDropAuto] = useState(false);
  const textareas = useRef(new Map<string, HTMLTextAreaElement>());
  const fileInput = useRef<HTMLInputElement>(null);
  const { run, isPending } = useAction();
  const confirm = useConfirm();
  const toast = useToast();

  // Tant qu'il n'y a pas de modification locale, l'éditeur suit la version enregistrée (temps réel).
  useEffect(() => {
    if (!dirty) setRows(toRows(t?.segments ?? []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t?.segments, dirty]);
  useEffect(() => {
    if (!open) {
      setDirty(false);
      setDropAuto(false);
    }
  }, [open]);

  const checks = useMemo(() => checkRows(rows), [rows]);
  const errorCount = checks.filter((c) => c.error).length;
  const validSegments = checks.flatMap((c) => (c.seg ? [c.seg] : []));

  const edit = (next: Row[]) => {
    setRows(next);
    setDirty(true);
  };
  const update = (key: string, patch: Partial<Row>) => edit(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const split = (i: number) => {
    const r = rows[i]!;
    const el = textareas.current.get(r.key);
    const text = r.text;
    let pos = el && el.selectionStart > 0 && el.selectionStart < text.length ? el.selectionStart : Math.floor(text.length / 2);
    // Jamais au milieu d'un mot : on recule jusqu'à l'espace précédent (ou on avance au suivant).
    const back = text.lastIndexOf(" ", pos);
    const fwd = text.indexOf(" ", pos);
    pos = back > 0 ? back : fwd > 0 ? fwd : -1;
    if (pos <= 0) {
      toast.error("Placez le curseur entre deux mots pour couper ce segment.");
      return;
    }
    const start = parseClock(r.start);
    const end = parseClock(r.end);
    const mid = Number.isFinite(start) && Number.isFinite(end) && end > start ? start + ((end - start) * pos) / text.length : NaN;
    const midStr = Number.isFinite(mid) ? formatClock(mid) : r.end;
    edit([
      ...rows.slice(0, i),
      { ...r, end: midStr, text: text.slice(0, pos).trim() },
      { key: newKey(), start: midStr, end: r.end, text: text.slice(pos).trim() },
      ...rows.slice(i + 1),
    ]);
  };

  const mergeNext = (i: number) => {
    const a = rows[i]!;
    const b = rows[i + 1];
    if (!b) return;
    edit([...rows.slice(0, i), { ...a, end: b.end, text: `${a.text.trim()} ${b.text.trim()}`.trim() }, ...rows.slice(i + 2)]);
  };

  const insertAfter = (i: number) => {
    const prev = rows[i];
    const next = rows[i + 1];
    const start = prev ? parseClock(prev.end) : 0;
    const s = Number.isFinite(start) ? start : 0;
    const nextStart = next ? parseClock(next.start) : NaN;
    const e = Number.isFinite(nextStart) && nextStart > s ? Math.min(nextStart, s + 4) : s + 3;
    const row = { key: newKey(), start: formatClock(s), end: formatClock(e), text: "" };
    edit([...rows.slice(0, i + 1), row, ...rows.slice(i + 1)]);
    setTimeout(() => textareas.current.get(row.key)?.focus(), 0);
  };

  const remove = (i: number) => edit(rows.filter((_, k) => k !== i));

  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Fichier trop volumineux (5 Mo maximum).");
      return;
    }
    const segs = parseSubtitles(await file.text());
    if (!segs.length) {
      toast.error("Aucun sous-titre reconnu dans ce fichier (.vtt ou .srt attendu).");
      return;
    }
    if (rows.length) {
      const ok = await confirm({
        title: "Remplacer la retranscription ?",
        message: `Le fichier « ${file.name} » contient ${segs.length} segments. Ils remplaceront le texte affiché (rien n'est enregistré avant « Enregistrer »).`,
        confirmLabel: "Remplacer",
        tone: "primary",
      });
      if (!ok) return;
    }
    edit(toRows(segs));
    toast.success(`${segs.length} segments importés. Vérifiez puis enregistrez.`);
  };

  const save = () =>
    run(
      async () => {
        await callFn("adminSaveTranscript", { videoId: video.id, language: t?.language ?? "fr-FR", segments: validSegments, dropAuto });
        setDirty(false);
        setDropAuto(false);
      },
      "Retranscription enregistrée.",
      "save",
    );

  const relaunch = async () => {
    const ok = await confirm({
      title: "Relancer la retranscription automatique ?",
      message: t?.edited
        ? "Votre version corrigée est conservée : le nouveau résultat vous sera proposé à côté, sans rien écraser."
        : "Le texte actuel sera remplacé par le nouveau résultat automatique.",
      confirmLabel: "Relancer",
      tone: "primary",
    });
    if (ok) await run(() => callFn("adminTranscribeVideo", { videoId: video.id }), "Retranscription mise en file.", "relaunch");
  };

  const loadAuto = () => {
    if (!t?.autoSegments) return;
    edit(toRows(t.autoSegments));
    setDropAuto(true);
    toast.success("Version automatique chargée dans l'éditeur. Enregistrez pour la publier.");
  };
  const ignoreAuto = () =>
    run(
      () => callFn("adminSaveTranscript", { videoId: video.id, language: t?.language ?? "fr-FR", segments: t?.segments ?? [], dropAuto: true }),
      "Version automatique ignorée.",
      "ignore",
    );

  const close = async () => {
    if (dirty && !(await confirm({ title: "Abandonner les modifications ?", message: "Les modifications non enregistrées seront perdues.", confirmLabel: "Abandonner" }))) return;
    onClose();
  };

  const status = t ? STATUS[t.status] : null;
  const job = t?.job;

  return (
    <Modal
      open={open}
      onClose={close}
      size="xl"
      title={`Retranscription — ${video.title}`}
      description="Texte affiché aux élèves sous la vidéo et en sous-titres. Toute correction enregistrée est protégée : une nouvelle retranscription automatique ne l'écrasera pas."
      footer={
        <>
          {errorCount > 0 && (
            <p className="mr-auto self-center text-sm text-red-700" role="status">
              {errorCount} segment{errorCount > 1 ? "s" : ""} à corriger avant d'enregistrer.
            </p>
          )}
          <Button variant="secondary" size="sm" onClick={close}>
            Fermer
          </Button>
          <Button size="sm" onClick={save} loading={isPending("save")} disabled={!dirty || errorCount > 0}>
            <Save className="size-4" aria-hidden />
            Enregistrer
          </Button>
        </>
      }
    >
      {transcript.loading ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
            {status ? <Badge tone={status.tone}>{status.label}</Badge> : <Badge>Aucune retranscription</Badge>}
            {t?.edited && <Badge tone="dark">Corrigée à la main</Badge>}
            {job && (
              <Badge tone="gold">
                {job.state === "pending" ? "Nouvelle retranscription en file" : "Retranscription automatique en cours"}
                {typeof job.progress === "number" && ` ${job.progress} %`}
              </Badge>
            )}
            {t?.updatedAt && <span className="text-ink-500">Mise à jour {timeAgo(t.updatedAt)}</span>}
            {t?.engine && <span className="text-xs text-ink-400">({t.engine})</span>}
          </div>
          {job?.state === "processing" && typeof job.progress === "number" && <Progress value={job.progress} className="h-1.5" />}
          {t?.status === "error" && t.error && <Alert tone="error">{t.error}</Alert>}
          {t?.autoError && <Alert tone="warning">Dernière retranscription automatique : {t.autoError}</Alert>}
          {t?.autoSegments && t.autoSegments.length > 0 && (
            <Alert tone="info">
              <p>
                Une nouvelle retranscription automatique est disponible ({t.autoSegments.length} segments). Votre version corrigée n'a pas été
                modifiée.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={loadAuto}>
                  Charger dans l'éditeur
                </Button>
                <Button size="sm" variant="ghost" onClick={ignoreAuto} loading={isPending("ignore")}>
                  Ignorer cette version
                </Button>
              </div>
            </Alert>
          )}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={relaunch} loading={isPending("relaunch")} disabled={!!job || video.status !== "ready"}>
              <RefreshCw className="size-4" aria-hidden />
              Relancer la retranscription
            </Button>
            <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()}>
              <Upload className="size-4" aria-hidden />
              Importer .vtt / .srt
            </Button>
            <input ref={fileInput} type="file" accept=".vtt,.srt,text/vtt,application/x-subrip" className="sr-only" tabIndex={-1} aria-hidden onChange={onImport} />
            <Button
              size="sm"
              variant="secondary"
              disabled={!validSegments.length}
              onClick={() => download(`${slugify(video.title) || video.id}.vtt`, segmentsToVtt(validSegments), "text/vtt;charset=utf-8")}
            >
              <Download className="size-4" aria-hidden />
              Exporter .vtt
            </Button>
            <Button size="sm" variant="ghost" onClick={() => insertAfter(rows.length - 1)}>
              <Plus className="size-4" aria-hidden />
              Ajouter un segment
            </Button>
          </div>
          <p className="text-xs text-ink-500">
            Horodatages au format minutes:secondes (ex. 1:23.50). « Couper » sépare le segment à l'emplacement du curseur dans le texte. La relance
            automatique n'est possible que tant que l'audio extrait est conservé (jusqu'à la première retranscription réussie).
          </p>

          {rows.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink-200 px-4 py-8 text-center text-sm text-ink-500">
              Aucun segment. Lancez la retranscription automatique, importez un fichier de sous-titres ou ajoutez un segment.
            </p>
          ) : (
            <ol className="space-y-2">
              {rows.map((r, i) => {
                const c = checks[i]!;
                const n = i + 1;
                return (
                  <li key={r.key} className={cx("rounded-xl p-3 ring-1", c.error ? "bg-red-50/50 ring-red-200" : "ring-ink-100")}>
                    <fieldset>
                      <legend className="sr-only">Segment {n}</legend>
                      <div className="flex flex-wrap items-start gap-2">
                        <span className="mt-2 w-8 text-right text-xs tabular-nums text-ink-400" aria-hidden>
                          {n}
                        </span>
                        <input
                          value={r.start}
                          onChange={(e) => update(r.key, { start: e.target.value })}
                          aria-label={`Début du segment ${n}`}
                          inputMode="decimal"
                          className="w-24 rounded-lg border-0 px-2 py-1.5 font-mono text-xs ring-1 ring-inset ring-ink-200 focus:ring-2 focus:ring-brand-500"
                        />
                        <span className="mt-1.5 text-ink-400" aria-hidden>
                          →
                        </span>
                        <input
                          value={r.end}
                          onChange={(e) => update(r.key, { end: e.target.value })}
                          aria-label={`Fin du segment ${n}`}
                          inputMode="decimal"
                          className="w-24 rounded-lg border-0 px-2 py-1.5 font-mono text-xs ring-1 ring-inset ring-ink-200 focus:ring-2 focus:ring-brand-500"
                        />
                        <textarea
                          ref={(el) => {
                            if (el) textareas.current.set(r.key, el);
                            else textareas.current.delete(r.key);
                          }}
                          value={r.text}
                          onChange={(e) => update(r.key, { text: e.target.value })}
                          aria-label={`Texte du segment ${n}`}
                          aria-invalid={!!c.error}
                          rows={2}
                          className="block min-w-56 flex-1 rounded-lg border-0 px-3 py-1.5 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 focus:ring-2 focus:ring-inset focus:ring-brand-500"
                        />
                        <div className="flex">
                          <IconButton label={`Couper le segment ${n} au curseur`} onClick={() => split(i)}>
                            <Scissors className="size-4" />
                          </IconButton>
                          <IconButton label={`Fusionner le segment ${n} avec le suivant`} onClick={() => mergeNext(i)} disabled={i === rows.length - 1}>
                            <Merge className="size-4" />
                          </IconButton>
                          <IconButton label={`Insérer un segment après le ${n}`} onClick={() => insertAfter(i)}>
                            <Plus className="size-4" />
                          </IconButton>
                          <IconButton label={`Supprimer le segment ${n}`} tone="danger" onClick={() => remove(i)}>
                            <Trash2 className="size-4" />
                          </IconButton>
                        </div>
                      </div>
                      {(c.error || c.warning) && (
                        <p className={cx("mt-1 pl-10 text-xs", c.error ? "text-red-700" : "text-amber-700")}>{c.error ?? c.warning}</p>
                      )}
                    </fieldset>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </Modal>
  );
}
