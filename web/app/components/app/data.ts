/**
 * Hooks de données de l'espace membre (catalogue, droits, progression).
 * Les requêtes respectent les règles Firestore : côté élève, filtre obligatoire sur `status` (formations)
 * et `published == true` (leçons).
 */
import { arrayUnion, collection, doc, getDoc, orderBy, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { useMemo } from "react";
import { ALL_ACCESS_ENTITLEMENT } from "@shared/constants";
import { paths, READABLE_COURSE_STATUSES, type Course, type CourseModule, type CourseProgress, type Entitlement, type Lesson } from "@shared/models";
import { useAuth } from "~/lib/auth";
import { db } from "~/lib/firebase";
import { useDocument, useQuery, type WithId } from "~/lib/firestore-hooks";

/** Identifiant de document sûr (évite qu'un paramètre d'URL ne cible un autre chemin Firestore). */
export const isValidId = (s: string | undefined | null): s is string => !!s && /^[A-Za-z0-9_-]{1,128}$/.test(s);

/** Chemin interne sûr pour une navigation (jamais d'URL externe ni `//host`). */
export const isInternalPath = (s: string | undefined | null): s is string =>
  !!s && s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") && !/[\u0000-\u001f\\]/.test(s);

/** Identifiant produit d'une formation vendue à l'unité (convention adminUpsertProduct). */
export const courseProductId = (courseId: string) => `course-${courseId}`;

/* ── Droits d'accès ── */

export interface Access {
  loading: boolean;
  entitlements: WithId<Entitlement>[];
  /** Abonnement « Accès total » (actif ou non) s'il existe. */
  subscription: WithId<Entitlement> | null;
  hasAll: boolean;
  isStaff: boolean;
  hasCourse: (courseId: string) => boolean;
  ownsCourse: (courseId: string) => boolean;
}

export function useAccess(): Access {
  const { user, claims } = useAuth();
  const uid = user?.uid ?? null;
  const { data, loading } = useQuery<Entitlement>(() => (uid ? collection(db(), paths.entitlements(uid)) : null), [uid]);
  return useMemo(() => {
    const subscription = data.find((e) => e.id === ALL_ACCESS_ENTITLEMENT) ?? null;
    const active = new Set(data.filter((e) => e.active).map((e) => e.id));
    const hasAll = active.has(ALL_ACCESS_ENTITLEMENT);
    // Miroir de la règle Firestore : admin = claim admin + MFA.
    const isStaff = claims.admin && claims.mfa;
    return {
      loading,
      entitlements: data,
      subscription,
      hasAll,
      isStaff,
      ownsCourse: (courseId: string) => active.has(courseId),
      hasCourse: (courseId: string) => isStaff || hasAll || active.has(courseId),
    };
  }, [data, loading, claims.admin, claims.mfa]);
}

/* ── Catalogue ── */

/** Formations lisibles par un élève : au catalogue, masquées ou archivées (les acheteurs gardent l'accès). */
export function useReadableCourses() {
  return useQuery<Course>(
    () => query(collection(db(), paths.courses()), where("status", "in", [...READABLE_COURSE_STATUSES]), orderBy("order")),
    [],
  );
}

/** Phase 2 — éditeur : `includeUnpublished` (admin uniquement, règles Firestore) liste aussi les leçons non publiées. */
export function useCourseOutline(courseId: string | null, { includeUnpublished = false }: { includeUnpublished?: boolean } = {}) {
  const course = useDocument<Course>(courseId ? paths.course(courseId) : null);
  const modules = useQuery<CourseModule>(() => (courseId ? query(collection(db(), paths.modules(courseId)), orderBy("order")) : null), [courseId]);
  const lessons = useQuery<Lesson>(
    () =>
      courseId
        ? includeUnpublished
          ? query(collection(db(), paths.lessons(courseId)), orderBy("order"))
          : query(collection(db(), paths.lessons(courseId)), where("published", "==", true), orderBy("order"))
        : null,
    [courseId, includeUnpublished],
  );
  const groups = useMemo(() => groupLessons(modules.data, lessons.data), [modules.data, lessons.data]);
  return {
    course: course.data,
    modules: modules.data,
    lessons: lessons.data,
    groups,
    loading: course.loading || modules.loading || lessons.loading,
    error: course.error ?? modules.error ?? lessons.error,
  };
}

export interface LessonGroup {
  id: string;
  title: string;
  lessons: WithId<Lesson>[];
}

/** Regroupe les leçons par module (ordre des modules puis des leçons). Ordre linéaire = ordre de lecture. */
export function groupLessons(modules: WithId<CourseModule>[], lessons: WithId<Lesson>[]): LessonGroup[] {
  const groups: LessonGroup[] = modules.map((m) => ({ id: m.id, title: m.title, lessons: [] }));
  const byId = new Map(groups.map((g) => [g.id, g]));
  const orphans: WithId<Lesson>[] = [];
  for (const l of lessons) (byId.get(l.moduleId)?.lessons ?? orphans).push(l);
  const result = groups.filter((g) => g.lessons.length > 0);
  if (orphans.length) result.push({ id: "_autres", title: "Autres leçons", lessons: orphans });
  return result;
}

/* ── Progression ── */

export function useProgress(courseId: string | null) {
  const { user } = useAuth();
  return useDocument<CourseProgress>(user && courseId ? paths.progress(user.uid, courseId) : null);
}

export function useAllProgress() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  return useQuery<CourseProgress>(() => (uid ? collection(db(), `users/${uid}/progress`) : null), [uid]);
}

export const progressPercent = (completed: number, total: number) => (total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0);

/**
 * Écrit la progression (règle : clés completedLessons/lastLessonId/positions/updatedAt, updatedAt == request.time).
 * - `merge: true` + `positions: { [lessonId]: s }` ne touche qu'une entrée de la map.
 * - Une map vide en merge écraserait toute la map : on n'envoie `positions: {}` que pour créer le document.
 */
export async function saveProgress(
  uid: string,
  courseId: string,
  opts: { lessonId: string; docExists: boolean; complete?: boolean; position?: number },
) {
  const { lessonId, docExists, complete, position } = opts;
  const data: Record<string, unknown> = {
    completedLessons: complete ? arrayUnion(lessonId) : arrayUnion(),
    lastLessonId: lessonId,
    updatedAt: serverTimestamp(),
  };
  if (position !== undefined && Number.isFinite(position)) data.positions = { [lessonId]: Math.max(0, Math.floor(position)) };
  else if (!docExists) data.positions = {};
  const ref = doc(db(), paths.progress(uid, courseId));
  // Phase 3 — exercices : date de PREMIÈRE complétion (objectif hebdomadaire). Les règles n'acceptent que
  // l'ajout de la leçon courante, à l'heure du serveur.
  if (complete) {
    const current = (await getDoc(ref)).data() as CourseProgress | undefined;
    if (!current?.completedAt?.[lessonId]) data.completedAt = { [lessonId]: serverTimestamp() };
  }
  await setDoc(ref, data, { merge: true });
}
