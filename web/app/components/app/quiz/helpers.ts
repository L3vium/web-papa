/**
 * Utilitaires du lecteur de quiz (Phase 3 — exercices).
 */
import type { FnOutputs } from "@shared/api";
import { clozeBlankIds, questionKind, TRUE_FALSE_OPTIONS, type QuestionKind, type QuizOption, type QuizQuestion, type SubmittedAnswer } from "@shared/models";

export type Correction = FnOutputs["submitQuiz"]["corrections"][number];
export type Answers = Record<string, SubmittedAnswer>;

export const KIND_HINT: Record<QuestionKind, string> = {
  single: "Une seule réponse",
  multiple: "Plusieurs réponses possibles",
  truefalse: "Vrai ou faux",
  numeric: "Réponse numérique",
  ordering: "Remettez les éléments dans le bon ordre",
  matching: "Associez chaque élément à sa correspondance",
  cloze: "Complétez le texte",
  sheet: "Complétez le tableau (valeurs ou formules)",
};

export const asList = (a: SubmittedAnswer | undefined): string[] => (Array.isArray(a) ? a : []);
export const asMap = (a: SubmittedAnswer | undefined): Record<string, string> => (a && !Array.isArray(a) ? a : {});

export const choiceOptions = (q: QuizQuestion): QuizOption[] =>
  questionKind(q) === "truefalse" && (!q.options || q.options.length === 0) ? TRUE_FALSE_OPTIONS : (q.options ?? []);

/** Réponse effective : l'ordre affiché vaut réponse tant que l'apprenant ne l'a pas modifié. */
export function effectiveAnswer(q: QuizQuestion, a: SubmittedAnswer | undefined): SubmittedAnswer | undefined {
  if (questionKind(q) === "ordering" && !Array.isArray(a)) return (q.items ?? []).map((i) => i.id);
  return a;
}

export function isAnswered(q: QuizQuestion, raw: SubmittedAnswer | undefined): boolean {
  const a = effectiveAnswer(q, raw);
  switch (questionKind(q)) {
    case "single":
    case "multiple":
    case "truefalse":
      return asList(a).length > 0;
    case "numeric":
      return (asList(a)[0] ?? "").trim() !== "";
    case "ordering":
      return asList(a).length > 0;
    case "matching":
      return (q.left ?? []).every((l) => !!asMap(a)[l.id]);
    case "cloze":
      return clozeBlankIds(q.clozeText).every((id) => (asMap(a)[id] ?? "").trim() !== "");
    case "sheet":
      return (q.sheet?.editable ?? []).every((ref) => (asMap(a)[ref] ?? "").trim() !== "");
  }
}

export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return `${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

export function formatLimit(sec: number): string {
  if (sec < 60) return `${sec} s`;
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim() : `${m} min`;
}

const NUM = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 6 });
export const formatNumber = (n: number) => NUM.format(n);
