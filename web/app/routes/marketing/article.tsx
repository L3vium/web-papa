/**
 * Phase 8 — SEO : article de fond (/ressources/:slug), balisé Article + BreadcrumbList + FAQPage.
 */
import { getDomain } from "@shared/catalog";
import { ArrowRight, BookOpenText, CalendarClock, Clock, ExternalLink, ListChecks } from "lucide-react";
import { data, Link } from "react-router";
import type { Route } from "./+types/article";
import { CourseCard, CtaBand } from "~/components/marketing/cards";
import { usePrices } from "~/components/marketing/prices";
import { Breadcrumbs, DarkBackdrop, Eyebrow, FaqList } from "~/components/marketing/primitives";
import { Markdown } from "~/components/Markdown";
import { getArticle, type Article } from "~/content/articles";
import { useMarketingShell } from "~/lib/marketing-data";
import { articleJsonLd, breadcrumbJsonLd, faqJsonLd, seo } from "~/lib/seo";

export function loader({ params }: Route.LoaderArgs) {
  const article = getArticle(params.slug);
  if (!article) throw data(null, { status: 404 });
  return { slug: article.slug };
}

const crumbsFor = (a: Article) => [
  { name: "Accueil", path: "/" },
  { name: "Ressources", path: "/ressources" },
  { name: a.title, path: `/ressources/${a.slug}` },
];

export const meta: Route.MetaFunction = ({ loaderData }) => {
  const a = loaderData && getArticle(loaderData.slug);
  if (!a) return seo({ title: "Article introuvable", description: "Cet article n'existe pas ou a été déplacé.", path: "/ressources", noindex: true });
  const path = `/ressources/${a.slug}`;
  return seo({
    title: a.metaTitle,
    description: a.metaDescription,
    path,
    type: "article",
    article: { publishedTime: a.datePublished, modifiedTime: a.dateModified, section: getDomain(a.domain).name },
    jsonLd: [
      articleJsonLd({
        path,
        headline: a.title,
        description: a.metaDescription,
        datePublished: a.datePublished,
        dateModified: a.dateModified,
        section: getDomain(a.domain).name,
      }),
      breadcrumbJsonLd(crumbsFor(a)),
      faqJsonLd(a.faq),
    ],
  });
};

const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

export default function ArticlePage({ loaderData }: Route.ComponentProps) {
  const a = getArticle(loaderData.slug)!;
  const domain = getDomain(a.domain);
  const prices = usePrices();
  const courses = (useMarketingShell()?.courses ?? []).filter((c) => a.courseSlugs.includes(c.slug));
  const related = a.related.map(getArticle).filter((x): x is Article => Boolean(x));

  return (
    <main>
      <header className="relative isolate overflow-hidden bg-ink-950 text-white">
        <DarkBackdrop />
        <div className="container-page relative py-12 sm:py-16">
          <Breadcrumbs items={crumbsFor(a)} dark />
          <div className="mt-8 max-w-3xl">
            <Eyebrow dark>
              <Link to={domain.path} className="hover:underline">
                {domain.name}
              </Link>
            </Eyebrow>
            <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{a.title}</h1>
            <p className="mt-5 text-lg leading-relaxed text-ink-200">{a.excerpt}</p>
            <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-300">
              <span className="inline-flex items-center gap-2">
                <CalendarClock aria-hidden className="size-4 text-gold-400" />
                Mis à jour le <time dateTime={a.dateModified}>{dateFr(a.dateModified)}</time>
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock aria-hidden className="size-4 text-gold-400" />
                {a.readingMin} min de lecture
              </span>
            </p>
          </div>
        </div>
      </header>

      <div className="container-page grid gap-12 py-12 lg:grid-cols-[15rem_1fr] lg:gap-16 lg:py-16">
        <aside className="hidden lg:block">
          <nav aria-label="Sommaire de l'article" className="sticky top-24">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-500">Sommaire</p>
            <ol className="mt-4 space-y-2.5 text-sm">
              {a.sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="text-ink-600 hover:text-ink-950 hover:underline">
                    {s.title}
                  </a>
                </li>
              ))}
              {a.faq.length > 0 && (
                <li>
                  <a href="#faq" className="text-ink-600 hover:text-ink-950 hover:underline">
                    Questions fréquentes
                  </a>
                </li>
              )}
            </ol>
          </nav>
        </aside>

        <article className="min-w-0 max-w-3xl">
          <section aria-labelledby="essentiel" className="rounded-2xl bg-brand-50 p-6 ring-1 ring-brand-100">
            <h2 id="essentiel" className="flex items-center gap-2 font-semibold text-brand-900">
              <ListChecks aria-hidden className="size-5" />
              L'essentiel
            </h2>
            <ul className="mt-3 space-y-2 text-brand-900">
              {a.keyTakeaways.map((k) => (
                <li key={k} className="flex gap-2.5">
                  <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand-600" />
                  {k}
                </li>
              ))}
            </ul>
          </section>

          {a.sections.map((s) => (
            <section key={s.id} aria-labelledby={s.id} className="mt-12">
              <h2 id={s.id} className="scroll-mt-24 font-display text-2xl font-semibold tracking-tight text-ink-950 sm:text-3xl">
                {s.title}
              </h2>
              <Markdown className="prose-content mt-4 text-lg">{s.body}</Markdown>
            </section>
          ))}

          {a.faq.length > 0 && (
            <section aria-labelledby="faq" className="mt-14">
              <h2 id="faq" className="scroll-mt-24 font-display text-2xl font-semibold tracking-tight text-ink-950">
                Questions fréquentes
              </h2>
              <FaqList items={a.faq} className="mt-6" />
            </section>
          )}

          {a.sources.length > 0 && (
            <section aria-labelledby="sources" className="mt-14 border-t border-ink-100 pt-8">
              <h2 id="sources" className="text-lg font-semibold text-ink-950">
                Textes de référence
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                {a.sources.map((s) => (
                  <li key={s.url + s.label}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-brand-700 hover:underline">
                      {s.label}
                      <ExternalLink aria-hidden className="size-3.5" />
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs leading-relaxed text-ink-500">
                Article à visée pédagogique, à jour à la date indiquée. Il ne constitue pas un conseil juridique : référez-vous aux textes
                officiels et aux positions de votre autorité de supervision.
              </p>
            </section>
          )}
        </article>
      </div>

      {courses.length > 0 && (
        <section aria-labelledby="formations-liees" className="bg-ink-50 py-16 sm:py-20">
          <div className="container-page">
            <Eyebrow>Aller plus loin</Eyebrow>
            <h2 id="formations-liees" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950">
              Les formations sur ce sujet
            </h2>
            <ul className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => (
                <li key={c.slug} className="flex [&>article]:w-full">
                  <CourseCard course={c} price={prices.course(c.slug)} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section aria-labelledby="articles-lies" className="bg-white py-16">
          <div className="container-page">
            <h2 id="articles-lies" className="font-display text-2xl font-semibold text-ink-950">
              Articles liés
            </h2>
            <ul className="mt-6 grid gap-3 md:grid-cols-3">
              {related.map((r) => (
                <li key={r.slug}>
                  <Link
                    to={`/ressources/${r.slug}`}
                    className="group flex h-full items-center gap-3 rounded-xl p-4 ring-1 ring-ink-100 transition hover:bg-ink-50 hover:ring-ink-200"
                  >
                    <BookOpenText aria-hidden className="size-5 shrink-0 text-brand-600" />
                    <span className="flex-1 font-semibold text-ink-900">{r.title}</span>
                    <ArrowRight aria-hidden className="size-4 shrink-0 text-ink-400 transition group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <CtaBand
        title="Testez une formation gratuitement"
        text="Leçons en aperçu gratuit, programme détaillé public, sans carte bancaire."
        primary={{ to: "/inscription", label: "Créer mon compte gratuit" }}
        secondary={{ to: domain.path, label: `Le pôle ${domain.shortName}` }}
      />
    </main>
  );
}
