/**
 * Page d'une formation (publique) : titre, description courte, programme numéroté.
 *
 * Rendu immédiat (et pré-rendu HTML) depuis le catalogue intégré, puis données Firestore en direct.
 * Pour un admin, c'est aussi l'éditeur : barre flottante « Mode édition » (titre, sous-titre et description
 * modifiables en place, programme modifiable, statut, pôle, niveau, suppression) et « Voir comme apprenant »
 * pour masquer toute l'interface d'administration.
 */
import { catalogProduct, getCourse } from "@shared/catalog";
import { paths, type Course, type CourseLevel, type Product } from "@shared/models";
import { Lock } from "lucide-react";
import { Suspense, useMemo } from "react";
import { Link, useParams } from "react-router";
import type { Route } from "./+types/course";
import { LEVEL_LABEL } from "~/components/app/CourseVisuals";
import { courseProductId } from "~/components/app/data";
import { CourseScreen, courseLook } from "~/components/courses/CourseArt";
import {
  EditableText,
  EditSessionProvider,
  LazyCourseAdminActions,
  LazyCurriculumBoard,
  LazyEditBar,
  useCourseView,
  useEditSession,
} from "~/components/edit";
import { cx, formatEur, Spinner } from "~/components/ui";
import { useAuth } from "~/lib/auth";
import { catalogOutline, formatTotal, type OutlineGroup } from "~/lib/courses";
import { useDocument, type WithId } from "~/lib/firestore-hooks";
import { breadcrumbJsonLd, courseJsonLd, seo } from "~/lib/seo";

export const meta: Route.MetaFunction = ({ params }) => {
  const c = getCourse(params.slug ?? "");
  if (!c) return [{ title: "Formation" }];
  return seo({
    title: c.metaTitle,
    description: c.metaDescription,
    path: `/formations/${c.slug}`,
    jsonLd: [
      ...courseJsonLd({ course: c, priceEur: 0, purchasable: false }),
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
  const productId = courseProductId(slug);
  const product = useDocument<Product>(slug ? paths.product(productId) : null);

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
    // Catalogue intégré : pendant le chargement, si Firestore est injoignable (hors ligne) ou refuse la lecture.
    if (snapshot)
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
  // Vente à l'unité : products/course-{slug} (/admin/tarifs), sinon prix du catalogue (produit Stripe créé au 1er achat).
  const offer = product.data ?? (product.loading ? null : catalogProduct(productId));
  const buyable = !hasAccess && !view.adminView && offer?.active === true && offer.kind === "course";
  const look = courseLook(slug, shown.domain);
  const save = (field: "title" | "subtitle") => (value: string) => session!.commit([{ target: "course", op: "merge", data: { [field]: value } }]);
  const cta = "inline-block rounded-full bg-accent px-7 py-3.5 text-sm font-black tracking-wide text-canvas uppercase transition hover:bg-accent-strong";
  let n = 0;

  return (
    <main className="pb-28">
      <section className="container-page grid items-center gap-10 pt-14 pb-16 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
        <div>
          <EditableText
            as="h1"
            className="block text-4xl leading-[1] font-black tracking-tight uppercase sm:text-5xl"
            value={shown.title}
            label="Titre de la formation"
            required
            maxLength={140}
            onSave={save("title")}
          />
          {(shown.subtitle || session) && (
            <EditableText
              as="p"
              className="mt-5 block max-w-xl text-lg text-mute"
              value={shown.subtitle}
              label="Sous-titre"
              placeholder="Ajouter un sous-titre…"
              maxLength={300}
              onSave={save("subtitle")}
            />
          )}
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            {buyable && (
              <Link to={`/app/commande/${productId}`} className={cta}>
                Acheter · {formatEur(offer!.amount)}
              </Link>
            )}
            {buyable && first ? (
              <Link to={lessonHref(first.id)} className="text-sm font-black tracking-wide text-accent uppercase hover:text-accent-strong">
                Aperçu gratuit
              </Link>
            ) : buyable ? null : first ? (
              <Link to={lessonHref(first.id)} className={cta}>
                {hasAccess ? "Commencer" : "Aperçu gratuit"}
              </Link>
            ) : (
              !user && (
                <Link to="/inscription" className={cta}>
                  Créer un compte
                </Link>
              )
            )}
            <p className="text-sm font-semibold text-mute">
              {lessons.length} leçons{totalSec > 0 && ` · ${formatTotal(totalSec)}`} · {LEVEL_LABEL[shown.level] ?? shown.level}
            </p>
          </div>
        </div>
        <div aria-hidden className="hidden rounded-3xl p-4 lg:block" style={{ backgroundColor: look.bg }}>
          <CourseScreen slug={slug} domain={shown.domain} iconClass="size-24" />
        </div>
      </section>

      <div className="container-page">
        <section aria-labelledby="programme" className="max-w-4xl">
          <h2 id="programme" className="mb-6 text-2xl font-black tracking-tight uppercase">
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
                    <h3 className="mb-3 text-xs font-bold tracking-widest text-mute uppercase">{g.title}</h3>
                    <ol className="divide-y divide-line overflow-hidden rounded-2xl bg-panel">
                      {items.map((l) => {
                        n++;
                        const open = canOpen(l);
                        const row = (
                          <>
                            <span className="w-7 shrink-0 text-xs font-bold text-mute tabular-nums">{String(n).padStart(2, "0")}</span>
                            <span className={cx("min-w-0 flex-1 truncate", open ? "text-fg" : "text-mute")}>{l.title}</span>
                            {!l.published && <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[11px] font-semibold text-accent">Non publiée</span>}
                            {l.freePreview && !hasAccess && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-black text-canvas uppercase">Gratuit</span>}
                            {l.durationSec > 0 && <span className="shrink-0 text-xs text-mute tabular-nums">{Math.max(1, Math.round(l.durationSec / 60))} min</span>}
                            {!open && <Lock className="size-3.5 shrink-0 text-mute" aria-label="Réservée" />}
                          </>
                        );
                        return (
                          <li key={l.id}>
                            {open ? (
                              <Link to={lessonHref(l.id)} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-panel-2">
                                {row}
                              </Link>
                            ) : (
                              <div className="flex items-center gap-3 px-5 py-3.5">{row}</div>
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
