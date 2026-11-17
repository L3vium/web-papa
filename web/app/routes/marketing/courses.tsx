import { BRAND } from "@shared/brand";
import { DOMAINS, LEVEL_LABELS, getDomain } from "@shared/catalog";
import type { CourseDomain, CourseLevel } from "@shared/models";
import { ArrowRight, Compass, SearchX } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/courses";
import { CourseCard, CtaBand } from "~/components/marketing/cards";
import { usePrices } from "~/components/marketing/prices";
import { PageHero } from "~/components/marketing/primitives";
import { cx } from "~/components/ui";
import { MarketingEditable, PageText } from "~/components/edit/marketing";
import { pageText, useMarketingShell, type PublicCourse } from "~/lib/marketing-data";
import { loadPage } from "~/lib/marketing.server";
import { breadcrumbJsonLd, itemListJsonLd, seo } from "~/lib/seo";

const CRUMBS = [
  { name: "Accueil", path: "/" },
  { name: "Formations", path: "/formations" },
];

export async function loader() {
  return { page: await loadPage("formations") };
}

// Édition marketing : titre et description par défaut, partagés par `meta` et le panneau SEO de l'éditeur.
const META = {
  title: "Formations bancaires en ligne : risques, conformité, RSE",
  description:
    "Catalogue des formations en ligne aux risques bancaires, à la conformité (LCB-FT, sanctions, MIF 2) et à la finance durable (CSRD, SFDR, climat).",
  path: "/formations",
};

export const meta: Route.MetaFunction = ({ loaderData, matches }) => {
  const shell = matches.find((m) => m?.id === "routes/marketing/layout")?.loaderData as { courses?: PublicCourse[] } | undefined;
  return seo({
    title: pageText(loaderData?.page, "metaTitle", META.title),
    description: pageText(loaderData?.page, "metaDescription", META.description),
    path: META.path,
    jsonLd: [
      breadcrumbJsonLd(CRUMBS),
      itemListJsonLd(`Catalogue des formations ${BRAND.name}`, (shell?.courses ?? []).map((c) => ({ name: c.title, path: `/formations/${c.slug}` }))),
    ],
  });
};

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

export default function Courses({ loaderData }: Route.ComponentProps) {
  const { page } = loaderData;
  const prices = usePrices();
  const courses = useMarketingShell()?.courses ?? [];
  const [domain, setDomain] = useState<CourseDomain | "">("");
  const [level, setLevel] = useState<CourseLevel | "">("");

  const results = useMemo(
    () => courses.filter((c) => (!domain || c.domain === domain) && (!level || c.level === level)),
    [courses, domain, level],
  );

  const reset = () => {
    setDomain("");
    setLevel("");
  };

  return (
    <MarketingEditable pageId="formations" fields={page} seo={META}>
      <main>
        <PageHero
          crumbs={CRUMBS}
          eyebrow={<PageText k="eyebrow" fallback={"Catalogue"} />}
          title={<PageText k="h1" fallback={"Les formations aux risques, à la conformité et à la finance durable"} />}
          lead={
            <p>
              <PageText k="lead" fallback={`${courses.length} formations en ligne pour les professionnels de la banque : vidéos courtes, cas pratiques, quiz corrigés et mises à jour réglementaires incluses. Chaque programme est consultable en détail, avec des leçons en aperçu gratuit.`} long />
            </p>
          }
        />

        <section aria-labelledby="filtres-titre" className="border-b border-ink-100 bg-ink-50">
          <div className="container-page space-y-4 py-6">
            <h2 id="filtres-titre" className="sr-only">
              Filtrer les formations
            </h2>
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-4">
              <p id="filtre-pole" className="w-28 shrink-0 text-sm font-semibold text-ink-700">
                Pôle
              </p>
              <div role="group" aria-labelledby="filtre-pole" className="flex flex-wrap gap-2">
                <Chip active={domain === ""} onClick={() => setDomain("")}>
                  Tous
                </Chip>
                {DOMAINS.map((d) => (
                  <Chip key={d.domain} active={domain === d.domain} onClick={() => setDomain(d.domain)}>
                    {d.name}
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
                {domain && ` · ${getDomain(domain).name.toLowerCase()}`}
                {level && ` · niveau ${LEVEL_LABELS[level].toLowerCase()}`}
              </h2>
              {(domain || level) && (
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
                  Si vous découvrez les fonctions de contrôle,{" "}
                  <Link to="/formations/risk-management-conformite" className="font-semibold text-brand-700 hover:underline">
                    Risques bancaires & conformité : les fondamentaux
                  </Link>{" "}
                  pose les bases communes. Sinon, partez du pôle qui correspond à votre fonction.
                </p>
              </div>
              <Link to="/ressources" className="inline-flex items-center gap-1.5 font-semibold text-ink-950 transition-all hover:gap-2.5">
                Lire les ressources
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </aside>
          </div>
        </section>

        <CtaBand
          title="Plusieurs formations vous intéressent ?"
          text="Avec l'abonnement Accès total, profitez de tout le catalogue, du forum et de chaque mise à jour réglementaire — sans engagement."
          primary={{ to: "/tarifs", label: "Voir l'abonnement Accès total" }}
          secondary={{ to: "/inscription", label: "Essayer gratuitement" }}
        />
      </main>
    </MarketingEditable>
  );
}
