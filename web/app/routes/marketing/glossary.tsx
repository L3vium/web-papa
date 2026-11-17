/**
 * Phase 8 — SEO : glossaire de la réglementation bancaire (/ressources/glossaire), balisé en DefinedTermSet.
 */
import { getDomain } from "@shared/catalog";
import { Link } from "react-router";
import type { Route } from "./+types/glossary";
import { CtaBand } from "~/components/marketing/cards";
import { PageHero } from "~/components/marketing/primitives";
import { GLOSSARY } from "~/content/glossary";
import { breadcrumbJsonLd, seo, absoluteUrl } from "~/lib/seo";

const PATH = "/ressources/glossaire";
const CRUMBS = [
  { name: "Accueil", path: "/" },
  { name: "Ressources", path: "/ressources" },
  { name: "Glossaire", path: PATH },
];

const letterOf = (term: string) =>
  term
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .charAt(0)
    .toUpperCase();

export const meta: Route.MetaFunction = () =>
  seo({
    title: "Glossaire de la réglementation bancaire",
    description:
      "Définitions claires des sigles de la banque : LCR, NSFR, CET1, RWA, output floor, IFRS 9, DORA, KYC, PPE, AMLR, CSRD, SFDR, taxonomie, GAR et plus.",
    path: PATH,
    jsonLd: [
      breadcrumbJsonLd(CRUMBS),
      {
        "@context": "https://schema.org",
        "@type": "DefinedTermSet",
        "@id": `${absoluteUrl(PATH)}#glossaire`,
        name: "Glossaire de la réglementation bancaire",
        inLanguage: "fr-FR",
        hasDefinedTerm: GLOSSARY.map((t) => ({
          "@type": "DefinedTerm",
          name: t.term,
          ...(t.expansion ? { alternateName: t.expansion } : {}),
          description: t.definition,
          url: `${absoluteUrl(PATH)}#${t.id}`,
          inDefinedTermSet: `${absoluteUrl(PATH)}#glossaire`,
        })),
      },
    ],
  });

export default function Glossary() {
  const groups = new Map<string, typeof GLOSSARY>();
  for (const t of GLOSSARY) {
    const l = letterOf(t.term);
    groups.set(l, [...(groups.get(l) ?? []), t]);
  }
  const letters = [...groups.keys()];

  return (
    <main>
      <PageHero
        crumbs={CRUMBS}
        eyebrow="Ressources"
        title="Glossaire de la réglementation bancaire"
        lead={<p>{GLOSSARY.length} définitions courtes et vérifiées, reliées aux articles de fond et aux formations qui approfondissent chaque notion.</p>}
      />

      <nav aria-label="Index alphabétique" className="sticky top-16 z-20 border-b border-ink-100 bg-white/95 backdrop-blur">
        <ul className="container-page flex flex-wrap gap-1 py-3">
          {letters.map((l) => (
            <li key={l}>
              <a href={`#lettre-${l}`} className="inline-flex size-9 items-center justify-center rounded-lg text-sm font-semibold text-ink-700 hover:bg-ink-100">
                {l}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="container-page max-w-4xl py-12">
        {letters.map((l) => (
          <section key={l} aria-labelledby={`lettre-${l}`} className="scroll-mt-32 border-b border-ink-100 py-8 last:border-0">
            <h2 id={`lettre-${l}`} className="font-display text-3xl font-semibold text-ink-950">
              {l}
            </h2>
            <dl className="mt-4 space-y-6">
              {groups.get(l)!.map((t) => (
                <div key={t.id} id={t.id} className="scroll-mt-32">
                  <dt className="text-lg font-semibold text-ink-950">
                    <dfn className="not-italic">{t.term}</dfn>
                    {t.expansion && <span className="ml-2 text-sm font-normal text-ink-500">({t.expansion})</span>}
                  </dt>
                  <dd className="mt-1.5 leading-relaxed text-ink-700">
                    {t.definition}
                    <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <span className="text-ink-500">{getDomain(t.domain).name}</span>
                      {t.articleSlug && (
                        <Link to={`/ressources/${t.articleSlug}`} className="font-semibold text-brand-700 hover:underline">
                          Lire l'article
                        </Link>
                      )}
                      {t.courseSlug && (
                        <Link to={`/formations/${t.courseSlug}`} className="font-semibold text-brand-700 hover:underline">
                          Voir la formation
                        </Link>
                      )}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>

      <CtaBand
        title="Maîtriser les notions, pas seulement les définir"
        text="Chaque formation reprend ces notions dans des cas pratiques et des quiz corrigés."
        primary={{ to: "/formations", label: "Voir les formations" }}
        secondary={{ to: "/ressources", label: "Tous les articles" }}
      />
    </main>
  );
}
