/**
 * Garde-fous des outils MCP — fonctions PURES (testées dans functions/test/mcp-guards.test.ts).
 *
 * Règle d'or : Claude n'écrit QUE des brouillons.
 *  - structure d'une formation (fiche, modules) : formation au statut `draft` uniquement ;
 *  - contenu d'une leçon (texte, slides, notes, exercice, images) : formation `draft` OU leçon non publiée ;
 *  - jamais de changement de `status` / `published`, jamais de prix, d'utilisateurs ni de commandes
 *    (aucun outil n'y donne accès).
 */
import { slideSchema, type Slide } from "@shared/deck";
import type { Course, Lesson, QuizAnswers, QuizQuestion } from "@shared/models";

/** Erreur « métier » renvoyée à Claude comme résultat d'outil (isError), message en français. */
export class ToolError extends Error {}

export function assertCourseExists<T>(course: T | undefined | null, courseId: string): asserts course is T {
  if (!course) throw new ToolError(`Formation « ${courseId} » introuvable. Utilisez list_courses pour voir les identifiants.`);
}

/** La structure (fiche, modules) n'est modifiable que sur une formation en brouillon. */
export function assertCourseDraft(course: Pick<Course, "status"> | undefined | null, courseId: string): void {
  assertCourseExists(course, courseId);
  if (course.status !== "draft") {
    throw new ToolError(
      `La formation « ${courseId} » est au statut « ${course.status} » : le connecteur ne modifie que les formations en brouillon (draft). ` +
        "Créez une nouvelle formation avec create_course_draft, ou demandez au formateur de repasser celle-ci en brouillon.",
    );
  }
}

/** Le contenu d'une leçon est modifiable si la formation est en brouillon ou si la leçon n'est pas publiée. */
export function assertLessonWritable(
  course: Pick<Course, "status"> | undefined | null,
  lesson: Pick<Lesson, "published"> | undefined | null,
  courseId: string,
  lessonId: string,
): void {
  assertCourseExists(course, courseId);
  if (!lesson) throw new ToolError(`Leçon « ${lessonId} » introuvable dans « ${courseId} ». Utilisez get_course pour voir les identifiants.`);
  if (course.status === "draft") return;
  if (lesson.published !== false) {
    throw new ToolError(
      `La leçon « ${lessonId} » est publiée dans une formation au statut « ${course.status} » : le connecteur ne la modifie pas. ` +
        "Créez une nouvelle leçon (create_lesson_draft, non publiée) ou demandez au formateur de la dépublier.",
    );
  }
}

/** Types de leçon acceptés par un outil. */
export function assertLessonType(lesson: Pick<Lesson, "type">, allowed: readonly Lesson["type"][], tool: string): void {
  if (!allowed.includes(lesson.type)) {
    throw new ToolError(`${tool} s'applique aux leçons de type ${allowed.join(" / ")} (cette leçon est de type « ${lesson.type} »).`);
  }
}

/* ───────────────────────────── Slides ───────────────────────────── */

/** Taille maximale d'une slide sérialisée (un document Firestore ≤ 1 Mio). */
export const MAX_SLIDE_BYTES = 900_000;
export const MAX_SLIDES = 200;

export type SlidesValidation = { ok: true; slides: Slide[] } | { ok: false; errors: string[] };

const pathLabel = (path: PropertyKey[]) =>
  path.reduce<string>((acc, p) => (typeof p === "number" ? `${acc}[${p}]` : acc ? `${acc}.${String(p)}` : String(p)), "");

/**
 * Valide chaque slide avec `slideSchema` (shared/src/deck.ts, source unique) et renvoie des erreurs
 * lisibles : « Slide 3 › elements[1] (text, id "titre") › style.size : … ».
 * `order` est déduit de la position si absent. Les identifiants d'éléments doivent être uniques par slide.
 */
export function validateSlides(input: unknown[], maxErrors = 25): SlidesValidation {
  const errors: string[] = [];
  const slides: Slide[] = [];
  if (input.length === 0) return { ok: false, errors: ["Au moins une slide est requise."] };
  if (input.length > MAX_SLIDES) return { ok: false, errors: [`${input.length} slides : maximum ${MAX_SLIDES} par leçon.`] };

  input.forEach((raw, i) => {
    const n = i + 1;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      errors.push(`Slide ${n} : objet attendu.`);
      return;
    }
    const candidate: Record<string, unknown> = { order: i, ...(raw as Record<string, unknown>) };
    const parsed = slideSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const [head, idx, ...rest] = issue.path;
        let where = pathLabel(issue.path);
        if (head === "elements" && typeof idx === "number") {
          const el = (candidate.elements as unknown[] | undefined)?.[idx] as { kind?: unknown; id?: unknown } | undefined;
          const desc = [typeof el?.kind === "string" ? el.kind : "type ?", typeof el?.id === "string" ? `id "${el.id}"` : null].filter(Boolean).join(", ");
          where = `elements[${idx}] (${desc})${rest.length ? ` › ${pathLabel(rest)}` : ""}`;
        }
        errors.push(`Slide ${n} › ${where || "slide"} : ${issue.message}`);
      }
      return;
    }
    const seen = new Set<string>();
    for (const el of parsed.data.elements) {
      if (seen.has(el.id)) errors.push(`Slide ${n} › elements : identifiant « ${el.id} » utilisé plusieurs fois (doit être unique dans la slide).`);
      seen.add(el.id);
    }
    const bytes = Buffer.byteLength(JSON.stringify(parsed.data), "utf8");
    if (bytes > MAX_SLIDE_BYTES) errors.push(`Slide ${n} : ${bytes} octets, maximum ${MAX_SLIDE_BYTES} (allégez tableaux / tableurs).`);
    slides.push({ ...parsed.data, order: i });
  });

  if (errors.length) {
    const shown = errors.slice(0, maxErrors);
    if (errors.length > maxErrors) shown.push(`… et ${errors.length - maxErrors} autre(s) erreur(s).`);
    return { ok: false, errors: shown };
  }
  return { ok: true, slides };
}

/* ───────────────────────────── Exercices (QCM) ───────────────────────────── */

export interface ExerciseQuestionInput {
  prompt: string;
  multiple?: boolean;
  options: { text: string; correct: boolean }[];
  explanation?: string;
}

/**
 * Convertit des questions « avec réponses » en Quiz public (sans réponses) + QuizAnswers (admin).
 * Choix unique : exactement une bonne réponse ; choix multiple : au moins une.
 */
export function buildQuiz(questions: ExerciseQuestionInput[], idOffset = 0): { questions: QuizQuestion[]; answers: QuizAnswers } {
  const out: QuizQuestion[] = [];
  const answers: QuizAnswers = { answers: {}, explanations: {} };
  questions.forEach((q, i) => {
    const n = i + 1;
    const correct = q.options.filter((o) => o.correct).length;
    const multiple = q.multiple ?? correct > 1;
    if (correct === 0) throw new ToolError(`Question ${n} : aucune option marquée correcte.`);
    if (!multiple && correct !== 1) throw new ToolError(`Question ${n} : choix unique mais ${correct} options correctes (mettez multiple: true).`);
    const texts = new Set(q.options.map((o) => o.text.trim().toLowerCase()));
    if (texts.size !== q.options.length) throw new ToolError(`Question ${n} : deux options ont le même texte.`);

    const id = `q${idOffset + n}`;
    const options = q.options.map((o, j) => ({ id: String.fromCharCode(97 + j), text: o.text.trim() }));
    out.push({ id, prompt: q.prompt.trim(), options, multiple });
    answers.answers[id] = q.options.flatMap((o, j) => (o.correct ? [options[j]!.id] : []));
    if (q.explanation?.trim()) answers.explanations[id] = q.explanation.trim();
  });
  return { questions: out, answers };
}
