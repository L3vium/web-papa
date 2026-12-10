/** Accueil : un titre, une ligne, un bouton, les formations. Le reste du SEO passe par les balises et le JSON-LD. */
import { BRAND } from "@shared/brand";
import { Link } from "react-router";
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
          <p className="mt-6 max-w-md text-lg text-mute">Risques, conformité et finance durable. Court, clair, à jour.</p>
          <Link
            to="/formations"
            className="mt-9 inline-block rounded-full bg-accent px-7 py-3.5 text-sm font-black tracking-wide text-canvas uppercase transition hover:bg-accent-strong"
          >
            Voir les formations
          </Link>
        </div>
        <HeroArt />
      </section>

      <section aria-labelledby="formations" className="container-page pb-28">
        <h2 id="formations" className="mb-10 text-3xl font-black tracking-tight uppercase">
          Formations
        </h2>
        <CourseGrid courses={courses} adminView={adminView} editing={editing} />
      </section>
    </main>
  );
}
