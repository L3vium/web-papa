/**
 * Phase 8 — SEO : pages piliers (silos) /risques-bancaires, /conformite-bancaire, /rse-finance-durable.
 * Un même module sert les trois routes ; le pôle est déduit du chemin. Textes : content/pillars.ts,
 * surchargeables par pages/{pageId}.fields (h1, lead, eyebrow, metaTitle, metaDescription).
 */
import { ArrowRight, BookOpenText, CalendarClock } from "lucide-react";
import { data, Link } from "react-router";
import type { Route } from "./+types/pillar";
import { CourseCard, CtaBand, DOMAIN_ICONS, PillarCard } from "~/components/marketing/cards";
import { usePrices } from "~/components/marketing/prices";
import { Eyebrow, FaqList, PageHero, SectionHeading } from "~/components/marketing/primitives";
import { Markdown } from "~/components/Markdown";
import { ARTICLES } from "~/content/articles";
import { PILLARS, getPillarByPath } from "~/content/pillars";
import { REGULATORY_TIMELINE, TIMELINE_CHECKED_AT } from "~/content/regulatory-timeline";
import { MarketingEditable, PageText } from "~/components/edit/marketing";
import { pageText, useMarketingShell } from "~/lib/marketing-data";
import { loadPage } from "~/lib/marketing.server";
import { breadcrumbJsonLd, faqJsonLd, itemListJsonLd, seo } from "~/lib/seo";

export async function loader({ request }: Route.LoaderArgs) {
  const pillar = getPillarByPath(new URL(request.url).pathname.replace(/\/$/, ""));
  if (!pillar) throw data(null, { status: 404 });
  const page = await loadPage(pillar.pageId);
  return { path: pillar.path, page };
}

export const meta: Route.MetaFunction = ({ loaderData, matches }) => {
  const pillar = loaderData && getPillarByPath(loaderData.path);
  if (!pillar) return seo({ title: "Page introuvable", description: "Cette page n'existe pas.", path: "/", noindex: true });
  const shell = matches.find((m) => m?.id === "routes/marketing/layout")?.loaderData as { courses?: { slug: string; title: string; domain: string }[] } | undefined;
  const courses = (shell?.courses ?? []).filter((c) => c.domain === pillar.domain);
  const crumbs = [
    { name: "Accueil", path: "/" },
    { name: pillar.name, path: pillar.path },
  ];
  return seo({
    title: pageText(loaderData.page, "metaTitle", pillar.metaTitle),
    description: pageText(loaderData.page, "metaDescription", pillar.metaDescription),
    path: pillar.path,
    jsonLd: [
      breadcrumbJsonLd(crumbs),
      courses.length ? itemListJsonLd(`Formations — ${pillar.name}`, courses.map((c) => ({ name: c.title, path: `/formations/${c.slug}` }))) : null,
      faqJsonLd(pillar.faq),
    ],
  });
};

export default function PillarPage({ loaderData }: Route.ComponentProps) {
  const pillar = getPillarByPath(loaderData.path)!;
  const { page } = loaderData;
  const prices = usePrices();
  const all = useMarketingShell()?.courses ?? [];
  const courses = all.filter((c) => c.domain === pillar.domain);
  const articles = pillar.articleSlugs.map((s) => ARTICLES.find((a) => a.slug === s)).filter((a): a is (typeof ARTICLES)[number] => Boolean(a));
  const milestones = REGULATORY_TIMELINE.filter((m) => m.domain === pillar.domain);
  const others = PILLARS.filter((p) => p.domain !== pillar.domain);
  const Icon = DOMAIN_ICONS[pillar.domain];
  const crumbs = [
    { name: "Accueil", path: "/" },
    { name: pillar.name, path: pillar.path },
  ];

  return (
    <MarketingEditable pageId={pillar.pageId} fields={page} seo={{ title: pillar.metaTitle, description: pillar.metaDescription, path: pillar.path }}>
      <main>
        <PageHero
          crumbs={crumbs}
          eyebrow={<PageText k="eyebrow" fallback={pillar.eyebrow} />}
          title={<PageText k="h1" fallback={pillar.h1} />}
          lead={<p><PageText k="lead" fallback={pillar.lead} long /></p>}
        >
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href="#formations" className="inline-flex h-13 items-center justify-center gap-2 rounded-lg bg-brand-600 px-7 font-semibold text-white hover:bg-brand-700">
              Voir les {courses.length} formations
              <ArrowRight aria-hidden className="size-4" />
            </a>
            <Link
              to="/inscription"
              className="inline-flex h-13 items-center justify-center rounded-lg bg-white/5 px-7 font-semibold text-white ring-1 ring-inset ring-white/20 hover:bg-white/10"
            >
              Essayer gratuitement
            </Link>
          </div>
        </PageHero>

        {/* Compétences */}
        <section aria-labelledby="competences-titre" className="bg-white py-16 sm:py-20">
          <div className="container-page">
            <SectionHeading id="competences-titre" eyebrow="Ce que vous saurez faire" title={<PageText k="skillsTitle" fallback={"Des compétences directement mobilisables en poste"} />} />
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {pillar.skills.map((s) => (
                <li key={s.title} className="rounded-2xl bg-ink-50 p-6 ring-1 ring-ink-100">
                  <Icon aria-hidden className="size-5 text-brand-600" />
                  <h3 className="mt-4 font-semibold text-ink-950">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-600">{s.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Formations du pôle */}
        <section id="formations" aria-labelledby="formations-titre" className="scroll-mt-20 bg-ink-50 py-16 sm:py-20">
          <div className="container-page">
            <SectionHeading id="formations-titre" eyebrow={pillar.name} title={<PageText k="coursesTitle" fallback={"Les formations du pôle"} />} />
            <ul className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => (
                <li key={c.slug} className="flex [&>article]:w-full">
                  <CourseCard course={c} price={prices.course(c.slug)} />
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Contenu long : sections + calendrier */}
        <section aria-label="Comprendre le pôle" className="bg-white py-16 sm:py-20">
          <div className="container-page grid gap-12 lg:grid-cols-[1fr_20rem] lg:gap-16">
            <div className="min-w-0 space-y-12">
              {pillar.sections.map((s) => (
                <article key={s.id} aria-labelledby={`s-${s.id}`}>
                  <h2 id={`s-${s.id}`} className="font-display text-2xl font-semibold tracking-tight text-ink-950 sm:text-3xl">
                    {s.title}
                  </h2>
                  <Markdown className="prose-content mt-4 text-lg">{s.body}</Markdown>
                </article>
              ))}
            </div>
            {milestones.length > 0 && (
              <aside aria-labelledby="calendrier-titre" className="lg:sticky lg:top-24 lg:self-start">
                <div className="rounded-2xl bg-ink-950 p-6 text-white">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-gold-300">
                    <CalendarClock aria-hidden className="size-4" />
                    Calendrier réglementaire
                  </p>
                  <h2 id="calendrier-titre" className="sr-only">
                    Calendrier réglementaire
                  </h2>
                  <ol className="mt-5 space-y-5">
                    {milestones.map((m) => (
                      <li key={m.iso + m.title} className="border-l border-white/15 pl-4">
                        <time dateTime={m.iso} className="text-sm font-semibold text-gold-300">
                          {m.date}
                        </time>
                        <p className="mt-1 font-semibold">{m.title}</p>
                        <p className="mt-1 text-sm leading-relaxed text-ink-300">{m.text}</p>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-5 text-xs text-ink-400">Dates vérifiées en {TIMELINE_CHECKED_AT}.</p>
                </div>
              </aside>
            )}
          </div>
        </section>

        {/* Articles */}
        {articles.length > 0 && (
          <section aria-labelledby="articles-titre" className="bg-ink-50 py-16 sm:py-20">
            <div className="container-page">
              <SectionHeading id="articles-titre" eyebrow="Ressources" title="Comprendre les textes clés" />
              <ul className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {articles.map((a) => (
                  <li key={a.slug}>
                    <article className="group relative flex h-full flex-col rounded-2xl bg-white p-6 ring-1 ring-ink-100 transition hover:shadow-lg">
                      <BookOpenText aria-hidden className="size-5 text-brand-600" />
                      <h3 className="mt-4 font-semibold leading-snug text-ink-950">
                        <Link to={`/ressources/${a.slug}`} className="after:absolute after:inset-0 after:rounded-2xl">
                          {a.title}
                        </Link>
                      </h3>
                      <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-600">{a.excerpt}</p>
                      <p className="mt-4 text-xs font-medium text-ink-500">{a.readingMin} min de lecture</p>
                    </article>
                  </li>
                ))}
              </ul>
              <p className="mt-8">
                <Link to="/ressources/glossaire" className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline">
                  Consulter le glossaire
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </p>
            </div>
          </section>
        )}

        {/* FAQ */}
        <section aria-labelledby="faq-titre" className="bg-white py-16 sm:py-20">
          <div className="container-page max-w-4xl">
            <Eyebrow>Questions fréquentes</Eyebrow>
            <h2 id="faq-titre" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950">
              {pillar.name} : vos questions
            </h2>
            <FaqList items={pillar.faq} className="mt-8" />
          </div>
        </section>

        {/* Autres pôles */}
        <section aria-labelledby="poles-titre" className="bg-ink-50 py-16 sm:py-20">
          <div className="container-page">
            <SectionHeading id="poles-titre" eyebrow="Les autres pôles" title="Compléter votre parcours" />
            <ul className="mt-10 grid gap-6 md:grid-cols-2">
              {others.map((p) => (
                <li key={p.path} className="flex [&>article]:w-full">
                  <PillarCard
                    domain={p.domain}
                    title={p.name}
                    text={p.cardText}
                    path={p.path}
                    count={all.filter((c) => c.domain === p.domain).length}
                  />
                </li>
              ))}
            </ul>
          </div>
        </section>

        <CtaBand
          title={<PageText k="ctaTitle" fallback={`Commencez par une leçon gratuite`} />}
          text={<PageText k="ctaText" fallback={"Créez un compte en une minute, sans carte bancaire, et jugez la qualité des formations sur pièce."} long />}
          primary={{ to: "/inscription", label: "Créer mon compte gratuit" }}
          secondary={{ to: "/tarifs", label: "Voir les tarifs" }}
        />
      </main>
    </MarketingEditable>
  );
}
