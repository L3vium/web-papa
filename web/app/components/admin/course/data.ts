/**
 * Écritures du programme d'une formation. Toute modification de leçon passe par commitLessonChanges
 * pour garder course.lessonCount / totalDurationSec cohérents (leçons publiées uniquement) dans le même batch.
 */
import { doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { paths, type Lesson } from "@shared/models";
import { db } from "~/lib/firebase";
import type { WithId } from "~/lib/firestore-hooks";

export function courseStats(lessons: Lesson[]) {
  const published = lessons.filter((l) => l.published);
  return {
    lessonCount: published.length,
    totalDurationSec: published.reduce((s, l) => s + (Number(l.durationSec) || 0), 0),
  };
}

export async function commitLessonChanges(
  courseId: string,
  current: WithId<Lesson>[],
  ops: { upsert?: WithId<Lesson>[]; remove?: string[] },
) {
  const fs = db();
  const batch = writeBatch(fs);
  const next = new Map(current.map((l) => [l.id, l]));

  for (const l of ops.upsert ?? []) {
    const { id, ...data } = l;
    const clean: Lesson = {
      moduleId: data.moduleId,
      title: data.title,
      order: data.order,
      type: data.type,
      durationSec: Math.max(0, Math.round(data.durationSec || 0)),
      freePreview: !!data.freePreview,
      published: !!data.published,
      ...(data.type === "video" && data.videoId ? { videoId: data.videoId } : {}),
    };
    // Phase 2 — éditeur : conserve support, mise en page, cues et exercice (le formulaire ne les édite pas).
    const prev = next.get(id);
    const hasDeck = data.hasDeck ?? prev?.hasDeck;
    if (hasDeck !== undefined) clean.hasDeck = hasDeck;
    if (data.type === "video") {
      const layout = data.layout ?? prev?.layout;
      const cues = data.cues ?? prev?.cues;
      const hasExercise = data.hasExercise ?? prev?.hasExercise;
      if (layout) clean.layout = layout;
      if (cues) clean.cues = cues;
      if (hasExercise !== undefined) clean.hasExercise = hasExercise;
    }
    batch.set(doc(fs, paths.lesson(courseId, id)), clean);
    next.set(id, { id, ...clean });
  }
  for (const id of ops.remove ?? []) {
    batch.delete(doc(fs, paths.lesson(courseId, id)));
    batch.delete(doc(fs, paths.lessonContent(courseId, id)));
    batch.delete(doc(fs, paths.quiz(courseId, id)));
    batch.delete(doc(fs, paths.quizAnswers(courseId, id)));
    next.delete(id);
  }
  batch.update(doc(fs, paths.course(courseId)), { ...courseStats([...next.values()]), updatedAt: serverTimestamp() });
  await batch.commit();
}

/** Renumérote 0..n une liste ordonnée et renvoie les éléments dont l'ordre change. */
export function renumber<T extends { order: number }>(list: T[]): T[] {
  return list.map((item, i) => (item.order === i ? null : { ...item, order: i })).filter((x): x is T => x !== null);
}
