/**
 * Édition marketing : contrats partagés de l'édition sur la page du site public (rendu serveur).
 *
 *  - textes d'une page        pages/{pageId}.fields               (clé → texte, lus par pageText())
 *  - surcharges d'une fiche   courseMarketing/{slug}              (promesse, listes, FAQ, SEO)
 *
 * L'administrateur écrit des brouillons (admin + MFA uniquement, voir firestore.rules) :
 *    pages/{pageId}/drafts/current            { fields: { clé: texte | null } }
 *    courseMarketing/{slug}/drafts/current    { fields: { champ: valeur | null } }
 * `null` (ou une valeur vide) = revenir au texte par défaut. La callable `adminPublishMarketing` valide
 * (mêmes limites que les règles et que les loaders du rendu serveur), applique, supprime les brouillons et
 * incrémente `config/marketing.version`, lu par le rendu serveur pour vider son cache mémoire.
 *
 * Fonctions pures : testées dans functions/test/marketing.test.ts.
 */
import { z } from "zod";

export const MARKETING_PAGE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const MARKETING_SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
/** Clé d'un texte de page (pas de point : la clé sert de chemin de champ Firestore). */
export const PAGE_FIELD_KEY = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

/** Mêmes limites que firestore.rules et que la validation tolérante des loaders (web/app/lib/marketing.server.ts). */
export const MARKETING_LIMITS = {
  pageField: 5000,
  pageFields: 200,
  promise: 2000,
  outcomes: 20,
  audience: 12,
  prerequisites: 12,
  listItem: 400,
  faq: 20,
  faqQ: 300,
  faqA: 3000,
  metaTitle: 70,
  metaDescription: 170,
} as const;

/** Longueurs conseillées (affichage Google) — indicatives, les limites dures sont MARKETING_LIMITS. */
export const SEO_RECOMMENDED = { title: 60, description: 155 } as const;

/** Délai de cache CDN des pages publiques (s-maxage, web/app/entry.server.tsx). */
export const MARKETING_CDN_TTL_MIN = 5;

export const MARKETING_DRAFT_ID = "current";

export const marketingPaths = {
  page: (pageId: string) => `pages/${pageId}`,
  pageDraft: (pageId: string) => `pages/${pageId}/drafts/${MARKETING_DRAFT_ID}`,
  course: (slug: string) => `courseMarketing/${slug}`,
  courseDraft: (slug: string) => `courseMarketing/${slug}/drafts/${MARKETING_DRAFT_ID}`,
  /** { version: number } — incrémenté à chaque publication (cache mémoire du rendu serveur). */
  config: "config/marketing",
} as const;

/* ───────────────────────────── Schémas ───────────────────────────── */

const listOf = (max: number) => z.array(z.string().trim().min(1, "Élément vide.").max(MARKETING_LIMITS.listItem)).max(max);
export const faqItemSchema = z.object({
  q: z.string().trim().min(1, "Question vide.").max(MARKETING_LIMITS.faqQ),
  a: z.string().trim().min(1, "Réponse vide.").max(MARKETING_LIMITS.faqA),
});

/** Document publié courseMarketing/{slug} (hors updatedAt / updatedBy). */
export const courseMarketingSchema = z
  .object({
    promise: z.string().trim().min(1).max(MARKETING_LIMITS.promise),
    outcomes: listOf(MARKETING_LIMITS.outcomes).min(1),
    audience: listOf(MARKETING_LIMITS.audience).min(1),
    prerequisites: listOf(MARKETING_LIMITS.prerequisites).min(1),
    faq: z.array(faqItemSchema).min(1).max(MARKETING_LIMITS.faq),
    metaTitle: z.string().trim().min(1).max(MARKETING_LIMITS.metaTitle),
    metaDescription: z.string().trim().min(1).max(MARKETING_LIMITS.metaDescription),
  })
  .partial()
  .strict();
export type CourseMarketingFields = z.infer<typeof courseMarketingSchema>;
export type CourseMarketingField = keyof CourseMarketingFields;
export const COURSE_MARKETING_FIELDS = Object.keys(courseMarketingSchema.shape) as CourseMarketingField[];

/** Champs d'un brouillon de page : texte, ou null pour revenir au texte par défaut. */
export const pageDraftFieldsSchema = z
  .record(z.string().regex(PAGE_FIELD_KEY, "Clé de texte invalide."), z.string().max(MARKETING_LIMITS.pageField).nullable())
  .refine((o) => Object.keys(o).length <= MARKETING_LIMITS.pageFields, "Trop de textes modifiés.");

/** Champs d'un brouillon de fiche : valeur (même forme que le document publié, vide accepté) ou null. */
export const courseDraftFieldsSchema = z
  .object({
    promise: z.string().max(MARKETING_LIMITS.promise).nullable(),
    outcomes: z.array(z.string().max(MARKETING_LIMITS.listItem)).max(MARKETING_LIMITS.outcomes).nullable(),
    audience: z.array(z.string().max(MARKETING_LIMITS.listItem)).max(MARKETING_LIMITS.audience).nullable(),
    prerequisites: z.array(z.string().max(MARKETING_LIMITS.listItem)).max(MARKETING_LIMITS.prerequisites).nullable(),
    faq: z
      .array(z.object({ q: z.string().max(MARKETING_LIMITS.faqQ), a: z.string().max(MARKETING_LIMITS.faqA) }))
      .max(MARKETING_LIMITS.faq)
      .nullable(),
    metaTitle: z.string().max(MARKETING_LIMITS.metaTitle).nullable(),
    metaDescription: z.string().max(MARKETING_LIMITS.metaDescription).nullable(),
  })
  .partial()
  .strict();
export type CourseDraftFields = z.infer<typeof courseDraftFieldsSchema>;

/** Entrée des callables adminPublishMarketing / adminDiscardMarketing. */
export const marketingTargetsSchema = z
  .object({
    pageIds: z.array(z.string().regex(MARKETING_PAGE_ID, "Page invalide.")).max(20).optional(),
    courseSlugs: z.array(z.string().regex(MARKETING_SLUG, "Formation invalide.")).max(20).optional(),
  })
  .refine((v) => (v.pageIds?.length ?? 0) + (v.courseSlugs?.length ?? 0) > 0, "Aucune page indiquée.");

/* ───────────────────────────── Normalisation ───────────────────────────── */

/** Valeur « vide » d'un brouillon : revient au texte par défaut (suppression de la surcharge). */
export function isEmptyMarketingValue(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return !v.trim();
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

/** Nettoie une valeur de fiche : textes rognés, éléments de liste vides retirés. */
export function cleanCourseValue(field: CourseMarketingField, v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (field === "faq" && Array.isArray(v)) {
    return v
      .map((x) => ({ q: String((x as { q?: unknown })?.q ?? "").trim(), a: String((x as { a?: unknown })?.a ?? "").trim() }))
      .filter((x) => x.q || x.a);
  }
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  return typeof v === "string" ? v.trim() : v;
}

const messages = (err: z.ZodError, prefix: string) =>
  err.issues.slice(0, 5).map((i) => `${prefix}${i.path.length ? ` (${i.path.join(".")})` : ""} : ${i.message}`);

/* ───────────────────────────── Plans de publication ───────────────────────────── */

export interface PagePublishPlan {
  /** Nouveau `fields` complet du document publié. */
  fields: Record<string, string>;
  changed: string[];
  errors: string[];
}

/** Applique un brouillon de page aux textes publiés (null / vide = suppression → texte par défaut). */
export function planPagePublish(liveFields: unknown, draftFields: unknown): PagePublishPlan {
  const parsed = pageDraftFieldsSchema.safeParse(draftFields ?? {});
  const base: Record<string, string> = {};
  if (liveFields && typeof liveFields === "object") {
    for (const [k, v] of Object.entries(liveFields as Record<string, unknown>)) if (typeof v === "string") base[k] = v;
  }
  if (!parsed.success) return { fields: base, changed: [], errors: messages(parsed.error, "Brouillon invalide") };
  const fields = { ...base };
  const changed: string[] = [];
  for (const [k, v] of Object.entries(parsed.data)) {
    if (v === null || !v.trim()) {
      if (k in fields) {
        delete fields[k];
        changed.push(k);
      }
    } else if (fields[k] !== v) {
      fields[k] = v;
      changed.push(k);
    }
  }
  const errors = Object.keys(fields).length > MARKETING_LIMITS.pageFields ? [`Trop de textes sur la page (${MARKETING_LIMITS.pageFields} au maximum).`] : [];
  return { fields, changed, errors };
}

export interface CoursePublishPlan {
  /** Nouveau document publié complet (hors updatedAt / updatedBy). */
  doc: CourseMarketingFields;
  changed: CourseMarketingField[];
  errors: string[];
}

/** Applique un brouillon de fiche aux surcharges publiées ; le document final doit respecter courseMarketingSchema. */
export function planCoursePublish(live: unknown, draftFields: unknown): CoursePublishPlan {
  const base: Record<string, unknown> = {};
  if (live && typeof live === "object") {
    for (const f of COURSE_MARKETING_FIELDS) {
      const v = (live as Record<string, unknown>)[f];
      if (v !== undefined && v !== null) base[f] = v;
    }
  }
  const parsed = courseDraftFieldsSchema.safeParse(draftFields ?? {});
  if (!parsed.success) return { doc: base as CourseMarketingFields, changed: [], errors: messages(parsed.error, "Brouillon invalide") };
  const next: Record<string, unknown> = { ...base };
  const changed: CourseMarketingField[] = [];
  for (const f of COURSE_MARKETING_FIELDS) {
    if (!(f in parsed.data)) continue;
    const v = cleanCourseValue(f, parsed.data[f]);
    if (isEmptyMarketingValue(v)) {
      if (f in next) {
        delete next[f];
        changed.push(f);
      }
    } else if (JSON.stringify(next[f]) !== JSON.stringify(v)) {
      next[f] = v;
      changed.push(f);
    }
  }
  const final = courseMarketingSchema.safeParse(next);
  if (!final.success) return { doc: next as CourseMarketingFields, changed, errors: messages(final.error, "Fiche invalide") };
  return { doc: final.data, changed, errors: [] };
}

/* ───────────────────────────── Superposition (mode édition) ───────────────────────────── */

/** Textes d'une page tels qu'affichés en mode édition : publiés + brouillon (null / vide = texte par défaut). */
export function overlayPageFields(base: Readonly<Record<string, string>>, draft: Readonly<Record<string, string | null>> | undefined): Record<string, string> {
  const out: Record<string, string> = { ...base };
  if (!draft) return out;
  for (const [k, v] of Object.entries(draft)) {
    if (typeof v === "string" && v.trim()) out[k] = v;
    else delete out[k];
  }
  return out;
}

/** Nombre de modifications en attente d'un brouillon (une par clé / champ). */
export const draftChangeCount = (fields: Readonly<Record<string, unknown>> | null | undefined) => (fields ? Object.keys(fields).length : 0);
