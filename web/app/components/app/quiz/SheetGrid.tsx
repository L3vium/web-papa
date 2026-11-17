/**
 * Grille d'exercice tableur (Phase 3 — exercices) : barre de formule, cellules éditables, aperçu des calculs.
 * L'aperçu utilise le même moteur que la correction serveur (@shared/sheet) — la note reste calculée côté serveur.
 * Chargé à la demande (React.lazy) : le moteur de formules n'alourdit pas les autres pages.
 */
import { useMemo, useState } from "react";
import type { QuestionSolution, SheetSpec } from "@shared/models";
import { colName, evaluateSheet, formatCellValue, isFormula, normalizeRef, refName } from "@shared/sheet";
import { cx } from "~/components/ui";

export interface SheetGridProps {
  spec: SheetSpec;
  value: Record<string, string>;
  onChange?: (next: Record<string, string>) => void;
  disabled?: boolean;
  /** Après correction : cellule cible → juste / faux. */
  parts?: Record<string, boolean>;
  solution?: Extract<QuestionSolution, { kind: "sheet" }>;
  label: string;
}

export default function SheetGrid({ spec, value, onChange, disabled, parts, solution, label }: SheetGridProps) {
  const grid = useMemo(() => (spec.rows ?? []).map((r) => r.cells ?? []), [spec.rows]);
  const cols = Math.max(1, ...grid.map((r) => r.length));
  const editable = useMemo(() => new Set((spec.editable ?? []).map(normalizeRef).filter(Boolean) as string[]), [spec.editable]);
  const targets = useMemo(() => new Set((spec.targets ?? []).map(normalizeRef).filter(Boolean) as string[]), [spec.targets]);
  const ev = useMemo(() => evaluateSheet(grid, value), [grid, value]);
  const [selected, setSelected] = useState<string>(() => [...editable][0] ?? "A1");
  const [editing, setEditing] = useState<string | null>(null);

  const rawOf = (ref: string, r: number, c: number) => (editable.has(ref) ? (value[ref] ?? "") : (grid[r]?.[c] ?? ""));
  const selPos = /^([A-Z])(\d+)$/.exec(selected);
  const selRaw = selPos ? rawOf(selected, Number(selPos[2]) - 1, selPos[1]!.charCodeAt(0) - 65) : "";
  const canEditSelected = !disabled && editable.has(selected);
  const set = (ref: string, raw: string) => onChange?.({ ...value, [ref]: raw.slice(0, 500) });

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl ring-1 ring-ink-200">
        {/* Barre de formule */}
        <div className="flex items-center gap-2 border-b border-ink-200 bg-ink-50 px-2 py-1.5">
          <span className="w-12 shrink-0 rounded bg-white px-2 py-1 text-center font-mono text-xs font-semibold text-ink-700 ring-1 ring-ink-200" aria-hidden>
            {selected}
          </span>
          <span className="font-serif text-sm text-ink-500 italic" aria-hidden>
            fx
          </span>
          <input
            type="text"
            aria-label={`Contenu de la cellule ${selected}`}
            value={selRaw}
            readOnly={!canEditSelected}
            onChange={(e) => canEditSelected && set(selected, e.target.value)}
            spellCheck={false}
            className={cx(
              "h-8 min-w-0 flex-1 rounded border-0 px-2 font-mono text-sm ring-1 ring-inset focus:ring-2 focus:ring-brand-500",
              canEditSelected ? "bg-white text-ink-900 ring-ink-200" : "bg-transparent text-ink-600 ring-transparent",
            )}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm" aria-label={label}>
            <thead>
              <tr>
                <th scope="col" className="w-10 border-r border-b border-ink-200 bg-ink-50" />
                {Array.from({ length: cols }, (_, c) => (
                  <th key={c} scope="col" className="min-w-28 border-r border-b border-ink-200 bg-ink-50 px-2 py-1 text-center text-xs font-semibold text-ink-500">
                    {colName(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.map((row, r) => (
                <tr key={r}>
                  <th scope="row" className="border-r border-b border-ink-200 bg-ink-50 px-2 text-center text-xs font-semibold text-ink-500 tabular-nums">
                    {r + 1}
                  </th>
                  {Array.from({ length: cols }, (_, c) => {
                    const ref = refName(r, c);
                    const raw = rawOf(ref, r, c);
                    const v = ev.values[r]?.[c] ?? null;
                    const shown = formatCellValue(v);
                    const isNum = typeof v === "number";
                    const isErr = v !== null && typeof v === "object";
                    const state = parts && ref in parts ? (parts[ref] ? "ok" : "ko") : null;
                    const tdClass = cx(
                      "relative border-r border-b border-ink-200 p-0",
                      selected === ref && "outline-2 -outline-offset-2 outline-brand-500",
                      state === "ok" && "bg-brand-50",
                      state === "ko" && "bg-red-50",
                      !state && editable.has(ref) && "bg-gold-300/15",
                      !state && targets.has(ref) && !editable.has(ref) && "bg-ink-50",
                    );
                    if (editable.has(ref) && !disabled) {
                      return (
                        <td key={c} className={tdClass}>
                          <input
                            type="text"
                            aria-label={`Cellule ${ref}${targets.has(ref) ? " (vérifiée)" : ""}`}
                            spellCheck={false}
                            autoComplete="off"
                            value={editing === ref || !isFormula(raw) ? raw : shown}
                            onFocus={() => {
                              setSelected(ref);
                              setEditing(ref);
                            }}
                            onBlur={() => setEditing(null)}
                            onChange={(e) => set(ref, e.target.value)}
                            className={cx(
                              "h-9 w-full border-0 bg-transparent px-2 text-sm focus:ring-0",
                              editing === ref ? "font-mono" : isNum ? "text-right tabular-nums" : "",
                              isErr && editing !== ref && "text-red-700",
                            )}
                          />
                        </td>
                      );
                    }
                    return (
                      <td key={c} className={tdClass} onClick={() => setSelected(ref)}>
                        <div className={cx("flex h-9 items-center px-2", isNum && "justify-end tabular-nums", isErr && "text-red-700", r === 0 && !isNum && "font-semibold text-ink-900")}>
                          {shown}
                          {raw.trim().startsWith("=") && <span className="sr-only"> (formule {raw})</span>}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {!solution && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded-sm bg-gold-300/40 ring-1 ring-gold-400/50" aria-hidden /> Cellule à compléter
          </span>
          <span>Formules acceptées : =B2*C2, =SOMME(B2:B5), =ARRONDI(B6;2), =VPM(…)…</span>
        </p>
      )}
      {solution && (
        <table className="w-full max-w-lg text-sm">
          <caption className="mb-1 text-left text-xs font-semibold text-ink-500 uppercase">Cellules vérifiées</caption>
          <thead>
            <tr className="text-left text-xs text-ink-500">
              <th scope="col" className="py-1 pr-3 font-medium">
                Cellule
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Attendu
              </th>
              <th scope="col" className="py-1 font-medium">
                Votre résultat
              </th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(solution.cells).map(([ref, cell]) => (
              <tr key={ref} className="border-t border-ink-100">
                <td className="py-1.5 pr-3 font-mono font-semibold">{ref}</td>
                <td className="py-1.5 pr-3 tabular-nums">
                  {cell.expected}
                  {cell.requireFormula && <span className="text-xs text-ink-500"> (formule exigée)</span>}
                </td>
                <td className={cx("py-1.5 tabular-nums", parts?.[ref] ? "text-brand-700" : "text-red-700")}>{cell.got || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
