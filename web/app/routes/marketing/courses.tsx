/** Catalogue : filtre par pôle + grille. */
import { BRAND } from "@shared/brand";
import { DOMAINS } from "@shared/catalog";
import type { CourseDomain } from "@shared/models";
import { useState } from "react";
import { CourseGrid } from "~/components/courses/CourseGrid";
import { cx } from "~/components/ui";
import { CATALOG_SUMMARIES, useCourseList } from "~/lib/courses";
import { itemListJsonLd, seo } from "~/lib/seo";

export const meta = () =>
  seo({
    title: "Formations bancaires en ligne",
    description: "Toutes les formations : risques bancaires, conformité, finance durable. Vidéos courtes, programmes détaillés, leçons en aperçu gratuit.",
    path: "/formations",
    jsonLd: [itemListJsonLd(`Formations ${BRAND.name}`, CATALOG_SUMMARIES.map((c) => ({ name: c.title, path: `/formations/${c.slug}` })))],
  });

export default function Courses() {
  const { courses, adminView, editing } = useCourseList();
  const [domain, setDomain] = useState<CourseDomain | null>(null);
  // En mode édition, toute la liste (l'ordre se règle sur la liste complète).
  const shown = domain && !editing ? courses.filter((c) => c.domain === domain) : courses;
  return (
    <main className="container-page pt-16 pb-24">
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Formations</h1>
      {!editing && (
        <div className="mt-8 mb-8 flex flex-wrap gap-2" role="group" aria-label="Filtrer par pôle">
          {[{ domain: null, shortName: "Toutes" }, ...DOMAINS].map((d) => (
            <button
              key={d.domain ?? "all"}
              type="button"
              aria-pressed={domain === d.domain}
              onClick={() => setDomain(d.domain)}
              className={cx(
                "rounded-full px-4 py-1.5 text-sm font-medium ring-1 transition",
                domain === d.domain ? "bg-fg text-canvas ring-fg" : "text-mute ring-line hover:text-fg",
              )}
            >
              {d.shortName}
            </button>
          ))}
        </div>
      )}
      <div className={editing ? "mt-8" : undefined}>
        <CourseGrid courses={shown} adminView={adminView} editing={editing} />
      </div>
    </main>
  );
}
