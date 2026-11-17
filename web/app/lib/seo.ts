/**
 * Helpers SEO pour les exports `meta` des routes React Router :
 *   export const meta: Route.MetaFunction = () => seo({ title, description, path: "/tarifs", jsonLd: [...] });
 */
import type { MetaDescriptor } from "react-router";
import { BRAND } from "@shared/brand";

interface SeoInput {
  title: string; // sans le nom de marque (ajouté automatiquement si la place le permet)
  description: string;
  path: string;
  image?: string;
  noindex?: boolean;
  type?: "website" | "article" | "product";
  jsonLd?: Record<string, unknown>[];
}

export const absoluteUrl = (path: string) => `${BRAND.url}${path === "/" ? "" : path}`;

export function seo({ title, description, path, image = "/og-default.png", noindex, type = "website", jsonLd = [] }: SeoInput): MetaDescriptor[] {
  const fullTitle = title.includes(BRAND.name) ? title : `${title} | ${BRAND.name}`;
  const url = absoluteUrl(path);
  const img = image.startsWith("http") ? image : absoluteUrl(image);
  return [
    { title: fullTitle },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    { name: "robots", content: noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large" },
    { property: "og:type", content: type },
    { property: "og:site_name", content: BRAND.name },
    { property: "og:locale", content: BRAND.locale },
    { property: "og:title", content: fullTitle },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:image", content: img },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: fullTitle },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: img },
    ...jsonLd.map((data) => ({ "script:ld+json": data })),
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
  name: BRAND.name,
  legalName: BRAND.legalName,
  url: BRAND.url,
  logo: absoluteUrl("/logo.png"),
  email: BRAND.supportEmail,
  sameAs: [BRAND.linkedin, BRAND.twitter].filter(Boolean),
});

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

export const faqJsonLd = (faq: { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
});
