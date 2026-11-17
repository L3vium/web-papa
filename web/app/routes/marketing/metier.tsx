import { METIERS, coursesForMetier, getMetier, type MetierPage } from "@shared/catalog";
import { ArrowRight, Briefcase, Building, CircleCheck, Euro, GraduationCap, Info, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import type { Route } from "./+types/metier";
import { CourseCard, CtaBand, METIER_ICONS } from "~/components/marketing/cards";
import { usePrices } from "~/components/marketing/prices";
import { Breadcrumbs, DarkBackdrop, Eyebrow, FaqList, Paragraphs } from "~/components/marketing/primitives";
import { ButtonLink, buttonClass } from "~/components/ui";
import { breadcrumbJsonLd, faqJsonLd, seo } from "~/lib/seo";

const crumbsFor = (m: MetierPage) => [
  { name: "Accueil", path: "/" },
  { name: "Métiers", path: "/metiers" },
  { name: m.name, path: `/metiers/${m.slug}` },
];

export const meta: Route.MetaFunction = ({ params }) => {
  const m = getMetier(params.slug ?? "");
  if (!m) return seo({ title: "Métier introuvable", description: "Cette page métier n'existe pas.", path: "/metiers", noindex: true });
  return seo({
    title: m.metaTitle,
    description: m.metaDescription,
    path: `/metiers/${m.slug}`,
    type: "article",
    jsonLd: [breadcrumbJsonLd(crumbsFor(m)), faqJsonLd(m.faq)],
  });
};

const TOC = [
  { id: "missions", label: "Missions" },
  { id: "competences", label: "Compétences" },
  { id: "salaire", label: "Salaire" },
  { id: "evolution", label: "Évolution" },
  { id: "employeurs", label: "Employeurs" },
  { id: "formations", label: "Formations" },
  { id: "faq", label: "FAQ" },
];

function SectionTitle({ id, icon: Icon, children }: { id: string; icon: typeof Briefcase; children: ReactNode }) {
  return (
    <h2 id={`${id}-titre`} className="flex items-center gap-3 font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
        <Icon aria-hidden className="size-5" />
      </span>
      {children}
    </h2>
  );
}

function NotFound() {
  return (
    <main className="container-page flex min-h-[60vh] flex-col items-center justify-center gap-4 py-24 text-center">
      <p className="font-display text-6xl font-semibold text-brand-600">404</p>
      <h1 className="font-display text-3xl font-semibold">Métier introuvable</h1>
      <p className="text-ink-600">Cette page n'existe pas ou a été déplacée.</p>
      <ButtonLink to="/metiers" variant="dark">
        Voir tous les métiers
      </ButtonLink>
    </main>
  );
}

export default function MetierRoute() {
  const { slug = "" } = useParams();
  const metier = getMetier(slug);
  const prices = usePrices();
  if (!metier) return <NotFound />;

  const Icon = METIER_ICONS[metier.slug] ?? Briefcase;
  const courses = coursesForMetier(metier.slug);
  const others = METIERS.filter((m) => m.slug !== metier.slug);

  return (
    <main>
      <section className="relative isolate overflow-hidden bg-ink-950 text-white">
        <DarkBackdrop />
        <div className="container-page relative py-12 sm:py-16">
          <Breadcrumbs items={crumbsFor(metier)} dark />
          <div className="mt-8 grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-end">
            <div>
              <span className="inline-flex size-12 items-center justify-center rounded-xl bg-gold-400/15 text-gold-300 ring-1 ring-gold-400/20">
                <Icon aria-hidden className="size-6" />
              </span>
              <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{metier.h1}</h1>
              <p className="mt-4 text-lg leading-relaxed text-ink-200">{metier.tagline}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <a href="#formations" className={buttonClass("primary", "lg")}>
                  Les formations pour ce métier
                  <ArrowRight aria-hidden className="size-4" />
                </a>
                <Link to="/inscription" className={buttonClass("secondary", "lg", "bg-white/5 text-white ring-white/20 hover:bg-white/10")}>
                  Essayer gratuitement
                </Link>
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs uppercase tracking-wider text-ink-400">Salaire débutant*</dt>
                <dd className="mt-1 font-semibold text-white">{metier.salary.junior}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-ink-400">Salaire confirmé*</dt>
                <dd className="mt-1 font-semibold text-white">{metier.salary.confirmed}</dd>
              </div>
              <div className="col-span-2 border-t border-white/10 pt-3">
                <dt className="text-xs uppercase tracking-wider text-ink-400">Évolution typique</dt>
                <dd className="mt-1 text-sm text-ink-200">{metier.careerPath[metier.careerPath.length - 2] ?? metier.careerPath[0]}</dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-ink-400">* Brut annuel, fourchettes indicatives en France.</p>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page grid gap-12 py-14 lg:grid-cols-[13rem_1fr] lg:gap-16 lg:py-20">
        <aside className="hidden lg:block">
          <nav aria-label="Sur cette page" className="sticky top-24">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Sur cette page</p>
            <ul className="mt-3 space-y-1 border-l border-ink-100 text-sm">
              {TOC.map((t) => (
                <li key={t.id}>
                  <a href={`#${t.id}`} className="-ml-px block border-l border-transparent py-1 pl-4 text-ink-600 hover:border-brand-500 hover:text-ink-950">
                    {t.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <div className="min-w-0 max-w-3xl space-y-16">
          <section aria-label="Présentation du métier" className="text-lg leading-relaxed text-ink-700">
            <Paragraphs text={metier.intro} />
          </section>

          <section id="missions" aria-labelledby="missions-titre" className="scroll-mt-24">
            <SectionTitle id="missions" icon={Briefcase}>
              Missions au quotidien
            </SectionTitle>
            <ul className="mt-6 space-y-3">
              {metier.missions.map((x) => (
                <li key={x} className="flex gap-3 text-ink-700">
                  <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-600" />
                  {x}
                </li>
              ))}
            </ul>
          </section>

          <section id="competences" aria-labelledby="competences-titre" className="scroll-mt-24">
            <SectionTitle id="competences" icon={GraduationCap}>
              Compétences recherchées par les recruteurs
            </SectionTitle>
            <ul className="mt-6 flex flex-wrap gap-2.5">
              {metier.skills.map((s) => (
                <li key={s} className="rounded-full bg-ink-50 px-4 py-2 text-sm font-medium text-ink-800 ring-1 ring-ink-100">
                  {s}
                </li>
              ))}
            </ul>
          </section>

          <section id="salaire" aria-labelledby="salaire-titre" className="scroll-mt-24">
            <SectionTitle id="salaire" icon={Euro}>
              Salaire : fourchettes indicatives
            </SectionTitle>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-white p-6 ring-1 ring-ink-100 shadow-sm">
                <p className="text-sm font-medium text-ink-500">Débutant (0 à 3 ans)</p>
                <p className="mt-2 font-display text-2xl font-semibold text-ink-950">{metier.salary.junior}</p>
                <p className="mt-1 text-xs text-ink-500">brut annuel</p>
              </div>
              <div className="rounded-2xl bg-ink-950 p-6 text-white">
                <p className="text-sm font-medium text-ink-300">Confirmé</p>
                <p className="mt-2 font-display text-2xl font-semibold text-gold-300">{metier.salary.confirmed}</p>
                <p className="mt-1 text-xs text-ink-400">brut annuel</p>
              </div>
            </div>
            <p className="mt-4 flex gap-2 text-sm text-ink-500">
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              {metier.salary.note}
            </p>
          </section>

          <section id="evolution" aria-labelledby="evolution-titre" className="scroll-mt-24">
            <SectionTitle id="evolution" icon={TrendingUp}>
              Évolution de carrière
            </SectionTitle>
            <ol className="relative mt-6 space-y-6 border-l-2 border-ink-100 pl-8">
              {metier.careerPath.map((step, i) => (
                <li key={step} className="relative">
                  <span
                    aria-hidden
                    className="absolute -left-[2.6rem] top-0 inline-flex size-7 items-center justify-center rounded-full bg-ink-950 text-xs font-semibold text-gold-300 ring-4 ring-white"
                  >
                    {i + 1}
                  </span>
                  <p className="pt-0.5 text-ink-800">{step}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="employeurs" aria-labelledby="employeurs-titre" className="scroll-mt-24">
            <SectionTitle id="employeurs" icon={Building}>
              Où exercer ce métier ?
            </SectionTitle>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {metier.employers.map((e) => (
                <li key={e} className="rounded-xl bg-ink-50 px-4 py-3 text-ink-800 ring-1 ring-ink-100">
                  {e}
                </li>
              ))}
            </ul>
          </section>

          <section id="formations" aria-labelledby="formations-titre" className="scroll-mt-24">
            <Eyebrow>Se former</Eyebrow>
            <h2 id="formations-titre" className="mt-3 font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
              Les formations pour vous préparer au métier
            </h2>
            <p className="mt-3 text-ink-600">
              Dans l'ordre conseillé : la formation métier d'abord, puis les compétences complémentaires que les recruteurs testent en
              entretien.
            </p>
            <ul className="mt-6 grid gap-6 md:grid-cols-2">
              {courses.map((c) => (
                <li key={c.slug} className="flex [&>article]:w-full">
                  <CourseCard course={c} price={prices.course(c.slug)} />
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-ink-600">
              Toutes ces formations sont incluses dans l'abonnement{" "}
              <Link to="/tarifs" className="font-semibold text-brand-700 hover:underline">
                Accès total
              </Link>
              .
            </p>
          </section>

          <section id="faq" aria-labelledby="faq-titre" className="scroll-mt-24">
            <h2 id="faq-titre" className="font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
              Questions fréquentes — {metier.name}
            </h2>
            <FaqList items={metier.faq} className="mt-6" />
          </section>

          <nav aria-labelledby="autres-metiers-titre" className="rounded-2xl bg-ink-50 p-6 ring-1 ring-ink-100">
            <h2 id="autres-metiers-titre" className="font-semibold text-ink-950">
              Découvrir d'autres métiers de la finance
            </h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {others.map((m) => (
                <li key={m.slug}>
                  <Link to={`/metiers/${m.slug}`} className="inline-flex items-center gap-1.5 text-brand-700 hover:underline">
                    <ArrowRight aria-hidden className="size-3.5" />
                    {m.h1}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      <CtaBand
        title={`${metier.h1} : la prochaine étape, c'est vous.`}
        text="Commencez par les leçons gratuites, avancez à votre rythme et arrivez en entretien avec des compétences démontrables."
        primary={{ to: courses[0] ? `/formations/${courses[0].slug}` : "/formations", label: "Voir la formation métier" }}
        secondary={{ to: "/inscription", label: "Essayer gratuitement" }}
      />
    </main>
  );
}
