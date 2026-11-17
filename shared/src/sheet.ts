/**
 * Moteur de calcul des exercices tableur — partagé par la correction serveur (submitQuiz) et l'aperçu
 * côté apprenant. Les formules sont évaluées par fast-formula-parser (MIT ; jamais HyperFormula, GPL).
 *
 *  - Références A1 (« C4 »), plages (« B2:B9 »), une seule feuille.
 *  - Syntaxe française acceptée : =SOMME(B2;B3), =ARRONDI(B4;2), décimales « 0,05 ».
 *  - Fonctions financières ajoutées : VPM/PMT, VA/PV, VC/FV, VAN/NPV, TRI/IRR.
 *  - Références circulaires et formules invalides → erreur (#REF!, #ERROR!…), jamais d'exception.
 */
import FormulaParser from "fast-formula-parser";
import { isFormula, parseLiteral, parseRef, SHEET_MAX_COLS, SHEET_MAX_INPUT, SHEET_MAX_ROWS, type CellValue } from "./sheet-core";

export * from "./sheet-core";

const { FormulaError, FormulaHelpers: H, Types } = FormulaParser;

/* ───────────── Syntaxe française ───────────── */

const FR_FUNCTIONS: Record<string, string> = {
  SOMME: "SUM",
  MOYENNE: "AVERAGE",
  SI: "IF",
  ET: "AND",
  OU: "OR",
  NON: "NOT",
  ARRONDI: "ROUND",
  "ARRONDI.INF": "ROUNDDOWN",
  "ARRONDI.SUP": "ROUNDUP",
  PRODUIT: "PRODUCT",
  SOMMEPROD: "SUMPRODUCT",
  "SOMME.SI": "SUMIF",
  "SOMME.SI.ENS": "SUMIFS",
  "MOYENNE.SI": "AVERAGEIF",
  NB: "COUNT",
  NBVAL: "COUNTA",
  "NB.SI": "COUNTIF",
  "NB.SI.ENS": "COUNTIFS",
  PUISSANCE: "POWER",
  RACINE: "SQRT",
  ENT: "INT",
  MOD: "MOD",
  EXP: "EXP",
  LN: "LN",
  MEDIANE: "MEDIAN",
  "MÉDIANE": "MEDIAN",
  "ECARTYPE.STANDARD": "STDEV.S",
  "ÉCARTYPE.STANDARD": "STDEV.S",
  "SIERREUR": "IFERROR",
  CONCATENER: "CONCATENATE",
  "CONCATÉNER": "CONCATENATE",
  RECHERCHEV: "VLOOKUP",
  VPM: "PMT",
  VA: "PV",
  VC: "FV",
  VAN: "NPV",
  TRI: "IRR",
};

/** Découpe une formule en segments hors chaînes / chaînes littérales ("..."). */
function splitStrings(f: string): { text: string; quoted: boolean }[] {
  const parts: { text: string; quoted: boolean }[] = [];
  let i = 0;
  while (i < f.length) {
    const q = f.indexOf('"', i);
    if (q === -1) {
      parts.push({ text: f.slice(i), quoted: false });
      break;
    }
    if (q > i) parts.push({ text: f.slice(i, q), quoted: false });
    let end = q + 1;
    while (end < f.length) {
      if (f[end] === '"' && f[end + 1] === '"') end += 2;
      else if (f[end] === '"') break;
      else end++;
    }
    parts.push({ text: f.slice(q, end + 1), quoted: true });
    i = end + 1;
  }
  return parts;
}

/**
 * Formule (sans « = ») → syntaxe anglaise attendue par le moteur.
 * Si la formule contient « ; » hors chaînes, on considère la syntaxe française : « , » décimale, « ; » séparateur.
 */
export function toEngineFormula(formula: string): string {
  const parts = splitStrings(formula);
  const french = parts.some((p) => !p.quoted && p.text.includes(";"));
  return parts
    .map((p) => {
      if (p.quoted) return p.text;
      let t = p.text.replace(/([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9.]*)(\s*\()/g, (all, name: string, paren: string) => {
        const en = FR_FUNCTIONS[name.toUpperCase()];
        return en ? `${en}${paren}` : all;
      });
      if (french) t = t.replace(/(\d),(\d)/g, "$1.$2").replace(/;/g, ",");
      return t;
    })
    .join("");
}

/* ───────────── Fonctions financières ───────────── */

type Arg = unknown;
const num = (p: Arg, def?: number): number => {
  if (p == null || (typeof p === "object" && (p as { omitted?: boolean }).omitted)) {
    if (def === undefined) throw FormulaError.VALUE;
    return def;
  }
  return H.accept(p, Types.NUMBER, def) as number;
};
const numbersOf = (params: Arg[]): number[] => {
  const out: number[] = [];
  H.flattenParams(params, null, true, (item) => {
    const v = item && typeof item === "object" && "value" in (item as object) ? (item as { value: unknown }).value : item;
    if (typeof v === "number") out.push(v);
  });
  return out;
};

function npv(rate: number, values: number[]): number {
  return values.reduce((s, v, i) => s + v / Math.pow(1 + rate, i + 1), 0);
}

function irr(values: number[], guess = 0.1): number {
  if (!values.some((v) => v > 0) || !values.some((v) => v < 0)) throw FormulaError.NUM;
  const f = (r: number) => values.reduce((s, v, i) => s + v / Math.pow(1 + r, i), 0);
  const df = (r: number) => values.reduce((s, v, i) => s - (i * v) / Math.pow(1 + r, i + 1), 0);
  let r = guess;
  for (let k = 0; k < 100; k++) {
    const d = df(r);
    if (!Number.isFinite(d) || d === 0) break;
    const next = r - f(r) / d;
    if (!Number.isFinite(next) || next <= -1) break;
    if (Math.abs(next - r) < 1e-12) return next;
    r = next;
  }
  // Repli : dichotomie sur ]-0,99 ; 10].
  let lo = -0.99;
  let hi = 10;
  let flo = f(lo);
  if (flo * f(hi) > 0) throw FormulaError.NUM;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (Math.abs(fm) < 1e-10) return mid;
    if (flo * fm < 0) hi = mid;
    else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

const FINANCIAL = {
  PMT: (rate: Arg, nper: Arg, pv: Arg, fv?: Arg, type?: Arg) => {
    const r = num(rate);
    const n = num(nper);
    const p = num(pv);
    const f = num(fv, 0);
    const t = num(type, 0) ? 1 : 0;
    if (n === 0) throw FormulaError.NUM;
    if (r === 0) return -(p + f) / n;
    const g = Math.pow(1 + r, n);
    return -(r * (f + p * g)) / ((1 + r * t) * (g - 1));
  },
  PV: (rate: Arg, nper: Arg, pmt: Arg, fv?: Arg, type?: Arg) => {
    const r = num(rate);
    const n = num(nper);
    const m = num(pmt);
    const f = num(fv, 0);
    const t = num(type, 0) ? 1 : 0;
    if (r === 0) return -(f + m * n);
    const g = Math.pow(1 + r, n);
    return -(f + (m * (1 + r * t) * (g - 1)) / r) / g;
  },
  FV: (rate: Arg, nper: Arg, pmt: Arg, pv?: Arg, type?: Arg) => {
    const r = num(rate);
    const n = num(nper);
    const m = num(pmt);
    const p = num(pv, 0);
    const t = num(type, 0) ? 1 : 0;
    if (r === 0) return -(p + m * n);
    const g = Math.pow(1 + r, n);
    return -(p * g + (m * (1 + r * t) * (g - 1)) / r);
  },
  NPV: (rate: Arg, ...values: Arg[]) => npv(num(rate), numbersOf(values)),
  IRR: (values: Arg, guess?: Arg) => irr(numbersOf([values]), num(guess, 0.1)),
};

/* ───────────── Évaluation ───────────── */

export interface SheetEvaluation {
  /** Valeur calculée d'une cellule (référence A1). */
  get(ref: string): CellValue;
  /** Grille des valeurs calculées (mêmes dimensions que la grille d'entrée). */
  values: CellValue[][];
}

const toCellValue = (v: unknown): CellValue => {
  if (v instanceof FormulaError) return { error: v.name || "#ERROR!" };
  if (Array.isArray(v)) return toCellValue(v[0]?.[0] ?? null);
  if (typeof v === "number") return Number.isFinite(v) ? v : { error: "#NUM!" };
  if (typeof v === "string" || typeof v === "boolean" || v === null) return v;
  if (v === undefined) return null;
  return { error: "#VALUE!" };
};

/**
 * Évalue une grille (texte brut par cellule). `overrides` remplace des cellules (saisies de l'apprenant).
 * Les dimensions sont plafonnées à SHEET_MAX_ROWS × SHEET_MAX_COLS.
 */
export function evaluateSheet(grid: readonly (readonly string[])[], overrides: Record<string, string> = {}): SheetEvaluation {
  const rows = Math.min(grid.length, SHEET_MAX_ROWS);
  const cols = Math.min(Math.max(0, ...grid.slice(0, rows).map((r) => r.length)), SHEET_MAX_COLS);
  const raw: string[][] = [];
  for (let r = 0; r < rows; r++) {
    raw.push([]);
    for (let c = 0; c < cols; c++) raw[r]!.push(String(grid[r]?.[c] ?? "").slice(0, SHEET_MAX_INPUT));
  }
  for (const [ref, value] of Object.entries(overrides)) {
    const p = parseRef(ref);
    if (p && p.row < rows && p.col < cols) raw[p.row]![p.col] = String(value ?? "").slice(0, SHEET_MAX_INPUT);
  }

  const memo = new Map<string, unknown>();
  const evaluating = new Set<string>();
  const circular = new Set<string>();

  const cellEngineValue = (row: number, col: number): unknown => {
    if (row < 0 || col < 0 || row >= rows || col >= cols) return null;
    const key = `${row}:${col}`;
    if (memo.has(key)) return memo.get(key);
    const s = raw[row]![col]!;
    let v: unknown;
    if (!isFormula(s)) {
      const lit = parseLiteral(s);
      v = lit;
    } else if (evaluating.has(key)) {
      // Référence circulaire : toutes les cellules en cours d'évaluation sont en erreur (même via une plage).
      for (const k of evaluating) circular.add(k);
      return FormulaError.REF;
    } else {
      evaluating.add(key);
      try {
        const body = s.trim().slice(1);
        v = body ? parser.parse(toEngineFormula(body), { sheet: "S", row: row + 1, col: col + 1 }) : null;
      } catch (err) {
        v = err instanceof FormulaError ? err : new FormulaError("#ERROR!");
      } finally {
        evaluating.delete(key);
      }
      if (circular.has(key)) v = FormulaError.REF;
      if (Array.isArray(v)) v = (v as unknown[][])[0]?.[0] ?? null;
      if (typeof v === "number" && !Number.isFinite(v)) v = FormulaError.NUM;
    }
    memo.set(key, v);
    return v;
  };

  const parser: FormulaParser = new FormulaParser({
    functions: FINANCIAL,
    onCell: ({ row, col }) => cellEngineValue(row - 1, col - 1),
    onRange: ({ from, to }) => {
      const out: unknown[][] = [];
      const r1 = Math.min(to.row, rows);
      const c1 = Math.min(to.col, cols);
      for (let r = from.row; r <= Math.max(from.row, r1); r++) {
        const line: unknown[] = [];
        for (let c = from.col; c <= Math.max(from.col, c1); c++) line.push(cellEngineValue(r - 1, c - 1));
        out.push(line);
      }
      return out;
    },
  });

  const values: CellValue[][] = raw.map((line, r) => line.map((_, c) => toCellValue(cellEngineValue(r, c))));
  return {
    values,
    get(ref: string) {
      const p = parseRef(ref);
      if (!p || p.row >= rows || p.col >= cols) return null;
      return values[p.row]![p.col]!;
    },
  };
}
