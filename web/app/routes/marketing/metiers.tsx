import { BRAND } from "@shared/brand";
import { METIERS, coursesForMetier } from "@shared/catalog";
import { ArrowRight, Euro } from "lucide-react";
import { Link } from "react-router";
import type { Route } from "./+types/metiers";
import { CtaBand, METIER_ICONS } from "~/components/marketing/cards";
import { PageHero } from "~/components/marketing/primitives";
import { absoluteUrl, breadcrumbJsonLd, seo } from "~/lib/seo";

const CRUMBS = [
  { name: "Accueil", path: "/" },
  { name: "Métiers", path: "/metiers" },
];

export const meta: Route.MetaFunction = () =>
  seo({
    title: "Métiers de la finance : missions, salaires",
    description:
      "Analyste financier, contrôleur de gestion, auditeur, CGP, M&A, risk manager, trader : missions, compétences et salaires des métiers de la finance.",
    path: "/metiers",
    jsonLd: [
      breadcrumbJsonLd(CRUMBS),
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `Métiers de la finance — ${BRAND.name}`,
        itemListElement: METIERS.map((m, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: absoluteUrl(`/metiers/${m.slug}`),
          name: m.name,
        })),
      },
    ],
  });

export default function Metiers() {
  return (
    <main>
      <PageHero
        crumbs={CRUMBS}
        eyebrow="Orientation"
        title="Les métiers de la finance"
        lead={
          <p>
            Avant de choisir une formation, choisissez une direction. Voici {METIERS.length} métiers qui recrutent, décrits de l'intérieur :
            missions réelles, compétences attendues en entretien, salaires indicatifs et évolutions possibles.
          </p>
        }
      />

      <section aria-labelledby="liste-metiers" className="bg-white py-14 sm:py-20">
        <div className="container-page">
          <h2 id="liste-metiers" className="sr-only">
            Liste des métiers
          </h2>
          <ul className="grid gap-6 lg:grid-cols-2">
            {METIERS.map((m) => {
              const Icon = METIER_ICONS[m.slug];
              const courses = coursesForMetier(m.slug);
              return (
                <li key={m.slug}>
                  <article className="group relative flex h-full flex-col rounded-2xl bg-white p-7 ring-1 ring-ink-100 shadow-sm transition hover:shadow-lg hover:ring-ink-200">
                    <div className="flex items-start gap-4">
                      <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-ink-950 text-gold-300">
                        {Icon && <Icon aria-hidden className="size-6" />}
                      </span>
                      <div>
                        <h3 className="font-display text-2xl font-semibold text-ink-950">
                          <Link to={`/metiers/${m.slug}`} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">
                            {m.name}
                          </Link>
                        </h3>
                        <p className="mt-1.5 leading-relaxed text-ink-600">{m.tagline}</p>
                      </div>
                    </div>
                    <dl className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-ink-50 p-4 text-sm">
                      <div>
                        <dt className="flex items-center gap-1.5 text-ink-500">
                          <Euro aria-hidden className="size-3.5" />
                          Débutant
                        </dt>
                        <dd className="mt-0.5 font-semibold text-ink-900">{m.salary.junior}</dd>
                      </div>
                      <div>
                        <dt className="flex items-center gap-1.5 text-ink-500">
                          <Euro aria-hidden className="size-3.5" />
                          Confirmé
                        </dt>
                        <dd className="mt-0.5 font-semibold text-ink-900">{m.salary.confirmed}</dd>
                      </div>
                    </dl>
                    <p className="mt-5 text-sm text-ink-500">
                      Formations conseillées : <span className="text-ink-800">{courses.map((c) => c.title.split(" : ")[0]).join(" · ")}</span>
                    </p>
                    <span className="mt-auto inline-flex items-center gap-1 pt-6 text-sm font-semibold text-brand-700 transition-all group-hover:gap-2">
                      Missions, compétences et salaires
                      <ArrowRight aria-hidden className="size-4" />
                    </span>
                  </article>
                </li>
              );
            })}
          </ul>
          <p className="mt-8 text-xs text-ink-500">
            Salaires : fourchettes indicatives constatées en France (brut annuel), à titre d'information. Elles varient selon la ville,
            l'employeur, le diplôme et la part variable.
          </p>
        </div>
      </section>

      <CtaBand
        title="Vous hésitez encore entre plusieurs métiers ?"
        text="Les fondamentaux de la finance d'entreprise sont le socle commun à tous ces métiers. Commencez par là : les premières leçons sont gratuites."
        primary={{ to: "/formations/fondamentaux-finance-entreprise", label: "Voir les fondamentaux" }}
        secondary={{ to: "/inscription", label: "Créer mon compte gratuit" }}
      />
    </main>
  );
}
