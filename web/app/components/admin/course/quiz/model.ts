/**
 * Modèle d'édition des quiz (Phase 3 — exercices) : conversion stockage ⇄ formulaire, validation.
 * Les questions (lisibles par les élèves) ne contiennent JAMAIS la solution : ordre et colonne de droite mélangés,
 * blancs remplacés par des marqueurs, attendus du tableur dans quizAnswers (admin uniquement).
 */
import {
  clozeBlankIds,
  isChoiceKind,
  questionKind,
  TRUE_FALSE_OPTIONS,
  type QuestionKey,
  type QuestionKind,
  type QuizAnswers,
  type QuizContext,
  type QuizQuestion,
  type SheetExpectation,
} from "@shared/models";
import { normalizeRef, parseLocaleNumber, parseRefList, refName } from "@shared/sheet-core";
import { shortId } from "~/components/admin/ui";

export interface Option {
  id: string;
  text: string;
}
export interface Pair {
  leftId: string;
  rightId: string;
  left: string;
  right: string;
}
export interface TargetRow {
  ref: string;
  value: string;
  tolerance: string;
  requireFormula: boolean;
}
export interface SheetDraft {
  rows: string[][];
  editable: string;
  targets: TargetRow[];
  /** Solution de référence (cellule éditable → saisie). */
  solution: Record<string, string>;
}

export interface EditableQuestion {
  id: string;
  kind: QuestionKind;
  prompt: string;
  competency: string;
  contextId: string;
  explanation: string;
  /** single / multiple */
  options: Option[];
  correct: string[];
  /** truefalse */
  tf: "true" | "false" | "";
  /** numeric */
  numValue: string;
  numTolerance: string;
  numMode: "abs" | "pct";
  unit: string;
  /** ordering : éléments dans l'ORDRE JUSTE */
  items: Option[];
  /** matching */
  pairs: Pair[];
  /** cloze : texte avec [[réponse|variante]] */
  clozeSource: string;
  sheet: SheetDraft;
}

export const KIND_LABELS: Record<QuestionKind, string> = {
  single: "Choix unique",
  multiple: "Choix multiple",
  truefalse: "Vrai / faux",
  numeric: "Réponse numérique",
  ordering: "Remise dans l'ordre",
  matching: "Association",
  cloze: "Texte à trous",
  sheet: "Exercice tableur",
};

const emptySheet = (): SheetDraft => ({
  rows: [
    ["Poste", "Montant"],
    ["", ""],
    ["", ""],
  ],
  editable: "",
  targets: [],
  solution: {},
});

export function newQuestion(kind: QuestionKind = "single"): EditableQuestion {
  return {
    id: shortId("q"),
    kind,
    prompt: "",
    competency: "",
    contextId: "",
    explanation: "",
    options: [
      { id: shortId("o"), text: "" },
      { id: shortId("o"), text: "" },
    ],
    correct: [],
    tf: "",
    numValue: "",
    numTolerance: "0",
    numMode: "abs",
    unit: "",
    items: [
      { id: shortId("i"), text: "" },
      { id: shortId("i"), text: "" },
      { id: shortId("i"), text: "" },
    ],
    pairs: [0, 1].map(() => ({ leftId: shortId("l"), rightId: shortId("r"), left: "", right: "" })),
    clozeSource: "",
    sheet: emptySheet(),
  };
}

/* ───────────── Stockage → formulaire ───────────── */

export function fromStored(q: QuizQuestion, answers: QuizAnswers | undefined): EditableQuestion {
  const kind = questionKind(q);
  const key = answers?.keys?.[q.id];
  const base = newQuestion(kind);
  const e: EditableQuestion = {
    ...base,
    id: q.id,
    prompt: q.prompt ?? "",
    competency: q.competency ?? "",
    contextId: q.contextId ?? "",
    explanation: answers?.explanations?.[q.id] ?? "",
  };
  if (kind === "single" || kind === "multiple") {
    e.options = (q.options ?? []).map((o) => ({ ...o }));
    e.correct = answers?.answers?.[q.id] ?? [];
  } else if (kind === "truefalse") {
    const v = answers?.answers?.[q.id]?.[0];
    e.tf = v === "true" || v === "false" ? v : "";
  } else if (kind === "numeric") {
    e.unit = q.unit ?? "";
    if (key?.kind === "numeric") {
      e.numValue = String(key.value).replace(".", ",");
      e.numTolerance = String(key.tolerance ?? 0).replace(".", ",");
      e.numMode = key.toleranceMode;
    }
  } else if (kind === "ordering") {
    const byId = new Map((q.items ?? []).map((i) => [i.id, i]));
    const order = key?.kind === "ordering" ? key.order : (q.items ?? []).map((i) => i.id);
    e.items = order.map((id) => byId.get(id)).filter((x): x is Option => !!x).map((x) => ({ ...x }));
  } else if (kind === "matching") {
    const right = new Map((q.right ?? []).map((r) => [r.id, r.text]));
    const pairs = key?.kind === "matching" ? key.pairs : {};
    e.pairs = (q.left ?? []).map((l) => ({ leftId: l.id, rightId: pairs[l.id] ?? shortId("r"), left: l.text, right: right.get(pairs[l.id] ?? "") ?? "" }));
  } else if (kind === "cloze") {
    const blanks = key?.kind === "cloze" ? key.blanks : {};
    e.clozeSource = (q.clozeText ?? "").replace(/\{\{([A-Za-z0-9_-]{1,32})\}\}/g, (_, id: string) => `[[${(blanks[id] ?? []).join("|")}]]`);
  } else if (kind === "sheet") {
    const cells = key?.kind === "sheet" ? key.cells : {};
    e.sheet = {
      rows: (q.sheet?.rows ?? []).map((r) => [...(r.cells ?? [])]),
      editable: (q.sheet?.editable ?? []).join(", "),
      targets: (q.sheet?.targets ?? []).map((ref) => ({
        ref,
        value: cells[ref] ? String(cells[ref]!.value).replace(/^(-?\d+)\.(\d+)$/, "$1,$2") : "",
        tolerance: cells[ref]?.tolerance != null ? String(cells[ref]!.tolerance).replace(".", ",") : "",
        requireFormula: cells[ref]?.requireFormula === true,
      })),
      solution: key?.kind === "sheet" ? { ...(key.solution ?? {}) } : {},
    };
  }
  return e;
}

/* ───────────── Formulaire → stockage ───────────── */

/** Mélange (Fisher–Yates) en évitant de laisser l'ordre initial quand c'est possible. */
export function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let attempt = 0; attempt < 5; attempt++) {
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    if (out.length < 2 || out.some((x, i) => x !== list[i])) break;
  }
  return out;
}

const CLOZE_SOURCE_RE = /\[\[([^\]]*)\]\]/g;

export function parseClozeSource(source: string) {
  const blanks: Record<string, string[]> = {};
  let n = 0;
  const text = source.replace(CLOZE_SOURCE_RE, (_, inner: string) => {
    const id = `b${++n}`;
    blanks[id] = inner.split("|").map((s) => s.trim()).filter(Boolean);
    return `{{${id}}}`;
  });
  return { text, blanks };
}

const num = (s: string) => parseLocaleNumber(s.trim());

export function toStored(questions: EditableQuestion[]) {
  const stored: QuizQuestion[] = [];
  const answers: Record<string, string[]> = {};
  const keys: Record<string, QuestionKey> = {};
  for (const e of questions) {
    const q: QuizQuestion = {
      id: e.id,
      prompt: e.prompt.trim(),
      kind: e.kind,
      multiple: e.kind === "multiple",
      options: [],
      ...(e.competency.trim() ? { competency: e.competency.trim() } : {}),
      ...(e.contextId ? { contextId: e.contextId } : {}),
    };
    switch (e.kind) {
      case "single":
      case "multiple":
        q.options = e.options.map((o) => ({ id: o.id, text: o.text.trim() }));
        answers[e.id] = e.correct.filter((c) => e.options.some((o) => o.id === c));
        break;
      case "truefalse":
        q.options = TRUE_FALSE_OPTIONS;
        answers[e.id] = e.tf ? [e.tf] : [];
        break;
      case "numeric":
        if (e.unit.trim()) q.unit = e.unit.trim();
        keys[e.id] = { kind: "numeric", value: num(e.numValue) ?? 0, tolerance: Math.abs(num(e.numTolerance) ?? 0), toleranceMode: e.numMode };
        break;
      case "ordering": {
        const items = e.items.map((i) => ({ id: i.id, text: i.text.trim() }));
        q.items = shuffled(items);
        keys[e.id] = { kind: "ordering", order: items.map((i) => i.id) };
        break;
      }
      case "matching":
        q.left = e.pairs.map((p) => ({ id: p.leftId, text: p.left.trim() }));
        q.right = shuffled(e.pairs.map((p) => ({ id: p.rightId, text: p.right.trim() })));
        keys[e.id] = { kind: "matching", pairs: Object.fromEntries(e.pairs.map((p) => [p.leftId, p.rightId])) };
        break;
      case "cloze": {
        const { text, blanks } = parseClozeSource(e.clozeSource);
        q.clozeText = text;
        keys[e.id] = { kind: "cloze", blanks };
        break;
      }
      case "sheet": {
        const editable = parseRefList(e.sheet.editable);
        const cells: Record<string, SheetExpectation> = {};
        for (const t of e.sheet.targets) {
          const ref = normalizeRef(t.ref);
          if (!ref) continue;
          const n = num(t.value);
          const tol = t.tolerance.trim() ? num(t.tolerance) : null;
          cells[ref] = {
            value: n ?? t.value.trim(),
            ...(n !== null && tol !== null ? { tolerance: Math.abs(tol) } : {}),
            ...(t.requireFormula ? { requireFormula: true } : {}),
          };
        }
        const width = Math.max(1, ...e.sheet.rows.map((r) => r.length));
        q.sheet = {
          // Les cellules à compléter sont toujours vides au départ (aucune fuite de solution).
          rows: e.sheet.rows.map((r, ri) => ({ cells: Array.from({ length: width }, (_, i) => (editable.includes(refName(ri, i)) ? "" : (r[i] ?? "").trim())) })),
          editable,
          targets: Object.keys(cells),
        };
        const solution = Object.fromEntries(Object.entries(e.sheet.solution).filter(([ref, v]) => editable.includes(ref) && v.trim()));
        keys[e.id] = { kind: "sheet", cells, ...(Object.keys(solution).length ? { solution } : {}) };
        break;
      }
    }
    stored.push(q);
  }
  return { questions: stored, answers, keys };
}

/* ───────────── Validation ───────────── */

export function validate(questions: EditableQuestion[], passPercent: number, timeLimitMin: number | null, contexts: QuizContext[]): string[] {
  const errors: string[] = [];
  if (questions.length === 0) errors.push("Ajoutez au moins une question.");
  if (!Number.isInteger(passPercent) || passPercent < 0 || passPercent > 100) errors.push("Le seuil de réussite doit être un entier entre 0 et 100.");
  if (timeLimitMin !== null && (!Number.isFinite(timeLimitMin) || timeLimitMin < 0.5 || timeLimitMin > 240))
    errors.push("La durée doit être comprise entre 0,5 et 240 minutes (laisser vide = sans minuteur).");
  contexts.forEach((c, i) => {
    if (!c.title.trim()) errors.push(`Étude de cas ${i + 1} : le titre est vide.`);
  });
  const contextIds = new Set(contexts.map((c) => c.id));

  questions.forEach((q, i) => {
    const n = `Question ${i + 1}`;
    if (!q.prompt.trim()) errors.push(`${n} : l'énoncé est vide.`);
    if (q.contextId && !contextIds.has(q.contextId)) errors.push(`${n} : l'étude de cas associée n'existe plus.`);
    if (q.competency.length > 60) errors.push(`${n} : compétence trop longue (60 caractères maximum).`);
    switch (q.kind) {
      case "single":
      case "multiple": {
        const filled = q.options.filter((o) => o.text.trim());
        if (filled.length < 2) errors.push(`${n} : au moins 2 réponses renseignées sont nécessaires.`);
        if (filled.length !== q.options.length) errors.push(`${n} : supprimez les réponses vides.`);
        const correct = q.correct.filter((c) => q.options.some((o) => o.id === c));
        if (correct.length === 0) errors.push(`${n} : cochez au moins une bonne réponse.`);
        if (q.kind === "single" && correct.length > 1) errors.push(`${n} : une seule bonne réponse en choix unique.`);
        break;
      }
      case "truefalse":
        if (!q.tf) errors.push(`${n} : indiquez si l'affirmation est vraie ou fausse.`);
        break;
      case "numeric":
        if (num(q.numValue) === null) errors.push(`${n} : la valeur attendue doit être un nombre.`);
        if (num(q.numTolerance || "0") === null) errors.push(`${n} : la tolérance doit être un nombre.`);
        break;
      case "ordering":
        if (q.items.filter((x) => x.text.trim()).length < 2 || q.items.some((x) => !x.text.trim())) errors.push(`${n} : au moins 2 éléments, aucun vide.`);
        break;
      case "matching":
        if (q.pairs.length < 2 || q.pairs.some((p) => !p.left.trim() || !p.right.trim())) errors.push(`${n} : au moins 2 paires complètes.`);
        break;
      case "cloze": {
        const { text, blanks } = parseClozeSource(q.clozeSource);
        const ids = clozeBlankIds(text);
        if (ids.length === 0) errors.push(`${n} : ajoutez au moins un blanc, ex. « Le ratio [[LCR]] ».`);
        if (ids.some((id) => (blanks[id] ?? []).length === 0)) errors.push(`${n} : chaque blanc doit contenir au moins une réponse admise.`);
        break;
      }
      case "sheet": {
        const editable = parseRefList(q.sheet.editable);
        if (q.sheet.rows.length === 0) errors.push(`${n} : le tableau est vide.`);
        if (editable.length === 0) errors.push(`${n} : indiquez au moins une cellule à compléter (ex. « B3, B4 »).`);
        if (q.sheet.targets.length === 0) errors.push(`${n} : indiquez au moins une cellule vérifiée.`);
        q.sheet.targets.forEach((t) => {
          const ref = normalizeRef(t.ref);
          if (!ref) errors.push(`${n} : référence de cellule invalide « ${t.ref} ».`);
          else if (!t.value.trim()) errors.push(`${n} : valeur attendue manquante pour ${ref}.`);
          if (t.requireFormula && ref && !editable.includes(ref)) errors.push(`${n} : « formule exigée » n'a de sens que pour une cellule à compléter (${ref}).`);
        });
        break;
      }
    }
  });
  return errors;
}

/** Conversion d'une question vers un autre type : on garde l'énoncé, la compétence, le contexte et l'explication. */
export function changeKind(q: EditableQuestion, kind: QuestionKind): EditableQuestion {
  const fresh = newQuestion(kind);
  const keepChoices = isChoiceKind(q.kind) && (kind === "single" || kind === "multiple");
  return {
    ...fresh,
    id: q.id,
    kind,
    prompt: q.prompt,
    competency: q.competency,
    contextId: q.contextId,
    explanation: q.explanation,
    ...(keepChoices ? { options: q.options, correct: kind === "single" ? q.correct.slice(0, 1) : q.correct } : {}),
  };
}

export const newContext = (): QuizContext => ({ id: shortId("cas"), title: "", md: "" });
