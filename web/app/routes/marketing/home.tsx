/** Accueil : une promesse, deux actions, la grille des formations. */
import { BRAND } from "@shared/brand";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { CourseGrid } from "~/components/courses/CourseGrid";
import { CATALOG_SUMMARIES, useCourseList } from "~/lib/courses";
import { itemListJsonLd, seo, websiteJsonLd } from "~/lib/seo";

export const meta = () =>
  seo({
    title: "Formations vidéo : risques bancaires, conformité, finance durable",
    description: "Formations vidéo courtes et précises pour les professionnels de la banque : risque de crédit, liquidité, Bâle III, DORA, LCB-FT, CSRD.",
    path: "/",
    jsonLd: [websiteJsonLd(), itemListJsonLd(`Formations ${BRAND.name}`, CATALOG_SUMMARIES.map((c) => ({ name: c.title, path: `/formations/${c.slug}` })))],
  });

export default function Home() {
  const { courses, adminView, editing } = useCourseList();
  return (
    <main>
      <section className="container-page pt-20 pb-16 sm:pt-28 sm:pb-24">
        <p className="text-sm font-semibold tracking-wide text-accent uppercase">Risques · Conformité · Finance durable</p>
        <h1 className="mt-5 max-w-4xl text-5xl leading-[1.02] font-extrabold tracking-tight text-fg sm:text-7xl">
          La réglementation bancaire, sans détour.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-mute">Des formations vidéo courtes, structurées et à jour, pour les métiers du risque et de la conformité.</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link to="/formations" className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-3 font-semibold text-canvas hover:bg-accent-strong">
            Voir les formations
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <Link to="/inscription" className="rounded-lg px-5 py-3 font-semibold text-fg ring-1 ring-line hover:bg-white/5">
            Créer un compte gratuit
          </Link>
        </div>
      </section>

      <section aria-labelledby="formations" className="container-page pb-24">
        <div className="mb-6 flex items-baseline justify-between gap-4">
          <h2 id="formations" className="text-2xl font-bold tracking-tight">
            Formations
          </h2>
          <Link to="/formations" className="text-sm text-mute hover:text-fg">
            Tout voir
          </Link>
        </div>
        <CourseGrid courses={courses} adminView={adminView} editing={editing} />
      </section>
    </main>
  );
}
