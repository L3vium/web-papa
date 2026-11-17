import { BRAND } from "@shared/brand";
import {
  LEVEL_LABELS,
  coursesForMetier,
  countLessons,
  formatMinutes,
  freePreviewLessons,
  getCourse,
  metiersForCourse,
  totalLessons,
  totalMinutes,
  videoMinutes,
  type CourseMarketing,
} from "@shared/catalog";
import {
  ArrowRight,
  Check,
  CirclePlay,
  Clock,
  CreditCard,
  FileSpreadsheet,
  Infinity as InfinityIcon,
  ListChecks,
  Lock,
  MessagesSquare,
  Target,
  UserRound,
} from "lucide-react";
import { Link, useParams } from "react-router";
import type { Route } from "./+types/course";
import { CourseCard, METIER_ICONS } from "~/components/marketing/cards";
import { Curriculum } from "~/components/marketing/Curriculum";
import { eur, usePrices } from "~/components/marketing/prices";
import { Breadcrumbs, DarkBackdrop, Eyebrow, FaqList, SectionHeading } from "~/components/marketing/primitives";
import { RiskReversal } from "~/components/marketing/sections";
import { Badge, ButtonLink, buttonClass } from "~/components/ui";
import { PRODUCT_IDS, checkoutPath } from "~/content/pricing";
import { absoluteUrl, breadcrumbJsonLd, faqJsonLd, seo } from "~/lib/seo";

const isoDuration = (min: number) => `PT${Math.floor(min / 60)}H${min % 60}M`;

const crumbsFor = (c: CourseMarketing) => [
  { name: "Accueil", path: "/" },
  { name: "Formations", path: "/formations" },
  { name: c.title, path: `/formations/${c.slug}` },
];

export const meta: Route.MetaFunction = ({ params }) => {
  const c = getCourse(params.slug ?? "");
  if (!c) {
    return seo({ title: "Formation introuvable", description: "Cette formation n'existe pas ou n'est plus proposée.", path: "/formations", noindex: true });
  }
  const url = absoluteUrl(`/formations/${c.slug}`);
  return seo({
    title: c.metaTitle,
    description: c.metaDescription,
    path: `/formations/${c.slug}`,
    type: "product",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Course",
        name: c.title,
        description: c.metaDescription,
        url,
        inLanguage: "fr",
        educationalLevel: LEVEL_LABELS[c.level],
        teaches: c.outcomes,
        timeRequired: isoDuration(totalMinutes(c)),
        provider: { "@type": "EducationalOrganization", name: BRAND.name, sameAs: BRAND.url },
        hasCourseInstance: {
          "@type": "CourseInstance",
          courseMode: "online",
          inLanguage: "fr",
          courseWorkload: isoDuration(totalMinutes(c)),
        },
        offers: {
          "@type": "Offer",
          category: "Paid",
          price: c.priceEur,
          priceCurrency: "EUR",
          availability: "https://schema.org/InStock",
          url,
        },
      },
      breadcrumbJsonLd(crumbsFor(c)),
      faqJsonLd(c.faq),
    ],
  });
};

function NotFound() {
  return (
    <main className="container-page flex min-h-[60vh] flex-col items-center justify-center gap-4 py-24 text-center">
      <p className="font-display text-6xl font-semibold text-brand-600">404</p>
      <h1 className="font-display text-3xl font-semibold">Formation introuvable</h1>
      <p className="text-ink-600">Cette formation n'existe pas ou n'est plus proposée.</p>
      <ButtonLink to="/formations" variant="dark">
        Voir toutes les formations
      </ButtonLink>
    </main>
  );
}

function PriceCard({ course, price, monthly }: { course: CourseMarketing; price: number; monthly: number }) {
  return (
    <div className="rounded-2xl bg-white p-6 shadow-xl ring-1 ring-ink-100">
      <p className="text-sm font-medium text-ink-500">Accès à la formation</p>
      <p className="mt-1 font-display text-4xl font-semibold tracking-tight text-ink-950">{eur(price)}</p>
      <p className="mt-1 text-sm text-ink-500">Paiement unique TTC · ou en 3x/4x avec Klarna</p>
      <Link to={checkoutPath(PRODUCT_IDS.course(course.slug))} className={buttonClass("primary", "lg", "mt-6 w-full")}>
        Acheter la formation
        <ArrowRight aria-hidden className="size-4" />
      </Link>
      <Link to="/inscription" className={buttonClass("secondary", "md", "mt-3 w-full")}>
        Essayer gratuitement
      </Link>
      <ul className="mt-6 space-y-2.5 text-sm text-ink-700">
        {[
          { icon: Clock, t: `${formatMinutes(videoMinutes(course))} de vidéo, ${totalLessons(course)} leçons` },
          { icon: ListChecks, t: `${countLessons(course, "quiz")} quiz corrigés et expliqués` },
          { icon: FileSpreadsheet, t: "Fichiers, fiches et modèles téléchargeables" },
          { icon: MessagesSquare, t: "Accès au forum d'entraide" },
          { icon: InfinityIcon, t: "Accès durable et mises à jour incluses" },
        ].map(({ icon: Icon, t }) => (
          <li key={t} className="flex gap-2.5">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-600" />
            {t}
          </li>
        ))}
      </ul>
      <div className="mt-6 rounded-xl bg-ink-50 p-4 text-sm">
        <p className="font-semibold text-ink-900">Envie de plusieurs formations ?</p>
        <p className="mt-1 text-ink-600">
          Tout le catalogue avec l'Accès total, dès {eur(monthly)}/mois, sans engagement.{" "}
          <Link to="/tarifs" className="font-semibold text-brand-700 hover:underline">
            Voir l'abonnement
          </Link>
        </p>
      </div>
      <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-ink-500">
        <Lock aria-hidden className="size-3.5" />
        Paiement sécurisé par Stripe
      </p>
    </div>
  );
}

export default function CoursePage() {
  const { slug = "" } = useParams();
  const course = getCourse(slug);
  const prices = usePrices();
  if (!course) return <NotFound />;

  const price = prices.course(course.slug);
  const metiers = metiersForCourse(course.slug);
  const previews = freePreviewLessons(course);
  const related = [...new Set(metiers.flatMap((m) => coursesForMetier(m.slug)))].filter((c) => c.slug !== course.slug).slice(0, 3);

  return (
    <main className="pb-24 lg:pb-0">
      {/* En-tête */}
      <section className="relative isolate overflow-hidden bg-ink-950 text-white">
        <DarkBackdrop />
        <div className="container-page relative py-12 sm:py-16 lg:pb-20">
          <Breadcrumbs items={crumbsFor(course)} dark />
          <div className="mt-8 max-w-2xl lg:max-w-[calc(100%-26rem)]">
            <div className="flex flex-wrap gap-2">
              <Badge tone="dark" className="bg-white/10 ring-1 ring-white/15">
                {LEVEL_LABELS[course.level]}
              </Badge>
              {course.transversal && <Badge tone="gold">Socle commun à tous les métiers</Badge>}
              {previews.length > 0 && (
                <Badge tone="brand">
                  {previews.length} leçon{previews.length > 1 ? "s" : ""} en aperçu gratuit
                </Badge>
              )}
            </div>
            <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{course.title}</h1>
            <p className="mt-5 text-lg leading-relaxed text-ink-200">{course.subtitle}</p>
            <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-300">
              <li className="flex items-center gap-2">
                <Clock aria-hidden className="size-4 text-gold-400" />
                {formatMinutes(videoMinutes(course))} de vidéo
              </li>
              <li className="flex items-center gap-2">
                <CirclePlay aria-hidden className="size-4 text-gold-400" />
                {course.curriculum.length} modules · {totalLessons(course)} leçons
              </li>
              <li className="flex items-center gap-2">
                <ListChecks aria-hidden className="size-4 text-gold-400" />
                {countLessons(course, "quiz")} quiz
              </li>
              <li className="flex items-center gap-2">
                <MessagesSquare aria-hidden className="size-4 text-gold-400" />
                Forum d'entraide inclus
              </li>
            </ul>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:hidden">
              <Link to={checkoutPath(PRODUCT_IDS.course(course.slug))} className={buttonClass("primary", "lg")}>
                Acheter · {eur(price)}
              </Link>
              <Link to="/inscription" className={buttonClass("secondary", "lg", "bg-white/5 text-white ring-white/20 hover:bg-white/10")}>
                Essayer gratuitement
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page grid gap-12 py-14 lg:grid-cols-[1fr_22rem] lg:gap-16 lg:py-16">
        <div className="min-w-0 space-y-16">
          {/* Promesse + résultats */}
          <section aria-labelledby="objectifs-titre">
            <Eyebrow>La promesse</Eyebrow>
            <p className="mt-3 font-display text-2xl font-medium leading-snug text-ink-950 sm:text-[1.7rem]">{course.promise}</p>
            <h2 id="objectifs-titre" className="mt-10 font-display text-2xl font-semibold text-ink-950">
              À la fin de la formation, vous saurez…
            </h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2">
              {course.outcomes.map((o) => (
                <li key={o} className="flex gap-3 rounded-xl bg-ink-50 p-4 text-ink-800 ring-1 ring-ink-100">
                  <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-600" />
                  {o}
                </li>
              ))}
            </ul>
          </section>

          {/* Programme */}
          <section aria-labelledby="programme-titre">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="programme-titre" className="font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
                  Programme détaillé
                </h2>
                <p className="mt-2 text-ink-600">
                  {course.curriculum.length} modules · {totalLessons(course)} leçons · {formatMinutes(totalMinutes(course))} au total
                </p>
              </div>
            </div>
            <Curriculum course={course} openFirst={1} className="mt-6" />
            {previews.length > 0 && (
              <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-brand-50 p-5 ring-1 ring-brand-100 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-brand-900">Testez avant d'acheter</p>
                  <p className="mt-1 text-sm text-brand-800">
                    {previews.map((l) => `« ${l.title} »`).join(" et ")} {previews.length > 1 ? "sont accessibles" : "est accessible"} gratuitement
                    avec un simple compte.
                  </p>
                </div>
                <Link to="/inscription" className={buttonClass("primary", "md", "shrink-0")}>
                  Essayer gratuitement
                </Link>
              </div>
            )}
          </section>

          {/* Public + prérequis */}
          <section aria-labelledby="public-titre" className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl p-6 ring-1 ring-ink-100">
              <UserRound aria-hidden className="size-6 text-brand-600" />
              <h2 id="public-titre" className="mt-4 text-lg font-semibold text-ink-950">
                Pour qui ?
              </h2>
              <ul className="mt-3 space-y-2.5 text-ink-700">
                {course.audience.map((a) => (
                  <li key={a} className="flex gap-2.5">
                    <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                    {a}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl p-6 ring-1 ring-ink-100">
              <Target aria-hidden className="size-6 text-gold-600" />
              <h2 className="mt-4 text-lg font-semibold text-ink-950">Prérequis</h2>
              <ul className="mt-3 space-y-2.5 text-ink-700">
                {course.prerequisites.map((p) => (
                  <li key={p} className="flex gap-2.5">
                    <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-gold-500" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Métiers liés */}
          {metiers.length > 0 && (
            <section aria-labelledby="metiers-titre">
              <h2 id="metiers-titre" className="font-display text-2xl font-semibold text-ink-950">
                Les métiers auxquels cette formation prépare
              </h2>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {metiers.map((m) => {
                  const Icon = METIER_ICONS[m.slug] ?? Target;
                  return (
                    <li key={m.slug}>
                      <Link
                        to={`/metiers/${m.slug}`}
                        className="group flex items-center gap-3 rounded-xl p-4 ring-1 ring-ink-100 transition hover:bg-ink-50 hover:ring-ink-200"
                      >
                        <Icon aria-hidden className="size-5 shrink-0 text-brand-600" />
                        <span className="flex-1 font-semibold text-ink-900">Devenir {m.name.charAt(0).toLowerCase() + m.name.slice(1)}</span>
                        <ArrowRight aria-hidden className="size-4 text-ink-400 transition group-hover:translate-x-0.5" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* FAQ */}
          <section aria-labelledby="faq-titre">
            <h2 id="faq-titre" className="font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
              Questions sur cette formation
            </h2>
            <FaqList items={course.faq} className="mt-6" />
            <p className="mt-4 text-sm text-ink-600">
              D'autres questions ? Consultez la{" "}
              <Link to="/faq" className="font-semibold text-brand-700 hover:underline">
                FAQ complète
              </Link>
              .
            </p>
          </section>
        </div>

        {/* Carte prix (desktop) */}
        <aside aria-label="Tarif de la formation" className="hidden lg:block">
          <div className="sticky top-24 -mt-56">
            <PriceCard course={course} price={price} monthly={Math.min(prices.monthly, prices.yearly / 12)} />
          </div>
        </aside>
      </div>

      <RiskReversal />

      {related.length > 0 && (
        <section aria-labelledby="complementaires-titre" className="bg-ink-50 py-16 sm:py-20">
          <div className="container-page">
            <SectionHeading id="complementaires-titre" eyebrow="Pour aller plus loin" title="Formations complémentaires" />
            <ul className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {related.map((c) => (
                <li key={c.slug} className="flex [&>article]:w-full">
                  <CourseCard course={c} price={prices.course(c.slug)} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Barre d'achat (mobile) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="container-page flex items-center justify-between gap-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-xs text-ink-500">{course.title}</p>
            <p className="font-display text-xl font-semibold text-ink-950">{eur(price)}</p>
          </div>
          <Link to={checkoutPath(PRODUCT_IDS.course(course.slug))} className={buttonClass("primary", "md", "shrink-0")}>
            <CreditCard aria-hidden className="size-4" />
            Acheter
          </Link>
        </div>
      </div>
    </main>
  );
}
