/**
 * Phase 8 — SEO : loaders des pages marketing rendues côté serveur.
 *
 * Sources, par ordre de priorité :
 *  1. Firestore (Admin SDK) : courses/{slug} (statut, titres, notes), products/ (prix), courseMarketing/{slug}
 *     (surcharges éditoriales) et pages/{pageId}.fields (textes éditables) ;
 *  2. le catalogue éditorial shared/src/catalog.ts, toujours utilisé en repli.
 * Aucune donnée privée n'est lue ici : uniquement des champs publics.
 */
import { COURSES, getCourse, type CatalogLesson, type CourseMarketing, type FaqItem } from "@shared/catalog";
import { COURSE_DOMAINS, LESSON_TYPES, isReadableCourse, type CourseDomain, type CourseLevel, type CourseStatus, type LessonType } from "@shared/models";
import { PRODUCT_IDS, SUBSCRIPTION_DEFAULTS } from "~/content/pricing";
import { adminDb, cached, toIso, withTimeout } from "./firestore.server";
import type { CourseMarketingOverride, MarketingShellData, PageFields, PriceTable, PublicCourse, PublicReview } from "./marketing-data";

const TTL = 60_000;
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const PAGE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

type Data = Record<string, unknown>;

/* ───────────── Validation tolérante des documents ───────────── */

const str = (v: unknown, max = 5000): string | undefined => (typeof v === "string" && v.trim() && v.length <= max ? v : undefined);
const strList = (v: unknown, maxItems = 30, maxLen = 400): string[] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const out = v.filter((x): x is string => typeof x === "string" && x.trim().length > 0 && x.length <= maxLen).slice(0, maxItems);
  return out.length ? out : undefined;
};
const faqList = (v: unknown): FaqItem[] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const out = v
    .filter((x): x is Data => !!x && typeof x === "object")
    .map((x) => ({ q: str(x.q, 300), a: str(x.a, 3000) }))
    .filter((x): x is FaqItem => Boolean(x.q && x.a))
    .slice(0, 20);
  return out.length ? out : undefined;
};
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const LEVELS: CourseLevel[] = ["debutant", "intermediaire", "avance"];

/* ───────────── Repli catalogue ───────────── */

const catalogCourse = (c: CourseMarketing): PublicCourse => ({ ...c, status: "published" });

export function defaultPrices(): PriceTable {
  return {
    monthly: SUBSCRIPTION_DEFAULTS.monthlyEur,
    yearly: SUBSCRIPTION_DEFAULTS.yearlyEur,
    compareAt: {},
    course: Object.fromEntries(COURSES.map((c) => [c.slug, c.priceEur])),
    live: false,
  };
}

const catalogShell = (prices = defaultPrices()): MarketingShellData => ({ courses: COURSES.map(catalogCourse), prices, source: "catalog" });

/** Fusionne un document courses/{slug} avec l'éditorial du catalogue (ou en construit un minimal). */
function mergeCourse(slug: string, d: Data): PublicCourse {
  const cat = getCourse(slug);
  const domain = COURSE_DOMAINS.includes(d.domain as CourseDomain) ? (d.domain as CourseDomain) : (cat?.domain ?? "risques");
  const level = LEVELS.includes(d.level as CourseLevel) ? (d.level as CourseLevel) : (cat?.level ?? "debutant");
  const ratingCount = num(d.ratingCount);
  const ratingAvg = num(d.ratingAvg);
  const base: CourseMarketing = cat ?? {
    slug,
    title: str(d.title, 140) ?? slug,
    subtitle: str(d.subtitle, 300) ?? "",
    domain,
    competencies: [],
    level,
    metaTitle: str(d.title, 140) ?? slug,
    metaDescription: (str(d.subtitle, 300) ?? str(d.description, 2000) ?? "").slice(0, 155),
    promise: str(d.description, 2000) ?? str(d.subtitle, 300) ?? "",
    outcomes: [],
    audience: [],
    prerequisites: [],
    priceEur: 0,
    curriculum: [],
    faq: [],
  };
  const lessonCount = num(d.lessonCount);
  const totalDurationSec = num(d.totalDurationSec);
  return {
    ...base,
    title: str(d.title, 140) ?? base.title,
    subtitle: str(d.subtitle, 300) ?? base.subtitle,
    domain,
    level,
    competencies: strList(d.competencies, 12, 40) ?? base.competencies,
    status: (d.status as CourseStatus) ?? "published",
    ...(ratingCount && ratingCount >= 1 && ratingAvg !== undefined
      ? { ratingCount: Math.floor(ratingCount), ratingAvg: Math.min(5, Math.max(1, ratingAvg)) }
      : {}),
    ...(toIso(d.updatedAt) ? { updatedAt: toIso(d.updatedAt) } : {}),
    ...(lessonCount !== undefined ? { lessonCount } : {}),
    ...(totalDurationSec !== undefined ? { totalDurationMin: Math.round(totalDurationSec / 60) } : {}),
  };
}

function readPrices(docs: { id: string; data: Data }[]): PriceTable {
  const prices = defaultPrices();
  for (const { id, data } of docs) {
    const amount = num(data.amount);
    if (amount === undefined || data.active !== true) continue;
    const eur = amount / 100;
    if (id === PRODUCT_IDS.monthly) prices.monthly = eur;
    else if (id === PRODUCT_IDS.yearly) prices.yearly = eur;
    else if (id.startsWith("course-")) prices.course[id.slice("course-".length)] = eur;
    const compareAt = num(data.compareAtAmount);
    if (compareAt !== undefined) prices.compareAt[id] = compareAt / 100;
    prices.live = true;
  }
  return prices;
}

/* ───────────── Loaders publics ───────────── */

// Édition marketing : config/marketing.version est incrémenté à chaque publication (adminPublishMarketing) et
// entre dans la clé du cache mémoire des textes : une publication est servie par cette instance en ≤ 15 s (le CDN
// garde ensuite les pages jusqu'à 5 minutes). Une seule lecture par instance toutes les 15 s.
const VERSION_TTL = 15_000;

function marketingVersion(): Promise<string> {
  return cached("marketing:version", VERSION_TTL, async () => {
    const db = await adminDb();
    if (!db) return "0";
    try {
      const v = (await withTimeout(db.doc("config/marketing").get(), 1500)).get("version") as unknown;
      return typeof v === "number" || typeof v === "string" ? String(v) : "0";
    } catch {
      return "0";
    }
  });
}

/** Cache mémoire des contenus éditables, invalidé à chaque publication. */
const cachedEditable = <T>(key: string, load: () => Promise<T>): Promise<T> => marketingVersion().then((v) => cached(`${key}@${v}`, TTL, load));

/** Formations publiées + prix : données communes à toutes les pages du site public. */
export function loadShell(): Promise<MarketingShellData> {
  return cached("shell", TTL, async () => {
    const db = await adminDb();
    if (!db) return catalogShell();
    try {
      const [coursesSnap, productsSnap] = await withTimeout(
        Promise.all([db.collection("courses").where("status", "==", "published").get(), db.collection("products").where("active", "==", true).get()]),
      );
      const prices = readPrices(productsSnap.docs.map((d) => ({ id: d.id, data: d.data() })));
      // Base non encore alimentée : on garde le catalogue éditorial (avec les prix réels s'ils existent).
      if (coursesSnap.empty) return catalogShell(prices);
      const catalogOrder = new Map(COURSES.map((c, i) => [c.slug, i]));
      const courses = coursesSnap.docs
        .map((d) => ({ course: mergeCourse(d.id, d.data()), order: num(d.data().order) ?? catalogOrder.get(d.id) ?? 999 }))
        .sort((a, b) => a.order - b.order)
        .map((x) => x.course);
      return { courses, prices, source: "firestore" };
    } catch (err) {
      console.error("[ssr] loadShell : repli sur le catalogue", err);
      return catalogShell();
    }
  });
}

/** Textes éditables d'une page (pages/{pageId}.fields). Objet vide si absent. */
export function loadPage(pageId: string): Promise<PageFields> {
  if (!PAGE_ID.test(pageId)) return Promise.resolve({});
  return cachedEditable(`page:${pageId}`, async () => {
    const db = await adminDb();
    if (!db) return {};
    try {
      const snap = await withTimeout(db.doc(`pages/${pageId}`).get());
      const fields = snap.get("fields") as unknown;
      if (!fields || typeof fields !== "object") return {};
      return Object.fromEntries(
        Object.entries(fields as Data).filter((e): e is [string, string] => typeof e[1] === "string" && e[1].length <= 5000),
      );
    } catch (err) {
      console.error(`[ssr] loadPage(${pageId}) : textes par défaut`, err);
      return {};
    }
  });
}

function readOverride(d: Data | undefined): CourseMarketingOverride {
  if (!d) return {};
  return {
    promise: str(d.promise, 2000),
    outcomes: strList(d.outcomes, 20),
    audience: strList(d.audience, 12),
    prerequisites: strList(d.prerequisites, 12),
    faq: faqList(d.faq),
    metaTitle: str(d.metaTitle, 70),
    metaDescription: str(d.metaDescription, 170),
  };
}

function applyOverride(c: PublicCourse, o: CourseMarketingOverride): PublicCourse {
  return {
    ...c,
    promise: o.promise ?? c.promise,
    outcomes: o.outcomes ?? c.outcomes,
    audience: o.audience ?? c.audience,
    prerequisites: o.prerequisites ?? c.prerequisites,
    faq: o.faq ?? c.faq,
    metaTitle: o.metaTitle ?? c.metaTitle,
    metaDescription: o.metaDescription ?? c.metaDescription,
  };
}

function readCurriculum(modules: { id: string; data: Data }[], lessons: { id: string; data: Data }[]): CourseMarketing["curriculum"] {
  const byModule = new Map<string, CatalogLesson[]>();
  for (const { data } of lessons) {
    if (data.published !== true) continue;
    const moduleId = typeof data.moduleId === "string" ? data.moduleId : "";
    const type: LessonType = (LESSON_TYPES as readonly string[]).includes(data.type as string) ? (data.type as LessonType) : "text";
    const list = byModule.get(moduleId) ?? [];
    list.push({
      title: str(data.title, 200) ?? "Leçon",
      type,
      durationMin: Math.max(1, Math.round((num(data.durationSec) ?? 0) / 60)),
      ...(data.freePreview === true ? { freePreview: true } : {}),
    });
    byModule.set(moduleId, list);
  }
  return modules
    .map(({ id, data }) => ({ module: str(data.title, 200) ?? "Module", lessons: byModule.get(id) ?? [] }))
    .filter((m) => m.lessons.length > 0);
}

function readReview(id: string, d: Data): PublicReview | null {
  if (d.hidden === true || d.published === false) return null;
  if (typeof d.status === "string" && !["published", "approved", "visible"].includes(d.status)) return null;
  const rating = num(d.rating);
  const text = str(d.comment, 4000) ?? str(d.body, 4000) ?? str(d.text, 4000);
  if (rating === undefined || rating < 1 || rating > 5 || !text) return null;
  const author = str(d.authorName, 80) ?? str(d.displayName, 80) ?? "Apprenant vérifié";
  const createdAt = toIso(d.createdAt);
  return { id, rating: Math.round(rating), text, author, ...(createdAt ? { createdAt } : {}) };
}

export interface CoursePageData {
  course: PublicCourse;
  reviews: PublicReview[];
}

/**
 * Fiche formation : null si inconnue ou non lisible (brouillon) → 404.
 * Les formations masquées ou archivées restent consultables (non indexées).
 */
export function loadCoursePage(slug: string): Promise<CoursePageData | null> {
  if (!SLUG.test(slug)) return Promise.resolve(null);
  return cachedEditable(`course:${slug}`, async () => {
    const cat = getCourse(slug);
    const fallback = cat ? { course: catalogCourse(cat), reviews: [] } : null;
    const db = await adminDb();
    if (!db) return fallback;
    try {
      const ref = db.doc(`courses/${slug}`);
      const snap = await withTimeout(ref.get());
      if (!snap.exists) return fallback;
      const data = snap.data() as Data;
      if (!isReadableCourse({ status: data.status as CourseStatus })) return null;

      const [overrideSnap, modulesSnap, lessonsSnap, reviews] = await withTimeout(
        Promise.all([
          db.doc(`courseMarketing/${slug}`).get(),
          ref.collection("modules").orderBy("order").get(),
          ref.collection("lessons").orderBy("order").get(),
          ref
            .collection("reviews")
            .orderBy("createdAt", "desc")
            .limit(12)
            .get()
            .then((s) => s.docs.map((d) => readReview(d.id, d.data())).filter((r): r is PublicReview => r !== null))
            .catch(() => [] as PublicReview[]),
        ]),
      );
      let course = mergeCourse(slug, data);
      const curriculum = readCurriculum(
        modulesSnap.docs.map((d) => ({ id: d.id, data: d.data() })),
        lessonsSnap.docs.map((d) => ({ id: d.id, data: d.data() })),
      );
      if (curriculum.length) course = { ...course, curriculum };
      course = applyOverride(course, readOverride(overrideSnap.exists ? (overrideSnap.data() as Data) : undefined));
      return { course, reviews: reviews.slice(0, 6) };
    } catch (err) {
      console.error(`[ssr] loadCoursePage(${slug}) : repli sur le catalogue`, err);
      return fallback;
    }
  });
}
