/**
 * Correction des quiz — fonctions PURES (testées dans functions/test/grading.test.ts).
 *
 * Une question est juste ou fausse (pas de demi-point) :
 *  - single / multiple / truefalse : l'ensemble des options cochées est EXACTEMENT l'ensemble attendu ;
 *  - numeric  : valeur dans la tolérance (absolue ou en %), saisie française acceptée (« 1 234,5 ») ;
 *  - ordering : ordre exact ;
 *  - matching : chaque élément de gauche est associé au bon élément de droite ;
 *  - cloze    : chaque blanc correspond à l'une des réponses admises (sans accents, casse ni espaces superflus) ;
 *  - sheet    : la grille est RECALCULÉE côté serveur avec les saisies de l'apprenant (cellules éditables
 *               uniquement) ; chaque cellule cible doit valoir l'attendu (tolérance), formule exigée le cas échéant.
 *
 * Les identifiants de questions inconnus dans la copie sont ignorés ; une question sans corrigé n'est pas notée.
 */
import type { FnOutputs } from "@shared/api";
import {
  clozeBlankIds,
  isChoiceKind,
  questionKind,
  SHEET_DEFAULT_TOLERANCE,
  type QuestionKey,
  type QuestionSolution,
  type Quiz,
  type QuizAnswers,
  type QuizQuestion,
  type SheetExpectation,
  type SubmittedAnswer,
} from "@shared/models";
import { evaluateSheet, formatCellValue, isFormula, normalizeRef, normalizeText, parseLocaleNumber, parseRef, type CellValue } from "@shared/sheet";

export type GradeResult = FnOutputs["submitQuiz"];
type Correction = GradeResult["corrections"][number];

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  if (sa.size !== sb.size) return false;
  for (const x of sa) if (!sb.has(x)) return false;
  return true;
}

const asList = (a: SubmittedAnswer | undefined): string[] => (Array.isArray(a) ? a.filter((x): x is string => typeof x === "string") : []);
const asMap = (a: SubmittedAnswer | undefined): Record<string, string> =>
  a && !Array.isArray(a) && typeof a === "object"
    ? Object.fromEntries(Object.entries(a).filter((e): e is [string, string] => typeof e[1] === "string"))
    : {};

/* ───────────── Par type ───────────── */

export function gradeNumeric(key: Extract<QuestionKey, { kind: "numeric" }>, given: string | undefined): boolean {
  if (typeof given !== "string") return false;
  const x = parseLocaleNumber(given.replace(/%$/, "").trim()); // l'unité « % » est portée par la question
  if (x === null || !Number.isFinite(key.value)) return false;
  const tol = Math.max(0, Number(key.tolerance) || 0);
  const allowed = key.toleranceMode === "pct" ? (Math.abs(key.value) * tol) / 100 : tol;
  return Math.abs(x - key.value) <= allowed + 1e-9 * Math.max(1, Math.abs(key.value));
}

export function gradeOrdering(key: Extract<QuestionKey, { kind: "ordering" }>, given: string[]): boolean {
  return key.order.length > 0 && given.length === key.order.length && key.order.every((id, i) => given[i] === id);
}

export function gradeMatching(key: Extract<QuestionKey, { kind: "matching" }>, given: Record<string, string>): boolean {
  const lefts = Object.keys(key.pairs);
  return lefts.length > 0 && lefts.every((l) => given[l] === key.pairs[l]);
}

export function gradeCloze(key: Extract<QuestionKey, { kind: "cloze" }>, q: QuizQuestion, given: Record<string, string>) {
  const ids = clozeBlankIds(q.clozeText).filter((id) => Array.isArray(key.blanks[id]) && key.blanks[id]!.length > 0);
  const parts: Record<string, boolean> = {};
  for (const id of ids) {
    const g = normalizeText(given[id] ?? "");
    parts[id] = g !== "" && key.blanks[id]!.some((a) => normalizeText(a) === g || numericEqual(a, given[id] ?? ""));
  }
  return { correct: ids.length > 0 && ids.every((id) => parts[id]), parts };
}

/** « 1 000 » et « 1000 », « 3,5 » et « 3.5 » sont équivalents dans un blanc numérique. */
function numericEqual(a: string, b: string): boolean {
  const x = parseLocaleNumber(a);
  const y = parseLocaleNumber(b);
  return x !== null && y !== null && Math.abs(x - y) < 1e-9;
}

export function matchesExpectation(value: CellValue, exp: SheetExpectation): boolean {
  if (typeof exp.value === "number") {
    const n = typeof value === "number" ? value : typeof value === "string" ? parseLocaleNumber(value) : null;
    if (n === null) return false;
    const tol = exp.tolerance != null && Number.isFinite(exp.tolerance) ? Math.max(0, exp.tolerance) : SHEET_DEFAULT_TOLERANCE;
    return Math.abs(n - exp.value) <= tol + 1e-9;
  }
  if (value === null || typeof value === "object") return false;
  const shown = typeof value === "boolean" ? formatCellValue(value) : String(value);
  return normalizeText(shown) === normalizeText(String(exp.value));
}

export function gradeSheet(key: Extract<QuestionKey, { kind: "sheet" }>, q: QuizQuestion, given: Record<string, string>) {
  const spec = q.sheet;
  const grid = (spec?.rows ?? []).map((r) => (Array.isArray(r?.cells) ? r.cells.map((c) => String(c ?? "")) : []));
  const editable = new Set((spec?.editable ?? []).map(normalizeRef).filter((r): r is string => !!r));
  // Seules les cellules éditables sont prises en compte (une saisie sur une cellule fixe est ignorée).
  const inputs: Record<string, string> = {};
  for (const [ref, raw] of Object.entries(given)) {
    const r = normalizeRef(ref);
    if (r && editable.has(r)) inputs[r] = String(raw).slice(0, 500);
  }
  const ev = evaluateSheet(grid, inputs);
  const parts: Record<string, boolean> = {};
  const cells: Extract<QuestionSolution, { kind: "sheet" }>["cells"] = {};
  for (const [ref0, exp] of Object.entries(key.cells)) {
    const ref = normalizeRef(ref0);
    if (!ref) continue;
    const value = ev.get(ref);
    const pos = parseRef(ref)!;
    const rawInCell = ref in inputs ? inputs[ref]! : (grid[pos.row]?.[pos.col] ?? "");
    const formulaOk = !exp.requireFormula || isFormula(rawInCell);
    parts[ref] = formulaOk && matchesExpectation(value, exp);
    cells[ref] = {
      expected: typeof exp.value === "number" ? formatCellValue(exp.value) : String(exp.value),
      got: formatCellValue(value),
      ...(exp.requireFormula ? { requireFormula: true } : {}),
    };
  }
  const refs = Object.keys(parts);
  return { correct: refs.length > 0 && refs.every((r) => parts[r]), parts, solution: { kind: "sheet" as const, cells } };
}

/* ───────────── Quiz complet ───────────── */

export function gradeQuestion(q: QuizQuestion, key: QuizAnswers, given: SubmittedAnswer | undefined): Correction | null {
  const kind = questionKind(q);
  const explanation = key.explanations?.[q.id];
  const base = { questionId: q.id, ...(explanation ? { explanation } : {}) };

  if (isChoiceKind(kind)) {
    const expected = key.answers?.[q.id];
    if (!Array.isArray(expected) || expected.length === 0) return null; // question sans corrigé : non notée
    return { ...base, correct: sameSet(asList(given), expected), correctOptionIds: [...expected] };
  }

  const k = key.keys?.[q.id];
  if (!k || k.kind !== kind) return null;
  switch (k.kind) {
    case "numeric": {
      const correct = gradeNumeric(k, asList(given)[0]);
      return { ...base, correct, correctOptionIds: [], solution: { ...k } };
    }
    case "ordering":
      if (!k.order.length) return null;
      return { ...base, correct: gradeOrdering(k, asList(given)), correctOptionIds: [], solution: { kind: "ordering", order: [...k.order] } };
    case "matching":
      if (!Object.keys(k.pairs).length) return null;
      return { ...base, correct: gradeMatching(k, asMap(given)), correctOptionIds: [], solution: { kind: "matching", pairs: { ...k.pairs } } };
    case "cloze": {
      const r = gradeCloze(k, q, asMap(given));
      if (!Object.keys(r.parts).length) return null;
      const blanks = Object.fromEntries(Object.keys(r.parts).map((id) => [id, k.blanks[id]![0]!]));
      return { ...base, correct: r.correct, correctOptionIds: [], parts: r.parts, solution: { kind: "cloze", blanks } };
    }
    case "sheet": {
      const r = gradeSheet(k, q, asMap(given));
      if (!Object.keys(r.parts).length) return null;
      return { ...base, correct: r.correct, correctOptionIds: [], parts: r.parts, solution: r.solution };
    }
  }
}

export function gradeQuiz(quiz: Quiz, key: QuizAnswers, submitted: Record<string, SubmittedAnswer>): GradeResult {
  const corrections: GradeResult["corrections"] = [];
  let score = 0;

  for (const q of quiz.questions ?? []) {
    const given = Object.prototype.hasOwnProperty.call(submitted, q.id) ? submitted[q.id] : undefined;
    const c = gradeQuestion(q, key, given);
    if (!c) continue;
    if (c.correct) score++;
    corrections.push(c);
  }

  const total = corrections.length;
  const passPercent = Number.isFinite(quiz.passPercent) ? quiz.passPercent : 70;
  const passed = total > 0 && (score / total) * 100 >= passPercent;
  return { score, total, passed, corrections };
}

/**
 * Compétences à créditer pour chaque question notée : la compétence de la question, sinon celles de la formation.
 * Noms nettoyés (longueur, espaces) pour servir de clés de map Firestore.
 */
export function masteryDelta(quiz: Quiz, result: GradeResult, courseCompetencies: readonly string[] = []) {
  const clean = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 60);
  const fallback = [...new Set(courseCompetencies.map(clean).filter(Boolean))];
  const byId = new Map((quiz.questions ?? []).map((q) => [q.id, q]));
  const delta: Record<string, { correct: number; total: number }> = {};
  for (const c of result.corrections) {
    const own = clean(byId.get(c.questionId)?.competency ?? "");
    for (const name of own ? [own] : fallback) {
      if (/^__.*__$/.test(name)) continue; // noms réservés par Firestore
      const d = (delta[name] ??= { correct: 0, total: 0 });
      d.total++;
      if (c.correct) d.correct++;
    }
  }
  return delta;
}
