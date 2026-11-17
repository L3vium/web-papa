/**
 * Éditeurs par type de question (Phase 3 — exercices). L'éditeur tableur est dans SheetEditor (chargé à la demande).
 */
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Button, cx, Field, Input, Select, Textarea } from "~/components/ui";
import { IconButton, shortId } from "~/components/admin/ui";
import { parseClozeSource, type EditableQuestion } from "./model";

export interface KindEditorProps {
  q: EditableQuestion;
  update: (patch: (q: EditableQuestion) => EditableQuestion) => void;
}

function moveIn<T>(list: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/* ───────────── Choix unique / multiple ───────────── */

export function ChoiceEditor({ q, update }: KindEditorProps) {
  const multiple = q.kind === "multiple";
  const toggleCorrect = (optionId: string) =>
    update((x) => ({ ...x, correct: multiple ? (x.correct.includes(optionId) ? x.correct.filter((c) => c !== optionId) : [...x.correct, optionId]) : [optionId] }));
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-ink-800">Réponses — cochez {multiple ? "les bonnes réponses" : "la bonne réponse"}</legend>
      <div className="space-y-2">
        {q.options.map((o, oi) => {
          const isCorrect = q.correct.includes(o.id);
          return (
            <div key={o.id} className={cx("flex items-center gap-2 rounded-lg p-1.5 ring-1 ring-inset", isCorrect ? "bg-brand-50 ring-brand-200" : "ring-transparent")}>
              <input
                type={multiple ? "checkbox" : "radio"}
                name={`${q.id}-correct`}
                checked={isCorrect}
                onChange={() => toggleCorrect(o.id)}
                aria-label={`Réponse ${oi + 1} correcte`}
                className="size-4 shrink-0 text-brand-600 focus:ring-brand-500"
              />
              <Input
                value={o.text}
                maxLength={500}
                placeholder={`Réponse ${oi + 1}`}
                aria-label={`Texte de la réponse ${oi + 1}`}
                onChange={(e) => update((x) => ({ ...x, options: x.options.map((y) => (y.id === o.id ? { ...y, text: e.target.value } : y)) }))}
              />
              <IconButton
                label={`Supprimer la réponse ${oi + 1}`}
                disabled={q.options.length <= 2}
                onClick={() => update((x) => ({ ...x, options: x.options.filter((y) => y.id !== o.id), correct: x.correct.filter((c) => c !== o.id) }))}
              >
                <X className="size-4" />
              </IconButton>
            </div>
          );
        })}
      </div>
      {q.options.length < 8 && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => update((x) => ({ ...x, options: [...x.options, { id: shortId("o"), text: "" }] }))}>
          <Plus className="size-4" aria-hidden /> Ajouter une réponse
        </Button>
      )}
    </fieldset>
  );
}

/* ───────────── Vrai / faux ───────────── */

export function TrueFalseEditor({ q, update }: KindEditorProps) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-ink-800">L'affirmation de l'énoncé est…</legend>
      <div className="flex gap-2">
        {(["true", "false"] as const).map((v) => (
          <label
            key={v}
            className={cx("flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm ring-1 ring-inset", q.tf === v ? "bg-brand-50 ring-brand-300" : "ring-ink-200")}
          >
            <input type="radio" name={`${q.id}-tf`} checked={q.tf === v} onChange={() => update((x) => ({ ...x, tf: v }))} className="size-4 text-brand-600 focus:ring-brand-500" />
            {v === "true" ? "Vraie" : "Fausse"}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/* ───────────── Numérique ───────────── */

export function NumericEditor({ q, update }: KindEditorProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-4">
      <Field label="Valeur attendue" htmlFor={`${q.id}-num`}>
        <Input id={`${q.id}-num`} inputMode="decimal" value={q.numValue} placeholder="1 250,5" onChange={(e) => update((x) => ({ ...x, numValue: e.target.value }))} />
      </Field>
      <Field label="Tolérance" htmlFor={`${q.id}-tol`}>
        <Input id={`${q.id}-tol`} inputMode="decimal" value={q.numTolerance} onChange={(e) => update((x) => ({ ...x, numTolerance: e.target.value }))} />
      </Field>
      <Field label="Type de tolérance" htmlFor={`${q.id}-mode`}>
        <Select id={`${q.id}-mode`} value={q.numMode} onChange={(e) => update((x) => ({ ...x, numMode: e.target.value as "abs" | "pct" }))}>
          <option value="abs">Absolue (± valeur)</option>
          <option value="pct">Relative (± % de la valeur)</option>
        </Select>
      </Field>
      <Field label="Unité affichée" htmlFor={`${q.id}-unit`} hint="Optionnel : %, M€, jours…">
        <Input id={`${q.id}-unit`} value={q.unit} maxLength={12} onChange={(e) => update((x) => ({ ...x, unit: e.target.value }))} />
      </Field>
    </div>
  );
}

/* ───────────── Remise dans l'ordre ───────────── */

export function OrderingEditor({ q, update }: KindEditorProps) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-ink-800">Éléments, dans l'ordre juste</legend>
      <p className="mb-2 text-xs text-ink-500">Ils seront présentés mélangés à l'apprenant.</p>
      <ol className="space-y-2">
        {q.items.map((it, i) => (
          <li key={it.id} className="flex items-center gap-2">
            <span className="w-6 shrink-0 text-right text-sm font-semibold text-ink-500 tabular-nums">{i + 1}.</span>
            <Input
              value={it.text}
              maxLength={300}
              aria-label={`Élément ${i + 1}`}
              onChange={(e) => update((x) => ({ ...x, items: x.items.map((y) => (y.id === it.id ? { ...y, text: e.target.value } : y)) }))}
            />
            <IconButton label={`Monter l'élément ${i + 1}`} disabled={i === 0} onClick={() => update((x) => ({ ...x, items: moveIn(x.items, i, -1) }))}>
              <ArrowUp className="size-4" />
            </IconButton>
            <IconButton label={`Descendre l'élément ${i + 1}`} disabled={i === q.items.length - 1} onClick={() => update((x) => ({ ...x, items: moveIn(x.items, i, 1) }))}>
              <ArrowDown className="size-4" />
            </IconButton>
            <IconButton label={`Supprimer l'élément ${i + 1}`} disabled={q.items.length <= 2} onClick={() => update((x) => ({ ...x, items: x.items.filter((y) => y.id !== it.id) }))}>
              <X className="size-4" />
            </IconButton>
          </li>
        ))}
      </ol>
      {q.items.length < 12 && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => update((x) => ({ ...x, items: [...x.items, { id: shortId("i"), text: "" }] }))}>
          <Plus className="size-4" aria-hidden /> Ajouter un élément
        </Button>
      )}
    </fieldset>
  );
}

/* ───────────── Association ───────────── */

export function MatchingEditor({ q, update }: KindEditorProps) {
  const setPair = (i: number, patch: Partial<EditableQuestion["pairs"][number]>) =>
    update((x) => ({ ...x, pairs: x.pairs.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-ink-800">Paires correctes</legend>
      <p className="mb-2 text-xs text-ink-500">La colonne de droite sera mélangée ; l'apprenant choisit la correspondance de chaque élément de gauche.</p>
      <div className="space-y-2">
        {q.pairs.map((p, i) => (
          <div key={p.leftId} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
            <Input value={p.left} maxLength={200} placeholder="Élément" aria-label={`Élément ${i + 1}`} onChange={(e) => setPair(i, { left: e.target.value })} />
            <span className="text-ink-400" aria-hidden>
              →
            </span>
            <Input value={p.right} maxLength={200} placeholder="Correspondance" aria-label={`Correspondance ${i + 1}`} onChange={(e) => setPair(i, { right: e.target.value })} />
            <IconButton label={`Supprimer la paire ${i + 1}`} disabled={q.pairs.length <= 2} onClick={() => update((x) => ({ ...x, pairs: x.pairs.filter((_, j) => j !== i) }))}>
              <X className="size-4" />
            </IconButton>
          </div>
        ))}
      </div>
      {q.pairs.length < 10 && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() => update((x) => ({ ...x, pairs: [...x.pairs, { leftId: shortId("l"), rightId: shortId("r"), left: "", right: "" }] }))}
        >
          <Plus className="size-4" aria-hidden /> Ajouter une paire
        </Button>
      )}
    </fieldset>
  );
}

/* ───────────── Texte à trous ───────────── */

export function ClozeEditor({ q, update }: KindEditorProps) {
  const { blanks } = parseClozeSource(q.clozeSource);
  const count = Object.keys(blanks).length;
  return (
    <div className="space-y-2">
      <Field
        label="Texte à trous"
        htmlFor={`${q.id}-cloze`}
        hint="Encadrez chaque réponse par des doubles crochets ; séparez les variantes admises par « | ». Ex. : Le ratio [[LCR|liquidity coverage ratio]] couvre [[30|trente]] jours."
      >
        <Textarea id={`${q.id}-cloze`} rows={4} className="min-h-0 font-mono" maxLength={4000} value={q.clozeSource} onChange={(e) => update((x) => ({ ...x, clozeSource: e.target.value }))} />
      </Field>
      <p className="text-xs text-ink-600">
        {count} blanc{count > 1 ? "s" : ""} détecté{count > 1 ? "s" : ""}. La correction ignore les accents, la casse et les espaces superflus.
      </p>
    </div>
  );
}
