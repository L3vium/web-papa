/**
 * Outils légers des exercices tableur (sans moteur de formules) : références A1, nombres saisis à la française,
 * normalisation de texte, mise en forme. Importables partout sans charger fast-formula-parser (voir ./sheet).
 */

export type CellValue = number | string | boolean | null | { error: string };

export const SHEET_MAX_ROWS = 40;
export const SHEET_MAX_COLS = 26;
export const SHEET_MAX_INPUT = 500;

/* ───────────── Références ───────────── */

export const colName = (col: number): string => String.fromCharCode(65 + col);

/** « C4 » → { row: 3, col: 2 } (base 0), ou null si hors grille / invalide. */
export function parseRef(ref: string): { row: number; col: number } | null {
  const m = /^\$?([A-Z])\$?([1-9][0-9]?)$/.exec(ref.trim().toUpperCase());
  if (!m) return null;
  const col = m[1]!.charCodeAt(0) - 65;
  const row = Number(m[2]) - 1;
  if (row >= SHEET_MAX_ROWS || col >= SHEET_MAX_COLS) return null;
  return { row, col };
}

export const refName = (row: number, col: number) => `${colName(col)}${row + 1}`;

/** Normalise une référence (« c4 » → « C4 ») ; null si invalide. */
export function normalizeRef(ref: string): string | null {
  const p = parseRef(ref);
  return p ? refName(p.row, p.col) : null;
}

/** « B3, c4 ;D5 » → ["B3", "C4", "D5"] (références invalides ignorées, sans doublon). */
export function parseRefList(input: string): string[] {
  return [...new Set(input.split(/[\s,;]+/).map(normalizeRef).filter((r): r is string => !!r))];
}

/* ───────────── Littéraux ───────────── */

export const isFormula = (raw: string | undefined | null) => typeof raw === "string" && raw.trim().startsWith("=");

/** Nombre saisi à la française ou à l'anglaise (« 1 234,56 », « 1,234.5 », « 5 % » → 0,05) ; null sinon. */
export function parseLocaleNumber(input: string): number | null {
  let s = input.replace(/\s/g, ""); // \s couvre aussi les espaces insécables
  let pct = false;
  if (s.endsWith("%")) {
    pct = true;
    s = s.slice(0, -1);
  }
  if (/^[+-]?\d+,\d+$/.test(s)) s = s.replace(",", ".");
  else if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return pct ? n / 100 : n;
}

/** Valeur d'une saisie non formule : nombre, booléen, texte ou vide. */
export function parseLiteral(raw: string | undefined | null): CellValue {
  const s = (raw ?? "").trim();
  if (!s) return null;
  const n = parseLocaleNumber(s);
  if (n !== null) return n;
  const up = s.toUpperCase();
  if (up === "VRAI" || up === "TRUE") return true;
  if (up === "FAUX" || up === "FALSE") return false;
  return s;
}

/* ───────────── Texte et affichage ───────────── */

/** Texte comparé sans accents, sans casse, guillemets ni espaces superflus. */
export function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’‘`]/g, "'")
    .replace(/[«»"]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const NUMBER_FMT = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 6 });

export function formatCellValue(v: CellValue): string {
  if (v === null) return "";
  if (typeof v === "number") return NUMBER_FMT.format(v);
  if (typeof v === "boolean") return v ? "VRAI" : "FAUX";
  if (typeof v === "string") return v;
  return v.error;
}
