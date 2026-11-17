import { BRAND } from "@shared/brand";
import { COURSES, METIERS } from "@shared/catalog";
import { Compass, Hammer, HeartHandshake, Scale } from "lucide-react";
import type { Route } from "./+types/about";
import { CtaBand } from "~/components/marketing/cards";
import { Eyebrow, PageHero, SectionHeading } from "~/components/marketing/primitives";
import { InstructorSection } from "~/components/marketing/sections";
import { breadcrumbJsonLd, seo } from "~/lib/seo";

const CRUMBS = [
  { name: "Accueil", path: "/" },
  { name: "À propos", path: "/a-propos" },
];

export const meta: Route.MetaFunction = () =>
  seo({
    title: `À propos de ${BRAND.name}`,
    description: "Notre mission : rendre les métiers de la finance accessibles avec des formations en ligne concrètes, honnêtes et exigeantes. Découvrez notre pédagogie.",
    path: "/a-propos",
    jsonLd: [breadcrumbJsonLd(CRUMBS)],
  });

const PRINCIPLES = [
  {
    icon: Hammer,
    title: "La pratique avant la théorie",
    text: "Chaque notion est rattachée à une situation réelle : un entretien, une clôture, un modèle à livrer, un client à conseiller.",
  },
  {
    icon: Compass,
    title: "La clarté avant l'exhaustivité",
    text: "Nous coupons tout ce qui ne sert pas. Des leçons courtes, un ordre logique, un objectif explicite pour chaque module.",
  },
  {
    icon: HeartHandshake,
    title: "Personne n'apprend seul",
    text: "Le forum fait partie intégrante de la pédagogie : expliquer, se tromper, être corrigé, c'est ainsi qu'on progresse.",
  },
  {
    icon: Scale,
    title: "L'honnêteté comme règle",
    text: "Pas de promesse d'emploi garanti, pas de faux avis, pas de chiffres gonflés. Des contenus solides, des prix clairs, et le droit d'essayer avant d'acheter.",
  },
];

export default function About() {
  return (
    <main>
      <PageHero
        crumbs={CRUMBS}
        eyebrow="À propos"
        title="Ouvrir les portes de la finance à ceux qui veulent vraiment y entrer"
        lead={
          <p>
            {BRAND.name} est né d'un constat simple : entre ce que l'on apprend en cours et ce que l'on attend de vous en poste, il y a un
            fossé. Nous avons créé la formation que nous aurions aimé avoir.
          </p>
        }
      />

      <section aria-labelledby="mission-titre" className="bg-white py-16 sm:py-24">
        <div className="container-page grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <Eyebrow>Notre mission</Eyebrow>
            <h2 id="mission-titre" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
              Rendre chacun opérationnel, quel que soit son point de départ
            </h2>
          </div>
          <div className="space-y-5 text-lg leading-relaxed text-ink-700">
            <p>
              Les métiers de la finance sont exigeants, passionnants et bien rémunérés. Mais leur accès reste souvent réservé à ceux qui
              ont eu les bons stages, les bons réseaux ou les bons conseils au bon moment.
            </p>
            <p>
              Notre mission est de rendre ces compétences accessibles à tous les candidats motivés : étudiants, jeunes diplômés et
              personnes en reconversion. Aujourd'hui, {BRAND.name} couvre {METIERS.length} métiers et propose {COURSES.length} formations
              complètes, avec une même exigence : que chaque heure passée sur la plateforme vous rapproche concrètement du poste visé.
            </p>
            {/* TODO propriétaire : paragraphe PROVISOIRE ci-dessous — le remplacer par l'histoire réelle et vérifiable du projet (déclic, parcours, ambition). */}
            <p>
              Derrière {BRAND.name}, il y a des professionnels de la finance qui ont recruté, formé et accompagné des juniors — et qui ont
              vu trop de bons profils échouer en entretien faute d'avoir été préparés sur ce qui compte vraiment.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="pedagogie-titre" className="bg-ink-50 py-16 sm:py-24">
        <div className="container-page">
          <SectionHeading
            id="pedagogie-titre"
            eyebrow="Notre pédagogie"
            title="Quatre principes qui guident chaque leçon"
            center
          />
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
        title="Prêt à passer de la théorie à la pratique ?"
        text="Découvrez les formations et commencez par les leçons gratuites."
        primary={{ to: "/formations", label: "Découvrir les formations" }}
        secondary={{ to: "/inscription", label: "Créer mon compte gratuit" }}
      />
    </main>
  );
}
