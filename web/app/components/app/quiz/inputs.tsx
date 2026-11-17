/**
 * Saisie des réponses par type de question (Phase 3 — exercices), avec affichage des corrections.
 * Accessibilité : chaque champ est étiqueté ; la remise en ordre fonctionne au glisser-déposer ET aux boutons.
 */
import { ArrowDown, ArrowUp, Check, GripVertical, X } from "lucide-react";
import { Fragment, useState, type DragEvent } from "react";
import { questionKind, type QuestionSolution, type QuizQuestion, type SubmittedAnswer } from "@shared/models";
import { cx, Select } from "~/components/ui";
import { asList, asMap, choiceOptions, effectiveAnswer, formatNumber, type Correction } from "./helpers";

export interface InputProps {
  q: QuizQuestion;
  value: SubmittedAnswer | undefined;
  onChange: (v: SubmittedAnswer) => void;
  corr?: Correction;
  disabled: boolean;
}

type Sol<K extends QuestionSolution["kind"]> = Extract<QuestionSolution, { kind: K }>;
const solutionOf = <K extends QuestionSolution["kind"]>(corr: Correction | undefined, kind: K) =>
  corr?.solution?.kind === kind ? (corr.solution as Sol<K>) : undefined;

const fieldRing = (state: "ok" | "ko" | null) =>
  state === "ok" ? "ring-brand-400 bg-brand-50" : state === "ko" ? "ring-red-300 bg-red-50" : "ring-ink-200 bg-white focus-within:ring-brand-500";

/* ───────────── QCM / vrai-faux ───────────── */

export function ChoiceInput({ q, value, onChange, corr, disabled }: InputProps) {
  const multiple = questionKind(q) === "multiple";
  const selected = asList(value);
  const choose = (oid: string) => onChange(multiple ? (selected.includes(oid) ? selected.filter((x) => x !== oid) : [...selected, oid]) : [oid]);
  const tf = questionKind(q) === "truefalse";
  return (
    <div className={cx(tf ? "grid max-w-md grid-cols-2 gap-2" : "space-y-2")}>
      {choiceOptions(q).map((o) => {
        const checked = selected.includes(o.id);
        const isCorrect = corr?.correctOptionIds.includes(o.id);
        return (
          <label
            key={o.id}
            className={cx(
              "flex cursor-pointer items-start gap-3 rounded-xl px-4 py-3 text-sm ring-1 transition-colors ring-inset",
              !corr && (checked ? "bg-brand-50 ring-brand-400" : "ring-ink-200 hover:bg-ink-50"),
              corr && isCorrect && "bg-brand-50 ring-brand-400",
              corr && checked && !isCorrect && "bg-red-50 ring-red-300",
              corr && !checked && !isCorrect && "ring-ink-100 opacity-70",
              corr && "cursor-default",
            )}
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name={`q-${q.id}`}
              value={o.id}
              checked={checked}
              disabled={disabled}
              onChange={() => choose(o.id)}
              className={cx("mt-0.5 size-4 border-ink-300 text-brand-600 focus:ring-brand-500", multiple && "rounded")}
            />
            <span className="flex-1 text-ink-800">{o.text}</span>
            {corr && isCorrect && <span className="text-xs font-semibold text-brand-700">Bonne réponse</span>}
          </label>
        );
      })}
    </div>
  );
}

/* ───────────── Numérique ───────────── */

export function NumericInput({ q, value, onChange, corr, disabled }: InputProps) {
  const sol = solutionOf(corr, "numeric");
  const id = `num-${q.id}`;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="sr-only">
        Votre réponse{q.unit ? ` (${q.unit})` : ""}
      </label>
      <div className={cx("flex max-w-xs items-center rounded-xl ring-1 ring-inset", fieldRing(corr ? (corr.correct ? "ok" : "ko") : null))}>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={asList(value)[0] ?? ""}
          disabled={disabled}
          onChange={(e) => onChange([e.target.value.slice(0, 40)])}
          placeholder="Ex. 1 234,56"
          className="h-11 w-full min-w-0 rounded-xl border-0 bg-transparent px-4 text-sm tabular-nums text-ink-900 focus:ring-0"
        />
        {q.unit && <span className="pr-4 text-sm font-medium text-ink-500">{q.unit}</span>}
      </div>
      {sol && !corr?.correct && (
        <p className="text-sm text-ink-700">
          Réponse attendue : <strong className="tabular-nums">{formatNumber(sol.value)}</strong>
          {q.unit ? ` ${q.unit}` : ""}
          {sol.tolerance > 0 && (
            <span className="text-ink-500">
              {" "}
              (tolérance ± {formatNumber(sol.tolerance)}
              {sol.toleranceMode === "pct" ? " %" : q.unit ? ` ${q.unit}` : ""})
            </span>
          )}
        </p>
      )}
    </div>
  );
}

/* ───────────── Remise en ordre ───────────── */

export function OrderingInput({ q, value, onChange, corr, disabled }: InputProps) {
  const order = asList(effectiveAnswer(q, value));
  const byId = new Map((q.items ?? []).map((i) => [i.id, i]));
  const sol = solutionOf(corr, "ordering");
  const [dragging, setDragging] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
    setAnnounce(`« ${byId.get(item!)?.text ?? ""} » déplacé en position ${to + 1} sur ${order.length}.`);
  };
  const onDrop = (e: DragEvent, to: number) => {
    e.preventDefault();
    if (dragging) move(order.indexOf(dragging), to);
    setDragging(null);
  };

  return (
    <div className="space-y-3">
      <ol className="space-y-2" aria-label="Éléments à ordonner">
        {order.map((itemId, i) => {
          const ok = sol ? sol.order[i] === itemId : null;
          return (
            <li
              key={itemId}
              draggable={!disabled}
              onDragStart={(e) => {
                setDragging(itemId);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragEnd={() => setDragging(null)}
              onDragOver={(e) => !disabled && e.preventDefault()}
              onDrop={(e) => onDrop(e, i)}
              className={cx(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ring-1 ring-inset transition-colors",
                ok === true && "bg-brand-50 ring-brand-400",
                ok === false && "bg-red-50 ring-red-300",
                ok === null && "bg-white ring-ink-200",
                dragging === itemId && "opacity-50",
                !disabled && "cursor-grab active:cursor-grabbing",
              )}
            >
              {!disabled && <GripVertical className="size-4 shrink-0 text-ink-400" aria-hidden />}
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink-100 text-xs font-semibold text-ink-700 tabular-nums">{i + 1}</span>
              <span className="flex-1 text-ink-800">{byId.get(itemId)?.text ?? "—"}</span>
              {!disabled && (
                <span className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => move(i, i - 1)}
                    disabled={i === 0}
                    aria-label={`Monter « ${byId.get(itemId)?.text ?? ""} »`}
                    className="inline-flex size-8 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-800 disabled:opacity-30"
                  >
                    <ArrowUp className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, i + 1)}
                    disabled={i === order.length - 1}
                    aria-label={`Descendre « ${byId.get(itemId)?.text ?? ""} »`}
                    className="inline-flex size-8 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-800 disabled:opacity-30"
                  >
                    <ArrowDown className="size-4" aria-hidden />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      {sol && !corr?.correct && (
        <div className="rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-700">
          <p className="font-semibold text-ink-900">Ordre attendu</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            {sol.order.map((id) => (
              <li key={id}>{byId.get(id)?.text ?? id}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/* ───────────── Association ───────────── */

export function MatchingInput({ q, value, onChange, corr, disabled }: InputProps) {
  const map = asMap(value);
  const sol = solutionOf(corr, "matching");
  const rightText = new Map((q.right ?? []).map((r) => [r.id, r.text]));
  return (
    <div className="space-y-2">
      {(q.left ?? []).map((l) => {
        const id = `match-${q.id}-${l.id}`;
        const ok = sol ? sol.pairs[l.id] === map[l.id] : null;
        return (
          <div key={l.id} className={cx("grid gap-2 rounded-xl p-3 ring-1 ring-inset sm:grid-cols-[1fr_minmax(0,1fr)] sm:items-center", fieldRing(ok === null ? null : ok ? "ok" : "ko"))}>
            <label htmlFor={id} className="text-sm font-medium text-ink-900">
              {l.text}
            </label>
            <div>
              <Select id={id} value={map[l.id] ?? ""} disabled={disabled} onChange={(e) => onChange({ ...map, [l.id]: e.target.value })}>
                <option value="">— Choisir —</option>
                {(q.right ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.text}
                  </option>
                ))}
              </Select>
              {sol && ok === false && <p className="mt-1 text-xs text-ink-700">Attendu : {rightText.get(sol.pairs[l.id] ?? "") ?? "—"}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ───────────── Texte à trous ───────────── */

export function ClozeInput({ q, value, onChange, corr, disabled }: InputProps) {
  const map = asMap(value);
  const sol = solutionOf(corr, "cloze");
  const parts = (q.clozeText ?? "").split(/(\{\{[A-Za-z0-9_-]{1,32}\}\})/g);
  let n = 0;
  return (
    <p className="text-[15px] leading-10 whitespace-pre-wrap text-ink-800">
      {parts.map((part, i) => {
        const m = /^\{\{([A-Za-z0-9_-]{1,32})\}\}$/.exec(part);
        if (!m) return <Fragment key={i}>{part}</Fragment>;
        const blank = m[1]!;
        n++;
        const ok = corr?.parts ? corr.parts[blank] : undefined;
        const width = Math.min(18, Math.max(6, (map[blank]?.length ?? 0) + 2));
        return (
          <span key={i} className="inline-flex items-baseline gap-1 align-baseline">
            <input
              type="text"
              aria-label={`Blanc ${n}`}
              autoComplete="off"
              spellCheck={false}
              value={map[blank] ?? ""}
              disabled={disabled}
              onChange={(e) => onChange({ ...map, [blank]: e.target.value.slice(0, 120) })}
              style={{ width: `${width}ch` }}
              className={cx(
                "mx-0.5 h-8 rounded-md border-0 px-2 text-center text-sm font-medium ring-1 ring-inset focus:ring-2 focus:ring-brand-500",
                ok === true && "bg-brand-50 text-brand-800 ring-brand-400",
                ok === false && "bg-red-50 text-red-800 ring-red-300",
                ok === undefined && "bg-ink-50 text-ink-900 ring-ink-300",
              )}
            />
            {ok === true && <Check className="size-4 text-brand-600" aria-label="Juste" />}
            {ok === false && (
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-700">
                <X className="size-3.5 text-red-600" aria-label="Faux" />
                {sol?.blanks[blank]}
              </span>
            )}
          </span>
        );
      })}
    </p>
  );
}
