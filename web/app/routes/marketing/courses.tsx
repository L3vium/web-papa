/** Catalogue : titre + grille. */
import { BRAND } from "@shared/brand";
import { CourseGrid } from "~/components/courses/CourseGrid";
import { CATALOG_SUMMARIES, useCourseList } from "~/lib/courses";
import { breadcrumbJsonLd, itemListJsonLd, seo } from "~/lib/seo";

export const meta = () =>
  seo({
    title: "Formations bancaires en vidéo : risques, conformité, ESG",
    description: "Toutes les formations : risque de crédit, marché et liquidité, Bâle III, DORA, LCB-FT, sanctions, MIF 2, CSRD et risques climatiques.",
    path: "/formations",
    jsonLd: [
      breadcrumbJsonLd([{ name: "Formations", path: "/formations" }]),
      itemListJsonLd(`Formations ${BRAND.name}`, CATALOG_SUMMARIES.map((c) => ({ name: c.title, path: `/formations/${c.slug}` }))),
    ],
  });

export default function Courses() {
  const { courses, adminView, editing } = useCourseList();
  return (
    <main className="container-page pt-16 pb-28">
      <h1 className="mb-12 text-5xl font-black tracking-tight uppercase sm:text-6xl">Formations</h1>
      <CourseGrid courses={courses} adminView={adminView} editing={editing} />
    </main>
  );
}
