/**
 * Fiche formation (rendu serveur) — structure inspirée des grandes plateformes de cours en ligne :
 * en-tête, « ce que vous allez apprendre », programme, prérequis, description, formateur, avis, FAQ,
 * carte d'achat collante (desktop) et barre d'achat (mobile).
 *
 * Données : loadCoursePage (Firestore : statut, programme publié, notes, surcharges courseMarketing/{slug},
 * avis courses/{slug}/reviews) avec repli sur le catalogue éditorial.
 */
import { getDomain, LEVEL_LABELS, formatMinutes } from "@shared/catalog";
import { isPurchasableCourse } from "@shared/models";
import {
  ArrowRight,
  BookOpenText,
  CalendarClock,
  Check,
  CirclePlay,
  Clock,
  CreditCard,
  FileText,
  Infinity as InfinityIcon,
  ListChecks,
  Lock,
  MessagesSquare,
  Star,
  Target,
  UserRound,
} from "lucide-react";
import { data, Link } from "react-router";
import type { Route } from "./+types/course";
import { CourseCard, RatingInline } from "~/components/marketing/cards";
import { Curriculum } from "~/components/marketing/Curriculum";
import { eur, usePrices } from "~/components/marketing/prices";
import { Breadcrumbs, DarkBackdrop, FaqList, SectionHeading } from "~/components/marketing/primitives";
import { InstructorSection, RiskReversal } from "~/components/marketing/sections";
import { Badge, buttonClass, cx } from "~/components/ui";
import { ARTICLES } from "~/content/articles";
import { PRODUCT_IDS, checkoutPath } from "~/content/pricing";
import { CourseText, EditableBlock, MarketingEditable, useMarketingCourse, useMarketingEditing } from "~/components/edit/marketing";
import { courseStats, formatRating, useMarketingShell, type PublicCourse, type PublicReview } from "~/lib/marketing-data";
import { loadCoursePage, loadShell } from "~/lib/marketing.server";
import { breadcrumbJsonLd, courseJsonLd, faqJsonLd, seo } from "~/lib/seo";

export async function loader({ params }: Route.LoaderArgs) {
  const [page, shell] = await Promise.all([loadCoursePage(params.slug), loadShell()]);
  if (!page) throw data(null, { status: 404 });
  const { course } = page;
  const priceEur = shell.prices.course[course.slug] ?? course.priceEur;
  return { ...page, priceEur };
}

const crumbsFor = (c: PublicCourse) => {
  const d = getDomain(c.domain);
  return [
    { name: "Accueil", path: "/" },
    { name: d.name, path: d.path },
    { name: c.title, path: `/formations/${c.slug}` },
  ];
};

export const meta: Route.MetaFunction = ({ loaderData }) => {
  if (!loaderData) {
    return seo({ title: "Formation introuvable", description: "Cette formation n'existe pas ou n'est plus proposée.", path: "/formations", noindex: true });
  }
  const { course: c, priceEur } = loaderData;
  const listed = c.status === "published";
  return seo({
    title: c.metaTitle,
    description: c.metaDescription,
    path: `/formations/${c.slug}`,
    type: "product",
    noindex: !listed,
    jsonLd: [
      ...courseJsonLd({ course: c, priceEur, purchasable: isPurchasableCourse(c), totalMin: courseStats(c).totalMin }),
      breadcrumbJsonLd(crumbsFor(c)),
      faqJsonLd(c.faq),
    ],
  });
};

const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" });

/* ───────────── Carte d'achat ───────────── */

function BuyBox({ course, price, compareAt, monthly }: { course: PublicCourse; price: number; compareAt?: number; monthly: number }) {
  const stats = courseStats(course);
  const productId = PRODUCT_IDS.course(course.slug);
  return (
    <div className="rounded-2xl bg-white p-6 shadow-xl ring-1 ring-ink-100">
      <p className="text-sm font-medium text-ink-500">Accès à la formation</p>
      <p className="mt-1 flex items-baseline gap-3">
        <span className="font-display text-4xl font-semibold tracking-tight text-ink-950">{eur(price)}</span>
        {compareAt && compareAt > price && <s className="text-lg text-ink-400">{eur(compareAt)}</s>}
      </p>
      <p className="mt-1 text-sm text-ink-500">Paiement unique TTC · ou en 3x/4x avec Klarna</p>
      <Link to={checkoutPath(productId)} className={buttonClass("primary", "lg", "mt-6 w-full")}>
        Acheter la formation
        <ArrowRight aria-hidden className="size-4" />
      </Link>
      <Link to="/inscription" className={buttonClass("secondary", "md", "mt-3 w-full")}>
        Essayer les leçons gratuites
      </Link>
      <p className="mt-5 text-sm font-semibold text-ink-900">Cette formation comprend :</p>
      <ul className="mt-3 space-y-2.5 text-sm text-ink-700">
        {[
          stats.videoMin > 0 && { icon: Clock, t: `${formatMinutes(stats.videoMin)} de vidéo · ${stats.lessons} leçons` },
          stats.quizzes > 0 && { icon: ListChecks, t: `${stats.quizzes} quiz corrigés et expliqués` },
          { icon: FileText, t: "Fiches, modèles et check-lists téléchargeables" },
          { icon: MessagesSquare, t: "Accès au forum d'entraide" },
          { icon: InfinityIcon, t: "Accès durable et mises à jour réglementaires incluses" },
        ]
          .filter((x): x is { icon: typeof Clock; t: string } => Boolean(x))
          .map(({ icon: Icon, t }) => (
            <li key={t} className="flex gap-2.5">
              <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-600" />
              {t}
            </li>
          ))}
      </ul>
      <div className="mt-6 rounded-xl bg-ink-50 p-4 text-sm">
        <p className="font-semibold text-ink-900">Plusieurs sujets à couvrir ?</p>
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

function ArchivedBox({ course }: { course: PublicCourse }) {
  const d = getDomain(course.domain);
  return (
    <div className="rounded-2xl bg-white p-6 shadow-xl ring-1 ring-ink-100">
      <p className="font-semibold text-ink-950">Formation retirée de la vente</p>
      <p className="mt-2 text-sm leading-relaxed text-ink-600">
        Les personnes qui l'ont achetée conservent leur accès depuis leur espace. Découvrez les formations actuelles du pôle {d.name.toLowerCase()}.
      </p>
      <Link to={d.path} className={buttonClass("primary", "md", "mt-5 w-full")}>
        Voir le pôle {d.shortName}
      </Link>
    </div>
  );
}

/* ───────────── Avis ───────────── */

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex" aria-hidden>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cx("size-4", i <= Math.round(value) ? "fill-gold-400 text-gold-400" : "text-ink-200")} />
      ))}
    </span>
  );
}

function Reviews({ course, reviews }: { course: PublicCourse; reviews: PublicReview[] }) {
  if (!(course.ratingCount && course.ratingCount >= 1) && reviews.length === 0) return null;
  return (
    <section aria-labelledby="avis-titre">
      <h2 id="avis-titre" className="font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
        Avis des apprenants
      </h2>
      {course.ratingCount && course.ratingAvg ? (
        <p className="mt-3 flex items-center gap-3">
          <span className="font-display text-4xl font-semibold text-ink-950">{formatRating(course.ratingAvg)}</span>
          <span>
            <Stars value={course.ratingAvg} />
            <span className="block text-sm text-ink-500">
              {course.ratingCount} avis d'acheteurs vérifiés
              <span className="sr-only"> — note moyenne {formatRating(course.ratingAvg)} sur 5</span>
            </span>
          </span>
        </p>
      ) : null}
      {reviews.length > 0 && (
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {reviews.map((r) => (
            <li key={r.id}>
              <figure className="h-full rounded-2xl p-5 ring-1 ring-ink-100">
                <div className="flex items-center justify-between gap-3">
                  <Stars value={r.rating} />
                  <span className="sr-only">Note : {r.rating} sur 5</span>
                  {r.createdAt && (
                    <time dateTime={r.createdAt} className="text-xs text-ink-500">
                      {dateFr(r.createdAt)}
                    </time>
                  )}
                </div>
                <blockquote className="mt-3 leading-relaxed text-ink-800">{r.text}</blockquote>
                <figcaption className="mt-3 text-sm font-semibold text-ink-900">{r.author}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ───────────── Page ───────────── */

export default function CoursePage({ loaderData }: Route.ComponentProps) {
  const { course } = loaderData;
  // Édition marketing : promesse, listes, FAQ et SEO modifiables sur la page (courseMarketing/{slug}).
  return (
    <MarketingEditable course={course} seo={{ title: course.metaTitle, description: course.metaDescription, path: `/formations/${course.slug}` }}>
      <CourseView {...loaderData} />
    </MarketingEditable>
  );
}

function CourseView({ course: published, reviews, priceEur }: Route.ComponentProps["loaderData"]) {
  const course = useMarketingCourse(published);
  const editing = useMarketingEditing();
  const prices = usePrices();
  const shell = useMarketingShell();
  const domain = getDomain(course.domain);
  const stats = courseStats(course);
  const previews = course.curriculum.flatMap((m) => m.lessons.filter((l) => l.freePreview));
  const purchasable = isPurchasableCourse(course);
  const compareAt = prices.compareAt(PRODUCT_IDS.course(course.slug));
  const monthly = Math.min(prices.monthly, prices.yearly / 12);
  const related = (shell?.courses ?? []).filter((c) => c.slug !== course.slug && c.domain === course.domain).slice(0, 3);
  const articles = ARTICLES.filter((a) => a.courseSlugs.includes(course.slug)).slice(0, 3);

  return (
    <main className="pb-24 lg:pb-0">
      {/* En-tête */}
      <section className="relative isolate overflow-hidden bg-ink-950 text-white">
        <DarkBackdrop />
        <div className="container-page relative py-12 sm:py-16 lg:pb-20">
          <Breadcrumbs items={crumbsFor(course)} dark />
          <div className="mt-8 max-w-2xl lg:max-w-[calc(100%-26rem)]">
            <div className="flex flex-wrap gap-2">
              <Badge tone="gold">{domain.name}</Badge>
              <Badge tone="dark" className="bg-white/10 ring-1 ring-white/15">
                {LEVEL_LABELS[course.level]}
              </Badge>
              {previews.length > 0 && (
                <Badge tone="brand">
                  {previews.length} leçon{previews.length > 1 ? "s" : ""} en aperçu gratuit
                </Badge>
              )}
            </div>
            <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{course.title}</h1>
            <p className="mt-5 text-lg leading-relaxed text-ink-200">{course.subtitle}</p>
            {course.ratingCount && course.ratingAvg ? (
              <p className="mt-4">
                <RatingInline avg={course.ratingAvg} count={course.ratingCount} dark />
              </p>
            ) : null}
            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-300">
              {stats.videoMin > 0 && (
                <li className="flex items-center gap-2">
                  <Clock aria-hidden className="size-4 text-gold-400" />
                  {formatMinutes(stats.videoMin)} de vidéo
                </li>
              )}
              {course.curriculum.length > 0 && (
                <li className="flex items-center gap-2">
                  <CirclePlay aria-hidden className="size-4 text-gold-400" />
                  {course.curriculum.length} modules · {stats.lessons} leçons
                </li>
              )}
              {stats.quizzes > 0 && (
                <li className="flex items-center gap-2">
                  <ListChecks aria-hidden className="size-4 text-gold-400" />
                  {stats.quizzes} quiz
                </li>
              )}
              {course.updatedAt && (
                <li className="flex items-center gap-2">
                  <CalendarClock aria-hidden className="size-4 text-gold-400" />
                  Mise à jour : <time dateTime={course.updatedAt}>{dateFr(course.updatedAt)}</time>
                </li>
              )}
            </ul>
            {course.competencies.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-400">Compétences évaluées</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {course.competencies.map((c) => (
                    <li key={c} className="rounded-full bg-white/[0.06] px-3 py-1 text-xs font-medium text-ink-100 ring-1 ring-white/10">
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {course.status === "archived" && (
              <p className="mt-6 rounded-xl bg-white/10 p-4 text-sm text-ink-100 ring-1 ring-white/15">
                Cette formation n'est plus commercialisée. Les acheteurs conservent leur accès.
              </p>
            )}
            {purchasable && (
              <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:hidden">
                <Link to={checkoutPath(PRODUCT_IDS.course(course.slug))} className={buttonClass("primary", "lg")}>
                  Acheter · {eur(priceEur)}
                </Link>
                <Link to="/inscription" className={buttonClass("secondary", "lg", "bg-white/5 text-white ring-white/20 hover:bg-white/10")}>
                  Essayer gratuitement
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="container-page grid gap-12 py-14 lg:grid-cols-[1fr_22rem] lg:gap-16 lg:py-16">
        <div className="min-w-0 space-y-16">
          {/* Ce que vous allez apprendre */}
          {(course.outcomes.length > 0 || editing) && (
            <section aria-labelledby="objectifs-titre" className="rounded-2xl p-6 ring-1 ring-ink-200 sm:p-8">
              <h2 id="objectifs-titre" className="font-display text-2xl font-semibold text-ink-950">
                Ce que vous allez apprendre
              </h2>
              <EditableBlock field="outcomes" label="Ce que vous allez apprendre">
                <ul className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                  {course.outcomes.map((o) => (
                    <li key={o} className="flex gap-3 text-ink-800">
                      <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-600" />
                      {o}
                    </li>
                  ))}
                </ul>
              </EditableBlock>
            </section>
          )}

          {/* Programme */}
          {course.curriculum.length > 0 && (
            <section aria-labelledby="programme-titre">
              <h2 id="programme-titre" className="font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
                Programme détaillé
              </h2>
              <p className="mt-2 text-ink-600">
                {course.curriculum.length} modules · {stats.lessons} leçons · {formatMinutes(stats.totalMin)} au total
              </p>
              <Curriculum course={course} openFirst={1} className="mt-6" />
              {previews.length > 0 && (
                <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-brand-50 p-5 ring-1 ring-brand-100 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold text-brand-900">Testez avant d'acheter</p>
                    <p className="mt-1 text-sm text-brand-800">
                      {previews.map((l) => `« ${l.title} »`).join(", ")} {previews.length > 1 ? "sont accessibles" : "est accessible"} gratuitement
                      avec un simple compte.
                    </p>
                  </div>
                  <Link to="/inscription" className={buttonClass("primary", "md", "shrink-0")}>
                    Essayer gratuitement
                  </Link>
                </div>
              )}
            </section>
          )}

          {/* Prérequis + public */}
          <section aria-label="Prérequis et public" className="grid gap-6 md:grid-cols-2">
            {(course.prerequisites.length > 0 || editing) && (
              <div className="rounded-2xl p-6 ring-1 ring-ink-100">
                <Target aria-hidden className="size-6 text-gold-600" />
                <h2 className="mt-4 text-lg font-semibold text-ink-950">Prérequis</h2>
                <EditableBlock field="prerequisites" label="Prérequis">
                  <ul className="mt-3 space-y-2.5 text-ink-700">
                    {course.prerequisites.map((p) => (
                      <li key={p} className="flex gap-2.5">
                        <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-gold-500" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </EditableBlock>
              </div>
            )}
            {(course.audience.length > 0 || editing) && (
              <div className="rounded-2xl p-6 ring-1 ring-ink-100">
                <UserRound aria-hidden className="size-6 text-brand-600" />
                <h2 className="mt-4 text-lg font-semibold text-ink-950">À qui s'adresse cette formation ?</h2>
                <EditableBlock field="audience" label="À qui s'adresse cette formation ?">
                  <ul className="mt-3 space-y-2.5 text-ink-700">
                    {course.audience.map((a) => (
                      <li key={a} className="flex gap-2.5">
                        <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                        {a}
                      </li>
                    ))}
                  </ul>
                </EditableBlock>
              </div>
            )}
          </section>

          {/* Description */}
          {(course.promise || editing) && (
            <section aria-labelledby="description-titre">
              <h2 id="description-titre" className="font-display text-2xl font-semibold text-ink-950">
                Description
              </h2>
              <p className="mt-4 text-lg leading-relaxed text-ink-800">
                <CourseText field="promise" />
              </p>
              <p className="mt-4 leading-relaxed text-ink-700">
                Cette formation fait partie du pôle{" "}
                <Link to={domain.path} className="font-semibold text-brand-700 hover:underline">
                  {domain.name}
                </Link>
                . Les échéances réglementaires citées sont datées et vérifiées à chaque mise à jour.
              </p>
            </section>
          )}

          <Reviews course={course} reviews={reviews} />

          {/* FAQ */}
          {(course.faq.length > 0 || editing) && (
            <section aria-labelledby="faq-titre">
              <h2 id="faq-titre" className="font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
                Questions sur cette formation
              </h2>
              <EditableBlock field="faq" label="Questions sur cette formation">
                <FaqList items={course.faq} className="mt-6" />
              </EditableBlock>
              <p className="mt-4 text-sm text-ink-600">
                D'autres questions ? Consultez la{" "}
                <Link to="/faq" className="font-semibold text-brand-700 hover:underline">
                  FAQ complète
                </Link>
                .
              </p>
            </section>
          )}

          {/* Articles liés */}
          {articles.length > 0 && (
            <section aria-labelledby="articles-titre">
              <h2 id="articles-titre" className="font-display text-2xl font-semibold text-ink-950">
                Pour approfondir
              </h2>
              <ul className="mt-5 grid gap-3">
                {articles.map((a) => (
                  <li key={a.slug}>
                    <Link
                      to={`/ressources/${a.slug}`}
                      className="group flex items-center gap-3 rounded-xl p-4 ring-1 ring-ink-100 transition hover:bg-ink-50 hover:ring-ink-200"
                    >
                      <BookOpenText aria-hidden className="size-5 shrink-0 text-brand-600" />
                      <span className="flex-1 font-semibold text-ink-900">{a.title}</span>
                      <ArrowRight aria-hidden className="size-4 text-ink-400 transition group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Carte d'achat collante (desktop) */}
        <aside aria-label="Tarif de la formation" className="hidden lg:block">
          <div className="sticky top-24 -mt-56">
            {purchasable ? <BuyBox course={course} price={priceEur} compareAt={compareAt} monthly={monthly} /> : <ArchivedBox course={course} />}
          </div>
        </aside>
      </div>

      <InstructorSection />
      <RiskReversal />

      {related.length > 0 && (
        <section aria-labelledby="complementaires-titre" className="bg-ink-50 py-16 sm:py-20">
          <div className="container-page">
            <SectionHeading id="complementaires-titre" eyebrow={`Pôle ${domain.name}`} title="Formations complémentaires" />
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
      {purchasable && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-200 bg-white/95 backdrop-blur lg:hidden">
          <div className="container-page flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-xs text-ink-500">{course.title}</p>
              <p className="font-display text-xl font-semibold text-ink-950">{eur(priceEur)}</p>
            </div>
            <Link to={checkoutPath(PRODUCT_IDS.course(course.slug))} className={buttonClass("primary", "md", "shrink-0")}>
              <CreditCard aria-hidden className="size-4" />
              Acheter
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}
