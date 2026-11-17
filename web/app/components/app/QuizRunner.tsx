/**
 * Quiz : questions lues dans Firestore (sans réponses), correction côté serveur via `submitQuiz`.
 *
 * Phase 3 — exercices :
 *  - tous les types (QCM, vrai/faux, numérique, ordre, association, texte à trous, tableur) et études de cas ;
 *  - quiz minuté : écran de démarrage → startQuizAttempt (minuteur serveur) → compte à rebours visible →
 *    envoi automatique à la fin du temps ;
 *  - corrections détaillées, explications, meilleur score et historique des tentatives.
 *
 * Props historiques conservées (courseId, lessonId, quiz, onPassed) ; `onComplete` reçoit chaque résultat.
 */
import { AlertTriangle, CheckCircle2, Clock, RotateCcw, XCircle } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { FnOutputs } from "@shared/api";
import { questionKind, type Quiz, type QuizContext, type QuizQuestion, type SubmittedAnswer } from "@shared/models";
import { Markdown } from "~/components/Markdown";
import { Alert, Button, cx, Spinner } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { useQuizAttempts } from "./progression";
import { AttemptHistory } from "./quiz/AttemptHistory";
import { asMap, effectiveAnswer, formatClock, formatLimit, isAnswered, KIND_HINT, type Answers, type Correction } from "./quiz/helpers";
import { ChoiceInput, ClozeInput, MatchingInput, NumericInput, OrderingInput, type InputProps } from "./quiz/inputs";

const SheetGrid = lazy(() => import("./quiz/SheetGrid"));

type Result = FnOutputs["submitQuiz"];

interface QuizRunnerProps {
  courseId: string;
  lessonId: string;
  quiz: Quiz;
  onPassed?: () => void;
  /** Appelé après chaque correction (réussie ou non). */
  onComplete?: (result: Result) => void;
}

export function QuizRunner({ courseId, lessonId, quiz, onPassed, onComplete }: QuizRunnerProps) {
  const timeLimit = typeof quiz.timeLimitSec === "number" && quiz.timeLimitSec > 0 ? quiz.timeLimitSec : null;
  const [started, setStarted] = useState(!timeLimit);
  const [attempt, setAttempt] = useState<{ id: string; deadline: number | null } | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const attempts = useQuizAttempts(courseId, lessonId);

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const total = quiz.questions.length;
  const answered = quiz.questions.filter((q) => isAnswered(q, answers[q.id])).length;

  const setAnswer = (qid: string, v: SubmittedAnswer) => !result && setAnswers((a) => ({ ...a, [qid]: v }));

  async function start() {
    setError(null);
    setBusy(true);
    try {
      const r = await callFn("startQuizAttempt", { courseId, lessonId });
      // Délai mesuré à réception (indépendant de l'horloge du poste).
      const deadline = r.expiresAt !== null ? Date.now() + (r.expiresAt - r.startedAt) : null;
      setAttempt({ id: r.attemptId, deadline });
      setAnswers({});
      setResult(null);
      setStarted(true);
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const submit = useCallback(
    async (force: boolean) => {
      if (submitting.current) return; // envoi manuel et envoi automatique simultanés
      const current = answersRef.current;
      const done = quiz.questions.filter((q) => isAnswered(q, current[q.id])).length;
      if (!force && done < total) {
        setError(`Répondez à toutes les questions (${done}/${total}).`);
        return;
      }
      setError(null);
      setBusy(true);
      submitting.current = true;
      try {
        const payload: Record<string, SubmittedAnswer> = {};
        for (const q of quiz.questions) {
          const a = effectiveAnswer(q, current[q.id]);
          if (a !== undefined) payload[q.id] = a;
        }
        const r = await callFn("submitQuiz", { courseId, lessonId, answers: payload, attemptId: attempt?.id });
        setResult(r);
        onComplete?.(r);
        if (r.passed) onPassed?.();
      } catch (err) {
        setError(errorMessage(err));
        if (timeLimit) {
          // Tentative consommée ou expirée : il faut en relancer une.
          setStarted(false);
          setAttempt(null);
        }
      } finally {
        submitting.current = false;
        setBusy(false);
      }
    },
    [quiz.questions, total, courseId, lessonId, attempt?.id, onComplete, onPassed, timeLimit],
  );

  function retry() {
    setAnswers({});
    setResult(null);
    setError(null);
    if (timeLimit) {
      setStarted(false);
      setAttempt(null);
    }
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const corrections = useMemo(() => new Map(result?.corrections.map((c) => [c.questionId, c]) ?? []), [result]);
  const contexts = useMemo(() => new Map((quiz.contexts ?? []).map((c) => [c.id, c])), [quiz.contexts]);
  const pct = result ? Math.round((result.score / Math.max(1, result.total)) * 100) : 0;

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-600">
      <span>
        {total} question{total > 1 ? "s" : ""} · seuil de réussite : {quiz.passPercent} %{timeLimit ? ` · durée : ${formatLimit(timeLimit)}` : ""}
      </span>
      {started && !result && (
        <span aria-live="polite">
          {answered}/{total} répondue{answered > 1 ? "s" : ""}
        </span>
      )}
    </div>
  );

  if (!started) {
    return (
      <form ref={topRef} className="space-y-5" onSubmit={(e) => (e.preventDefault(), void start())}>
        {header}
        <div className="rounded-2xl bg-white p-6 ring-1 ring-ink-100 sm:p-8">
          <span className="flex size-11 items-center justify-center rounded-xl bg-ink-900 text-white">
            <Clock className="size-5" aria-hidden />
          </span>
          <h3 className="mt-4 font-display text-xl font-semibold text-ink-900">Évaluation chronométrée</h3>
          <p className="mt-2 max-w-prose text-sm text-ink-600">
            Vous disposez de <strong className="text-ink-900">{formatLimit(timeLimit!)}</strong> pour répondre aux {total} questions. Le chronomètre démarre dès que vous
            cliquez sur « Commencer ». À l'issue du temps imparti, vos réponses sont envoyées automatiquement.
          </p>
          <Button type="submit" className="mt-6" loading={busy}>
            Commencer l'évaluation
          </Button>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <AttemptHistory attempts={attempts.data} />
      </form>
    );
  }

  return (
    <form ref={topRef} onSubmit={(e: FormEvent) => (e.preventDefault(), void submit(false))} className="space-y-6" noValidate>
      {header}
      {attempt?.deadline && !result && <Countdown deadline={attempt.deadline} onElapsed={() => void submit(true)} />}
      {!result && <AttemptHistory attempts={attempts.data} />}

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
            {result.passed ? <CheckCircle2 className="size-7" aria-hidden /> : <RotateCcw className="size-7" aria-hidden />}
          </span>
          <div className="flex-1">
            <p className="font-display text-2xl font-semibold text-ink-900">
              {result.score}/{result.total} · {pct} %
            </p>
            <p className="text-sm text-ink-700">
              {result.passed
                ? "Évaluation validée. La leçon est marquée comme terminée."
                : `Évaluation non validée : le seuil est de ${quiz.passPercent} %. Consultez les corrections ci-dessous avant une nouvelle tentative.`}
            </p>
          </div>
          <Button variant={result.passed ? "secondary" : "dark"} onClick={retry}>
            <RotateCcw className="size-4" aria-hidden />
            Nouvelle tentative
          </Button>
        </div>
      )}
      {result && <AttemptHistory attempts={attempts.data} />}

      <ol className="space-y-5">
        {quiz.questions.map((q, i) => {
          const ctx = q.contextId ? contexts.get(q.contextId) : undefined;
          const startsCase = ctx && quiz.questions[i - 1]?.contextId !== q.contextId;
          return (
            <QuestionBlock
              key={q.id}
              q={q}
              index={i}
              caseContext={startsCase ? ctx : undefined}
              inCase={!!ctx}
              value={answers[q.id]}
              onChange={(v) => setAnswer(q.id, v)}
              corr={corrections.get(q.id)}
              disabled={!!result || busy}
            />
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

/* ───────────── Question ───────────── */

function QuestionBlock({
  q,
  index,
  caseContext,
  inCase,
  ...input
}: { q: QuizQuestion; index: number; caseContext?: QuizContext; inCase: boolean } & Omit<InputProps, "q">) {
  const kind = questionKind(q);
  const { corr } = input;
  let body: ReactNode;
  switch (kind) {
    case "single":
    case "multiple":
    case "truefalse":
      body = <ChoiceInput q={q} {...input} />;
      break;
    case "numeric":
      body = <NumericInput q={q} {...input} />;
      break;
    case "ordering":
      body = <OrderingInput q={q} {...input} />;
      break;
    case "matching":
      body = <MatchingInput q={q} {...input} />;
      break;
    case "cloze":
      body = <ClozeInput q={q} {...input} />;
      break;
    case "sheet":
      body = q.sheet ? (
        <Suspense fallback={<Spinner />}>
          <SheetGrid
            spec={q.sheet}
            value={asMap(input.value)}
            onChange={input.onChange}
            disabled={input.disabled}
            parts={corr?.parts}
            solution={corr?.solution?.kind === "sheet" ? corr.solution : undefined}
            label={`Tableau de la question ${index + 1}`}
          />
        </Suspense>
      ) : null;
      break;
  }

  return (
    <li>
      {caseContext && (
        <section className="mb-3 rounded-2xl border-l-4 border-ink-800 bg-ink-50 p-5 sm:p-6" aria-label={`Étude de cas : ${caseContext.title}`}>
          <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Étude de cas</p>
          <h3 className="mt-1 font-display text-lg font-semibold text-ink-900">{caseContext.title}</h3>
          {caseContext.md && <Markdown className="prose-content mt-3 text-sm">{caseContext.md}</Markdown>}
        </section>
      )}
      <div className={cx("rounded-2xl bg-white p-5 ring-1 ring-ink-100 sm:p-6", inCase && "sm:ml-4")}>
        <fieldset>
          <legend className="flex w-full items-start gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink-100 text-sm font-semibold text-ink-700">{index + 1}</span>
            <span className="flex-1 font-semibold whitespace-pre-line text-ink-900">
              {q.prompt}
              <span className="mt-0.5 block text-xs font-normal text-ink-500">
                {KIND_HINT[kind]}
                {kind === "numeric" && q.unit ? ` (en ${q.unit})` : ""}
                {q.competency ? ` · ${q.competency}` : ""}
              </span>
            </span>
            {corr &&
              (corr.correct ? (
                <CheckCircle2 className="size-6 shrink-0 text-brand-600" aria-label="Bonne réponse" />
              ) : (
                <XCircle className="size-6 shrink-0 text-red-600" aria-label="Mauvaise réponse" />
              ))}
          </legend>
          <div className="mt-4 sm:pl-10">{body}</div>
          {corr?.explanation && (
            <p className="mt-4 rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-700 sm:ml-10">
              <strong className="text-ink-900">Explication : </strong>
              {corr.explanation}
            </p>
          )}
        </fieldset>
      </div>
    </li>
  );
}

/* ───────────── Compte à rebours ───────────── */

const ANNOUNCE_AT = [300, 60, 30, 10];

function Countdown({ deadline, onElapsed }: { deadline: number; onElapsed: () => void }) {
  const [left, setLeft] = useState(() => (deadline - Date.now()) / 1000);
  const [announce, setAnnounce] = useState("");
  const fired = useRef(false);
  const elapsedRef = useRef(onElapsed);
  elapsedRef.current = onElapsed;

  useEffect(() => {
    fired.current = false;
    let lastAnnounced = Infinity;
    const tick = () => {
      const s = (deadline - Date.now()) / 1000;
      setLeft(s);
      const mark = ANNOUNCE_AT.find((a) => s <= a && a < lastAnnounced);
      if (mark !== undefined && s > 0) {
        lastAnnounced = mark;
        setAnnounce(mark >= 60 ? `Il reste ${mark / 60} minute${mark >= 120 ? "s" : ""}.` : `Il reste ${mark} secondes.`);
      }
      if (s <= 0 && !fired.current) {
        fired.current = true;
        setAnnounce("Temps écoulé : vos réponses sont envoyées.");
        elapsedRef.current();
      }
    };
    tick();
    const t = window.setInterval(tick, 250);
    return () => window.clearInterval(t);
  }, [deadline]);

  const urgent = left <= 60;
  return (
    <div className="sticky top-16 z-10 sm:top-20">
      <div
        className={cx(
          "flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm shadow-sm ring-1 backdrop-blur",
          urgent ? "bg-red-50/95 text-red-800 ring-red-200" : "bg-white/95 text-ink-800 ring-ink-200",
        )}
      >
        {urgent ? <AlertTriangle className="size-4 shrink-0" aria-hidden /> : <Clock className="size-4 shrink-0 text-ink-500" aria-hidden />}
        <span className="flex-1">Temps restant</span>
        <span role="timer" aria-label="Temps restant" className="font-mono text-base font-semibold tabular-nums">
          {formatClock(left)}
        </span>
      </div>
      <p className="sr-only" aria-live="assertive">
        {announce}
      </p>
    </div>
  );
}
