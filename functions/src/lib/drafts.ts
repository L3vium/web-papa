/**
 * Phase 2 — éditeur : plan de publication des brouillons d'une formation — fonctions PURES
 * (testées dans functions/test/drafts.test.ts). La callable adminPublishDrafts charge les documents
 * nécessaires, appelle buildPublishPlan puis applique les opérations par lots.
 *
 * Garanties :
 *  - chaque brouillon est validé par le schéma de son document (slides : slideSchema) ;
 *  - les cues des leçons touchées restent dans les bornes du support final (slides visibles, étapes, durée) ;
 *  - une leçon supprimée emporte son contenu, son quiz, ses réponses et son support (slides comprises) ;
 *  - les compteurs de la formation (lessonCount, totalDurationSec) et du support (slideCount) sont recalculés ;
 *  - un document n'apparaît qu'une fois dans le plan (les écritures successives sont fusionnées).
 */
import { DEFAULT_DECK_THEME } from "@shared/deck";
import {
  courseCounters,
  cueErrors,
  parseTarget,
  SCHEMA_BY_KIND,
  targetPath,
  type DraftKind,
  type DraftOp,
} from "@shared/drafts";
import { paths, type Lesson } from "@shared/models";
import type { Slide } from "@shared/deck";

export interface DraftEntry {
  key: string;
  target: string;
  op: DraftOp;
  data?: Record<string, unknown> | null;
}

export interface PlanOp {
  path: string;
  op: "set" | "merge" | "delete";
  data?: Record<string, unknown>;
  /** Ajouter updatedAt = horodatage serveur. */
  touch?: boolean;
}

export interface PlanError {
  key: string;
  target: string;
  message: string;
}

export interface PlanInput {
  courseId: string;
  drafts: DraftEntry[];
  /** Toutes les leçons publiées en base (id → données). */
  liveLessons: ReadonlyMap<string, Lesson>;
  /** Slides en base des leçons renvoyées par lessonsNeedingSlides (lessonId → slideId → données). */
  liveSlides: ReadonlyMap<string, ReadonlyMap<string, Record<string, unknown>>>;
  /** Leçons dont le document support (decks/{lessonId}) existe en base. */
  liveDecks: ReadonlySet<string>;
}

const LESSON_DEPENDENT: DraftKind[] = ["content", "quiz", "quizAnswers", "deck", "slide"];

/** Leçons dont il faut charger les slides en base : support modifié, cues modifiés ou leçon supprimée. */
export function lessonsNeedingSlides(drafts: readonly DraftEntry[]): string[] {
  const out = new Set<string>();
  for (const d of drafts) {
    const t = parseTarget(d.target);
    if (!t) continue;
    if (t.kind === "slide" || t.kind === "deck" || t.kind === "lesson") out.add(t.lessonId ?? t.id);
  }
  return [...out];
}

function firstIssue(err: { issues: { path: PropertyKey[]; message: string }[] }): string {
  const i = err.issues[0];
  if (!i) return "Données invalides.";
  const where = i.path.map(String).join(".");
  return where ? `${where} : ${i.message}` : i.message;
}

export function buildPublishPlan(input: PlanInput): { ops: PlanOp[]; errors: PlanError[] } {
  const { courseId, drafts, liveLessons, liveSlides, liveDecks } = input;
  const errors: PlanError[] = [];
  const valid: { entry: DraftEntry; kind: DraftKind; id: string; lessonId?: string; data?: Record<string, unknown> }[] = [];

  /* 1. Validation unitaire */
  for (const entry of drafts) {
    const t = parseTarget(entry.target);
    const fail = (message: string) => errors.push({ key: entry.key, target: entry.target, message });
    if (!t || entry.key !== entry.target.split("/").join("~")) {
      fail("Brouillon invalide (cible inconnue).");
      continue;
    }
    if (entry.op === "delete") {
      if (t.kind === "course") fail("La formation ne peut pas être supprimée depuis l'édition sur la page.");
      else valid.push({ entry, kind: t.kind, id: t.id, lessonId: t.lessonId });
      continue;
    }
    if ((entry.op === "merge") !== (t.kind === "course")) {
      fail(t.kind === "course" ? "La fiche de formation s'édite par fusion de champs." : "Opération non prise en charge.");
      continue;
    }
    const parsed = SCHEMA_BY_KIND[t.kind].safeParse(entry.data ?? {});
    if (!parsed.success) {
      fail(firstIssue(parsed.error));
      continue;
    }
    valid.push({ entry, kind: t.kind, id: t.id, lessonId: t.lessonId, data: parsed.data as Record<string, unknown> });
  }

  /* 2. État final des leçons et des supports */
  const lessons = new Map(liveLessons);
  const deletedLessons = new Set<string>();
  const deletedDecks = new Set<string>();
  const changedLessons = new Set<string>();
  const changedDecks = new Set<string>();
  for (const v of valid) {
    if (v.kind === "lesson") {
      changedLessons.add(v.id);
      if (v.entry.op === "delete") {
        lessons.delete(v.id);
        deletedLessons.add(v.id);
      } else lessons.set(v.id, v.data as unknown as Lesson);
    }
    if (v.kind === "deck") {
      changedDecks.add(v.id);
      if (v.entry.op === "delete") deletedDecks.add(v.id);
    }
    if (v.kind === "slide") changedDecks.add(v.lessonId!);
  }

  const finalSlides = new Map<string, Map<string, Record<string, unknown>>>();
  const slidesOf = (lessonId: string) => {
    let m = finalSlides.get(lessonId);
    if (!m) {
      m = new Map(liveSlides.get(lessonId) ?? []);
      finalSlides.set(lessonId, m);
    }
    return m;
  };
  for (const v of valid) {
    if (v.kind !== "slide") continue;
    const m = slidesOf(v.lessonId!);
    if (v.entry.op === "delete") m.delete(v.id);
    else m.set(v.id, v.data!);
  }

  /* 3. Dépendances d'une leçon absente */
  const kept = valid.filter((v) => {
    if (!LESSON_DEPENDENT.includes(v.kind) || v.entry.op === "delete") return true;
    const lessonId = v.lessonId!;
    if (deletedLessons.has(lessonId)) return false; // leçon supprimée : brouillon sans objet
    if (v.kind === "slide" && deletedDecks.has(lessonId)) return false;
    if (!lessons.has(lessonId)) {
      errors.push({ key: v.entry.key, target: v.entry.target, message: "Leçon introuvable : ce brouillon ne peut pas être publié." });
      return false;
    }
    return true;
  });

  /* 4. Cues des leçons touchées */
  for (const lessonId of new Set([...changedLessons, ...changedDecks])) {
    const lesson = lessons.get(lessonId);
    if (!lesson?.cues?.length) continue;
    const visible = deletedDecks.has(lessonId)
      ? []
      : [...slidesOf(lessonId).values()]
          .filter((s) => s.hidden !== true)
          .sort((a, b) => Number(a.order) - Number(b.order)) as unknown as Slide[];
    const errs = cueErrors(lesson.cues, visible, lesson.type === "video" ? lesson.durationSec : undefined);
    if (errs.length) {
      const owner = kept.find((v) => v.kind === "lesson" && v.id === lessonId) ?? kept.find((v) => v.lessonId === lessonId);
      const target = owner?.entry.target ?? `lessons/${lessonId}`;
      for (const message of errs.slice(0, 5)) errors.push({ key: owner?.entry.key ?? target.split("/").join("~"), target, message: `« ${lesson.title} » — ${message}` });
    }
  }

  if (errors.length) return { ops: [], errors };

  /* 5. Opérations (une par document) */
  const ops = new Map<string, PlanOp>();
  const add = (op: PlanOp) => {
    const prev = ops.get(op.path);
    if (!prev) return void ops.set(op.path, op);
    if (prev.op === "delete") return; // une suppression l'emporte
    if (op.op === "delete") return void ops.set(op.path, op);
    if (op.op === "merge") {
      prev.data = { ...(prev.data ?? {}), ...(op.data ?? {}) };
      prev.touch = prev.touch || op.touch;
      return;
    }
    ops.set(op.path, op);
  };

  for (const v of kept) {
    const path = targetPath(courseId, v.entry.target);
    if (v.entry.op === "delete") add({ path, op: "delete" });
    else add({ path, op: v.entry.op, data: v.data, touch: v.kind === "course" || v.kind === "deck" });
  }

  const dropDeck = (lessonId: string) => {
    add({ path: paths.deck(courseId, lessonId), op: "delete" });
    for (const id of liveSlides.get(lessonId)?.keys() ?? []) add({ path: paths.slide(courseId, lessonId, id), op: "delete" });
  };
  for (const lessonId of deletedLessons) {
    add({ path: paths.lessonContent(courseId, lessonId), op: "delete" });
    add({ path: paths.quiz(courseId, lessonId), op: "delete" });
    add({ path: paths.quizAnswers(courseId, lessonId), op: "delete" });
    dropDeck(lessonId);
  }
  for (const lessonId of deletedDecks) {
    if (deletedLessons.has(lessonId)) continue;
    dropDeck(lessonId);
    if (lessons.has(lessonId)) add({ path: paths.lesson(courseId, lessonId), op: "merge", data: { hasDeck: false } });
  }

  // Supports modifiés : nombre de slides, document support créé au besoin, leçon marquée hasDeck.
  for (const lessonId of changedDecks) {
    if (deletedLessons.has(lessonId) || deletedDecks.has(lessonId) || !lessons.has(lessonId)) continue;
    const lesson = lessons.get(lessonId)!;
    const count = slidesOf(lessonId).size;
    const deckPath = paths.deck(courseId, lessonId);
    const hasDeckDoc = liveDecks.has(lessonId) || ops.has(deckPath);
    add(
      hasDeckDoc
        ? { path: deckPath, op: "merge", data: { slideCount: count }, touch: true }
        : { path: deckPath, op: "set", data: { title: lesson.title, theme: DEFAULT_DECK_THEME, slideCount: count }, touch: true },
    );
    if (count > 0 && lesson.hasDeck !== true) add({ path: paths.lesson(courseId, lessonId), op: "merge", data: { hasDeck: true } });
  }

  // Formation : compteurs (leçons publiées) + date de mise à jour.
  add({
    path: paths.course(courseId),
    op: "merge",
    data: changedLessons.size ? courseCounters(lessons.values()) : {},
    touch: true,
  });

  // Écritures d'abord, suppressions ensuite (lisibilité des journaux ; un document n'apparaît qu'une fois).
  const list = [...ops.values()];
  return { ops: [...list.filter((o) => o.op !== "delete"), ...list.filter((o) => o.op === "delete")], errors };
}
