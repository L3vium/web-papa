import { BRAND } from "@shared/brand";
import { COURSES, LEVEL_LABELS, METIERS, getMetier } from "@shared/catalog";
import type { CourseLevel } from "@shared/models";
import { ArrowRight, Compass, SearchX } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/courses";
import { CourseCard, CtaBand } from "~/components/marketing/cards";
import { usePrices } from "~/components/marketing/prices";
import { PageHero } from "~/components/marketing/primitives";
import { cx } from "~/components/ui";
import { absoluteUrl, breadcrumbJsonLd, seo } from "~/lib/seo";

const CRUMBS = [
  { name: "Accueil", path: "/" },
  { name: "Formations", path: "/formations" },
];

export const meta: Route.MetaFunction = () =>
  seo({
    title: "Formations finance en ligne : le catalogue",
    description:
      "Analyse financière, Excel, contrôle de gestion, audit, M&A, patrimoine, risques, marchés : toutes nos formations en ligne avec programme détaillé.",
    path: "/formations",
    jsonLd: [
      breadcrumbJsonLd(CRUMBS),
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `Catalogue des formations ${BRAND.name}`,
        itemListElement: COURSES.map((c, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: absoluteUrl(`/formations/${c.slug}`),
          name: c.title,
        })),
      },
    ],
  });

const LEVELS: CourseLevel[] = ["debutant", "intermediaire", "avance"];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        "rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ring-inset transition",
        active ? "bg-ink-950 text-white ring-ink-950" : "bg-white text-ink-700 ring-ink-200 hover:bg-ink-50 hover:ring-ink-300",
      )}
    >
      {children}
    </button>
  );
}

export default function Courses() {
  const prices = usePrices();
  const [metier, setMetier] = useState<string>("");
  const [level, setLevel] = useState<CourseLevel | "">("");

  const results = useMemo(() => {
    const allowed = metier ? new Set(getMetier(metier)?.courseSlugs ?? []) : null;
    return COURSES.filter((c) => (!allowed || allowed.has(c.slug)) && (!level || c.level === level));
  }, [metier, level]);

  const reset = () => {
    setMetier("");
    setLevel("");
  };

  return (
    <main>
      <PageHero
        crumbs={CRUMBS}
        eyebrow="Catalogue"
        title="Les formations aux métiers de la finance"
        lead={
          <p>
            {COURSES.length} formations en ligne, construites pour vous rendre opérationnel : vidéos courtes, cas pratiques sur Excel, quiz
            corrigés et forum d'entraide. Chaque programme est consultable en détail, avec des leçons en aperçu gratuit.
          </p>
        }
      />

      <section aria-labelledby="filtres-titre" className="border-b border-ink-100 bg-ink-50">
        <div className="container-page space-y-4 py-6">
          <h2 id="filtres-titre" className="sr-only">
            Filtrer les formations
          </h2>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-4">
            <p id="filtre-metier" className="w-28 shrink-0 text-sm font-semibold text-ink-700">
              Métier visé
            </p>
            <div role="group" aria-labelledby="filtre-metier" className="flex flex-wrap gap-2">
              <Chip active={metier === ""} onClick={() => setMetier("")}>
                Tous
              </Chip>
              {METIERS.map((m) => (
                <Chip key={m.slug} active={metier === m.slug} onClick={() => setMetier(m.slug)}>
                  {m.name}
                </Chip>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-4">
            <p id="filtre-niveau" className="w-28 shrink-0 text-sm font-semibold text-ink-700">
              Niveau
            </p>
            <div role="group" aria-labelledby="filtre-niveau" className="flex flex-wrap gap-2">
              <Chip active={level === ""} onClick={() => setLevel("")}>
                Tous niveaux
              </Chip>
              {LEVELS.map((l) => (
                <Chip key={l} active={level === l} onClick={() => setLevel(l)}>
                  {LEVEL_LABELS[l]}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="resultats-titre" className="bg-white py-12 sm:py-16">
        <div className="container-page">
          <div className="flex items-center justify-between gap-4">
            <h2 id="resultats-titre" className="text-sm font-medium text-ink-600" aria-live="polite">
              {results.length} formation{results.length > 1 ? "s" : ""}
              {metier && ` pour le métier ${getMetier(metier)?.name.toLowerCase()}`}
              {level && ` · niveau ${LEVEL_LABELS[level].toLowerCase()}`}
            </h2>
            {(metier || level) && (
              <button type="button" onClick={reset} className="text-sm font-semibold text-brand-700 hover:underline">
                Réinitialiser les filtres
              </button>
            )}
          </div>

          {results.length ? (
            <ul className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {results.map((c) => (
                <li key={c.slug} className="flex [&>article]:w-full">
                  <CourseCard course={c} price={prices.course(c.slug)} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 rounded-2xl border border-dashed border-ink-200 px-6 py-14 text-center">
              <SearchX aria-hidden className="mx-auto size-8 text-ink-300" />
              <p className="mt-3 font-semibold text-ink-900">Aucune formation ne correspond à ces filtres.</p>
              <button type="button" onClick={reset} className="mt-3 text-sm font-semibold text-brand-700 hover:underline">
                Voir toutes les formations
              </button>
            </div>
          )}

          <aside className="mt-14 grid gap-6 rounded-2xl bg-ink-50 p-6 ring-1 ring-ink-100 sm:p-8 lg:grid-cols-[auto_1fr_auto] lg:items-center">
            <span className="inline-flex size-12 items-center justify-center rounded-xl bg-ink-950 text-gold-300">
              <Compass aria-hidden className="size-6" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold text-ink-950">Vous ne savez pas par où commencer ?</h2>
              <p className="mt-1 text-ink-600">
                Partez du métier qui vous attire : chaque fiche métier détaille les missions, les salaires et les formations utiles, dans le bon
                ordre. Si vous partez de zéro, les{" "}
                <Link to="/formations/fondamentaux-finance-entreprise" className="font-semibold text-brand-700 hover:underline">
                  fondamentaux de la finance d'entreprise
                </Link>{" "}
                sont le meilleur point de départ.
              </p>
            </div>
            <Link to="/metiers" className="inline-flex items-center gap-1.5 font-semibold text-ink-950 hover:gap-2.5 transition-all">
              Explorer les métiers
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </aside>
        </div>
      </section>

      <CtaBand
        title="Plusieurs formations vous intéressent ?"
        text="Avec l'abonnement Accès total, profitez de tout le catalogue, du forum et de chaque nouvelle formation dès sa sortie — sans engagement."
        primary={{ to: "/tarifs", label: "Voir l'abonnement Accès total" }}
        secondary={{ to: "/inscription", label: "Essayer gratuitement" }}
      />
    </main>
  );
}
