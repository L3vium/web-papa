/**
 * Phase 2 — éditeur : import d'une présentation PowerPoint — choix du fichier et du mode (ajouter / remplacer),
 * progression, puis rapport d'import (ce qui a été converti, ce qui n'a pas pu l'être).
 */
import { CircleAlert, CircleCheck, FileUp } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { Slide } from "@shared/deck";
import { Modal } from "~/components/admin/ui";
import { Alert, Button, Spinner } from "~/components/ui";
import type { ImportReport } from "./pptx/import";

export function ImportDialog({
  open,
  onClose,
  upload,
  onImported,
  hasSlides,
}: {
  open: boolean;
  onClose: () => void;
  upload: (data: Blob, type: string) => Promise<string>;
  onImported: (slides: Slide[], mode: "append" | "replace", title: string) => void;
  hasSlides: boolean;
}) {
  const [mode, setMode] = useState<"append" | "replace">(hasSlides ? "append" : "replace");
  const [notes, setNotes] = useState(true);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  const reset = () => {
    setBusy(null);
    setError(null);
    setReport(null);
  };

  const run = async (file: File) => {
    setError(null);
    setReport(null);
    if (!/\.pptx$/i.test(file.name)) return setError("Choisissez un fichier .pptx (les anciens .ppt doivent d'abord être enregistrés au format .pptx).");
    if (file.size > 200 * 1024 * 1024) return setError("Fichier trop volumineux (200 Mo maximum).");
    setBusy({ done: 0, total: 0 });
    try {
      const { importPptx } = await import("./pptx/import");
      const res = await importPptx(file, { upload, onProgress: (done, total) => setBusy({ done, total }) });
      const slides = notes ? res.slides : res.slides.map((s) => ({ ...s, notes: "" }));
      onImported(slides, mode, res.title || file.name.replace(/\.pptx$/i, ""));
      setReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import impossible.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (busy) return;
        reset();
        onClose();
      }}
      title="Importer une présentation PowerPoint"
      description="Chaque diapositive devient une slide modifiable : textes, images, formes, tableaux, graphiques et notes du présentateur."
      size="lg"
      footer={
        report ? (
          <Button
            size="sm"
            onClick={() => {
              reset();
              onClose();
            }}
          >
            Continuer l'édition
          </Button>
        ) : (
          <>
            <Button size="sm" variant="secondary" onClick={onClose} disabled={!!busy}>
              Annuler
            </Button>
            <Button size="sm" onClick={() => input.current?.click()} loading={!!busy}>
              <FileUp className="size-4" aria-hidden /> Choisir le fichier .pptx
            </Button>
          </>
        )
      }
    >
      <input
        ref={input}
        type="file"
        accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void run(f);
        }}
      />
      {report ? (
        <div className="space-y-4 text-sm">
          <p className="flex items-center gap-2 font-medium text-ink-900">
            <CircleCheck className="size-5 text-brand-600" aria-hidden />
            {report.slides} slide{report.slides > 1 ? "s" : ""} importée{report.slides > 1 ? "s" : ""} · {report.elements} éléments · {report.images} image{report.images > 1 ? "s" : ""} ·{" "}
            {report.notes} script{report.notes > 1 ? "s" : ""}
          </p>
          {report.warnings.length ? (
            <div>
              <p className="mb-2 font-medium text-ink-800">Rapport d'import — à vérifier :</p>
              <ul className="max-h-72 space-y-1 overflow-y-auto rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200">
                {report.warnings.map((w, i) => (
                  <li key={i} className="flex gap-2 text-amber-900">
                    <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                      {w.slide ? <strong>Slide {w.slide} : </strong> : null}
                      {w.message}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-ink-600">Aucune perte détectée.</p>
          )}
          <p className="text-xs text-ink-500">Astuce : Ctrl+Z annule l'import.</p>
        </div>
      ) : busy ? (
        <div className="flex items-center gap-3 py-6 text-sm text-ink-700" role="status">
          <Spinner className="size-5" />
          {busy.total ? `Conversion de la diapositive ${busy.done} sur ${busy.total}…` : "Lecture du fichier…"}
        </div>
      ) : (
        <div className="space-y-4 text-sm">
          {error && <Alert tone="error">{error}</Alert>}
          <fieldset className="space-y-2">
            <legend className="mb-1 font-medium text-ink-800">Les slides importées…</legend>
            {(
              [
                ["append", "s'ajoutent à la fin du support"],
                ["replace", "remplacent toutes les slides actuelles"],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className="flex items-center gap-2">
                <input type="radio" name={`${id}-mode`} checked={mode === v} onChange={() => setMode(v)} />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} className="rounded border-ink-300" />
            Importer les notes du présentateur comme script oral
          </label>
          <p className="rounded-lg bg-ink-50 p-3 text-xs leading-relaxed text-ink-600">
            Import « fidèle » : chaque élément est converti un par un. Les effets non reproductibles (SmartArt, animations, dégradés, médias intégrés, décor du masque…) sont listés dans le rapport.
          </p>
        </div>
      )}
    </Modal>
  );
}
