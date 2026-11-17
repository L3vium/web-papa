import { BRAND } from "@shared/brand";
import { BookMarked, CalendarClock, FileCheck2, Scale } from "lucide-react";
import type { Route } from "./+types/about";
import { CtaBand } from "~/components/marketing/cards";
import { Eyebrow, PageHero, SectionHeading } from "~/components/marketing/primitives";
import { InstructorSection } from "~/components/marketing/sections";
import { MarketingEditable, PageText } from "~/components/edit/marketing";
import { pageText, useMarketingShell } from "~/lib/marketing-data";
import { loadPage } from "~/lib/marketing.server";
import { breadcrumbJsonLd, seo } from "~/lib/seo";

const CRUMBS = [
  { name: "Accueil", path: "/" },
  { name: "À propos", path: "/a-propos" },
];

export async function loader() {
  return { page: await loadPage("a-propos") };
}

// Édition marketing : titre et description par défaut, partagés par `meta` et le panneau SEO de l'éditeur.
const META = {
  title: `À propos de ${BRAND.name}`,
  description:
    "Notre mission : former les professionnels de la banque aux risques, à la conformité et à la finance durable avec des contenus exacts, datés et mis à jour.",
  path: "/a-propos",
};

export const meta: Route.MetaFunction = ({ loaderData }) =>
  seo({
    title: pageText(loaderData?.page, "metaTitle", META.title),
    description: pageText(loaderData?.page, "metaDescription", META.description),
    path: META.path,
    jsonLd: [breadcrumbJsonLd(CRUMBS)],
  });

const PRINCIPLES = [
  {
    icon: BookMarked,
    title: "L'exactitude avant tout",
    text: "Chaque affirmation réglementaire s'appuie sur un texte identifié. En cas d'incertitude, nous l'écrivons plutôt que de deviner.",
  },
  {
    icon: CalendarClock,
    title: "Des contenus datés",
    text: "Les échéances sont datées et vérifiées. Quand un calendrier évolue, la leçon concernée est révisée et les apprenants sont informés.",
  },
  {
    icon: FileCheck2,
    title: "La pratique comme finalité",
    text: "Nous formons à produire un travail qui tient face à un contrôle : une analyse, une décision documentée, un dossier complet.",
  },
  {
    icon: Scale,
    title: "L'honnêteté comme règle",
    text: "Pas de faux avis, pas de chiffres gonflés, pas de promesse intenable. Des programmes publics, des prix clairs et le droit d'essayer avant d'acheter.",
  },
];

export default function About({ loaderData }: Route.ComponentProps) {
  const { page } = loaderData;
  const courses = useMarketingShell()?.courses ?? [];
  return (
    <MarketingEditable pageId="a-propos" fields={page} seo={META}>
      <main>
        <PageHero
          crumbs={CRUMBS}
          eyebrow="À propos"
          title={<PageText k="h1" fallback={"Former les professionnels de la banque à une réglementation qui ne cesse d'évoluer"} />}
          lead={
            <p>
              <PageText k="lead" fallback={`${BRAND.name} propose des formations en ligne spécialisées en risques bancaires, en conformité et en finance durable, conçues pour être exactes, datées et directement applicables.`} long />
            </p>
          }
        />

        <section aria-labelledby="mission-titre" className="bg-white py-16 sm:py-24">
          <div className="container-page grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
            <div>
              <Eyebrow>Notre mission</Eyebrow>
              <h2 id="mission-titre" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
                <PageText k="missionTitle" fallback={"Rendre la réglementation bancaire compréhensible, sans la simplifier à l'excès"} />
              </h2>
            </div>
            <div className="space-y-5 text-lg leading-relaxed text-ink-700">
              <p>
                CRR3, DORA, AMLR, CSRD, SFDR : en quelques années, les textes qui encadrent l'activité bancaire ont été profondément réécrits.
                Les équipes des risques, de la conformité et de la finance durable doivent les appliquer vite, sans erreur, et le démontrer.
              </p>
              <p>
                Notre mission est de leur donner des formations précises et à jour, construites à partir des textes et des attentes des
                superviseurs. Aujourd'hui, {BRAND.name} propose {courses.length} formations réparties en trois pôles, complétées par des
                articles de fond et un glossaire en accès libre.
              </p>
              {/* TODO propriétaire : ajouter ici l'histoire réelle et vérifiable du projet (parcours du fondateur, déclic, ambition). */}
            </div>
          </div>
        </section>

        <section aria-labelledby="pedagogie-titre" className="bg-ink-50 py-16 sm:py-24">
          <div className="container-page">
            <SectionHeading id="pedagogie-titre" eyebrow="Nos principes" title="Quatre règles qui guident chaque leçon" center />
            <ul className="mt-12 grid gap-6 md:grid-cols-2">
              {PRINCIPLES.map(({ icon: Icon, title, text }) => (
                <li key={title} className="rounded-2xl bg-white p-7 ring-1 ring-ink-100 shadow-sm">
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-ink-950 text-gold-300">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-ink-950">{title}</h3>
                  <p className="mt-2 leading-relaxed text-ink-600">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <InstructorSection />

        <CtaBand
          title="Jugez la qualité sur pièce"
          text="Découvrez les formations et commencez par les leçons gratuites."
          primary={{ to: "/formations", label: "Découvrir les formations" }}
          secondary={{ to: "/inscription", label: "Créer mon compte gratuit" }}
        />
      </main>
    </MarketingEditable>
  );
}
