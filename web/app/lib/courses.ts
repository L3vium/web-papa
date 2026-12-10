/**
 * Formations affichées sur le site public.
 *
 * Deux sources, dans cet ordre :
 *  1. le catalogue éditorial intégré au build (shared/src/catalog.ts) : rendu immédiat et pré-rendu HTML (SEO) ;
 *  2. Firestore, lu en direct dans le navigateur dès l'hydratation : c'est la vérité. Les modifications faites
 *     dans l'overlay d'administration y sont écrites et apparaissent aussitôt, sans redéploiement.
 *
 * Les identifiants de leçons du catalogue (m{module}-l{leçon}) sont ceux créés par scripts/seed-courses.ts.
 */
import { collection, query, where } from "firebase/firestore";
import { useMemo } from "react";
import { COURSES, DOMAINS, type CourseMarketing } from "@shared/catalog";
import { paths, type Course, type CourseDomain, type CourseLevel, type CourseStatus, type LessonType } from "@shared/models";
import { useAccess } from "~/components/app/data";
import { useStaffView } from "~/components/edit/mode";
import { db } from "~/lib/firebase";
import { useQuery } from "~/lib/firestore-hooks";

export interface CourseSummary {
  slug: string;
  title: string;
  subtitle: string;
  domain?: CourseDomain;
  level: CourseLevel;
  status: CourseStatus;
  order: number;
  lessonCount: number;
  totalDurationSec: number;
}

export interface OutlineLesson {
  id: string;
  title: string;
  type: LessonType;
  durationSec: number;
  freePreview: boolean;
  published: boolean;
}
export interface OutlineGroup {
  id: string;
  title: string;
  lessons: OutlineLesson[];
}

/** Leçons du catalogue publiées en production (les quiz exigent les Cloud Functions : non publiés). */
const shownInCatalog = (type: LessonType) => type !== "quiz";

export function catalogSummary(c: CourseMarketing, order: number): CourseSummary {
  const lessons = c.curriculum.flatMap((m) => m.lessons).filter((l) => shownInCatalog(l.type));
  return {
    slug: c.slug,
    title: c.title,
    subtitle: c.subtitle,
    domain: c.domain,
    level: c.level,
    status: "published",
    order,
    lessonCount: lessons.length,
    totalDurationSec: lessons.reduce((n, l) => n + l.durationMin * 60, 0),
  };
}

export const CATALOG_SUMMARIES: CourseSummary[] = COURSES.map(catalogSummary);

/** Programme d'une formation du catalogue, avec les identifiants de leçons de Firestore. */
export function catalogOutline(c: CourseMarketing): OutlineGroup[] {
  return c.curriculum.map((m, mi) => ({
    id: `m${mi + 1}`,
    title: m.module,
    lessons: m.lessons.flatMap((l, li) =>
      shownInCatalog(l.type)
        ? [{ id: `m${mi + 1}-l${li + 1}`, title: l.title, type: l.type, durationSec: l.durationMin * 60, freePreview: !!l.freePreview, published: true }]
        : [],
    ),
  }));
}

const fromFirestore = (c: Course & { id: string }): CourseSummary => ({
  slug: c.id,
  title: c.title ?? c.id,
  subtitle: c.subtitle ?? "",
  domain: c.domain,
  level: c.level ?? "debutant",
  status: c.status ?? "draft",
  order: typeof c.order === "number" ? c.order : 999,
  lessonCount: c.lessonCount ?? 0,
  totalDurationSec: c.totalDurationSec ?? 0,
});

/**
 * Liste des formations : visiteur → publiées ; admin (hors « vue visiteur ») → toutes, brouillons compris.
 * Tant que Firestore n'a pas répondu (ou en cas d'erreur), le catalogue intégré est affiché.
 */
export function useCourseList() {
  const access = useAccess();
  const view = useStaffView(access.isStaff);
  const all = view.adminView;
  const q = useQuery<Course>(
    () => (all ? collection(db(), paths.courses()) : query(collection(db(), paths.courses()), where("status", "==", "published"))),
    [all],
  );
  // Réponse vide pour un visiteur = Firestore hors ligne (cache vide) : on garde le catalogue intégré.
  const live = !q.loading && !q.error && (all || q.data.length > 0);
  const courses = useMemo(
    () => (live ? q.data.map(fromFirestore).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, "fr")) : CATALOG_SUMMARIES),
    [live, q.data],
  );
  return { courses, live, ...view, isStaff: access.isStaff };
}

export const domainName = (d?: CourseDomain) => (d ? (DOMAINS.find((x) => x.domain === d)?.shortName ?? "") : "");

/** Couleur d'accent par pôle (cartes, pastilles). */
export const DOMAIN_TONE: Record<CourseDomain, { text: string; bg: string; glow: string }> = {
  risques: { text: "text-sky-300", bg: "bg-sky-400/10", glow: "from-sky-500/25" },
  conformite: { text: "text-violet-300", bg: "bg-violet-400/10", glow: "from-violet-500/25" },
  rse: { text: "text-emerald-300", bg: "bg-emerald-400/10", glow: "from-emerald-500/25" },
};

/** Durée compacte : « 3 h 12 » ou « 45 min ». */
export function formatTotal(sec: number): string {
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}
