/**
 * Accueil = page de vente longue (pré-rendue).
 * Structure : promesse → problème → méthode → métiers → fonctionnement → programme type → bénéfices
 * → communauté → formateur → preuves (si réelles) → tarifs → réassurance → FAQ → CTA final.
 */
import { BRAND } from "@shared/brand";
import {
  COURSES,
  GLOBAL_FAQ,
  METIERS,
  countLessons,
  formatMinutes,
  getCourse,
  totalLessons,
  videoMinutes,
} from "@shared/catalog";
import {
  ArrowRight,
  BadgeCheck,
  BookOpenCheck,
  Check,
  CircleCheck,
  CirclePlay,
  Clock,
  Compass,
  FileSpreadsheet,
  GraduationCap,
  ListChecks,
  MessagesSquare,
  RefreshCw,
  Smartphone,
  Target,
  ThumbsUp,
  Users,
  X,
} from "lucide-react";
import { Link } from "react-router";
import type { Route } from "./+types/home";
import { CtaBand, MetierCard } from "~/components/marketing/cards";
import { Curriculum } from "~/components/marketing/Curriculum";
import { PricingPlans } from "~/components/marketing/PricingPlans";
import { DarkBackdrop, Eyebrow, FaqList, SectionHeading } from "~/components/marketing/primitives";
import { InstructorSection, RiskReversal, SocialProofSection } from "~/components/marketing/sections";
import { ButtonLink, buttonClass } from "~/components/ui";
import { absoluteUrl, faqJsonLd, seo } from "~/lib/seo";

const HOME_FAQ = [0, 2, 3, 4, 5, 7, 9, 12].map((i) => GLOBAL_FAQ[i]).filter(Boolean);
const SAMPLE_COURSE = getCourse("excel-modelisation-financiere") ?? COURSES[0];
const TOTAL_VIDEO = COURSES.reduce((n, c) => n + videoMinutes(c), 0);

export const meta: Route.MetaFunction = () =>
  seo({
    title: "Formation en ligne aux métiers de la finance",
    description:
      "Analyse financière, contrôle de gestion, audit, M&A, gestion de patrimoine, marchés : des formations en ligne concrètes avec cas pratiques, quiz et forum.",
    path: "/",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: BRAND.name,
        url: BRAND.url,
        inLanguage: "fr-FR",
        description: BRAND.tagline,
        publisher: { "@type": "EducationalOrganization", name: BRAND.name, url: BRAND.url },
      },
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `Formations ${BRAND.name}`,
        itemListElement: COURSES.map((c, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: absoluteUrl(`/formations/${c.slug}`),
          name: c.title,
        })),
      },
      faqJsonLd(HOME_FAQ),
    ],
  });

/* ───────────── Hero ───────────── */

function HeroVisual() {
  // Illustration de l'interface (aucune donnée réelle) — purement décorative.
  const lessons = [
    { t: "Hypothèses de chiffre d'affaires et de coûts", d: "14 min", done: true },
    { t: "Compte de résultat prévisionnel", d: "13 min", done: true },
    { t: "Bilan et BFR prévisionnels", d: "14 min", current: true },
    { t: "Tableau de flux et bouclage de la trésorerie", d: "15 min" },
    { t: "Quiz de validation du module", d: "10 min", quiz: true },
  ];
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-tr from-brand-500/20 via-transparent to-gold-400/20 blur-2xl" />
      <div className="relative rounded-2xl bg-ink-900/80 p-2 shadow-2xl ring-1 ring-white/10 backdrop-blur">
        <div className="overflow-hidden rounded-xl bg-ink-950 ring-1 ring-white/5">
          {/* Lecteur */}
          <div className="relative aspect-video bg-gradient-to-br from-ink-800 to-ink-950">
            <div className="absolute inset-0 flex flex-col justify-between p-5">
              <div className="flex items-center justify-between text-[11px] font-medium text-ink-300">
                <span>Module 3 · Le modèle 3 états pas à pas</span>
                <span className="rounded bg-white/10 px-1.5 py-0.5">HD</span>
              </div>
              <div className="grid grid-cols-[auto_1fr] items-end gap-4">
                <span className="inline-flex size-12 items-center justify-center rounded-full bg-brand-500 text-white shadow-lg shadow-brand-900/40">
                  <CirclePlay className="size-6" />
                </span>
                <svg viewBox="0 0 200 60" className="h-16 w-full">
                  <path d="M0 50 L30 44 L60 46 L90 34 L120 30 L150 18 L200 8" fill="none" stroke="#e7bd62" strokeWidth="2" />
                  <path d="M0 50 L30 44 L60 46 L90 34 L120 30 L150 18 L200 8 L200 60 L0 60 Z" fill="#e7bd62" fillOpacity="0.08" />
                  {[10, 40, 70, 100, 130, 160, 190].map((x, i) => (
                    <rect key={x} x={x - 5} y={60 - (12 + i * 5)} width="8" height={12 + i * 5} rx="1.5" fill="#12b386" fillOpacity="0.35" />
                  ))}
                </svg>
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
              <div className="h-full w-[38%] bg-brand-400" />
            </div>
          </div>
          {/* Liste des leçons */}
          <ul className="divide-y divide-white/5 px-4 py-2 text-[13px]">
            {lessons.map((l) => (
              <li key={l.t} className="flex items-center gap-3 py-2.5">
                {l.done ? (
                  <CircleCheck className="size-4 shrink-0 text-brand-400" />
                ) : l.quiz ? (
                  <ListChecks className="size-4 shrink-0 text-gold-400" />
                ) : (
                  <CirclePlay className={l.current ? "size-4 shrink-0 text-white" : "size-4 shrink-0 text-ink-500"} />
                )}
                <span className={l.current ? "flex-1 font-semibold text-white" : "flex-1 text-ink-300"}>{l.t}</span>
                <span className="text-ink-500">{l.d}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {/* Carte flottante forum */}
      <div className="absolute -bottom-8 -left-4 hidden w-64 rounded-xl bg-white p-4 text-ink-900 shadow-xl ring-1 ring-ink-100 sm:block lg:-left-10">
        <div className="flex items-center gap-2 text-xs font-semibold text-brand-700">
          <MessagesSquare className="size-4" />
          Forum · Réponse acceptée
        </div>
        <p className="mt-2 text-sm font-medium leading-snug">Pourquoi la trésorerie ne boucle-t-elle pas dans mon modèle ?</p>
      </div>
      {/* Carte flottante quiz */}
      <div className="absolute -right-3 -top-6 hidden rounded-xl bg-white px-4 py-3 text-ink-900 shadow-xl ring-1 ring-ink-100 sm:block lg:-right-8">
        <p className="flex items-center gap-2 text-xs font-semibold text-ink-500">
          <BadgeCheck className="size-4 text-brand-600" />
          Quiz du module 2
        </p>
        <p className="mt-1 font-display text-lg font-semibold">Validé</p>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-ink-950 text-white">
      <DarkBackdrop />
      <div className="container-page relative grid items-center gap-16 pb-24 pt-16 sm:pt-24 lg:grid-cols-[1.05fr_0.95fr] lg:pb-32">
        <div>
          <Eyebrow dark>Formations en ligne aux métiers de la finance</Eyebrow>
          <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
            Entrez dans la finance avec les compétences que les recruteurs <span className="text-gold-300">testent vraiment</span>.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-200">
            Analyse financière, contrôle de gestion, audit, M&amp;A, gestion de patrimoine, marchés : des formations courtes et concrètes —
            cas pratiques, fichiers Excel, quiz corrigés et un forum d'entraide — pour passer de la théorie au niveau opérationnel.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <ButtonLink to="/formations" size="lg">
              Découvrir les formations
              <ArrowRight aria-hidden className="size-4" />
            </ButtonLink>
            <ButtonLink to="/inscription" size="lg" variant="secondary" className="bg-white/5 text-white ring-white/20 hover:bg-white/10">
              Essayer gratuitement
            </ButtonLink>
          </div>
          <ul className="mt-8 flex flex-col gap-2.5 text-sm text-ink-300 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {["Leçons gratuites, sans carte bancaire", "Paiement sécurisé par Stripe", "Abonnement sans engagement"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Check aria-hidden className="size-4 text-brand-400" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <HeroVisual />
      </div>
      <div className="relative border-t border-white/10 bg-white/[0.02]">
        <dl className="container-page grid grid-cols-2 gap-6 py-8 text-center sm:grid-cols-4">
          {[
            { v: `${METIERS.length}`, l: "métiers de la finance couverts" },
            { v: `${COURSES.length}`, l: "formations complètes" },
            { v: `${Math.round(TOTAL_VIDEO / 60)} h`, l: "de vidéos pédagogiques" },
            { v: `${COURSES.reduce((n, c) => n + countLessons(c, "quiz"), 0)}`, l: "quiz corrigés" },
          ].map((s) => (
            <div key={s.l} className="flex flex-col">
              <dt className="order-last mt-1 text-xs text-ink-400 sm:text-sm">{s.l}</dt>
              <dd className="font-display text-3xl font-semibold text-white">{s.v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ───────────── Problème ───────────── */

const GAP = [
  { school: "Réciter la définition du BFR", job: "Expliquer pourquoi le BFR d'un distributeur est négatif — et ce que cela change pour sa valorisation" },
  { school: "Connaître la formule du WACC", job: "Défendre ses hypothèses de bêta et de prime de risque face à un directeur qui cherche la faille" },
  { school: "Faire des TD sur Excel", job: "Livrer un modèle 3 états propre, sans erreur, en temps limité" },
  { school: "Apprendre le plan comptable", job: "Repérer l'anomalie d'un cycle ventes en pleine saison d'audit" },
  { school: "Survoler la fiscalité", job: "Chiffrer deux stratégies de transmission pour un client réel" },
];

function Problem() {
  return (
    <section aria-labelledby="probleme-titre" className="bg-white py-20 sm:py-28">
      <div className="container-page">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <div>
            <Eyebrow>Le constat</Eyebrow>
            <h2 id="probleme-titre" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
              Vous avez le diplôme. Mais en entretien, on vous demande autre chose.
            </h2>
            <div className="mt-6 space-y-4 text-lg leading-relaxed text-ink-700">
              <p>
                Des années de cours de finance, des partiels réussis… et pourtant, face à un recruteur qui vous demande de dérouler un DCF
                ou d'expliquer un écart sur marge, le doute s'installe.
              </p>
              <p>
                Ce n'est pas un manque de travail. C'est que l'enseignement classique couvre la théorie, quand les recruteurs — et le poste
                — exigent la pratique : des réflexes, des méthodes, des outils maîtrisés.
              </p>
              <p className="font-semibold text-ink-950">
                Pendant ce temps, les stages et les premiers postes vont aux candidats qui arrivent déjà opérationnels.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-ink-50 p-2 ring-1 ring-ink-100">
            <table className="w-full border-separate border-spacing-0 text-left text-sm">
              <caption className="sr-only">Ce qu'on apprend à l'école comparé à ce qu'on attend de vous en poste</caption>
              <thead>
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold text-ink-500">
                    Ce qu'on apprend en cours
                  </th>
                  <th scope="col" className="rounded-t-xl bg-ink-950 px-4 py-3 font-semibold text-gold-300">
                    Ce qu'on attend de vous
                  </th>
                </tr>
              </thead>
              <tbody>
                {GAP.map((g, i) => (
                  <tr key={g.school}>
                    <td className="border-t border-ink-200 px-4 py-4 align-top text-ink-500">
                      <span className="flex gap-2">
                        <X aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-300" />
                        {g.school}
                      </span>
                    </td>
                    <td className={`bg-ink-950 px-4 py-4 align-top text-ink-100 ${i === GAP.length - 1 ? "rounded-b-xl" : "border-t border-white/10"}`}>
                      <span className="flex gap-2">
                        <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-400" />
                        {g.job}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────── Méthode ───────────── */

const PILLARS = [
  {
    icon: CirclePlay,
    title: "Des vidéos courtes et denses",
    text: "Une leçon, une notion, un exemple concret. 10 à 15 minutes pour aller à l'essentiel, sans remplissage.",
  },
  {
    icon: FileSpreadsheet,
    title: "Des cas pratiques réalistes",
    text: "Fichiers Excel de départ et corrigés, fiches et modèles : vous refaites chaque étape comme en poste.",
  },
  {
    icon: ListChecks,
    title: "Des quiz corrigés et expliqués",
    text: "Un quiz à la fin de chaque module pour vérifier vos acquis, avec l'explication de chaque réponse.",
  },
  {
    icon: MessagesSquare,
    title: "Un forum d'entraide",
    text: "Posez vos questions, comparez vos raisonnements, préparez vos entretiens avec d'autres apprenants motivés.",
  },
  {
    icon: RefreshCw,
    title: "Des contenus mis à jour",
    text: "Réglementation, fiscalité, pratiques de marché : les leçons évoluent, et les mises à jour sont incluses.",
  },
  {
    icon: Smartphone,
    title: "À votre rythme, partout",
    text: "Ordinateur, tablette ou mobile. Reprenez exactement là où vous vous êtes arrêté, même 20 minutes par jour.",
  },
];

function Method() {
  return (
    <section aria-labelledby="methode-titre" className="bg-ink-50 py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading
          id="methode-titre"
          eyebrow="La méthode"
          title="Apprendre le métier en le pratiquant"
          lead={`${BRAND.name} a été conçu autour d'une idée simple : on ne devient pas opérationnel en regardant des cours, mais en s'exerçant sur des situations réelles — et en étant corrigé.`}
          center
        />
        <ul className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {PILLARS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-2xl bg-white p-7 ring-1 ring-ink-100 shadow-sm">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                <Icon aria-hidden className="size-5" />
              </span>
              <h3 className="mt-5 text-lg font-semibold text-ink-950">{title}</h3>
              <p className="mt-2 leading-relaxed text-ink-600">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────────── Métiers ───────────── */

function Metiers() {
  return (
    <section aria-labelledby="metiers-titre" className="relative isolate overflow-hidden bg-ink-950 py-20 text-white sm:py-28">
      <DarkBackdrop />
      <div className="container-page relative">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            id="metiers-titre"
            eyebrow="Les métiers"
            title={`${METIERS.length} métiers de la finance, un chemin clair vers chacun`}
            lead="Pour chaque métier : la réalité du poste, les compétences attendues, les salaires constatés et les formations qui vous y préparent."
            dark
          />
          <Link to="/metiers" className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-gold-300 hover:text-gold-300/80">
            Comparer les métiers
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {METIERS.map((m) => (
            <li key={m.slug} className="flex">
              <MetierCard metier={m} dark />
            </li>
          ))}
          <li className="flex">
            <div className="flex w-full flex-col justify-between rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 p-6">
              <div>
                <Compass aria-hidden className="size-6 text-white/90" />
                <p className="mt-5 font-display text-xl font-semibold">Pas encore fixé ?</p>
                <p className="mt-2 text-sm leading-relaxed text-brand-50">
                  Commencez par le socle commun : les fondamentaux de la finance d'entreprise ouvrent toutes les portes.
                </p>
              </div>
              <Link to="/formations/fondamentaux-finance-entreprise" className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-white hover:gap-2 transition-all">
                Voir les fondamentaux
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
          </li>
        </ul>
      </div>
    </section>
  );
}

/* ───────────── Comment ça marche ───────────── */

const STEPS = [
  { icon: Target, title: "Choisissez votre cible", text: "Un métier précis ou plusieurs pistes : chaque fiche métier vous indique les formations utiles." },
  { icon: CirclePlay, title: "Essayez gratuitement", text: "Créez votre compte et regardez les leçons en aperçu gratuit. Aucune carte bancaire demandée." },
  { icon: BookOpenCheck, title: "Pratiquez et validez", text: "Vidéo, cas pratique, quiz : chaque module vous fait passer de la compréhension à la maîtrise." },
  { icon: Users, title: "Échangez et progressez", text: "Le forum vous aide à débloquer chaque difficulté et à préparer vos entretiens avec méthode." },
];

function HowItWorks() {
  return (
    <section aria-labelledby="etapes-titre" className="bg-white py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading id="etapes-titre" eyebrow="Comment ça marche" title="De la première leçon au premier entretien réussi" center />
        <div className="relative mt-16">
        <div aria-hidden className="absolute left-[12.5%] right-[12.5%] top-7 hidden h-px bg-gradient-to-r from-brand-200 via-gold-300 to-brand-200 md:block" />
        <ol className="relative grid gap-10 md:grid-cols-4 md:gap-6">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative text-center">
              <span className="relative mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-ink-950 text-gold-300 shadow-lg ring-4 ring-white">
                <Icon aria-hidden className="size-6" />
              </span>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">Étape {i + 1}</p>
              <h3 className="mt-1 text-lg font-semibold text-ink-950">{title}</h3>
              <p className="mx-auto mt-2 max-w-xs leading-relaxed text-ink-600">{text}</p>
            </li>
          ))}
        </ol>
        </div>
      </div>
    </section>
  );
}

/* ───────────── Programme type ───────────── */

function InsideACourse() {
  const c = SAMPLE_COURSE;
  return (
    <section aria-labelledby="programme-titre" className="bg-ink-50 py-20 sm:py-28">
      <div className="container-page grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <Eyebrow>Exemple de programme</Eyebrow>
          <h2 id="programme-titre" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
            Ce que contient une formation
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-ink-600">
            Prenons <strong className="text-ink-900">{c.title}</strong> : une progression pensée module par module, du premier raccourci
            Excel jusqu'au modèle complet présenté comme en banque.
          </p>
          <dl className="mt-8 grid grid-cols-2 gap-4">
            {[
              { icon: Clock, v: formatMinutes(videoMinutes(c)), l: "de vidéo" },
              { icon: CirclePlay, v: `${totalLessons(c)}`, l: "leçons" },
              { icon: ListChecks, v: `${countLessons(c, "quiz")}`, l: "quiz corrigés" },
              { icon: FileSpreadsheet, v: "Inclus", l: "fichiers Excel" },
            ].map(({ icon: Icon, v, l }) => (
              <div key={l} className="flex flex-col rounded-2xl bg-white p-4 ring-1 ring-ink-100">
                <dt className="order-last text-sm text-ink-500">{l}</dt>
                <dd className="font-display text-2xl font-semibold text-ink-950">
                  <Icon aria-hidden className="mb-3 size-5 text-brand-600" />
                  {v}
                </dd>
              </div>
            ))}
          </dl>
          <Link to={`/formations/${c.slug}`} className={buttonClass("dark", "lg", "mt-8")}>
            Voir le programme complet
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
        <Curriculum course={c} openFirst={2} />
      </div>
    </section>
  );
}

/* ───────────── Bénéfices ───────────── */

const BENEFITS = [
  { title: "Vous parlez le langage des recruteurs", text: "EBITDA, bridge EV/equity, écart mix, seuil de signification : les termes deviennent des réflexes, pas des mots appris par cœur." },
  { title: "Vous arrivez opérationnel", text: "Stage, alternance ou premier poste : vous savez déjà construire, contrôler et présenter — vos managers le remarquent vite." },
  { title: "Vous choisissez votre voie en connaissance de cause", text: "Missions, salaires, évolutions : vous comparez les métiers de l'intérieur avant d'engager votre carrière." },
  { title: "Vous gagnez des mois", text: "Un parcours structuré au lieu de dizaines de sources éparses : vous savez quoi apprendre, dans quel ordre, et pourquoi." },
  { title: "Vous gagnez en confiance", text: "Les quiz vous montrent objectivement où vous en êtes. Vous entrez en entretien en sachant ce que vous maîtrisez." },
  { title: "Vous n'êtes plus seul", text: "Une question à 23 h la veille d'un entretien ? Le forum est là, avec des apprenants qui sont passés par les mêmes étapes." },
];

function Benefits() {
  return (
    <section aria-labelledby="benefices-titre" className="bg-white py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading id="benefices-titre" eyebrow="Ce qui change pour vous" title="Moins de théorie récitée. Plus de compétences démontrées." center />
        <ul className="mx-auto mt-14 grid max-w-5xl gap-x-12 gap-y-10 md:grid-cols-2">
          {BENEFITS.map((b) => (
            <li key={b.title} className="flex gap-4">
              <CircleCheck aria-hidden className="mt-1 size-6 shrink-0 text-brand-600" />
              <div>
                <h3 className="text-lg font-semibold text-ink-950">{b.title}</h3>
                <p className="mt-1.5 leading-relaxed text-ink-600">{b.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────────── Communauté ───────────── */

function Community() {
  const threads = [
    { cat: "M&A", title: "Bridge EV → equity : où placer les intérêts minoritaires ?", solved: true, votes: "Utile" },
    { cat: "Entretiens", title: "Test de modélisation en 2 h : comment vous organisez-vous ?", solved: false, votes: "Épinglé" },
    { cat: "Contrôle de gestion", title: "Écart sur mix produits : ma méthode de calcul est-elle juste ?", solved: true, votes: "Utile" },
    { cat: "Audit", title: "Première saison : comment documenter une circularisation ?", solved: true, votes: "Utile" },
  ];
  return (
    <section aria-labelledby="communaute-titre" className="relative isolate overflow-hidden bg-ink-950 py-20 text-white sm:py-28">
      <DarkBackdrop />
      <div className="container-page relative grid items-center gap-14 lg:grid-cols-2">
        <div>
          <Eyebrow dark>La communauté</Eyebrow>
          <h2 id="communaute-titre" className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            On progresse plus vite ensemble. Beaucoup plus vite.
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-ink-300">
            Le forum est le cœur de {BRAND.name}. Une question sur une leçon, un doute sur un exercice, un entretien à préparer ? Vous
            postez, la communauté et l'équipe pédagogique répondent, et la meilleure réponse est mise en avant pour tous.
          </p>
          <ul className="mt-8 space-y-4">
            {[
              { icon: MessagesSquare, t: "Des catégories par thème et par formation", d: "Les questions sont rangées là où vous les chercherez." },
              { icon: ThumbsUp, t: "Réponses acceptées et votes « utile »", d: "Les meilleures explications remontent en haut." },
              { icon: GraduationCap, t: "Préparation d'entretiens", d: "Questions techniques, retours d'expérience, conseils de candidats." },
              { icon: BadgeCheck, t: "Modéré et bienveillant", d: "Pas de spam, pas de jugement : un espace sérieux pour apprendre." },
            ].map(({ icon: Icon, t, d }) => (
              <li key={t} className="flex gap-4">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/5 text-gold-300 ring-1 ring-white/10">
                  <Icon aria-hidden className="size-5" />
                </span>
                <div>
                  <p className="font-semibold text-white">{t}</p>
                  <p className="text-sm text-ink-300">{d}</p>
                </div>
              </li>
            ))}
          </ul>
          <Link to="/forum" className="mt-9 inline-flex items-center gap-1.5 font-semibold text-gold-300 hover:gap-2.5 transition-all">
            Découvrir le forum
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>

        <figure>
          <div aria-hidden className="rounded-2xl bg-white p-2 text-ink-900 shadow-2xl ring-1 ring-white/10">
            <div className="flex items-center justify-between rounded-t-xl bg-ink-50 px-4 py-3">
              <span className="text-sm font-semibold">Forum d'entraide</span>
              <span className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white">Nouveau sujet</span>
            </div>
            <ul className="divide-y divide-ink-100">
              {threads.map((t) => (
                <li key={t.title} className="flex items-start gap-3 px-4 py-4">
                  <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-ink-100 text-xs font-bold text-ink-500">
                    {t.cat.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-snug">{t.title}</p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                      <span className="rounded-full bg-ink-100 px-2 py-0.5 font-medium text-ink-700">{t.cat}</span>
                      {t.solved && (
                        <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                          <CircleCheck className="size-3.5" /> Résolu
                        </span>
                      )}
                      <span>{t.votes}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <figcaption className="mt-3 text-center text-xs text-ink-400">Illustration de l'interface du forum (exemples de sujets).</figcaption>
        </figure>
      </div>
    </section>
  );
}

/* ───────────── Tarifs ───────────── */

function PricingTeaser() {
  return (
    <section aria-labelledby="tarifs-titre" className="bg-ink-50 py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading
          id="tarifs-titre"
          eyebrow="Tarifs"
          title="Une formation, ou toutes : à vous de choisir"
          lead="Payez uniquement ce dont vous avez besoin, ou accédez à tout le catalogue avec l'abonnement Accès total. Sans engagement."
          center
        />
        <div className="mt-12">
          <PricingPlans />
        </div>
        <p className="mt-8 text-center text-sm text-ink-500">
          <Link to="/tarifs" className="font-semibold text-brand-700 hover:underline">
            Comparer les offres en détail
          </Link>{" "}
          · Prix TTC · Paiement en 3x/4x avec Klarna sur les formations à l'unité
        </p>
      </div>
    </section>
  );
}

/* ───────────── FAQ ───────────── */

function HomeFaq() {
  return (
    <section aria-labelledby="faq-titre" className="bg-ink-50 py-20 sm:py-28">
      <div className="container-page grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <SectionHeading id="faq-titre" eyebrow="Questions fréquentes" title="Vos questions, nos réponses franches" />
          <p className="mt-4 text-ink-600">
            Vous ne trouvez pas votre réponse ?{" "}
            <Link to="/faq" className="font-semibold text-brand-700 hover:underline">
              Toutes les questions
            </Link>{" "}
            ou écrivez-nous à{" "}
            <a href={`mailto:${BRAND.supportEmail}`} className="font-semibold text-brand-700 hover:underline">
              {BRAND.supportEmail}
            </a>
            .
          </p>
        </div>
        <FaqList items={HOME_FAQ} />
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <main>
      <Hero />
      <Problem />
      <Method />
      <Metiers />
      <HowItWorks />
      <InsideACourse />
      <Benefits />
      <Community />
      <InstructorSection />
      <SocialProofSection />
      <PricingTeaser />
      <RiskReversal />
      <HomeFaq />
      <CtaBand
        title="Votre carrière en finance commence par une première leçon."
        text="Créez votre compte en 30 secondes, regardez les leçons gratuites et décidez ensuite. Aucune carte bancaire demandée."
        primary={{ to: "/inscription", label: "Commencer gratuitement" }}
        secondary={{ to: "/formations", label: "Voir les formations" }}
      />
    </main>
  );
}
