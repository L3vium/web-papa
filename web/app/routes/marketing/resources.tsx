/**
 * Phase 8 — SEO : hub des ressources (articles de fond + glossaire), classés par pôle.
 */
import { DOMAINS } from "@shared/catalog";
import { ArrowRight, BookA, BookOpenText } from "lucide-react";
import { Link } from "react-router";
import type { Route } from "./+types/resources";
import { CtaBand, DOMAIN_ICONS } from "~/components/marketing/cards";
import { PageHero } from "~/components/marketing/primitives";
import { ARTICLES } from "~/content/articles";
import { GLOSSARY } from "~/content/glossary";
import { MarketingEditable, PageText } from "~/components/edit/marketing";
import { pageText } from "~/lib/marketing-data";
import { loadPage } from "~/lib/marketing.server";
import { breadcrumbJsonLd, itemListJsonLd, seo } from "~/lib/seo";

const CRUMBS = [
  { name: "Accueil", path: "/" },
  { name: "Ressources", path: "/ressources" },
];

export async function loader() {
  return { page: await loadPage("ressources") };
}

// Édition marketing : titre et description par défaut, partagés par `meta` et le panneau SEO de l'éditeur.
const META = {
  title: "Ressources : réglementation bancaire expliquée",
  description:
    "LCR, NSFR, CRR3, DORA, IFRS 9, AMLR, CSRD, SFDR, taxonomie, risque climatique : articles de fond et glossaire de la réglementation bancaire.",
  path: "/ressources",
};

export const meta: Route.MetaFunction = ({ loaderData }) =>
  seo({
    title: pageText(loaderData?.page, "metaTitle", META.title),
    description: pageText(loaderData?.page, "metaDescription", META.description),
    path: META.path,
    jsonLd: [breadcrumbJsonLd(CRUMBS), itemListJsonLd("Articles de fond", ARTICLES.map((a) => ({ name: a.title, path: `/ressources/${a.slug}` })))],
  });

const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

export default function Resources({ loaderData }: Route.ComponentProps) {
  const { page } = loaderData;
  return (
    <MarketingEditable pageId="ressources" fields={page} seo={META}>
      <main>
        <PageHero
          crumbs={CRUMBS}
          eyebrow={<PageText k="eyebrow" fallback={"Ressources"} />}
          title={<PageText k="h1" fallback={"La réglementation bancaire, expliquée avec précision"} />}
          lead={
            <p>
              <PageText k="lead" fallback={"Des articles de fond sur les textes qui structurent les métiers des risques, de la conformité et de la finance durable, et un glossaire pour retrouver chaque sigle en quelques secondes."} long />
            </p>
          }
        />

        <section aria-labelledby="glossaire-titre" className="bg-white py-12">
          <div className="container-page">
            <Link
              to="/ressources/glossaire"
              className="group flex flex-col gap-4 rounded-2xl bg-ink-50 p-6 ring-1 ring-ink-100 transition hover:ring-ink-200 sm:flex-row sm:items-center"
            >
              <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-ink-950 text-gold-300">
                <BookA aria-hidden className="size-6" />
              </span>
              <span className="flex-1">
                <span id="glossaire-titre" className="block font-display text-xl font-semibold text-ink-950">
                  Glossaire de la réglementation bancaire
                </span>
                <span className="mt-1 block text-ink-600">{GLOSSARY.length} définitions : de l'ALM à la taxonomie, en passant par le CET1, le KYC et la double matérialité.</span>
              </span>
              <ArrowRight aria-hidden className="size-5 text-ink-400 transition group-hover:translate-x-0.5" />
            </Link>
          </div>
        </section>

        {DOMAINS.map((d) => {
          const list = ARTICLES.filter((a) => a.domain === d.domain);
          if (!list.length) return null;
          const Icon = DOMAIN_ICONS[d.domain];
          return (
            <section key={d.domain} aria-labelledby={`pole-${d.domain}`} className="bg-white pb-14">
              <div className="container-page">
                <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink-100 pb-4">
                  <h2 id={`pole-${d.domain}`} className="flex items-center gap-3 font-display text-2xl font-semibold text-ink-950">
                    <Icon aria-hidden className="size-6 text-brand-600" />
                    {d.name}
                  </h2>
                  <Link to={d.path} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
                    Les formations du pôle
                    <ArrowRight aria-hidden className="size-4" />
                  </Link>
                </div>
                <ul className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {list.map((a) => (
                    <li key={a.slug}>
                      <article className="group relative flex h-full flex-col rounded-2xl bg-white p-6 ring-1 ring-ink-100 shadow-sm transition hover:shadow-lg">
                        <BookOpenText aria-hidden className="size-5 text-brand-600" />
                        <h3 className="mt-4 font-semibold leading-snug text-ink-950">
                          <Link to={`/ressources/${a.slug}`} className="after:absolute after:inset-0 after:rounded-2xl">
                            {a.title}
                          </Link>
                        </h3>
                        <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-600">{a.excerpt}</p>
                        <p className="mt-4 text-xs text-ink-500">
                          Mis à jour le <time dateTime={a.dateModified}>{dateFr(a.dateModified)}</time> · {a.readingMin} min de lecture
                        </p>
                      </article>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          );
        })}

        <CtaBand
          title="Passer de la lecture à la maîtrise"
          text="Les articles posent les bases. Les formations vont jusqu'aux cas pratiques, aux modèles de documents et aux quiz corrigés."
          primary={{ to: "/formations", label: "Voir les formations" }}
          secondary={{ to: "/inscription", label: "Essayer gratuitement" }}
        />
      </main>
    </MarketingEditable>
  );
}
