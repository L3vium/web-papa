import { ChevronLeft, Clock, Layers, PlayCircle } from "lucide-react";
import { useMemo } from "react";
import { Link, useParams } from "react-router";
import { CertificateCard } from "~/components/app/CertificateCard";
import { CourseOutline } from "~/components/app/CourseOutline";
import { CourseReviews } from "~/components/app/CourseReviews";
import { LEVEL_LABEL } from "~/components/app/CourseVisuals";
import { isValidId, progressPercent, useAccess, useCourseOutline, useProgress } from "~/components/app/data";
import { PageError, PageLoading, PageNotFound } from "~/components/app/PageState";
import { ProgressBar } from "~/components/app/ProgressBar";
import { isLessonUnlocked } from "~/components/app/progression";
import { PurchaseCta } from "~/components/app/PurchaseCta";
import { Badge, ButtonLink, EmptyState, formatDuration } from "~/components/ui";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Formation");

export default function AppCourse() {
  const params = useParams();
  const courseId = isValidId(params.courseId) ? params.courseId : null;
  const outline = useCourseOutline(courseId);
  const access = useAccess();
  const progress = useProgress(courseId);

  const completed = useMemo(() => new Set(progress.data?.completedLessons ?? []), [progress.data]);
  const ordered = useMemo(() => outline.groups.flatMap((g) => g.lessons), [outline.groups]);

  if (!courseId) return <PageNotFound title="Formation introuvable" action={<ButtonLink to="/app">Retour à mes formations</ButtonLink>} />;
  if (outline.loading || access.loading) return <PageLoading />;
  if (!outline.course)
    return (
      <PageNotFound
        title="Formation introuvable"
        description="Cette formation n'existe pas ou n'est plus disponible."
        action={<ButtonLink to="/app">Retour à mes formations</ButtonLink>}
      />
    );
  if (outline.error) return <PageError />;

  const course = outline.course;
  const hasAccess = access.hasCourse(courseId);
  const total = course.lessonCount || ordered.length;
  const pct = progressPercent(completed.size, total);

  // Prochaine leçon : dernière consultée si non terminée, sinon première non terminée accessible.
  // Phase 3 — exercices : en parcours séquentiel, « Continuer » ne propose qu'une leçon débloquée.
  const unlocked = (lessonId: string) =>
    isLessonUnlocked({ sequential: course.sequential, groups: outline.groups, completed, lessonId, bypass: access.isStaff });
  const accessible = ordered.filter((l) => (hasAccess || l.freePreview) && (!hasAccess || unlocked(l.id)));
  const allDone = ordered.length > 0 && ordered.every((l) => completed.has(l.id));
  // Avis : apprenants inscrits (achat ou abonnement) ayant terminé au moins une leçon publiée.
  const canReview = (access.ownsCourse(courseId) || access.hasAll) && ordered.some((l) => completed.has(l.id));
  const lastId = progress.data?.lastLessonId;
  const next =
    (lastId && !completed.has(lastId) && accessible.find((l) => l.id === lastId)) ||
    accessible.find((l) => !completed.has(l.id)) ||
    accessible[0];

  return (
    <main className="pb-16">
      <div className="bg-ink-900 text-white">
        <div className="container-page py-8 sm:py-12">
          <Link to="/app" className="inline-flex items-center gap-1 text-sm text-ink-300 hover:text-white">
            <ChevronLeft className="size-4" aria-hidden />
            Mes formations
          </Link>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge tone="gold">{LEVEL_LABEL[course.level] ?? course.level}</Badge>
            {!hasAccess && <Badge tone="dark" className="bg-white/10">Non débloquée</Badge>}
            {course.sequential && <Badge tone="dark" className="bg-white/10">Parcours séquentiel</Badge>}
          </div>
          <h1 className="mt-3 max-w-3xl font-display text-3xl font-semibold sm:text-4xl">{course.title}</h1>
          {course.subtitle && <p className="mt-3 max-w-2xl text-ink-200">{course.subtitle}</p>}
          <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-200">
            <div className="flex items-center gap-1.5">
              <dt className="sr-only">Leçons</dt>
              <Layers className="size-4" aria-hidden />
              <dd>{total} leçons</dd>
            </div>
            {course.totalDurationSec > 0 && (
              <div className="flex items-center gap-1.5">
                <dt className="sr-only">Durée</dt>
                <Clock className="size-4" aria-hidden />
                <dd>{formatDuration(course.totalDurationSec)}</dd>
              </div>
            )}
          </dl>

          {hasAccess && (
            <div className="mt-6 flex max-w-xl flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex-1">
                <div className="mb-1.5 flex justify-between text-xs text-ink-300">
                  <span>Votre progression</span>
                  <span className="font-semibold text-white">
                    {completed.size}/{total} · {pct} %
                  </span>
                </div>
                <ProgressBar value={pct} className="bg-white/15" />
              </div>
              {next && (
                <ButtonLink to={`/app/formations/${courseId}/${next.id}`} variant="gold">
                  <PlayCircle className="size-4" aria-hidden />
                  {completed.size === 0 ? "Commencer" : pct === 100 ? "Revoir" : "Continuer"}
                </ButtonLink>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="container-page mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="programme">
          <h2 id="programme" className="mb-4 font-display text-2xl font-semibold">
            Programme
          </h2>
          {outline.groups.length === 0 ? (
            <EmptyState title="Contenu bientôt disponible" description="Les leçons de cette formation sont en cours de préparation." />
          ) : (
            <CourseOutline
              courseId={courseId}
              groups={outline.groups}
              completed={completed}
              hasAccess={hasAccess}
              sequential={course.sequential}
              bypassSequence={access.isStaff}
            />
          )}
          <div className="mt-12">
            <CourseReviews courseId={courseId} course={course} canReview={canReview} isStaff={access.isStaff} />
          </div>
        </section>
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          {!hasAccess && <PurchaseCta courseId={courseId} courseTitle={course.title} />}
          {!hasAccess && accessible.length > 0 && (
            <p className="text-sm text-ink-600">
              Certaines leçons sont en <strong>aperçu gratuit</strong> : profitez-en pour découvrir la formation.
            </p>
          )}
          {hasAccess && <CertificateCard courseId={courseId} eligible={allDone} />}
          {hasAccess && (
            <div className="rounded-2xl bg-white p-5 text-sm text-ink-600 ring-1 ring-ink-100">
              <p className="font-semibold text-ink-900">Besoin d'aide ?</p>
              <p className="mt-1">Posez vos questions sur le forum : la communauté et le formateur vous répondent.</p>
              <Link to={`/forum/nouveau?courseId=${encodeURIComponent(courseId)}`} className="mt-3 inline-block font-semibold text-brand-700 hover:underline">
                Poser une question
              </Link>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
