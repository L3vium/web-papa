/**
 * Phase 2 — éditeur : champs compacts du panneau de propriétés (nombre, couleur, segments, grille).
 */
import { Minus, Plus, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import type { DeckTheme } from "@shared/deck";
import { cx } from "~/components/ui";
import { columnLabel } from "../model";

export const inputCls =
  "block w-full rounded-md border-0 bg-white px-2 py-1.5 text-sm text-ink-900 ring-1 ring-inset ring-ink-200 focus:ring-2 focus:ring-brand-500 disabled:bg-ink-50";

export function Row({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
      <label htmlFor={htmlFor} className="text-xs font-medium text-ink-600">
        {label}
      </label>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="space-y-2.5 border-b border-ink-100 px-4 py-3">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold tracking-wider text-ink-500 uppercase">{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function NumberField({ value, onChange, label, min, max, step = 1, suffix }: { value: number | undefined; onChange: (v: number) => void; label: string; min?: number; max?: number; step?: number; suffix?: string }) {
  const id = useId();
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="number"
        value={value === undefined || Number.isNaN(value) ? "" : Math.round(value * 100) / 100}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(v)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)));
        }}
        className={cx(inputCls, suffix && "pr-7", "tabular-nums")}
        title={label}
      />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-ink-400">{suffix}</span>}
    </div>
  );
}

export function TextField({ value, onChange, label, placeholder, maxLength, multiline, rows = 3, mono }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; maxLength?: number; multiline?: boolean; rows?: number; mono?: boolean }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-ink-600">
        {label}
      </label>
      {multiline ? (
        <textarea id={id} value={value} rows={rows} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, "resize-y", mono && "font-mono text-xs")} />
      ) : (
        <input id={id} value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={inputCls} />
      )}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; icon?: ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md bg-ink-100 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.label}
          onClick={() => onChange(o.value)}
          className={cx("inline-flex min-w-7 items-center justify-center rounded px-1.5 py-1 text-xs font-medium", value === o.value ? "bg-white text-ink-900 shadow-sm" : "text-ink-600 hover:text-ink-900")}
        >
          {o.icon ?? o.label}
          {o.icon && <span className="sr-only">{o.label}</span>}
        </button>
      ))}
    </div>
  );
}

/** Couleurs du thème + blanc/noir + couleur libre ; `allowDefault` propose « par défaut » (valeur absente). */
export function ColorField({ value, onChange, theme, label, allowDefault = true }: { value: string | undefined; onChange: (v: string | undefined) => void; theme: DeckTheme; label: string; allowDefault?: boolean }) {
  const swatches = [...new Set([theme.primary, theme.accent, theme.text, theme.background, "#ffffff", "#000000", "#dc2626", "#d6a23f"].map((c) => c.toLowerCase()))];
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={label}>
      {allowDefault && (
        <button type="button" onClick={() => onChange(undefined)} title="Par défaut (thème)" aria-pressed={!value} className={cx("flex size-6 items-center justify-center rounded-full ring-1 ring-ink-200", !value && "ring-2 ring-brand-500")}>
          <X className="size-3 text-ink-400" aria-hidden />
          <span className="sr-only">Couleur par défaut</span>
        </button>
      )}
      {swatches.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          title={c}
          aria-pressed={value?.toLowerCase() === c}
          className={cx("size-6 rounded-full ring-1 ring-ink-200", value?.toLowerCase() === c && "ring-2 ring-brand-500 ring-offset-1")}
          style={{ background: c }}
        >
          <span className="sr-only">{c}</span>
        </button>
      ))}
      <label htmlFor={id} className="relative size-6 cursor-pointer overflow-hidden rounded-full ring-1 ring-ink-200" title="Couleur personnalisée" style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}>
        <span className="sr-only">Couleur personnalisée</span>
        <input id={id} type="color" value={value ?? "#000000"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
    </div>
  );
}

/**
 * Grille de cellules (tableaux, données de graphique, tableur). `colLabels` : en-têtes A, B, C… ;
 * `render` permet d'afficher une information sous la cellule (valeur calculée d'une formule).
 */
export function GridField({
  rows,
  onChange,
  label,
  maxRows = 60,
  maxCols = 20,
  minRows = 1,
  minCols = 1,
  colLabels,
  headerRow,
  below,
}: {
  rows: string[][];
  onChange: (rows: string[][]) => void;
  label: string;
  maxRows?: number;
  maxCols?: number;
  minRows?: number;
  minCols?: number;
  colLabels?: boolean;
  headerRow?: boolean;
  below?: (r: number, c: number) => ReactNode;
}) {
  const cols = Math.max(minCols, ...rows.map((r) => r.length));
  const [focus, setFocus] = useState<[number, number] | null>(null);
  const set = (r: number, c: number, v: string) => onChange(rows.map((row, ri) => (ri === r ? Array.from({ length: cols }, (_, ci) => (ci === c ? v : (row[ci] ?? ""))) : row)));
  const addRow = () => rows.length < maxRows && onChange([...rows, Array(cols).fill("")]);
  const addCol = () => cols < maxCols && onChange(rows.map((r) => [...Array.from({ length: cols }, (_, i) => r[i] ?? ""), ""]));
  const delRow = (i: number) => rows.length > minRows && onChange(rows.filter((_, ri) => ri !== i));
  const delCol = (i: number) => cols > minCols && onChange(rows.map((r) => r.filter((_, ci) => ci !== i)));
  return (
    <div className="space-y-1.5">
      <div className="max-h-72 overflow-auto rounded-md ring-1 ring-ink-200">
        <table className="w-full border-collapse text-xs" aria-label={label}>
          {colLabels && (
            <thead>
              <tr>
                <th className="w-6 bg-ink-50" />
                {Array.from({ length: cols }, (_, c) => (
                  <th key={c} className="group bg-ink-50 px-1 py-0.5 font-medium text-ink-500">
                    <span className="inline-flex items-center gap-0.5">
                      {columnLabel(c)}
                      {cols > minCols && (
                        <button type="button" onClick={() => delCol(c)} className="opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Supprimer la colonne ${columnLabel(c)}`}>
                          <Minus className="size-3" aria-hidden />
                        </button>
                      )}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="group/row">
                <th scope="row" className="w-6 bg-ink-50 px-1 text-[10px] font-medium text-ink-400">
                  <span className="group-hover/row:hidden">{r + 1}</span>
                  {rows.length > minRows && (
                    <button type="button" onClick={() => delRow(r)} className="hidden group-hover/row:inline" aria-label={`Supprimer la ligne ${r + 1}`}>
                      <Minus className="size-3" aria-hidden />
                    </button>
                  )}
                </th>
                {Array.from({ length: cols }, (_, c) => (
                  <td key={c} className="border-t border-l border-ink-100 p-0 align-top">
                    <input
                      value={row[c] ?? ""}
                      onChange={(e) => set(r, c, e.target.value)}
                      onFocus={() => setFocus([r, c])}
                      aria-label={`${label} — ligne ${r + 1}, colonne ${c + 1}`}
                      className={cx("w-full min-w-16 border-0 bg-transparent px-1.5 py-1 text-xs focus:bg-brand-50 focus:ring-0", headerRow && r === 0 && "font-semibold", (row[c] ?? "").startsWith("=") && "font-mono text-brand-800")}
                      maxLength={500}
                    />
                    {below && focus?.[0] === r && focus[1] === c ? below(r, c) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-1">
        <button type="button" onClick={addRow} disabled={rows.length >= maxRows} className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-ink-600 hover:bg-ink-100 disabled:opacity-40">
          <Plus className="size-3" aria-hidden /> Ligne
        </button>
        <button type="button" onClick={addCol} disabled={cols >= maxCols} className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-ink-600 hover:bg-ink-100 disabled:opacity-40">
          <Plus className="size-3" aria-hidden /> Colonne
        </button>
      </div>
    </div>
  );
}

export const toGrid = (rows: { cells: string[] }[] | undefined) => (rows ?? []).map((r) => [...r.cells]);
export const fromGrid = (grid: string[][]) => grid.map((cells) => ({ cells }));
