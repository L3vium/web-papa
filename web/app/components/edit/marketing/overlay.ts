/**
 * Édition marketing : superposition des brouillons sur une fiche formation publique (fonctions pures,
 * testées dans web/test/marketing-editor.test.ts).
 */
import type { CourseMarketing } from "@shared/catalog";
import { COURSE_MARKETING_FIELDS, cleanCourseValue, courseMarketingSchema, isEmptyMarketingValue, type CourseMarketingField } from "@shared/marketing";
import type { PageFields, PublicCourse } from "~/lib/marketing-data";

/** Textes publiés d'un document pages/{id} (valeurs non textuelles ignorées). */
export function pageFieldsOf(v: unknown): PageFields {
  if (!v || typeof v !== "object") return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"));
}

/** Valeur publiée d'un champ de surcharge si elle est valide, sinon undefined. */
export function validOverride(field: CourseMarketingField, v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  const r = courseMarketingSchema.shape[field].safeParse(v);
  return r.success ? r.data : undefined;
}

/** Valeur affichée sans surcharge : éditorial du catalogue, sinon le même repli que le rendu serveur. */
export function defaultCourseValue(course: PublicCourse, catalog: CourseMarketing | undefined, field: CourseMarketingField): unknown {
  if (catalog) return catalog[field];
  if (field === "promise") return course.subtitle;
  if (field === "metaTitle") return course.title;
  if (field === "metaDescription") return course.subtitle.slice(0, 155);
  return [];
}

/**
 * Fiche affichée en mode édition :
 *  - `live` : document courseMarketing/{slug} lu en direct (undefined tant qu'il n'est pas chargé : on garde alors
 *    la version du rendu serveur, null s'il n'existe pas) — plus frais que la page en cache ;
 *  - `draft` : champs du brouillon (null ou vide = version par défaut).
 */
export function overlayCourse(
  course: PublicCourse,
  catalog: CourseMarketing | undefined,
  live: Record<string, unknown> | null | undefined,
  draft: Record<string, unknown> | undefined,
): PublicCourse {
  const out: Record<string, unknown> = { ...course };
  for (const f of COURSE_MARKETING_FIELDS) {
    if (live !== undefined) out[f] = validOverride(f, live?.[f]) ?? defaultCourseValue(course, catalog, f);
    if (draft && f in draft) {
      const v = cleanCourseValue(f, draft[f]);
      out[f] = isEmptyMarketingValue(v) ? defaultCourseValue(course, catalog, f) : v;
    }
  }
  return out as unknown as PublicCourse;
}

/** Égalité de valeurs simples (textes, listes, FAQ). */
export const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
