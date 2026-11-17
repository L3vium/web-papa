/**
 * Éditeur d'exercice tableur (Phase 3 — exercices), chargé à la demande avec le moteur de formules.
 *  1. grille de départ (valeurs, libellés, formules fixes) ;
 *  2. cellules à compléter par l'apprenant + solution de référence ;
 *  3. cellules vérifiées : attendus (calculables depuis la solution), tolérance, formule exigée.
 */
import { Calculator, Minus, Plus, X } from "lucide-react";
import { useMemo } from "react";
import { colName, evaluateSheet, formatCellValue, normalizeRef, parseRefList, refName, SHEET_MAX_COLS, SHEET_MAX_ROWS } from "@shared/sheet";
import { Button, Checkbox, cx, Field, Input } from "~/components/ui";
import { IconButton } from "~/components/admin/ui";
import type { KindEditorProps } from "./KindEditors";
import type { SheetDraft, TargetRow } from "./model";

const MAX_ROWS = Math.min(30, SHEET_MAX_ROWS);
const MAX_COLS = Math.min(12, SHEET_MAX_COLS);

export default function SheetEditor({ q, update }: KindEditorProps) {
  const s = q.sheet;
  const width = Math.max(1, ...s.rows.map((r) => r.length));
  const editable = useMemo(() => parseRefList(s.editable), [s.editable]);
  const preview = useMemo(() => evaluateSheet(s.rows, s.solution), [s.rows, s.solution]);

  const set = (patch: (d: SheetDraft) => SheetDraft) => update((x) => ({ ...x, sheet: patch(x.sheet) }));
  const setCell = (r: number, c: number, v: string) =>
    set((d) => ({ ...d, rows: d.rows.map((row, i) => (i === r ? Array.from({ length: Math.max(row.length, c + 1) }, (_, j) => (j === c ? v : (row[j] ?? ""))) : row)) }));
  const setTarget = (i: number, patch: Partial<TargetRow>) => set((d) => ({ ...d, targets: d.targets.map((t, j) => (j === i ? { ...t, ...patch } : t)) }));

  const computeExpected = () =>
    set((d) => {
      const ev = evaluateSheet(d.rows, d.solution);
      return {
        ...d,
        targets: d.targets.map((t) => {
          const v = ev.get(normalizeRef(t.ref) ?? "");
          if (typeof v === "number") return { ...t, value: String(Math.round(v * 1e6) / 1e6).replace(".", ",") };
          if (typeof v === "string" || typeof v === "boolean") return { ...t, value: formatCellValue(v) };
          return t;
        }),
      };
    });

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-ink-800">Grille de départ</p>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="ghost" disabled={s.rows.length >= MAX_ROWS} onClick={() => set((d) => ({ ...d, rows: [...d.rows, Array.from({ length: width }, () => "")] }))}>
              <Plus className="size-4" aria-hidden /> Ligne
            </Button>
            <Button size="sm" variant="ghost" disabled={s.rows.length <= 1} onClick={() => set((d) => ({ ...d, rows: d.rows.slice(0, -1) }))}>
              <Minus className="size-4" aria-hidden /> Ligne
            </Button>
            <Button size="sm" variant="ghost" disabled={width >= MAX_COLS} onClick={() => set((d) => ({ ...d, rows: d.rows.map((r) => [...r, ...Array.from({ length: width + 1 - r.length }, () => "")]) }))}>
              <Plus className="size-4" aria-hidden /> Colonne
            </Button>
            <Button size="sm" variant="ghost" disabled={width <= 1} onClick={() => set((d) => ({ ...d, rows: d.rows.map((r) => r.slice(0, width - 1)) }))}>
              <Minus className="size-4" aria-hidden /> Colonne
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg ring-1 ring-ink-200">
          <table className="border-collapse text-sm">
            <thead>
              <tr>
                <th className="w-8 border-r border-b border-ink-200 bg-ink-50" />
                {Array.from({ length: width }, (_, c) => (
                  <th key={c} scope="col" className="border-r border-b border-ink-200 bg-ink-50 px-2 py-1 text-xs font-semibold text-ink-500">
                    {colName(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.rows.map((row, r) => (
                <tr key={r}>
                  <th scope="row" className="border-r border-b border-ink-200 bg-ink-50 px-2 text-xs font-semibold text-ink-500">
                    {r + 1}
                  </th>
                  {Array.from({ length: width }, (_, c) => {
                    const ref = refName(r, c);
                    const isEditable = editable.includes(ref);
                    return (
                      <td key={c} className={cx("border-r border-b border-ink-200 p-0", isEditable && "bg-gold-300/20")}>
                        {isEditable ? (
                          <span className="flex h-9 min-w-32 items-center px-2 text-xs text-ink-500 italic">Saisie apprenant</span>
                        ) : (
                          <input
                            type="text"
                            value={row[c] ?? ""}
                            aria-label={`Cellule ${ref}`}
                            maxLength={500}
                            spellCheck={false}
                            onChange={(e) => setCell(r, c, e.target.value)}
                            className="h-9 w-full min-w-32 border-0 bg-transparent px-2 font-mono text-sm focus:ring-2 focus:ring-brand-500 focus:ring-inset"
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-xs text-ink-500">Valeurs, libellés ou formules (« =B2*C2 », « =SOMME(B2:B5) »). Les cellules à compléter sont laissées vides pour l'apprenant.</p>
      </div>

      <Field label="Cellules à compléter par l'apprenant" htmlFor={`${q.id}-editable`} hint="Références séparées par des virgules, ex. : B4, B5">
        <Input id={`${q.id}-editable`} value={s.editable} onChange={(e) => set((d) => ({ ...d, editable: e.target.value }))} placeholder="B4, B5" />
      </Field>

      {editable.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink-800">Solution de référence (non visible des apprenants)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {editable.map((ref) => (
              <label key={ref} className="flex items-center gap-2">
                <span className="w-10 shrink-0 font-mono text-sm font-semibold text-ink-700">{ref}</span>
                <Input
                  value={s.solution[ref] ?? ""}
                  className="font-mono"
                  placeholder="=B2/B3"
                  onChange={(e) => set((d) => ({ ...d, solution: { ...d.solution, [ref]: e.target.value } }))}
                />
                <span className="w-24 shrink-0 truncate text-right text-xs text-ink-500 tabular-nums">{formatCellValue(preview.get(ref))}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <legend className="text-sm font-medium text-ink-800">Cellules vérifiées</legend>
          <Button size="sm" variant="secondary" disabled={s.targets.length === 0} onClick={computeExpected}>
            <Calculator className="size-4" aria-hidden /> Calculer les attendus depuis la solution
          </Button>
        </div>
        <div className="space-y-2">
          {s.targets.map((t, i) => (
            <div key={i} className="grid grid-cols-2 items-center gap-2 rounded-lg bg-ink-50/60 p-2 sm:grid-cols-[5rem_1fr_7rem_auto_auto]">
              <Input value={t.ref} aria-label={`Cellule vérifiée ${i + 1}`} placeholder="B4" className="font-mono" onChange={(e) => setTarget(i, { ref: e.target.value.toUpperCase() })} />
              <Input value={t.value} aria-label={`Valeur attendue ${i + 1}`} placeholder="Valeur attendue" onChange={(e) => setTarget(i, { value: e.target.value })} />
              <Input value={t.tolerance} aria-label={`Tolérance ${i + 1}`} placeholder="± 0,005" inputMode="decimal" onChange={(e) => setTarget(i, { tolerance: e.target.value })} />
              <Checkbox label="Formule exigée" checked={t.requireFormula} onChange={(e) => setTarget(i, { requireFormula: e.target.checked })} />
              <IconButton label={`Retirer la cellule vérifiée ${i + 1}`} onClick={() => set((d) => ({ ...d, targets: d.targets.filter((_, j) => j !== i) }))}>
                <X className="size-4" />
              </IconButton>
            </div>
          ))}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() => set((d) => ({ ...d, targets: [...d.targets, { ref: editable.find((r) => !d.targets.some((t) => t.ref === r)) ?? "", value: "", tolerance: "", requireFormula: false }] }))}
        >
          <Plus className="size-4" aria-hidden /> Ajouter une cellule vérifiée
        </Button>
        <p className="mt-1 text-xs text-ink-500">
          La copie est recalculée côté serveur. Valeur numérique : tolérance absolue (0,005 par défaut). Texte : comparé sans accents ni casse.
        </p>
      </fieldset>
    </div>
  );
}
