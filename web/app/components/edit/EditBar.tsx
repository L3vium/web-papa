/**
 * Phase 2 — éditeur : barre flottante « Mode édition » (admin + MFA), sur la fiche formation et le lecteur.
 *  - interrupteur Mode édition (mémorisé par onglet) ;
 *  - « Voir comme apprenant » : masque toute l'interface admin, n'affiche que le contenu publié ;
 *  - formation publiée : nombre de modifications en brouillon, « Publier les modifications (n) », abandon ;
 *  - actions propres à la page (support, prompteur, synchronisation…) passées en `children`.
 * La barre elle-même (<EditToolbar>) sert aussi aux pages publiques (édition marketing, « Voir comme visiteur »).
 */
import { CloudUpload, Eye, EyeOff, Info, PencilLine, Undo2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { draftKey } from "@shared/drafts";
import type { CourseStatus } from "@shared/models";
import { COURSE_STATUS_LABELS } from "~/components/admin/course/labels";
import { Modal, useConfirm, useToast } from "~/components/admin/ui";
import { Button, cx, Spinner } from "~/components/ui";
import { callFn } from "~/lib/api";
import { DIRECT_EDITS } from "~/lib/edit-config";
import { setEditMode, useEditMode } from "./mode";
import { useEditSession } from "./session";

interface PublishError {
  key: string;
  target: string;
  message: string;
}

export default function EditBar({ courseId, status, children }: { courseId: string; status?: CourseStatus; children?: ReactNode }) {
  const session = useEditSession();
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState<"publish" | "discard" | null>(null);
  const [errors, setErrors] = useState<PublishError[] | null>(null);
  const count = session?.drafts.size ?? 0;
  const direct = DIRECT_EDITS || status === "draft";

  const publish = async () => {
    if (!(await confirm({ title: `Publier ${count} modification${count > 1 ? "s" : ""} ?`, message: "Les apprenants verront immédiatement la nouvelle version.", confirmLabel: "Publier", tone: "primary" })))
      return;
    setBusy("publish");
    try {
      const res = await callFn("adminPublishDrafts", { courseId });
      if (!res.published) setErrors(res.errors);
      else toast.success(res.applied ? "Modifications publiées." : "Rien à publier.");
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const discard = async (keys?: string[]) => {
    const n = keys?.length ?? count;
    if (!(await confirm({ title: keys ? "Abandonner ce brouillon ?" : `Abandonner ${n} modification${n > 1 ? "s" : ""} ?`, message: "La version publiée reste inchangée. Cette action est définitive.", confirmLabel: "Abandonner" })))
      return;
    setBusy("discard");
    try {
      await callFn("adminDiscardDrafts", { courseId, keys });
      toast.success("Brouillon abandonné.");
      if (keys) setErrors((e) => e?.filter((x) => !keys.includes(x.key)) ?? null);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <EditToolbar
        label="Édition de la formation"
        audience="apprenant"
        status={
          status &&
          (DIRECT_EDITS ? `${COURSE_STATUS_LABELS[status]?.label ?? status} · enregistrement immédiat` : direct ? "Formation en brouillon : enregistrement direct" : `${COURSE_STATUS_LABELS[status]?.label ?? status} : modifications en brouillon`)
        }
        statusHint={status ? COURSE_STATUS_LABELS[status]?.hint : undefined}
        count={count}
        showPublish={!direct || count > 0}
        busy={busy}
        onPublish={() => void publish()}
        onDiscard={() => void discard()}
      >
        {children}
      </EditToolbar>

      <Modal
        open={!!errors?.length}
        onClose={() => setErrors(null)}
        title="Publication impossible"
        description="Rien n'a été publié. Corrigez ces brouillons (ou abandonnez-les) puis réessayez."
        size="lg"
        footer={<Button variant="secondary" size="sm" onClick={() => setErrors(null)}>Fermer</Button>}
      >
        <ul className="divide-y divide-ink-100 text-sm">
          {errors?.map((e, i) => (
            <li key={`${e.key}-${i}`} className="flex items-start justify-between gap-3 py-2.5">
              <div>
                <p className="font-mono text-xs text-ink-500">{e.target}</p>
                <p className="text-ink-900">{e.message}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => void discard([e.key || draftKey(e.target)])}>
                Abandonner
              </Button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}

/**
 * Barre flottante d'édition (présentation seule) : interrupteur « Mode édition », état, actions de la page,
 * abandon / publication des brouillons, « Voir comme apprenant » (ou « visiteur » sur le site public).
 */
export function EditToolbar({
  label,
  audience,
  status,
  statusHint,
  count,
  showPublish,
  busy,
  onPublish,
  onDiscard,
  children,
}: {
  label: string;
  audience: "apprenant" | "visiteur";
  status?: ReactNode;
  statusHint?: string;
  count: number;
  showPublish: boolean;
  busy: "publish" | "discard" | null;
  onPublish: () => void;
  onDiscard: () => void;
  children?: ReactNode;
}) {
  const mode = useEditMode();

  if (mode.learnerView)
    return (
      <div role="region" aria-label={`Aperçu ${audience}`} className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit items-center gap-2 rounded-full bg-ink-950/90 py-1.5 pr-1.5 pl-4 text-sm text-white shadow-xl backdrop-blur">
        <Eye className="size-4 text-gold-300" aria-hidden />
        <span className="sr-only">{audience === "apprenant" ? "Vue apprenant : contenu publié uniquement" : "Vue visiteur : version publiée"}</span>
        <button type="button" onClick={() => setEditMode({ learnerView: false })} title="Quitter l'aperçu" className="flex size-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
          <X className="size-4" aria-hidden />
          <span className="sr-only">Quitter l'aperçu</span>
        </button>
      </div>
    );

  return (
    <div
      role="toolbar"
      aria-label={label}
      className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] items-center gap-1 overflow-x-auto rounded-full bg-ink-950/95 p-1.5 text-sm text-white shadow-2xl ring-1 ring-white/10 backdrop-blur"
    >
      <button
        type="button"
        role="switch"
        aria-checked={mode.editing}
        onClick={() => setEditMode({ editing: !mode.editing })}
        title="Mode édition"
        className={cx("inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 font-semibold transition-colors", mode.editing ? "bg-gold-400 text-ink-950" : "hover:bg-white/10")}
      >
        <PencilLine className="size-4" aria-hidden />
        <span className="sr-only">Mode édition</span>
        <span aria-hidden className={cx("relative h-4 w-7 rounded-full transition-colors", mode.editing ? "bg-ink-950/25" : "bg-white/20")}>
          <span className={cx("absolute top-0.5 size-3 rounded-full bg-white transition-all", mode.editing ? "left-3.5" : "left-0.5")} />
        </span>
      </button>

      {mode.editing && (
        <>
          {status && (
            <span className="hidden shrink-0 px-1.5 text-ink-300 md:inline" title={`${status}${statusHint ? ` — ${statusHint}` : ""}`}>
              <Info className="size-4" aria-hidden />
              <span className="sr-only">{status}</span>
            </span>
          )}
          {children && <span className="mx-1 h-5 w-px shrink-0 bg-white/15" aria-hidden />}
          {children}
          {showPublish && (
            <>
              <span className="mx-1 h-5 w-px shrink-0 bg-white/15" aria-hidden />
              {count > 0 && (
                <button
                  type="button"
                  onClick={onDiscard}
                  disabled={!!busy}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-ink-200 hover:bg-white/10 disabled:opacity-50"
                  title="Abandonner toutes les modifications non publiées"
                >
                  {busy === "discard" ? <Spinner className="size-3.5" /> : <Undo2 className="size-3.5" aria-hidden />}
                  <span className="sr-only">Abandonner</span>
                </button>
              )}
              <button
                type="button"
                onClick={onPublish}
                disabled={!count || !!busy}
                title="Publier les modifications"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-500 px-3 py-1.5 font-semibold text-white hover:bg-brand-600 disabled:bg-white/10 disabled:text-ink-300"
              >
                {busy === "publish" ? <Spinner className="size-4" /> : <CloudUpload className="size-4" aria-hidden />}
                {count}
                <span className="sr-only"> modification(s) à publier</span>
              </button>
            </>
          )}
        </>
      )}

      <span className="mx-1 h-5 w-px shrink-0 bg-white/15" aria-hidden />
      <button
        type="button"
        onClick={() => setEditMode({ learnerView: true })}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-ink-200 hover:bg-white/10 hover:text-white"
        title={
          audience === "apprenant"
            ? "Masquer l'interface d'administration et n'afficher que le contenu publié"
            : "Masquer l'interface d'administration et afficher la version publiée"
        }
      >
        <EyeOff className="size-4" aria-hidden />
        <span className="sr-only">{`Voir comme ${audience}`}</span>
      </button>
    </div>
  );
}
