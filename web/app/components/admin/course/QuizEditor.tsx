/**
 * Éditeur de quiz (admin). Phase 3 — exercices : tous les types de question, études de cas, compétences,
 * minuteur (appliqué côté serveur) et seuil de réussite.
 * Questions (lisibles par les élèves) et corrigés (quizAnswers, admin uniquement) sont écrits atomiquement.
 */
import { doc, getDoc, writeBatch } from "firebase/firestore";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { lazy, Suspense, useEffect, useId, useState } from "react";
import { paths, QUESTION_KINDS, type Course, type QuestionKind, type Quiz, type QuizAnswers, type QuizContext } from "@shared/models";
import { errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useDocument } from "~/lib/firestore-hooks";
import { Alert, Button, Field, Input, Select, Spinner, Textarea } from "~/components/ui";
import { IconButton, Section, useAction } from "~/components/admin/ui";
import { ChoiceEditor, ClozeEditor, MatchingEditor, NumericEditor, OrderingEditor, TrueFalseEditor, type KindEditorProps } from "./quiz/KindEditors";
import { changeKind, fromStored, KIND_LABELS, newContext, newQuestion, toStored, validate, type EditableQuestion } from "./quiz/model";

const SheetEditor = lazy(() => import("./quiz/SheetEditor"));

/**
 * Phase 2 — éditeur : `io` remplace la lecture / l'écriture directes (édition sur la page : brouillons
 * d'une formation publiée). Sans `io`, comportement historique (écriture directe, back-office).
 */
export interface QuizEditorIO {
  load: () => Promise<{ quiz: Quiz | null; answers: QuizAnswers | null }>;
  save: (quiz: Quiz, answers: QuizAnswers) => Promise<void>;
}

export function QuizEditor({ courseId, lessonId, lessonTitle, io }: { courseId: string; lessonId: string; lessonTitle: string; io?: QuizEditorIO }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [contexts, setContexts] = useState<QuizContext[]>([]);
  const [passPercent, setPassPercent] = useState("70");
  const [timeLimitMin, setTimeLimitMin] = useState("");
  const [nextKind, setNextKind] = useState<QuestionKind>("single");
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const { run, isPending } = useAction();
  const course = useDocument<Course>(paths.course(courseId));
  const competencyListId = useId();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    const loader = io
      ? io.load()
      : Promise.all([getDoc(doc(db(), paths.quiz(courseId, lessonId))), getDoc(doc(db(), paths.quizAnswers(courseId, lessonId)))]).then(([qs, as]) => ({
          quiz: (qs.data() as Quiz | undefined) ?? null,
          answers: (as.data() as QuizAnswers | undefined) ?? null,
        }));
    loader
      .then((loaded) => {
        if (cancelled) return;
        const quiz = loaded.quiz ?? undefined;
        const answers = loaded.answers ?? undefined;
        setQuestions((quiz?.questions ?? []).map((q) => fromStored(q, answers)));
        setContexts((quiz?.contexts ?? []).map((c) => ({ ...c })));
        setPassPercent(String(quiz?.passPercent ?? 70));
        setTimeLimitMin(quiz?.timeLimitSec ? String(Math.round((quiz.timeLimitSec / 60) * 10) / 10).replace(".", ",") : "");
        setDirty(false);
        setErrors([]);
      })
      .catch((err) => !cancelled && setLoadError(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [courseId, lessonId]); // eslint-disable-line react-hooks/exhaustive-deps

  const touch = () => setDirty(true);
  const update = (id: string, patch: (q: EditableQuestion) => EditableQuestion) => {
    setQuestions((all) => all.map((q) => (q.id === id ? patch(q) : q)));
    touch();
  };
  const move = (i: number, dir: -1 | 1) => {
    setQuestions((all) => {
      const next = [...all];
      const j = i + dir;
      if (j < 0 || j >= next.length) return all;
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
    touch();
  };
  const setContext = (id: string, patch: Partial<QuizContext>) => {
    setContexts((all) => all.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    touch();
  };

  const save = () => {
    const pass = Number(passPercent);
    const limitRaw = timeLimitMin.trim().replace(",", ".");
    const limit = limitRaw ? Number(limitRaw) : null;
    const errs = validate(questions, pass, limit, contexts);
    setErrors(errs);
    if (errs.length) return;
    void run(async () => {
      const stored = toStored(questions);
      const quiz: Quiz = {
        passPercent: pass,
        timeLimitSec: limit ? Math.round(limit * 60) : null,
        contexts: contexts.map((c) => ({ id: c.id, title: c.title.trim(), md: c.md.trim() })),
        questions: stored.questions,
      };
      const answers: QuizAnswers = {
        answers: stored.answers,
        keys: stored.keys,
        explanations: Object.fromEntries(questions.filter((q) => q.explanation.trim()).map((q) => [q.id, q.explanation.trim()])),
      };
      // Questions (lisibles par les élèves) et réponses (admin uniquement) écrites atomiquement.
      if (io) await io.save(quiz, answers);
      else {
        const batch = writeBatch(db());
        batch.set(doc(db(), paths.quiz(courseId, lessonId)), quiz);
        batch.set(doc(db(), paths.quizAnswers(courseId, lessonId)), answers);
        await batch.commit();
      }
      setDirty(false);
    }, "Quiz enregistré.", "save");
  };

  if (loading) return <Spinner />;
  if (loadError) return <Alert tone="error">{loadError}</Alert>;

  return (
    <div className="space-y-4">
      <Section
        title={`Quiz — ${lessonTitle}`}
        description="Les bonnes réponses, attendus et explications sont stockés à part, jamais envoyés aux élèves : la correction est faite côté serveur."
        actions={
          <>
            {dirty && <span className="self-center text-xs font-medium text-amber-700">Modifications non enregistrées</span>}
            <Button size="sm" onClick={save} loading={isPending("save")}>
              Enregistrer le quiz
            </Button>
          </>
        }
      >
        <div className="grid max-w-xl gap-4 sm:grid-cols-2">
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
                touch();
              }}
            />
          </Field>
          <Field label="Durée (minutes)" htmlFor="time-limit" hint="Laisser vide : pas de minuteur. Le délai est contrôlé par le serveur (+10 s de marge).">
            <Input
              id="time-limit"
              inputMode="decimal"
              placeholder="Sans minuteur"
              value={timeLimitMin}
              onChange={(e) => {
                setTimeLimitMin(e.target.value);
                touch();
              }}
            />
          </Field>
        </div>
      </Section>

      <Section
        title="Études de cas"
        description="Un contexte partagé (énoncé, chiffres, documents) affiché avant les questions consécutives qui y sont rattachées."
        actions={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setContexts((all) => [...all, newContext()]);
              touch();
            }}
          >
            <Plus className="size-4" aria-hidden /> Ajouter une étude de cas
          </Button>
        }
      >
        {contexts.length === 0 ? (
          <p className="text-sm text-ink-500">Aucune étude de cas.</p>
        ) : (
          <div className="space-y-4">
            {contexts.map((c, i) => (
              <div key={c.id} className="space-y-3 rounded-lg bg-ink-50/60 p-4">
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <Field label={`Titre de l'étude de cas ${i + 1}`} htmlFor={`${c.id}-title`}>
                      <Input id={`${c.id}-title`} value={c.title} maxLength={140} onChange={(e) => setContext(c.id, { title: e.target.value })} />
                    </Field>
                  </div>
                  <IconButton
                    label={`Supprimer l'étude de cas ${i + 1}`}
                    tone="danger"
                    onClick={() => {
                      setContexts((all) => all.filter((x) => x.id !== c.id));
                      setQuestions((all) => all.map((q) => (q.contextId === c.id ? { ...q, contextId: "" } : q)));
                      touch();
                    }}
                  >
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
                <Field label="Contexte (Markdown)" htmlFor={`${c.id}-md`}>
                  <Textarea id={`${c.id}-md`} rows={5} maxLength={8000} value={c.md} onChange={(e) => setContext(c.id, { md: e.target.value })} />
                </Field>
              </div>
            ))}
          </div>
        )}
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

      <datalist id={competencyListId}>
        {(course.data?.competencies ?? []).map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {questions.map((q, i) => (
        <Section
          key={q.id}
          title={`Question ${i + 1} · ${KIND_LABELS[q.kind]}`}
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
                  touch();
                }}
              >
                <Trash2 className="size-4" />
              </IconButton>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Type de question" htmlFor={`${q.id}-kind`}>
                <Select id={`${q.id}-kind`} value={q.kind} onChange={(e) => update(q.id, (x) => changeKind(x, e.target.value as QuestionKind))}>
                  {QUESTION_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABELS[k]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Compétence évaluée" htmlFor={`${q.id}-comp`} hint="Vide : compétences de la formation.">
                <Input id={`${q.id}-comp`} list={competencyListId} maxLength={60} value={q.competency} onChange={(e) => update(q.id, (x) => ({ ...x, competency: e.target.value }))} />
              </Field>
              <Field label="Étude de cas" htmlFor={`${q.id}-ctx`}>
                <Select id={`${q.id}-ctx`} value={q.contextId} disabled={contexts.length === 0} onChange={(e) => update(q.id, (x) => ({ ...x, contextId: e.target.value }))}>
                  <option value="">— Aucune —</option>
                  {contexts.map((c, ci) => (
                    <option key={c.id} value={c.id}>
                      {c.title.trim() || `Étude de cas ${ci + 1}`}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label={q.kind === "truefalse" ? "Affirmation" : "Énoncé"} htmlFor={`${q.id}-prompt`}>
              <Textarea id={`${q.id}-prompt`} rows={2} className="min-h-0" value={q.prompt} maxLength={1000} onChange={(e) => update(q.id, (x) => ({ ...x, prompt: e.target.value }))} />
            </Field>
            <KindEditor q={q} update={(patch) => update(q.id, patch)} />
            <Field label="Explication (affichée après correction)" htmlFor={`${q.id}-expl`}>
              <Textarea id={`${q.id}-expl`} rows={2} className="min-h-0" value={q.explanation} maxLength={2000} onChange={(e) => update(q.id, (x) => ({ ...x, explanation: e.target.value }))} />
            </Field>
          </div>
        </Section>
      ))}

      <div className="flex flex-wrap items-end gap-2">
        <div className="w-56">
          <Field label="Type de la nouvelle question" htmlFor="new-kind">
            <Select id="new-kind" value={nextKind} onChange={(e) => setNextKind(e.target.value as QuestionKind)}>
              {QUESTION_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            const last = questions[questions.length - 1];
            setQuestions((all) => [...all, { ...newQuestion(nextKind), contextId: last?.contextId ?? "" }]);
            touch();
          }}
        >
          <Plus className="size-4" aria-hidden /> Ajouter une question
        </Button>
      </div>
    </div>
  );
}

function KindEditor(props: KindEditorProps) {
  switch (props.q.kind) {
    case "single":
    case "multiple":
      return <ChoiceEditor {...props} />;
    case "truefalse":
      return <TrueFalseEditor {...props} />;
    case "numeric":
      return <NumericEditor {...props} />;
    case "ordering":
      return <OrderingEditor {...props} />;
    case "matching":
      return <MatchingEditor {...props} />;
    case "cloze":
      return <ClozeEditor {...props} />;
    case "sheet":
      return (
        <Suspense fallback={<Spinner />}>
          <SheetEditor {...props} />
        </Suspense>
      );
  }
}
