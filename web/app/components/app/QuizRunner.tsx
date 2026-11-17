/**
 * Quiz : questions lues dans Firestore (sans réponses), correction côté serveur via `submitQuiz`.
 */
import { CheckCircle2, RotateCcw, Trophy, XCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { FnOutputs } from "@shared/api";
import type { Quiz } from "@shared/models";
import { Alert, Button, cx } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";

type Result = FnOutputs["submitQuiz"];

export function QuizRunner({ courseId, lessonId, quiz, onPassed }: { courseId: string; lessonId: string; quiz: Quiz; onPassed?: () => void }) {
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const answered = quiz.questions.filter((q) => (answers[q.id]?.length ?? 0) > 0).length;
  const total = quiz.questions.length;

  function choose(qid: string, oid: string, multiple: boolean) {
    if (result) return;
    setAnswers((a) => {
      const cur = a[qid] ?? [];
      if (!multiple) return { ...a, [qid]: [oid] };
      return { ...a, [qid]: cur.includes(oid) ? cur.filter((x) => x !== oid) : [...cur, oid] };
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (answered < total) {
      setError(`Répondez à toutes les questions (${answered}/${total}).`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const r = await callFn("submitQuiz", { courseId, lessonId, answers });
      setResult(r);
      if (r.passed) onPassed?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function retry() {
    setAnswers({});
    setResult(null);
    setError(null);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const corrections = new Map(result?.corrections.map((c) => [c.questionId, c]) ?? []);
  const pct = result ? Math.round((result.score / Math.max(1, result.total)) * 100) : 0;

  return (
    <form ref={topRef} onSubmit={submit} className="space-y-6" noValidate>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-600">
        <span>
          {total} question{total > 1 ? "s" : ""} · seuil de réussite : {quiz.passPercent} %
        </span>
        {!result && (
          <span aria-live="polite">
            {answered}/{total} répondue{answered > 1 ? "s" : ""}
          </span>
        )}
      </div>

      {result && (
        <div
          ref={resultRef}
          tabIndex={-1}
          role="status"
          className={cx(
            "flex flex-col gap-4 rounded-2xl p-6 outline-none sm:flex-row sm:items-center",
            result.passed ? "bg-brand-50 ring-1 ring-brand-200" : "bg-amber-50 ring-1 ring-amber-200",
          )}
        >
          <span className={cx("flex size-14 shrink-0 items-center justify-center rounded-full", result.passed ? "bg-brand-600 text-white" : "bg-amber-400 text-ink-950")}>
            {result.passed ? <Trophy className="size-7" aria-hidden /> : <RotateCcw className="size-7" aria-hidden />}
          </span>
          <div className="flex-1">
            <p className="font-display text-2xl font-semibold text-ink-900">
              {result.score}/{result.total} · {pct} %
            </p>
            <p className="text-sm text-ink-700">
              {result.passed ? "Bravo, quiz réussi ! La leçon est marquée comme terminée." : `Pas encore : il faut ${quiz.passPercent} % pour valider. Relisez les corrections et retentez votre chance.`}
            </p>
          </div>
          <Button variant={result.passed ? "secondary" : "dark"} onClick={retry}>
            <RotateCcw className="size-4" aria-hidden />
            Recommencer
          </Button>
        </div>
      )}

      <ol className="space-y-5">
        {quiz.questions.map((q, i) => {
          const corr = corrections.get(q.id);
          const selected = answers[q.id] ?? [];
          return (
            <li key={q.id} className="rounded-2xl bg-white p-5 ring-1 ring-ink-100 sm:p-6">
              <fieldset>
                <legend className="flex w-full items-start gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink-100 text-sm font-semibold text-ink-700">{i + 1}</span>
                  <span className="flex-1 font-semibold text-ink-900">
                    {q.prompt}
                    <span className="mt-0.5 block text-xs font-normal text-ink-500">{q.multiple ? "Plusieurs réponses possibles" : "Une seule réponse"}</span>
                  </span>
                  {corr &&
                    (corr.correct ? (
                      <CheckCircle2 className="size-6 shrink-0 text-brand-600" aria-label="Bonne réponse" />
                    ) : (
                      <XCircle className="size-6 shrink-0 text-red-600" aria-label="Mauvaise réponse" />
                    ))}
                </legend>
                <div className="mt-4 space-y-2 sm:pl-10">
                  {q.options.map((o) => {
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
                          type={q.multiple ? "checkbox" : "radio"}
                          name={`q-${q.id}`}
                          value={o.id}
                          checked={checked}
                          disabled={!!result}
                          onChange={() => choose(q.id, o.id, q.multiple)}
                          className={cx("mt-0.5 size-4 border-ink-300 text-brand-600 focus:ring-brand-500", q.multiple && "rounded")}
                        />
                        <span className="flex-1 text-ink-800">{o.text}</span>
                        {corr && isCorrect && <span className="text-xs font-semibold text-brand-700">Bonne réponse</span>}
                      </label>
                    );
                  })}
                </div>
                {corr?.explanation && (
                  <p className="mt-4 rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-700 sm:ml-10">
                    <strong className="text-ink-900">Explication : </strong>
                    {corr.explanation}
                  </p>
                )}
              </fieldset>
            </li>
          );
        })}
      </ol>

      {error && <Alert tone="error">{error}</Alert>}
      {!result && (
        <Button type="submit" size="lg" loading={busy} className="w-full sm:w-auto">
          Valider mes réponses
        </Button>
      )}
    </form>
  );
}
