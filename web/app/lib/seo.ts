/**
 * Helpers SEO pour les exports `meta` des routes React Router :
 *   export const meta: Route.MetaFunction = () => seo({ title, description, path: "/tarifs", jsonLd: [...] });
 *
 * Phase 8 — SEO : hreflang fr-FR, Organization/WebSite/Person, Course (+ CourseInstance, Offer,
 * aggregateRating uniquement s'il existe de vrais avis), Article, VideoObject (bande-annonce publique uniquement).
 */
import type { MetaDescriptor } from "react-router";
import { BRAND } from "@shared/brand";
import { LEVEL_LABELS, totalMinutes, type CourseMarketing } from "@shared/catalog";
import { INSTRUCTOR } from "~/content/instructor";

interface SeoInput {
  title: string; // sans le nom de marque (ajouté automatiquement si la place le permet)
  description: string;
  path: string;
  image?: string;
  /** "noindex, follow" : page consultable mais non indexée (formation masquée, archivée…). */
  noindex?: boolean;
  type?: "website" | "article" | "product";
  jsonLd?: (Record<string, unknown> | null | undefined)[];
  /** Pour type "article". */
  article?: { publishedTime: string; modifiedTime: string; section?: string };
}

export const absoluteUrl = (path: string) => `${BRAND.url}${path === "/" ? "" : path}`;

const ORG_ID = `${BRAND.url}/#organization`;
const SITE_ID = `${BRAND.url}/#website`;
const PERSON_ID = `${BRAND.url}/#formateur`;

/** Titre de la balise <title> : nom de marque ajouté si la place le permet (aussi utilisé par l'aperçu SEO de l'éditeur). */
export const seoFullTitle = (title: string) => (title.includes(BRAND.name) || title.length > 48 ? title : `${title} | ${BRAND.name}`);

export function seo({ title, description, path, image = "/og-default.png", noindex, type = "website", jsonLd = [], article }: SeoInput): MetaDescriptor[] {
  const fullTitle = seoFullTitle(title);
  const url = absoluteUrl(path);
  const img = image.startsWith("http") ? image : absoluteUrl(image);
  return [
    { title: fullTitle },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    { tagName: "link", rel: "alternate", hrefLang: "fr-FR", href: url },
    { tagName: "link", rel: "alternate", hrefLang: "x-default", href: url },
    { name: "robots", content: noindex ? "noindex, follow" : "index, follow, max-image-preview:large, max-snippet:-1" },
    { property: "og:type", content: type },
    { property: "og:site_name", content: BRAND.name },
    { property: "og:locale", content: BRAND.locale },
    { property: "og:title", content: fullTitle },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:image", content: img },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    ...(article
      ? [
          { property: "article:published_time", content: article.publishedTime },
          { property: "article:modified_time", content: article.modifiedTime },
          ...(article.section ? [{ property: "article:section", content: article.section }] : []),
        ]
      : []),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: fullTitle },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: img },
    ...jsonLd.filter((d): d is Record<string, unknown> => Boolean(d)).map((data) => ({ "script:ld+json": data })),
  ];
}

/** Pages privées (espace membre, admin) : jamais indexées. */
export const privateMeta = (title: string): MetaDescriptor[] => [
  { title: `${title} | ${BRAND.name}` },
  { name: "robots", content: "noindex, nofollow" },
];

export const orgJsonLd = () => ({
  "@context": "https://schema.org",
  "@type": "EducationalOrganization",
  "@id": ORG_ID,
  name: BRAND.name,
  ...(BRAND.legalName.startsWith("[") ? {} : { legalName: BRAND.legalName }),
  url: BRAND.url,
  logo: { "@type": "ImageObject", url: absoluteUrl("/logo.png") },
  ...(BRAND.supportEmail ? { email: BRAND.supportEmail } : {}),
  description: BRAND.tagline,
  areaServed: { "@type": "Country", name: "France" },
  knowsLanguage: "fr-FR",
  ...(([BRAND.linkedin, BRAND.twitter] as string[]).some(Boolean) ? { sameAs: ([BRAND.linkedin, BRAND.twitter] as string[]).filter(Boolean) } : {}),
});

export const websiteJsonLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": SITE_ID,
  name: BRAND.name,
  url: BRAND.url,
  inLanguage: "fr-FR",
  description: BRAND.tagline,
  publisher: { "@id": ORG_ID },
});

/** Formateur (E-E-A-T) — émis uniquement quand le profil réel a été renseigné (INSTRUCTOR.placeholder === false). */
export function personJsonLd(): Record<string, unknown> | null {
  if (INSTRUCTOR.placeholder) return null;
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": PERSON_ID,
    name: INSTRUCTOR.name,
    jobTitle: INSTRUCTOR.title,
    description: INSTRUCTOR.bio,
    worksFor: { "@id": ORG_ID },
    ...(INSTRUCTOR.photoUrl ? { image: absoluteUrl(INSTRUCTOR.photoUrl) } : {}),
    ...(INSTRUCTOR.linkedinUrl ? { sameAs: [INSTRUCTOR.linkedinUrl] } : {}),
  };
}

const instructorRef = () => (INSTRUCTOR.placeholder ? undefined : { "@type": "Person", "@id": PERSON_ID, name: INSTRUCTOR.name });

export const breadcrumbJsonLd = (items: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: it.name,
    item: absoluteUrl(it.path),
  })),
});

export const faqJsonLd = (faq: { q: string; a: string }[]) =>
  faq.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faq.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      }
    : null;

export const itemListJsonLd = (name: string, items: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  name,
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(it.path), name: it.name })),
});

/** Durée ISO 8601 (« PT3H10M »). */
export const isoDuration = (min: number) => `PT${Math.floor(min / 60)}H${min % 60}M`;

interface CourseLdInput {
  course: CourseMarketing & { ratingAvg?: number; ratingCount?: number };
  priceEur: number;
  /** false pour une formation archivée (plus d'offre). */
  purchasable: boolean;
  totalMin?: number;
}

/** Course + CourseInstance + Offer (+ aggregateRating si ≥ 1 avis réel, + VideoObject si bande-annonce publique). */
export function courseJsonLd({ course: c, priceEur, purchasable, totalMin = totalMinutes(c) }: CourseLdInput): Record<string, unknown>[] {
  const url = absoluteUrl(`/formations/${c.slug}`);
  const instructor = instructorRef();
  const course: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${url}#course`,
    name: c.title,
    description: c.metaDescription || c.subtitle,
    url,
    inLanguage: "fr-FR",
    educationalLevel: LEVEL_LABELS[c.level],
    ...(c.outcomes.length ? { teaches: c.outcomes } : {}),
    ...(c.competencies.length ? { about: c.competencies.map((name) => ({ "@type": "Thing", name })) } : {}),
    ...(c.prerequisites.length ? { coursePrerequisites: c.prerequisites } : {}),
    ...(totalMin > 0 ? { timeRequired: isoDuration(totalMin) } : {}),
    isAccessibleForFree: false,
    provider: { "@type": "EducationalOrganization", "@id": ORG_ID, name: BRAND.name, sameAs: BRAND.url },
    hasCourseInstance: [
      {
        "@type": "CourseInstance",
        courseMode: "Online",
        inLanguage: "fr-FR",
        ...(totalMin > 0 ? { courseWorkload: isoDuration(totalMin) } : {}),
        ...(instructor ? { instructor } : {}),
      },
    ],
  };
  if (purchasable && priceEur > 0) {
    course.offers = [
      {
        "@type": "Offer",
        category: "Paid",
        price: priceEur.toFixed(2),
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
        url,
      },
    ];
  }
  if (c.ratingCount && c.ratingCount >= 1 && c.ratingAvg) {
    course.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(c.ratingAvg.toFixed(2)),
      ratingCount: c.ratingCount,
      bestRating: 5,
      worstRating: 1,
    };
  }
  const out = [course];
  if (c.trailer) {
    out.push({
      "@context": "https://schema.org",
      "@type": "VideoObject",
      name: `Présentation : ${c.title}`,
      description: c.subtitle,
      thumbnailUrl: c.trailer.thumbnailUrl,
      uploadDate: c.trailer.uploadDate,
      duration: `PT${Math.round(c.trailer.durationSec)}S`,
      contentUrl: c.trailer.url,
      inLanguage: "fr-FR",
    });
  }
  return out;
}

interface ArticleLdInput {
  path: string;
  headline: string;
  description: string;
  datePublished: string;
  dateModified: string;
  section?: string;
  keywords?: string[];
}

export function articleJsonLd(a: ArticleLdInput): Record<string, unknown> {
  const url = absoluteUrl(a.path);
  const person = instructorRef();
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: a.headline.slice(0, 110),
    description: a.description,
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    inLanguage: "fr-FR",
    datePublished: a.datePublished,
    dateModified: a.dateModified,
    image: [absoluteUrl("/og-default.png")],
    author: person ?? { "@type": "Organization", "@id": ORG_ID, name: BRAND.name, url: BRAND.url },
    publisher: { "@type": "Organization", "@id": ORG_ID, name: BRAND.name, logo: { "@type": "ImageObject", url: absoluteUrl("/logo.png") } },
    isPartOf: { "@id": SITE_ID },
    ...(a.section ? { articleSection: a.section } : {}),
    ...(a.keywords?.length ? { keywords: a.keywords.join(", ") } : {}),
  };
}
