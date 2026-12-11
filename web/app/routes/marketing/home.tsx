/** Accueil : un titre, un bouton (flèche), les formations. Le reste du SEO passe par les balises et le JSON-LD. */
import { BRAND } from "@shared/brand";
import { ArrowDown } from "lucide-react";
import { CourseGrid } from "~/components/courses/CourseGrid";
import { courseLook } from "~/components/courses/CourseArt";
import { CATALOG_SUMMARIES, useCourseList } from "~/lib/courses";
import { itemListJsonLd, orgJsonLd, seo, websiteJsonLd } from "~/lib/seo";

export const meta = () =>
  seo({
    title: `${BRAND.name} — formations vidéo risques bancaires, conformité et ESG`,
    description:
      "Formations vidéo courtes pour la banque : risque de crédit, IFRS 9, liquidité, Bâle III, DORA, LCB-FT, sanctions, MIF 2, CSRD, risques climatiques.",
    path: "/",
    jsonLd: [
      websiteJsonLd(),
      orgJsonLd(),
      itemListJsonLd(`Formations ${BRAND.name}`, CATALOG_SUMMARIES.map((c) => ({ name: c.title, path: `/formations/${c.slug}` }))),
    ],
  });

/** Quatre tuiles décoratives, à droite du titre (grand écran uniquement). */
function HeroArt() {
  const tiles = CATALOG_SUMMARIES.slice(0, 4).map((c) => ({ slug: c.slug, ...courseLook(c.slug, c.domain) }));
  return (
    <div aria-hidden className="hidden grid-cols-2 gap-5 lg:grid">
      {tiles.map(({ slug, bg, fg, icon: Icon }) => (
        <div key={slug} className="flex size-36 items-center justify-center rounded-3xl" style={{ backgroundColor: bg }}>
          <Icon className="size-16" style={{ color: fg }} strokeWidth={1.5} />
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  const { courses, adminView, editing } = useCourseList();
  return (
    <main>
      <section className="container-page flex items-center justify-between gap-12 pt-20 pb-24 sm:pt-28">
        <div>
          <h1 className="text-5xl leading-[0.95] font-black tracking-tight uppercase sm:text-7xl">
            Formations bancaires,
            <span className="block text-accent">en vidéo.</span>
          </h1>
          <p className="sr-only">Risques, conformité et finance durable. Court, clair, à jour.</p>
          <a href="#catalogue" title="Voir les formations" className="mt-10 flex size-14 items-center justify-center rounded-full bg-accent text-canvas transition hover:bg-accent-strong">
            <ArrowDown aria-hidden className="size-6" strokeWidth={2.5} />
            <span className="sr-only">Voir les formations</span>
          </a>
        </div>
        <HeroArt />
      </section>

      <section id="catalogue" aria-labelledby="formations" className="container-page scroll-mt-24 pb-28">
        <h2 id="formations" className="sr-only">
          Formations
        </h2>
        <CourseGrid courses={courses} adminView={adminView} editing={editing} />
      </section>
    </main>
  );
}
