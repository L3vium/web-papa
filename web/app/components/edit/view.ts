/**
 * Phase 2 — éditeur : données d'une formation telles que la page les affiche.
 *  - élève, ou admin en « vue apprenant » : contenu publié uniquement (leçons publiées) ;
 *  - admin : leçons non publiées en plus (badgées) ;
 *  - admin en mode édition : brouillons superposés (aperçu de ce qui sera publié).
 */
import { useMemo } from "react";
import { overlayCollection, overlayDoc, type DraftMap } from "@shared/drafts";
import type { Course, CourseModule, Lesson } from "@shared/models";
import { groupLessons, useAccess, useCourseOutline, type LessonGroup } from "~/components/app/data";
import type { WithId } from "~/lib/firestore-hooks";
import { DIRECT_EDITS } from "~/lib/edit-config";
import { useStaffView } from "./mode";
import { useCourseDrafts } from "./session";

const byOrder = <T extends { order: number }>(a: T, b: T) => (a.order ?? 0) - (b.order ?? 0);

/** Modules (y compris vides, pour l'édition) et leur leçons triées. */
export function editGroups(modules: WithId<CourseModule>[], lessons: WithId<Lesson>[]): LessonGroup[] {
  const groups: LessonGroup[] = modules.map((m) => ({ id: m.id, title: m.title, lessons: lessons.filter((l) => l.moduleId === m.id) }));
  const orphans = lessons.filter((l) => !modules.some((m) => m.id === l.moduleId));
  if (orphans.length) groups.push({ id: "_autres", title: "Autres leçons", lessons: orphans });
  return groups;
}

export function useCourseView(courseId: string | null) {
  const access = useAccess();
  const view = useStaffView(access.isStaff);
  const outline = useCourseOutline(courseId, { includeUnpublished: view.adminView });
  const { drafts, loading: draftsLoading } = useCourseDrafts(courseId, view.editing && !DIRECT_EDITS);
  const shown: DraftMap | undefined = view.editing ? drafts : undefined;

  const course = useMemo(() => {
    const c = outline.course ? overlayDoc<WithId<Course>>(outline.course, shown?.get("course")) : null;
    return c;
  }, [outline.course, shown]);
  const modules = useMemo(() => overlayCollection<CourseModule>(outline.modules, shown, "modules").sort(byOrder), [outline.modules, shown]);
  const lessons = useMemo(() => overlayCollection<Lesson>(outline.lessons, shown, "lessons").sort(byOrder), [outline.lessons, shown]);
  const groups = useMemo(() => groupLessons(modules, lessons), [modules, lessons]);
  const allGroups = useMemo(() => editGroups(modules, lessons), [modules, lessons]);

  return {
    access,
    ...view,
    /** Fiche publiée (sans brouillon) : statut réel de la formation. */
    liveCourse: outline.course,
    course,
    modules,
    lessons,
    groups,
    /** Modules vides compris (édition du programme). */
    allGroups,
    drafts,
    // Les brouillons arrivent après coup (superposition) : pas d'écran de chargement, le lecteur reste monté.
    loading: outline.loading || access.loading,
    draftsLoading,
    error: outline.error,
  };
}
