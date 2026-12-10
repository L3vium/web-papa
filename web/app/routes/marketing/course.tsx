/**
 * Page d'une formation (publique) : titre, description courte, programme numéroté.
 *
 * Rendu immédiat (et pré-rendu HTML) depuis le catalogue intégré, puis données Firestore en direct.
 * Pour un admin, c'est aussi l'éditeur : barre flottante « Mode édition » (titre, sous-titre et description
 * modifiables en place, programme modifiable, statut, pôle, niveau, suppression) et « Voir comme apprenant »
 * pour masquer toute l'interface d'administration.
 */
import { getCourse } from "@shared/catalog";
import type { Course, CourseLevel } from "@shared/models";
import { ArrowRight, Lock } from "lucide-react";
import { Suspense, useMemo } from "react";
import { Link, useParams } from "react-router";
import type { Route } from "./+types/course";
import { LEVEL_LABEL, LessonTypeIcon } from "~/components/app/CourseVisuals";
import {
  EditableMarkdown,
  EditableText,
  EditSessionProvider,
  LazyCourseAdminActions,
  LazyCurriculumBoard,
  LazyEditBar,
  useCourseView,
  useEditSession,
} from "~/components/edit";
import { Markdown } from "~/components/Markdown";
import { cx, Spinner } from "~/components/ui";
import { useAuth } from "~/lib/auth";
import { catalogOutline, DOMAIN_TONE, domainName, formatTotal, type OutlineGroup } from "~/lib/courses";
import type { WithId } from "~/lib/firestore-hooks";
import { breadcrumbJsonLd, seo } from "~/lib/seo";

export const meta: Route.MetaFunction = ({ params }) => {
  const c = getCourse(params.slug ?? "");
  if (!c) return [{ title: "Formation" }];
  return seo({
    title: c.metaTitle,
    description: c.metaDescription,
    path: `/formations/${c.slug}`,
    jsonLd: [
      breadcrumbJsonLd([
        { name: "Formations", path: "/formations" },
        { name: c.title, path: `/formations/${c.slug}` },
      ]),
    ],
  });
};

/** Ce que la page affiche, quelle que soit la source (catalogue ou Firestore). */
interface Shown {
  title: string;
  subtitle: string;
  description: string;
  domain?: Course["domain"];
  level: CourseLevel;
  groups: OutlineGroup[];
}

export default function CoursePage() {
  const slug = useParams().slug ?? "";
  const view = useCourseView(slug);
  const snapshot = getCourse(slug);

  return (
    <EditSessionProvider courseId={slug} course={view.liveCourse} lessons={view.lessons} drafts={view.drafts} enabled={view.editing}>
      <CourseBody slug={slug} view={view} snapshot={snapshot} />
      {view.access.isStaff && !view.loading && view.liveCourse && (
        <Suspense fallback={null}>
          <LazyEditBar courseId={slug} status={view.liveCourse.status}>
            {view.editing && view.course && <LazyCourseAdminActions course={view.course as WithId<Course>} />}
          </LazyEditBar>
        </Suspense>
      )}
    </EditSessionProvider>
  );
}

function CourseBody({ slug, view, snapshot }: { slug: string; view: ReturnType<typeof useCourseView>; snapshot: ReturnType<typeof getCourse> }) {
  const session = useEditSession();
  const { user } = useAuth();

  const live = !view.loading && !!view.course;
  const shown: Shown | null = useMemo(() => {
    if (live) {
      const c = view.course!;
      const groups = (view.adminView ? view.allGroups : view.groups).map((g) => ({
        id: g.id,
        title: g.title,
        lessons: g.lessons.map((l) => ({ id: l.id, title: l.title, type: l.type, durationSec: l.durationSec, freePreview: l.freePreview, published: l.published })),
      }));
      return { title: c.title, subtitle: c.subtitle ?? "", description: c.description ?? "", domain: c.domain, level: c.level, groups };
    }
    // Catalogue intégré : pendant le chargement, ou si Firestore est injoignable.
    if (snapshot && (view.loading || view.error))
      return { title: snapshot.title, subtitle: snapshot.subtitle, description: snapshot.promise, domain: snapshot.domain, level: snapshot.level, groups: catalogOutline(snapshot) };
    return null;
  }, [live, view.course, view.groups, view.allGroups, view.adminView, view.loading, view.error, snapshot]);

  if (!shown) {
    if (view.loading)
      return (
        <main className="flex min-h-[60vh] items-center justify-center">
          <Spinner className="size-6 text-mute" />
        </main>
      );
    return (
      <main className="container-page flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight">Formation introuvable</h1>
        <Link to="/formations" className="text-accent hover:underline">
          Voir toutes les formations
        </Link>
      </main>
    );
  }

  const hasAccess = view.access.hasCourse(slug);
  const lessons = shown.groups.flatMap((g) => g.lessons).filter((l) => l.published || view.adminView);
  const totalSec = lessons.reduce((n, l) => n + l.durationSec, 0);
  const canOpen = (l: { freePreview: boolean }) => hasAccess || l.freePreview;
  const first = lessons.find((l) => canOpen(l) && l.published) ?? lessons.find((l) => canOpen(l));
  const lessonHref = (id: string) => `/app/formations/${slug}/${id}`;
  const tone = shown.domain ? DOMAIN_TONE[shown.domain] : DOMAIN_TONE.risques;
  const save = (field: "title" | "subtitle" | "description") => (value: string) => session!.commit([{ target: "course", op: "merge", data: { [field]: value } }]);
  let n = 0;

  return (
    <main className="pb-28">
      <section className={cx("bg-gradient-to-b to-transparent", tone.glow)}>
        <div className="container-page pt-12 pb-12 sm:pt-16">
          <nav aria-label="Fil d'Ariane" className="text-sm text-mute">
            <Link to="/formations" className="hover:text-fg">
              Formations
            </Link>
            <span aria-hidden> / </span>
            <span className="text-fg/80">{shown.title}</span>
          </nav>
          <p className="mt-8 flex flex-wrap items-center gap-2 text-xs font-semibold">
            {shown.domain && <span className={cx("rounded-full px-2.5 py-1", tone.bg, tone.text)}>{domainName(shown.domain)}</span>}
            <span className="rounded-full bg-white/5 px-2.5 py-1 text-mute">{LEVEL_LABEL[shown.level] ?? shown.level}</span>
          </p>
          <EditableText
            as="h1"
            className="mt-4 block max-w-4xl text-4xl leading-[1.05] font-extrabold tracking-tight text-fg sm:text-6xl"
            value={shown.title}
            label="Titre de la formation"
            required
            maxLength={140}
            onSave={save("title")}
          />
          {(shown.subtitle || session) && (
            <EditableText
              as="p"
              className="mt-5 block max-w-2xl text-lg text-mute"
              value={shown.subtitle}
              label="Sous-titre"
              placeholder="Ajouter un sous-titre…"
              maxLength={300}
              onSave={save("subtitle")}
            />
          )}
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            {first ? (
              <Link to={lessonHref(first.id)} className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-3 font-semibold text-canvas hover:bg-accent-strong">
                {hasAccess ? "Commencer" : "Regarder l'aperçu gratuit"}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            ) : (
              !user && (
                <Link to="/inscription" className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-3 font-semibold text-canvas hover:bg-accent-strong">
                  Créer un compte
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              )
            )}
            <p className="text-sm text-mute">
              {lessons.length} leçons{totalSec > 0 && ` · ${formatTotal(totalSec)}`}
            </p>
          </div>
        </div>
      </section>

      <div className="container-page grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section aria-label="Description">
          <EditableMarkdown value={shown.description} label="Description de la formation" placeholder="Décrivez la formation en quelques lignes…" onSave={save("description")}>
            {shown.description.trim() ? <Markdown className="prose-dark text-base">{shown.description}</Markdown> : undefined}
          </EditableMarkdown>
        </section>

        <section aria-labelledby="programme">
          <h2 id="programme" className="mb-5 text-sm font-semibold tracking-wide text-mute uppercase">
            Programme
          </h2>
          {session ? (
            <div className="light-sheet rounded-2xl p-4">
              <Suspense fallback={<Spinner />}>
                <LazyCurriculumBoard courseId={slug} modules={view.modules} lessons={view.lessons} />
              </Suspense>
            </div>
          ) : lessons.length === 0 ? (
            <p className="text-mute">Les leçons arrivent bientôt.</p>
          ) : (
            <div className="space-y-8">
              {shown.groups.map((g) => {
                const items = g.lessons.filter((l) => l.published || view.adminView);
                if (!items.length) return null;
                return (
                  <div key={g.id}>
                    <h3 className="mb-2 font-semibold text-fg">{g.title}</h3>
                    <ol className="divide-y divide-line/70 overflow-hidden rounded-xl ring-1 ring-line">
                      {items.map((l) => {
                        n++;
                        const open = canOpen(l);
                        const row = (
                          <>
                            <span className="w-7 shrink-0 font-mono text-xs text-mute">{String(n).padStart(2, "0")}</span>
                            <LessonTypeIcon type={l.type} className="size-4 shrink-0 text-mute" />
                            <span className={cx("min-w-0 flex-1 truncate", open ? "text-fg" : "text-mute")}>{l.title}</span>
                            {!l.published && <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[11px] font-semibold text-accent">Non publiée</span>}
                            {l.freePreview && !hasAccess && <span className="rounded bg-emerald-400/10 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">Gratuit</span>}
                            {l.durationSec > 0 && <span className="shrink-0 text-xs text-mute tabular-nums">{Math.max(1, Math.round(l.durationSec / 60))} min</span>}
                            {!open && <Lock className="size-3.5 shrink-0 text-mute" aria-label="Réservée" />}
                          </>
                        );
                        return (
                          <li key={l.id}>
                            {open ? (
                              <Link to={lessonHref(l.id)} className="flex items-center gap-3 bg-panel px-4 py-3 text-sm transition hover:bg-panel-2">
                                {row}
                              </Link>
                            ) : (
                              <div className="flex items-center gap-3 bg-panel px-4 py-3 text-sm">{row}</div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
