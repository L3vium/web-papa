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
import { EyeOff, Hourglass, LayoutGrid, Lock, Play, ShoppingCart, SignalHigh, SignalLow, SignalMedium, UserPlus } from "lucide-react";
import { Suspense, useMemo } from "react";
import { Link, useParams } from "react-router";
import type { Route } from "./+types/course";
import { LEVEL_LABEL } from "~/components/app/CourseVisuals";
import { courseProductId } from "~/components/app/data";
import { CourseScreen, courseLook } from "~/components/courses/CourseArt";
import { CourseStats } from "~/components/courses/CourseGrid";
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

const LEVEL_ICON: Record<string, typeof SignalLow> = { debutant: SignalLow, intermediaire: SignalMedium, avance: SignalHigh };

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
    // Catalogue intégré : pendant le chargement ou si Firestore est injoignable. Une formation supprimée ou en
    // brouillon (absente ou lecture refusée) n'est plus affichée aux visiteurs.
    const unreachable = !!view.error && (view.error as { code?: string }).code !== "permission-denied";
    if (snapshot && (view.loading || unreachable))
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
        <h1 className="text-3xl font-black tracking-tight uppercase">Formation introuvable</h1>
        <Link to="/formations" title="Toutes les formations" className="flex size-12 items-center justify-center rounded-full bg-accent text-canvas hover:bg-accent-strong">
          <LayoutGrid aria-hidden className="size-5" />
          <span className="sr-only">Toutes les formations</span>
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
  const cta = "inline-flex items-center gap-2.5 rounded-full bg-accent px-7 py-3.5 text-sm font-black tracking-wide text-canvas uppercase transition hover:bg-accent-strong";
  const roundCta = "flex size-12 items-center justify-center rounded-full bg-accent text-canvas transition hover:bg-accent-strong";
  const Level = LEVEL_ICON[shown.level] ?? SignalMedium;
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
              <Link to={`/app/commande/${productId}`} className={cta} title="Acheter la formation">
                <ShoppingCart aria-hidden className="size-4" strokeWidth={2.5} />
                <span className="sr-only">Acheter · </span>
                {formatEur(offer!.amount)}
              </Link>
            )}
            {first ? (
              <Link
                to={lessonHref(first.id)}
                title={hasAccess ? "Commencer" : "Aperçu gratuit"}
                className={buyable ? "flex size-12 items-center justify-center rounded-full text-accent ring-2 ring-accent transition hover:bg-accent hover:text-canvas" : roundCta}
              >
                <Play aria-hidden className="size-5 translate-x-px" fill="currentColor" />
                <span className="sr-only">{hasAccess ? "Commencer" : "Aperçu gratuit"}</span>
              </Link>
            ) : (
              !user &&
              !buyable && (
                <Link to="/inscription" className={roundCta} title="Créer un compte">
                  <UserPlus aria-hidden className="size-5" />
                  <span className="sr-only">Créer un compte</span>
                </Link>
              )
            )}
            <div className="flex items-center gap-4 text-mute">
              <CourseStats lessons={lessons.length} seconds={totalSec} className="text-sm" />
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold" title={`Niveau : ${LEVEL_LABEL[shown.level] ?? shown.level}`}>
                <Level aria-hidden className="size-4" />
                <span className="sr-only">Niveau : {LEVEL_LABEL[shown.level] ?? shown.level}</span>
              </span>
            </div>
          </div>
        </div>
        <div aria-hidden className="hidden rounded-3xl p-4 lg:block" style={{ backgroundColor: look.bg }}>
          <CourseScreen slug={slug} domain={shown.domain} iconClass="size-24" />
        </div>
      </section>

      <div className="container-page">
        <section aria-labelledby="programme" className="max-w-4xl">
          <h2 id="programme" className="sr-only">
            Programme
          </h2>
          {session ? (
            <div className="light-sheet rounded-2xl p-4">
              <Suspense fallback={<Spinner />}>
                <LazyCurriculumBoard courseId={slug} modules={view.modules} lessons={view.lessons} />
              </Suspense>
            </div>
          ) : lessons.length === 0 ? (
            <p className="flex items-center gap-2 text-mute" title="Les leçons arrivent bientôt">
              <Hourglass aria-hidden className="size-5" />
              <span className="sr-only">Les leçons arrivent bientôt.</span>
            </p>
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
                            {!l.published && <EyeOff className="size-3.5 shrink-0 text-accent" aria-label="Non publiée" />}
                            {l.durationSec > 0 && <span className="shrink-0 text-xs text-mute tabular-nums">{Math.max(1, Math.round(l.durationSec / 60))}′</span>}
                            {open ? (
                              !hasAccess && <Play className="size-3.5 shrink-0 text-accent" fill="currentColor" aria-label="Aperçu gratuit" />
                            ) : (
                              <Lock className="size-3.5 shrink-0 text-mute" aria-label="Réservée" />
                            )}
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
