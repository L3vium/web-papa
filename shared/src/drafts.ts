/**
 * Phase 2 — éditeur : brouillons d'une formation publiée.
 *
 * Quand une formation est en `draft`, l'édition sur la page écrit directement dans les documents (personne
 * d'autre ne les voit). Quand elle est publiée / masquée / archivée, chaque modification est écrite dans
 * `courses/{courseId}/drafts/{key}` (admin uniquement) : un document par document cible, qui en reflète le
 * chemin (relatif à la formation) et le contenu complet — ou un « tombstone » pour une suppression.
 * `adminPublishDrafts` valide puis applique le tout côté serveur ; les lectures apprenant ne changent pas.
 *
 *   cible (relative à courses/{c})        clé du brouillon
 *   course                                 course
 *   lessons/L1                             lessons~L1
 *   decks/L1/slides/S1                     decks~L1~slides~S1
 */
import { z } from "zod";
import { deckThemeSchema, slideSchema, slideStepCount, type Slide } from "./deck";
import { LESSON_LAYOUTS, LESSON_TYPES, type Lesson, type SlideCue } from "./models";

/** Séparateur des segments de chemin dans une clé de brouillon (absent des identifiants [A-Za-z0-9_-]). */
export const DRAFT_SEP = "~";

/**
 *  - set    : remplace le document cible par `data` (crée s'il n'existe pas) ;
 *  - merge  : fusionne `data` dans le document existant (fiche de formation uniquement) ;
 *  - delete : supprime le document cible (et ses dépendances pour une leçon ou un support).
 */
export const DRAFT_OPS = ["set", "merge", "delete"] as const;
export type DraftOp = (typeof DRAFT_OPS)[number];

/** courses/{courseId}/drafts/{key} — admin uniquement. */
export interface DraftDoc {
  target: string;
  op: DraftOp;
  data?: Record<string, unknown> | null;
  updatedBy?: string;
  updatedAt?: { toMillis(): number };
}

export type DraftMap = ReadonlyMap<string, DraftDoc>;

const ID = "[A-Za-z0-9_-]{1,128}";
const TARGET_RE = new RegExp(`^(course|(modules|lessons|content|quizzes|quizAnswers|decks)/${ID}|decks/${ID}/slides/${ID})$`);
const KEY_RE = new RegExp(`^(course|(modules|lessons|content|quizzes|quizAnswers|decks)~${ID}|decks~${ID}~slides~${ID})$`);

export type DraftKind = "course" | "module" | "lesson" | "content" | "quiz" | "quizAnswers" | "deck" | "slide";

/** Cibles éditables (chemins relatifs à courses/{courseId}). */
export const draftTargets = {
  course: () => "course",
  module: (m: string) => `modules/${m}`,
  lesson: (l: string) => `lessons/${l}`,
  content: (l: string) => `content/${l}`,
  quiz: (l: string) => `quizzes/${l}`,
  quizAnswers: (l: string) => `quizAnswers/${l}`,
  deck: (l: string) => `decks/${l}`,
  slide: (l: string, s: string) => `decks/${l}/slides/${s}`,
} as const;

export const isDraftTarget = (target: string): boolean => TARGET_RE.test(target);
export const isDraftKey = (key: string): boolean => KEY_RE.test(key);

/** "decks/L1/slides/S1" → "decks~L1~slides~S1". Lève une erreur pour une cible non éditable. */
export function draftKey(target: string): string {
  if (!isDraftTarget(target)) throw new Error(`Cible de brouillon invalide : ${target}`);
  return target.split("/").join(DRAFT_SEP);
}

/** Inverse de draftKey ; null si la clé n'est pas valide. */
export function draftTarget(key: string): string | null {
  return isDraftKey(key) ? key.split(DRAFT_SEP).join("/") : null;
}

/** Chemin Firestore complet du document cible. */
export function targetPath(courseId: string, target: string): string {
  return target === "course" ? `courses/${courseId}` : `courses/${courseId}/${target}`;
}

export const draftsCollection = (courseId: string) => `courses/${courseId}/drafts`;
export const draftDocPath = (courseId: string, target: string) => `${draftsCollection(courseId)}/${draftKey(target)}`;

/** Nature d'une cible et identifiants qu'elle porte. */
export function parseTarget(target: string): { kind: DraftKind; id: string; lessonId?: string } | null {
  if (!isDraftTarget(target)) return null;
  if (target === "course") return { kind: "course", id: "course" };
  const parts = target.split("/");
  if (parts.length === 4) return { kind: "slide", id: parts[3]!, lessonId: parts[1]! };
  const kinds: Record<string, DraftKind> = {
    modules: "module",
    lessons: "lesson",
    content: "content",
    quizzes: "quiz",
    quizAnswers: "quizAnswers",
    decks: "deck",
  };
  const kind = kinds[parts[0]!]!;
  return { kind, id: parts[1]!, lessonId: kind === "module" ? undefined : parts[1] };
}

/* ───────────────────────────── Superposition (aperçu en mode édition) ───────────────────────────── */

/** Document vu en mode édition : brouillon appliqué au document publié (null = supprimé / inexistant). */
export function overlayDoc<T extends object>(live: T | null | undefined, draft: DraftDoc | undefined): T | null {
  if (!draft) return live ?? null;
  if (draft.op === "delete") return null;
  if (draft.op === "merge") return { ...(live ?? {}), ...(draft.data ?? {}) } as T;
  return (draft.data ?? {}) as T;
}

/**
 * Collection vue en mode édition : documents publiés modifiés/supprimés par les brouillons, plus les documents
 * créés en brouillon. `prefix` = chemin relatif de la collection (ex. "lessons", "decks/L1/slides").
 */
export function overlayCollection<T extends object>(live: readonly (T & { id: string })[], drafts: DraftMap | undefined, prefix: string): (T & { id: string })[] {
  if (!drafts?.size) return [...live];
  const out: (T & { id: string })[] = [];
  const seen = new Set<string>();
  for (const doc of live) {
    seen.add(doc.id);
    const { id, ...data } = doc;
    const next = overlayDoc(data as unknown as T, drafts.get(`${prefix}/${id}`));
    if (next) out.push({ ...next, id });
  }
  const depth = prefix.split("/").length + 1;
  for (const [target, d] of drafts) {
    if (d.op === "delete" || !target.startsWith(`${prefix}/`) || target.split("/").length !== depth) continue;
    const id = target.slice(prefix.length + 1);
    if (seen.has(id)) continue;
    out.push({ ...(d.data as T), id });
  }
  return out;
}

/** Nombre de modifications en attente (affiché sur le bouton « Publier les modifications (n) »). */
export const draftCount = (drafts: DraftMap | undefined) => drafts?.size ?? 0;

/* ───────────────────────────── Schémas des documents publiés ───────────────────────────── */

const idStr = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, "Identifiant invalide");

export const cueSchema = z.object({
  t: z.number().finite().min(0).max(24 * 3600),
  slide: z.number().int().min(0).max(10_000),
  step: z.number().int().min(0).max(50),
});

export const lessonDocSchema = z
  .object({
    moduleId: z.string().max(128),
    title: z.string().trim().min(1, "Titre requis").max(200),
    order: z.number().int().min(0).max(100_000),
    type: z.enum(LESSON_TYPES),
    durationSec: z.number().min(0).max(48 * 3600),
    freePreview: z.boolean(),
    published: z.boolean(),
    videoId: idStr.optional(),
    layout: z.enum(LESSON_LAYOUTS).optional(),
    hasDeck: z.boolean().optional(),
    cues: z.array(cueSchema).max(2000).optional(),
    hasExercise: z.boolean().optional(),
  })
  .loose();

export const moduleDocSchema = z.object({ title: z.string().trim().min(1, "Titre requis").max(140), order: z.number().int().min(0).max(100_000) }).loose();

export const contentDocSchema = z
  .object({
    body: z.string().max(200_000),
    resources: z.array(z.object({ name: z.string().max(200), path: z.string().max(1024) }).loose()).max(100).default([]),
  })
  .loose();

export const quizDocSchema = z
  .object({
    questions: z.array(z.record(z.string(), z.unknown())).max(200),
    passPercent: z.number().min(0).max(100),
    timeLimitSec: z.number().int().min(10).max(6 * 3600).nullable().optional(),
  })
  .loose();

export const quizAnswersDocSchema = z.record(z.string(), z.unknown());

export const deckDocSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    theme: deckThemeSchema,
    slideCount: z.number().int().min(0).max(500).optional(),
  })
  .loose();

/** Champs de la fiche formation modifiables depuis la page (le statut, le slug, les compteurs restent hors brouillon). */
export const courseDraftSchema = z
  .object({
    title: z.string().trim().min(1, "Titre requis").max(140),
    subtitle: z.string().max(300),
    description: z.string().max(20_000),
    competencies: z.array(z.string().max(80)).max(30),
    sequential: z.boolean(),
    coverUrl: z.string().max(1024),
  })
  .partial()
  .strict();

export const SCHEMA_BY_KIND = {
  course: courseDraftSchema,
  module: moduleDocSchema,
  lesson: lessonDocSchema,
  content: contentDocSchema,
  quiz: quizDocSchema,
  quizAnswers: quizAnswersDocSchema,
  deck: deckDocSchema,
  slide: slideSchema,
} as const;

/* ───────────────────────────── Cohérence des repères vidéo (cues) ───────────────────────────── */

/**
 * Erreurs des cues d'une leçon par rapport à son support (slides VISIBLES triées par `order`) et à sa durée.
 * Une liste vide = cues valides.
 */
export function cueErrors(cues: readonly SlideCue[] | undefined, visibleSlides: readonly Pick<Slide, "elements">[], durationSec?: number): string[] {
  const errors: string[] = [];
  if (!cues?.length) return errors;
  let prev = -1;
  cues.forEach((c, i) => {
    const n = i + 1;
    if (!(c.t >= 0)) errors.push(`Repère ${n} : instant négatif.`);
    if (c.t < prev) errors.push(`Repère ${n} : les repères doivent être triés par instant.`);
    prev = c.t;
    if (durationSec && durationSec > 0 && c.t > durationSec + 1) errors.push(`Repère ${n} : ${Math.round(c.t)} s dépasse la durée de la vidéo (${Math.round(durationSec)} s).`);
    const slide = visibleSlides[c.slide];
    if (!slide) errors.push(`Repère ${n} : la slide ${c.slide + 1} n'existe pas (ou est masquée).`);
    else if (c.step > slideStepCount(slide)) errors.push(`Repère ${n} : étape ${c.step} absente de la slide ${c.slide + 1}.`);
  });
  return errors;
}

/**
 * Recalage des cues après une modification du support : les cues désignent une slide par sa position parmi les
 * slides visibles. On les réassocie par identifiant de slide ; les cues d'une slide supprimée ou masquée sont
 * retirés, l'étape est bornée au nombre d'étapes de la slide.
 */
export function remapCues(
  cues: readonly SlideCue[] | undefined,
  beforeVisibleIds: readonly string[],
  after: readonly { id: string; hidden?: boolean; elements: Slide["elements"] }[],
): SlideCue[] {
  if (!cues?.length) return [];
  const visible = after.filter((s) => !s.hidden);
  const index = new Map(visible.map((s, i) => [s.id, i]));
  const out: SlideCue[] = [];
  for (const c of cues) {
    const id = beforeVisibleIds[c.slide];
    const i = id === undefined ? undefined : index.get(id);
    if (i === undefined) continue;
    out.push({ t: c.t, slide: i, step: Math.min(c.step, slideStepCount(visible[i]!)) });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Compteurs d'une formation (leçons publiées uniquement). */
export function courseCounters(lessons: Iterable<Pick<Lesson, "published" | "durationSec">>) {
  let lessonCount = 0;
  let totalDurationSec = 0;
  for (const l of lessons) {
    if (!l.published) continue;
    lessonCount++;
    totalDurationSec += Number(l.durationSec) || 0;
  }
  return { lessonCount, totalDurationSec: Math.round(totalDurationSec) };
}
