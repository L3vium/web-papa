/**
 * Accueil = page de vente longue (rendu serveur).
 * Structure de copywriting : promesse → enjeux réglementaires datés → résultats concrets → pôles et programme
 * → méthode → crédibilité (formateur / exigence éditoriale) → preuves (uniquement réelles) → offre, garantie
 * et conditions → FAQ → appel à l'action.
 *
 * Tous les textes d'accroche passent par <PageText k="clé" fallback="défaut" /> (pages/home.fields) :
 * modifiables sur la page elle-même par un admin (édition marketing), sans redéploiement.
 */
import { BRAND } from "@shared/brand";
import { DOMAINS, GLOBAL_FAQ, formatMinutes, getCourse, type CourseMarketing } from "@shared/catalog";
import {
  ArrowRight,
  BookOpenCheck,
  CalendarClock,
  Check,
  CirclePlay,
  FileCheck2,
  ListChecks,
  MessagesSquare,
  RefreshCw,
  Star,
} from "lucide-react";
import { Link } from "react-router";
import type { Route } from "./+types/home";
import { CourseCard, CtaBand, DOMAIN_ICONS, PillarCard } from "~/components/marketing/cards";
import { Curriculum } from "~/components/marketing/Curriculum";
import { PricingPlans } from "~/components/marketing/PricingPlans";
import { usePrices } from "~/components/marketing/prices";
import { DarkBackdrop, Eyebrow, FaqList, SectionHeading } from "~/components/marketing/primitives";
import { InstructorSection, RiskReversal, SocialProofSection } from "~/components/marketing/sections";
import { ButtonLink, buttonClass } from "~/components/ui";
import { ARTICLES } from "~/content/articles";
import { PILLARS } from "~/content/pillars";
import { REGULATORY_TIMELINE, TIMELINE_CHECKED_AT } from "~/content/regulatory-timeline";
import { MarketingEditable, PageText } from "~/components/edit/marketing";
import { courseStats, formatRating, pageText, useMarketingShell, type PublicCourse } from "~/lib/marketing-data";
import { loadPage } from "~/lib/marketing.server";
import { faqJsonLd, itemListJsonLd, seo, websiteJsonLd } from "~/lib/seo";

const HOME_FAQ = [0, 2, 6, 3, 4, 5, 9, 11].map((i) => GLOBAL_FAQ[i]).filter((f): f is (typeof GLOBAL_FAQ)[number] => Boolean(f));
const SAMPLE_SLUG = "risk-management-conformite";

export async function loader() {
  return { page: await loadPage("home") };
}

// Édition marketing : titre et description par défaut, partagés par `meta` et le panneau SEO de l'éditeur.
const META = {
  title: "Formation risques bancaires, conformité et finance durable",
  description:
    "Formations en ligne pour les professionnels de la banque : risque de crédit, liquidité, Bâle III/CRR3, DORA, LCB-FT, sanctions, CSRD, SFDR et risque climatique.",
  path: "/",
};

export const meta: Route.MetaFunction = ({ loaderData, matches }) => {
  const page = loaderData?.page;
  const shell = matches.find((m) => m?.id === "routes/marketing/layout")?.loaderData as { courses?: PublicCourse[] } | undefined;
  const courses = shell?.courses ?? [];
  return seo({
    title: pageText(page, "metaTitle", META.title),
    description: pageText(page, "metaDescription", META.description),
    path: META.path,
    jsonLd: [
      websiteJsonLd(),
      courses.length ? itemListJsonLd(`Formations ${BRAND.name}`, courses.map((c) => ({ name: c.title, path: `/formations/${c.slug}` }))) : null,
      faqJsonLd(HOME_FAQ),
    ],
  });
};

/* ───────────── 1. Promesse ───────────── */

function HeroVisual() {
  // Extrait du calendrier réglementaire réel (dates vérifiées) — sert aussi de démonstration du sérieux éditorial.
  const upcoming = REGULATORY_TIMELINE.slice(-4);
  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div aria-hidden className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-tr from-brand-500/20 via-transparent to-gold-400/20 blur-2xl" />
      <div className="relative rounded-2xl bg-ink-900/80 p-2 shadow-2xl ring-1 ring-white/10 backdrop-blur">
        <div className="rounded-xl bg-ink-950 p-5 ring-1 ring-white/5">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-gold-300">
            <CalendarClock aria-hidden className="size-4" />
            Échéances à préparer
          </p>
          <ol className="mt-4 divide-y divide-white/5">
            {upcoming.map((m) => (
              <li key={m.iso + m.title} className="flex items-start gap-4 py-3">
                <time dateTime={m.iso} className="w-28 shrink-0 text-sm font-semibold text-white">
                  {m.date}
                </time>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink-100">{m.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-400">{getCourse(m.courseSlug)?.title}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[11px] text-ink-500">Dates vérifiées en {TIMELINE_CHECKED_AT} · textes publiés au Journal officiel de l'UE</p>
        </div>
      </div>
    </div>
  );
}

function Hero({ courses }: { courses: PublicCourse[] }) {
  const totals = courses.reduce(
    (acc, c) => {
      const s = courseStats(c);
      return { video: acc.video + s.videoMin, quizzes: acc.quizzes + s.quizzes };
    },
    { video: 0, quizzes: 0 },
  );
  const stats = [
    { v: `${courses.length}`, l: "formations spécialisées" },
    { v: formatMinutes(totals.video), l: "de vidéo pédagogique" },
    { v: `${totals.quizzes}`, l: "quiz corrigés et expliqués" },
    { v: `${ARTICLES.length}`, l: "articles de fond en accès libre" },
  ];
  return (
    <section className="relative isolate overflow-hidden bg-ink-950 text-white">
      <DarkBackdrop />
      <div className="container-page relative grid items-center gap-14 pb-20 pt-16 sm:pt-24 lg:grid-cols-[1.1fr_0.9fr] lg:pb-28">
        <div>
          <Eyebrow dark><PageText k="heroEyebrow" fallback={"Risques · Conformité · Finance durable"} /></Eyebrow>
          <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.3rem]">
            <PageText k="heroTitle" fallback={"Maîtrisez la réglementation bancaire telle que votre superviseur l'attend."} />
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-200">
            <PageText k="heroLead" fallback={"Risque de crédit et IFRS 9, liquidité, Bâle III et CRR3, DORA, LCB-FT, sanctions, CSRD et risques climatiques : des formations en ligne précises, datées et mises à jour, pour les professionnels des risques, de la conformité et de la finance durable."} long />
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <ButtonLink to="/formations" size="lg">
              <PageText k="heroCta" fallback={"Découvrir les formations"} />
              <ArrowRight aria-hidden className="size-4" />
            </ButtonLink>
            <ButtonLink to="/inscription" size="lg" variant="secondary" className="bg-white/5 text-white ring-white/20 hover:bg-white/10">
              Essayer gratuitement
            </ButtonLink>
          </div>
          <ul className="mt-8 flex flex-col gap-2.5 text-sm text-ink-300 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {["Leçons gratuites, sans carte bancaire", "Mises à jour réglementaires incluses", "Abonnement sans engagement"].map((t) => (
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
          {stats.map((s) => (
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

/* ───────────── 2. Enjeux réglementaires datés ───────────── */

function Stakes() {
  return (
    <section aria-labelledby="enjeux-titre" className="bg-white py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading
          id="enjeux-titre"
          eyebrow="Les enjeux"
          title={<PageText k="stakesTitle" fallback={"En trois ans, le cadre bancaire européen a été réécrit"} />}
          lead={<PageText k="stakesLead" fallback={"Fonds propres, résilience numérique, lutte contre le blanchiment, finance durable : chaque texte crée de nouvelles obligations, de nouveaux contrôles et de nouvelles questions du superviseur. Voici le calendrier que les équipes doivent maîtriser."} long />}
        />
        <ol className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {REGULATORY_TIMELINE.map((m) => {
            const Icon = DOMAIN_ICONS[m.domain];
            return (
              <li key={m.iso + m.title} className="flex flex-col rounded-2xl p-6 ring-1 ring-ink-100">
                <p className="flex items-center justify-between gap-3">
                  <time dateTime={m.iso} className="font-display text-lg font-semibold text-ink-950">
                    {m.date}
                  </time>
                  <Icon aria-hidden className="size-5 text-brand-600" />
                </p>
                <h3 className="mt-3 font-semibold text-ink-950">{m.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-600">{m.text}</p>
                <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <Link to={`/formations/${m.courseSlug}`} className="font-semibold text-brand-700 hover:underline">
                    La formation
                  </Link>
                  {m.articleSlug && (
                    <Link to={`/ressources/${m.articleSlug}`} className="font-semibold text-ink-700 hover:underline">
                      L'article
                    </Link>
                  )}
                </p>
              </li>
            );
          })}
          <li className="flex flex-col justify-center rounded-2xl bg-ink-50 p-6 ring-1 ring-ink-100">
            <p className="font-semibold text-ink-950">Et ce n'est pas terminé</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              La révision de SFDR est en négociation, l'output floor monte en charge jusqu'en 2030 et les listes de sanctions évoluent en
              continu. Les formations sont mises à jour à chaque étape.
            </p>
          </li>
        </ol>
        <p className="mt-6 text-sm text-ink-500">Dates vérifiées en {TIMELINE_CHECKED_AT} à partir des textes officiels.</p>
      </div>
    </section>
  );
}

/* ───────────── 3. Résultats concrets ───────────── */

const OUTCOMES = [
  "Expliquer à un comité ce que mesurent un LCR, un NSFR, un ratio CET1 ou une perte attendue IFRS 9, et ce qu'ils ne mesurent pas.",
  "Conduire une entrée en relation conforme, qualifier une alerte et rédiger une déclaration de soupçon exploitable par Tracfin.",
  "Traduire DORA en processus, en contrôles et en preuves : incidents TIC, tests de résilience, registre des prestataires.",
  "Déterminer qui reste soumis à la CSRD après l'Omnibus, classer un produit sous SFDR et tester l'alignement à la taxonomie.",
  "Intégrer les risques climatiques dans le crédit, l'ICAAP et les stress tests, conformément aux attentes de la BCE et de l'EBA.",
  "Documenter chaque décision de façon à ce qu'elle tienne face à l'audit interne et au superviseur.",
];

function Outcomes() {
  return (
    <section aria-labelledby="resultats-titre" className="bg-ink-50 py-20 sm:py-28">
      <div className="container-page grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
        <div>
          <Eyebrow>Les résultats</Eyebrow>
          <h2 id="resultats-titre" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
            <PageText k="outcomesTitle" fallback={"Ce que vous saurez faire, concrètement"} />
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-ink-600">
            <PageText k="outcomesLead" fallback={"Pas de vernis réglementaire : des savoir-faire précis, évalués par des quiz corrigés et mobilisables dès le lendemain en poste."} long />
          </p>
          <ul className="mt-8 space-y-3 text-ink-700">
            {[
              { icon: CirclePlay, t: "Vidéos courtes, une notion par leçon" },
              { icon: FileCheck2, t: "Cas pratiques, modèles et check-lists" },
              { icon: ListChecks, t: "Quiz corrigés avec explications" },
              { icon: MessagesSquare, t: "Forum pour poser vos questions" },
            ].map(({ icon: Icon, t }) => (
              <li key={t} className="flex items-center gap-3">
                <Icon aria-hidden className="size-5 shrink-0 text-brand-600" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {OUTCOMES.map((o) => (
            <li key={o} className="flex gap-3 rounded-2xl bg-white p-5 text-ink-800 ring-1 ring-ink-100">
              <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-600" />
              {o}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────────── 4. Pôles et programme ───────────── */

function Pillars({ courses }: { courses: PublicCourse[] }) {
  return (
    <section aria-labelledby="poles-titre" className="relative isolate overflow-hidden bg-ink-950 py-20 text-white sm:py-28">
      <DarkBackdrop />
      <div className="container-page relative">
        <SectionHeading
          id="poles-titre"
          dark
          eyebrow="Le catalogue"
          title={<PageText k="pillarsTitle" fallback={"Trois pôles, un même niveau d'exigence"} />}
          lead={<PageText k="pillarsLead" fallback={"Choisissez le pôle qui correspond à votre fonction, ou combinez-les avec l'Accès total."} long />}
        />
        <ul className="mt-12 grid gap-6 md:grid-cols-3">
          {PILLARS.map((p) => (
            <li key={p.path} className="flex [&>article]:w-full">
              <PillarCard dark domain={p.domain} title={p.name} text={p.cardText} path={p.path} count={courses.filter((c) => c.domain === p.domain).length} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Program({ courses, sample }: { courses: PublicCourse[]; sample: CourseMarketing | undefined }) {
  const prices = usePrices();
  return (
    <section aria-labelledby="programme-titre" className="bg-white py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading
          id="programme-titre"
          eyebrow="Le programme"
          title={<PageText k="programTitle" fallback={"Toutes les formations, pôle par pôle"} />}
          lead={<PageText k="programLead" fallback={"Chaque programme est public et détaillé leçon par leçon. Les premières leçons sont en aperçu gratuit."} long />}
        />
        {DOMAINS.map((d) => {
          const list = courses.filter((c) => c.domain === d.domain);
          if (!list.length) return null;
          return (
            <div key={d.domain} className="mt-14">
              <h3 className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ink-100 pb-3 font-display text-2xl font-semibold text-ink-950">
                {d.name}
                <Link to={d.path} className="font-sans text-sm font-semibold text-brand-700 hover:underline">
                  Tout savoir sur le pôle
                </Link>
              </h3>
              <ul className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {list.map((c) => (
                  <li key={c.slug} className="flex [&>article]:w-full">
                    <CourseCard course={c} price={prices.course(c.slug)} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}

        {sample && (
          <div className="mt-20 grid gap-10 rounded-3xl bg-ink-50 p-6 ring-1 ring-ink-100 sm:p-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <Eyebrow>Exemple de programme</Eyebrow>
              <h3 className="mt-3 font-display text-2xl font-semibold text-ink-950">{sample.title}</h3>
              <p className="mt-3 leading-relaxed text-ink-600">{sample.subtitle}</p>
              <Link to={`/formations/${sample.slug}`} className={buttonClass("dark", "md", "mt-6")}>
                Voir le programme complet
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
            <Curriculum course={sample} openFirst={1} maxModules={3} />
          </div>
        )}
      </div>
    </section>
  );
}

/* ───────────── 5. Méthode ───────────── */

const METHOD = [
  { icon: BookOpenCheck, title: "Le texte d'abord", text: "Chaque notion part de la règle applicable, citée et datée, avant d'être illustrée." },
  { icon: FileCheck2, title: "Puis la pratique", text: "Cas chiffrés, dossiers clients, incidents : vous appliquez la règle sur des situations réalistes." },
  { icon: ListChecks, title: "Puis la validation", text: "Des quiz corrigés et expliqués mesurent objectivement ce que vous maîtrisez." },
  { icon: RefreshCw, title: "Et la mise à jour", text: "Quand un texte ou un calendrier évolue, la leçon concernée est révisée. Vous êtes prévenu." },
];

function Method() {
  return (
    <section aria-labelledby="methode-titre" className="bg-ink-50 py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading id="methode-titre" eyebrow="La méthode" title={<PageText k="methodTitle" fallback={"Une pédagogie faite pour des professionnels"} />} center />
        <ol className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {METHOD.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="rounded-2xl bg-white p-6 ring-1 ring-ink-100">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-ink-950 text-gold-300">
                <Icon aria-hidden className="size-5" />
              </span>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">Étape {i + 1}</p>
              <h3 className="mt-1 text-lg font-semibold text-ink-950">{title}</h3>
              <p className="mt-2 leading-relaxed text-ink-600">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ───────────── 6. Preuves (uniquement réelles) ───────────── */

/** Note moyenne agrégée des avis vérifiés (courses/{id}.ratingAvg / ratingCount). Masquée sans avis. */
function VerifiedRatings({ courses }: { courses: PublicCourse[] }) {
  const rated = courses.filter((c) => c.ratingCount && c.ratingAvg);
  const count = rated.reduce((n, c) => n + (c.ratingCount ?? 0), 0);
  if (count < 1) return null;
  const avg = rated.reduce((n, c) => n + (c.ratingAvg ?? 0) * (c.ratingCount ?? 0), 0) / count;
  return (
    <section aria-labelledby="avis-titre" className="bg-white py-16">
      <div className="container-page flex flex-col items-center text-center">
        <h2 id="avis-titre" className="font-display text-3xl font-semibold text-ink-950">
          L'avis des apprenants
        </h2>
        <p className="mt-4 flex items-center gap-3">
          <Star aria-hidden className="size-8 fill-gold-400 text-gold-400" />
          <span className="font-display text-5xl font-semibold text-ink-950">{formatRating(avg)}</span>
          <span className="text-left text-sm text-ink-500">
            sur 5
            <br />
            {count} avis d'acheteurs vérifiés
          </span>
        </p>
      </div>
    </section>
  );
}

/* ───────────── 7. Offre ───────────── */

function PricingTeaser() {
  return (
    <section aria-labelledby="tarifs-titre" className="bg-ink-50 py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading
          id="tarifs-titre"
          eyebrow="Tarifs"
          title={<PageText k="pricingTitle" fallback={"Une formation, ou tout le catalogue"} />}
          lead={<PageText k="pricingLead" fallback={"Achetez uniquement la formation dont vous avez besoin, ou accédez à tout le catalogue et à chaque mise à jour avec l'Accès total. Sans engagement."} long />}
          center
        />
        <div className="mt-12">
          <PricingPlans />
        </div>
        <p className="mt-8 text-center text-sm text-ink-500">
          <Link to="/tarifs" className="font-semibold text-brand-700 hover:underline">
            Comparer les offres en détail
          </Link>{" "}
          · Prix TTC · Paiement en 3x/4x avec Klarna sur les formations à l'unité · Facture disponible
        </p>
      </div>
    </section>
  );
}

/* ───────────── 8. FAQ ───────────── */

function HomeFaq() {
  return (
    <section aria-labelledby="faq-titre" className="bg-white py-20 sm:py-28">
      <div className="container-page grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <SectionHeading id="faq-titre" eyebrow="Questions fréquentes" title={<PageText k="faqTitle" fallback={"Vos questions, nos réponses"} />} />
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

export default function Home({ loaderData }: Route.ComponentProps) {
  const { page } = loaderData;
  const courses = useMarketingShell()?.courses ?? [];
  const sample = courses.find((c) => c.slug === SAMPLE_SLUG) ?? getCourse(SAMPLE_SLUG);
  return (
    <MarketingEditable pageId="home" fields={page} seo={META}>
      <main>
        <Hero courses={courses} />
        <Stakes />
        <Outcomes />
        <Pillars courses={courses} />
        <Program courses={courses} sample={sample} />
        <Method />
        <InstructorSection />
        <VerifiedRatings courses={courses} />
        <SocialProofSection />
        <PricingTeaser />
        <RiskReversal />
        <HomeFaq />
        <CtaBand
          title={<PageText k="ctaTitle" fallback={"Commencez par une leçon gratuite. Jugez sur pièce."} />}
          text={<PageText k="ctaText" fallback={"Créez votre compte en une minute, regardez les leçons en aperçu gratuit et décidez ensuite. Aucune carte bancaire demandée."} long />}
          primary={{ to: "/inscription", label: "Commencer gratuitement" }}
          secondary={{ to: "/formations", label: "Voir les formations" }}
        />
      </main>
    </MarketingEditable>
  );
}
