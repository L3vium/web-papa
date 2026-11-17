import { doc, getDoc, writeBatch } from "firebase/firestore";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { paths, type Quiz, type QuizAnswers } from "@shared/models";
import { errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { Alert, Button, cx, Field, Input, Spinner, Textarea } from "~/components/ui";
import { IconButton, Section, shortId, Toggle, useAction } from "~/components/admin/ui";

interface EditableQuestion {
  id: string;
  prompt: string;
  multiple: boolean;
  options: { id: string; text: string }[];
  correct: string[];
  explanation: string;
}

const newQuestion = (): EditableQuestion => ({
  id: shortId("q"),
  prompt: "",
  multiple: false,
  options: [
    { id: shortId("o"), text: "" },
    { id: shortId("o"), text: "" },
  ],
  correct: [],
  explanation: "",
});

function validate(questions: EditableQuestion[], passPercent: number): string[] {
  const errors: string[] = [];
  if (questions.length === 0) errors.push("Ajoutez au moins une question.");
  if (!Number.isInteger(passPercent) || passPercent < 0 || passPercent > 100) errors.push("Le seuil de réussite doit être un entier entre 0 et 100.");
  questions.forEach((q, i) => {
    const n = `Question ${i + 1}`;
    if (!q.prompt.trim()) errors.push(`${n} : l'énoncé est vide.`);
    const filled = q.options.filter((o) => o.text.trim());
    if (filled.length < 2) errors.push(`${n} : au moins 2 réponses renseignées sont nécessaires.`);
    if (filled.length !== q.options.length) errors.push(`${n} : supprimez les réponses vides.`);
    const correct = q.correct.filter((c) => q.options.some((o) => o.id === c));
    if (correct.length === 0) errors.push(`${n} : cochez au moins une bonne réponse.`);
    if (!q.multiple && correct.length > 1) errors.push(`${n} : une seule bonne réponse en choix unique.`);
  });
  return errors;
}

export function QuizEditor({ courseId, lessonId, lessonTitle }: { courseId: string; lessonId: string; lessonTitle: string }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [passPercent, setPassPercent] = useState("70");
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const { run, isPending } = useAction();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    Promise.all([getDoc(doc(db(), paths.quiz(courseId, lessonId))), getDoc(doc(db(), paths.quizAnswers(courseId, lessonId)))])
      .then(([qs, as]) => {
        if (cancelled) return;
        const quiz = qs.data() as Quiz | undefined;
        const answers = as.data() as QuizAnswers | undefined;
        setQuestions(
          (quiz?.questions ?? []).map((q) => ({
            id: q.id,
            prompt: q.prompt,
            multiple: q.multiple,
            options: q.options.map((o) => ({ ...o })),
            correct: answers?.answers?.[q.id] ?? [],
            explanation: answers?.explanations?.[q.id] ?? "",
          })),
        );
        setPassPercent(String(quiz?.passPercent ?? 70));
        setDirty(false);
        setErrors([]);
      })
      .catch((err) => !cancelled && setLoadError(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [courseId, lessonId]);

  const update = (id: string, patch: (q: EditableQuestion) => EditableQuestion) => {
    setQuestions((all) => all.map((q) => (q.id === id ? patch(q) : q)));
    setDirty(true);
  };
  const move = (i: number, dir: -1 | 1) => {
    setQuestions((all) => {
      const next = [...all];
      const j = i + dir;
      if (j < 0 || j >= next.length) return all;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    setDirty(true);
  };

  const toggleCorrect = (q: EditableQuestion, optionId: string) =>
    update(q.id, (x) => ({
      ...x,
      correct: x.multiple ? (x.correct.includes(optionId) ? x.correct.filter((c) => c !== optionId) : [...x.correct, optionId]) : [optionId],
    }));

  const save = () => {
    const pass = Number(passPercent);
    const errs = validate(questions, pass);
    setErrors(errs);
    if (errs.length) return;
    void run(async () => {
      const quiz: Quiz = {
        passPercent: pass,
        questions: questions.map((q) => ({
          id: q.id,
          prompt: q.prompt.trim(),
          multiple: q.multiple,
          options: q.options.map((o) => ({ id: o.id, text: o.text.trim() })),
        })),
      };
      const answers: QuizAnswers = {
        answers: Object.fromEntries(questions.map((q) => [q.id, q.correct.filter((c) => q.options.some((o) => o.id === c))])),
        explanations: Object.fromEntries(questions.filter((q) => q.explanation.trim()).map((q) => [q.id, q.explanation.trim()])),
      };
      // Questions (lisibles par les élèves) et réponses (admin uniquement) écrites atomiquement.
      const batch = writeBatch(db());
      batch.set(doc(db(), paths.quiz(courseId, lessonId)), quiz);
      batch.set(doc(db(), paths.quizAnswers(courseId, lessonId)), answers);
      await batch.commit();
      setDirty(false);
    }, "Quiz enregistré.", "save");
  };

  if (loading) return <Spinner />;
  if (loadError) return <Alert tone="error">{loadError}</Alert>;

  return (
    <div className="space-y-4">
      <Section
        title={`Quiz — ${lessonTitle}`}
        description="Les bonnes réponses et explications sont stockées à part, jamais envoyées aux élèves : la correction est faite côté serveur."
        actions={
          <>
            {dirty && <span className="self-center text-xs font-medium text-amber-700">Modifications non enregistrées</span>}
            <Button size="sm" onClick={save} loading={isPending("save")}>
              Enregistrer le quiz
            </Button>
          </>
        }
      >
        <div className="max-w-xs">
          <Field label="Seuil de réussite (%)" htmlFor="pass-percent">
            <Input
              id="pass-percent"
              type="number"
              min={0}
              max={100}
              step={1}
              value={passPercent}
              onChange={(e) => {
                setPassPercent(e.target.value);
                setDirty(true);
              }}
            />
          </Field>
        </div>
      </Section>

      {errors.length > 0 && (
        <Alert tone="error">
          <p className="font-semibold">Le quiz ne peut pas être enregistré :</p>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Alert>
      )}

      {questions.map((q, i) => (
        <Section
          key={q.id}
          title={`Question ${i + 1}`}
          actions={
            <>
              <IconButton label="Monter la question" onClick={() => move(i, -1)} disabled={i === 0}>
                <ArrowUp className="size-4" />
              </IconButton>
              <IconButton label="Descendre la question" onClick={() => move(i, 1)} disabled={i === questions.length - 1}>
                <ArrowDown className="size-4" />
              </IconButton>
              <IconButton
                label="Supprimer la question"
                tone="danger"
                onClick={() => {
                  setQuestions((all) => all.filter((x) => x.id !== q.id));
                  setDirty(true);
                }}
              >
                <Trash2 className="size-4" />
              </IconButton>
            </>
          }
        >
          <div className="space-y-4">
            <Field label="Énoncé" htmlFor={`${q.id}-prompt`}>
              <Textarea id={`${q.id}-prompt`} rows={2} className="min-h-0" value={q.prompt} maxLength={1000} onChange={(e) => update(q.id, (x) => ({ ...x, prompt: e.target.value }))} />
            </Field>
            <Toggle
              label="Plusieurs bonnes réponses possibles"
              checked={q.multiple}
              onChange={(v) => update(q.id, (x) => ({ ...x, multiple: v, correct: v ? x.correct : x.correct.slice(0, 1) }))}
            />
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink-800">Réponses — cochez {q.multiple ? "les bonnes réponses" : "la bonne réponse"}</legend>
              <div className="space-y-2">
                {q.options.map((o, oi) => {
                  const isCorrect = q.correct.includes(o.id);
                  return (
                    <div key={o.id} className={cx("flex items-center gap-2 rounded-lg p-1.5 ring-1 ring-inset", isCorrect ? "bg-brand-50 ring-brand-200" : "ring-transparent")}>
                      <input
                        type={q.multiple ? "checkbox" : "radio"}
                        name={`${q.id}-correct`}
                        checked={isCorrect}
                        onChange={() => toggleCorrect(q, o.id)}
                        aria-label={`Réponse ${oi + 1} correcte`}
                        className="size-4 shrink-0 text-brand-600 focus:ring-brand-500"
                      />
                      <Input
                        value={o.text}
                        maxLength={500}
                        placeholder={`Réponse ${oi + 1}`}
                        aria-label={`Texte de la réponse ${oi + 1}`}
                        onChange={(e) => update(q.id, (x) => ({ ...x, options: x.options.map((y) => (y.id === o.id ? { ...y, text: e.target.value } : y)) }))}
                      />
                      <IconButton
                        label={`Supprimer la réponse ${oi + 1}`}
                        disabled={q.options.length <= 2}
                        onClick={() => update(q.id, (x) => ({ ...x, options: x.options.filter((y) => y.id !== o.id), correct: x.correct.filter((c) => c !== o.id) }))}
                      >
                        <X className="size-4" />
                      </IconButton>
                    </div>
                  );
                })}
              </div>
              {q.options.length < 8 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-2"
                  onClick={() => update(q.id, (x) => ({ ...x, options: [...x.options, { id: shortId("o"), text: "" }] }))}
                >
                  <Plus className="size-4" aria-hidden /> Ajouter une réponse
                </Button>
              )}
            </fieldset>
            <Field label="Explication (affichée après correction)" htmlFor={`${q.id}-expl`}>
              <Textarea id={`${q.id}-expl`} rows={2} className="min-h-0" value={q.explanation} maxLength={2000} onChange={(e) => update(q.id, (x) => ({ ...x, explanation: e.target.value }))} />
            </Field>
          </div>
        </Section>
      ))}

      <Button
        variant="secondary"
        onClick={() => {
          setQuestions((all) => [...all, newQuestion()]);
          setDirty(true);
        }}
      >
        <Plus className="size-4" aria-hidden /> Ajouter une question
      </Button>
    </div>
  );
}
