/**
 * Édition marketing : éditeurs de blocs structurés de la fiche formation (chargés à la demande, admin uniquement).
 *  - liste de textes (objectifs, public, prérequis) : ajouter, supprimer, réordonner ;
 *  - FAQ (question + réponse multiligne) : idem.
 * L'enregistrement écrit le brouillon : la page derrière la fenêtre est l'aperçu.
 */
import { ArrowDown, ArrowUp, Check, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { cleanCourseValue, courseMarketingSchema, isEmptyMarketingValue, MARKETING_LIMITS } from "@shared/marketing";
import { Modal, useToast } from "~/components/admin/ui";
import { Button, cx, Input, Spinner, Textarea } from "~/components/ui";

export type ListField = "outcomes" | "audience" | "prerequisites" | "faq";
type FaqItem = { q: string; a: string };
type Row<T> = { id: number; value: T };

const MAX: Record<ListField, number> = {
  outcomes: MARKETING_LIMITS.outcomes,
  audience: MARKETING_LIMITS.audience,
  prerequisites: MARKETING_LIMITS.prerequisites,
  faq: MARKETING_LIMITS.faq,
};

let nextId = 1;
const rows = <T,>(values: readonly T[]): Row<T>[] => values.map((value) => ({ id: nextId++, value }));

/** Déplace la ligne `id` d'un cran (-1 haut, +1 bas) ; renvoie la liste inchangée en bout de liste. */
export function moveRow<T extends { id: number }>(list: readonly T[], id: number, dir: -1 | 1): T[] {
  const i = list.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return [...list];
  const next = [...list];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/** Valeur à enregistrer (nettoyée) ou message d'erreur. null = liste vide → version par défaut. */
export function listValue(field: ListField, values: readonly (string | FaqItem)[]): { value: unknown } | { error: string } {
  const cleaned = cleanCourseValue(field, values);
  if (isEmptyMarketingValue(cleaned)) return { value: null };
  const parsed = courseMarketingSchema.shape[field].safeParse(cleaned);
  if (parsed.success) return { value: parsed.data };
  const issue = parsed.error.issues[0];
  if (field === "faq" && issue?.path.at(-1) === "a") return { error: "Chaque question doit avoir une réponse." };
  if (field === "faq" && issue?.path.at(-1) === "q") return { error: "Chaque réponse doit avoir une question." };
  return { error: issue?.message ?? "Liste invalide." };
}

function RowActions({ index, count, label, onMove, onRemove }: { index: number; count: number; label: string; onMove: (dir: -1 | 1) => void; onRemove: () => void }) {
  const btn = "rounded-md p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900 disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex shrink-0 items-start gap-0.5 pt-1">
      <button type="button" data-act="up" className={btn} disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Monter ${label}`} title="Monter">
        <ArrowUp className="size-4" aria-hidden />
      </button>
      <button type="button" data-act="down" className={btn} disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Descendre ${label}`} title="Descendre">
        <ArrowDown className="size-4" aria-hidden />
      </button>
      <button type="button" data-act="remove" className={cx(btn, "hover:text-red-700")} onClick={onRemove} aria-label={`Supprimer ${label}`} title="Supprimer">
        <Trash2 className="size-4" aria-hidden />
      </button>
    </div>
  );
}

/** Fenêtre d'édition d'une liste (textes ou FAQ) de la fiche formation. */
export function ListEditorModal({
  field,
  label,
  initial,
  onSave,
  onClose,
}: {
  field: ListField;
  label: string;
  initial: readonly (string | FaqItem)[];
  onSave: (value: unknown) => Promise<void>;
  onClose: () => void;
}) {
  const faq = field === "faq";
  const max = MAX[field];
  const [list, setList] = useState<Row<string | FaqItem>[]>(() => rows(initial.length ? initial : [faq ? { q: "", a: "" } : ""]));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const toast = useToast();

  const focusRow = (id: number, act?: string) =>
    requestAnimationFrame(() => {
      const row = box.current?.querySelector<HTMLElement>(`[data-row="${id}"]`);
      const target = act ? row?.querySelector<HTMLElement>(`[data-act="${act}"]:not(:disabled)`) : row?.querySelector<HTMLElement>("input, textarea");
      (target ?? row?.querySelector<HTMLElement>("input, textarea"))?.focus();
    });

  const update = (id: number, value: string | FaqItem) => setList((l) => l.map((r) => (r.id === id ? { ...r, value } : r)));
  const move = (id: number, dir: -1 | 1) => {
    setList((l) => moveRow(l, id, dir));
    focusRow(id, dir < 0 ? "up" : "down");
  };
  const remove = (id: number) => {
    const i = list.findIndex((r) => r.id === id);
    const next = list.filter((r) => r.id !== id);
    setList(next);
    const neighbour = next[Math.min(i, next.length - 1)];
    if (neighbour) focusRow(neighbour.id);
  };
  const add = () => {
    const [row] = rows([faq ? { q: "", a: "" } : ""]);
    setList((l) => [...l, row!]);
    focusRow(row!.id);
  };

  const save = async (value: unknown) => {
    setSaving(true);
    try {
      await onSave(value);
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };
  const submit = () => {
    const res = listValue(
      field,
      list.map((r) => r.value),
    );
    if ("error" in res) return setError(res.error);
    setError(null);
    void save(res.value);
  };

  const footer: ReactNode = (
    <>
      <Button variant="ghost" size="sm" className="mr-auto" onClick={() => void save(null)} disabled={saving} title="Supprime la version modifiée : le texte du catalogue s'affiche à nouveau">
        <RotateCcw className="size-4" aria-hidden /> Version par défaut
      </Button>
      <Button variant="secondary" size="sm" onClick={onClose}>
        Annuler
      </Button>
      <Button size="sm" onClick={submit} disabled={saving}>
        {saving ? <Spinner className="size-4" /> : <Check className="size-4" aria-hidden />} Enregistrer le brouillon
      </Button>
    </>
  );

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={label}
      description={
        faq
          ? "Les questions s'affichent dans cet ordre. Séparez les paragraphes d'une réponse par une ligne vide."
          : "Un élément par ligne, dans l'ordre d'affichage. Une liste vide rétablit la version par défaut."
      }
      footer={footer}
    >
      <div
        ref={box}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            submit();
          }
        }}
      >
        <ol className="space-y-3">
          {list.map((r, i) => {
            const itemLabel = faq ? `la question ${i + 1}` : `l'élément ${i + 1}`;
            return (
              <li key={r.id} data-row={r.id} className="flex items-start gap-2 rounded-xl bg-ink-50/60 p-2 ring-1 ring-ink-100">
                <span aria-hidden className="w-6 shrink-0 pt-2 text-right text-xs font-semibold tabular-nums text-ink-400">
                  {i + 1}.
                </span>
                {faq ? (
                  <div className="min-w-0 flex-1 space-y-2">
                    <Input
                      aria-label={`Question ${i + 1}`}
                      placeholder="Question"
                      maxLength={MARKETING_LIMITS.faqQ}
                      value={(r.value as FaqItem).q}
                      onChange={(e) => update(r.id, { ...(r.value as FaqItem), q: e.target.value })}
                    />
                    <Textarea
                      aria-label={`Réponse ${i + 1}`}
                      placeholder="Réponse"
                      rows={3}
                      maxLength={MARKETING_LIMITS.faqA}
                      value={(r.value as FaqItem).a}
                      onChange={(e) => update(r.id, { ...(r.value as FaqItem), a: e.target.value })}
                    />
                  </div>
                ) : (
                  <Textarea
                    aria-label={`Élément ${i + 1}`}
                    rows={2}
                    maxLength={MARKETING_LIMITS.listItem}
                    value={r.value as string}
                    onChange={(e) => update(r.id, e.target.value)}
                    onKeyDown={(e) => {
                      // Entrée : nouvel élément (une ligne = un élément).
                      if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && list.length < max) {
                        e.preventDefault();
                        add();
                      }
                    }}
                    className="min-w-0 flex-1"
                  />
                )}
                <RowActions index={i} count={list.length} label={itemLabel} onMove={(d) => move(r.id, d)} onRemove={() => remove(r.id)} />
              </li>
            );
          })}
        </ol>
        <div className="mt-3 flex items-center justify-between gap-3">
          <Button variant="secondary" size="sm" onClick={add} disabled={list.length >= max}>
            <Plus className="size-4" aria-hidden /> {faq ? "Ajouter une question" : "Ajouter un élément"}
          </Button>
          <span className="text-xs tabular-nums text-ink-500">
            {list.length} / {max}
          </span>
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">
            {error}
          </p>
        )}
        <p className="mt-3 text-xs text-ink-500">Ctrl+Entrée pour enregistrer · Échap pour fermer sans enregistrer</p>
      </div>
    </Modal>
  );
}
