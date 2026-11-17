import { ArrowRight, Crown, MessagesSquare, PlayCircle, Sparkles } from "lucide-react";
import { collection, orderBy, query, where } from "firebase/firestore";
import { useMemo } from "react";
import { Link } from "react-router";
import { paths, type Course, type Lesson } from "@shared/models";
import { CourseCover, LEVEL_LABEL } from "~/components/app/CourseVisuals";
import { courseProductId, progressPercent, useAccess, useAllProgress, useReadableCourses } from "~/components/app/data";
import { PageError, PageLoading } from "~/components/app/PageState";
import { ProgressBar } from "~/components/app/ProgressBar";
import { MasteryCard, WeeklyGoalCard } from "~/components/app/ProgressionCards";
import { Badge, ButtonLink, Card, EmptyState, formatDate, formatDuration } from "~/components/ui";
import { useAuth } from "~/lib/auth";
import { useDocument, useQuery, type WithId } from "~/lib/firestore-hooks";
import { db } from "~/lib/firebase";
import { useStaffView } from "~/components/edit/mode";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Mes formations");

function greeting() {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? "Bonsoir" : "Bonjour";
}

export default function Dashboard() {
  const { user } = useAuth();
  const courses = useReadableCourses();
  const access = useAccess();
  const progress = useAllProgress();

  const progressById = useMemo(() => new Map(progress.data.map((p) => [p.id, p])), [progress.data]);
  const owned = courses.data.filter((c) => access.hasCourse(c.id));
  // Suggestions : uniquement le catalogue en vente (pas les formations masquées ou archivées).
  const others = courses.data.filter((c) => c.status === "published" && !access.hasCourse(c.id));

  // Dernière formation consultée (parmi celles encore accessibles).
  const last = useMemo(() => {
    const ownedIds = new Set(owned.map((c) => c.id));
    return [...progress.data]
      .filter((p) => p.lastLessonId && ownedIds.has(p.id))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0))[0];
  }, [progress.data, owned]);

  if (courses.loading || access.loading) return <PageLoading />;
  if (courses.error) return <PageError />;

  const firstName = (user?.displayName ?? "").split(" ")[0];
  const lastCourse = last ? courses.data.find((c) => c.id === last.id) : undefined;

  return (
    <main className="container-page space-y-10 py-8 sm:py-12">
      <header>
        <h1 className="font-display text-3xl font-semibold text-ink-900 sm:text-4xl">
          {greeting()}
          {firstName ? `, ${firstName}` : ""}
        </h1>
        <p className="mt-2 text-ink-600">Votre espace de formation. Avancez à votre rythme, une leçon après l'autre.</p>
      </header>

      {/* Phase 2 — éditeur : formations en brouillon, visibles par l'admin uniquement. */}
      <StaffDraftCourses isStaff={access.isStaff} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {last && lastCourse ? (
            <ContinueCard course={lastCourse} lessonId={last.lastLessonId!} percent={progressPercent(last.completedLessons?.length ?? 0, lastCourse.lessonCount)} />
          ) : (
            <Card className="flex h-full flex-col justify-center bg-gradient-to-br from-ink-900 to-ink-800 text-white ring-0">
              <p className="text-sm font-medium text-brand-300">Bienvenue</p>
              <p className="mt-1 font-display text-2xl font-semibold">Prêt à commencer ?</p>
              <p className="mt-2 text-sm text-ink-200">
                {owned.length ? "Choisissez une formation ci-dessous pour démarrer votre première leçon." : "Découvrez nos formations et lancez-vous dans les métiers de la finance."}
              </p>
            </Card>
          )}
        </div>
        <SubscriptionCard />
      </div>

      {/* Phase 3 — exercices : progression professionnelle */}
      {owned.length > 0 && (
        <section aria-label="Ma progression" className="grid gap-6 md:grid-cols-2">
          <WeeklyGoalCard progress={progress.data} />
          <MasteryCard />
        </section>
      )}

      <section aria-labelledby="mes-formations">
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 id="mes-formations" className="font-display text-2xl font-semibold">
            Mes formations
          </h2>
        </div>
        {owned.length === 0 ? (
          <EmptyState
            title="Vous n'avez pas encore de formation"
            description="Achetez une formation à l'unité ou passez à l'Accès total pour débloquer tout le catalogue."
            action={<ButtonLink to="/tarifs">Voir les offres</ButtonLink>}
          />
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {owned.map((c) => {
              const p = progressById.get(c.id);
              const pct = progressPercent(p?.completedLessons?.length ?? 0, c.lessonCount);
              return (
                <li key={c.id}>
                  <Link
                    to={`/app/formations/${c.id}`}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <CourseCover title={c.title} coverUrl={c.coverUrl} className="aspect-[16/9]" />
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center gap-2">
                        <Badge>{LEVEL_LABEL[c.level] ?? c.level}</Badge>
                        <span className="text-xs text-ink-500">
                          {c.lessonCount} leçons · {formatDuration(c.totalDurationSec)}
                        </span>
                      </div>
                      <h3 className="mt-3 font-semibold text-ink-900 group-hover:text-brand-700">{c.title}</h3>
                      <div className="mt-auto pt-5">
                        <div className="mb-1.5 flex justify-between text-xs text-ink-500">
                          <span>{pct === 100 ? "Terminée" : pct > 0 ? "En cours" : "À commencer"}</span>
                          <span className="font-semibold text-ink-700">{pct} %</span>
                        </div>
                        <ProgressBar value={pct} label={`Progression : ${c.title}`} />
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {others.length > 0 && (
        <section aria-labelledby="decouvrir">
          <div className="mb-4">
            <h2 id="decouvrir" className="font-display text-2xl font-semibold">
              Découvrir
            </h2>
            <p className="mt-1 text-sm text-ink-600">Élargissez vos compétences avec nos autres formations.</p>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((c) => (
              <DiscoverCard key={c.id} course={c} />
            ))}
          </ul>
        </section>
      )}

      <Card className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <MessagesSquare className="size-6" aria-hidden />
        </span>
        <div className="flex-1">
          <h2 className="font-semibold text-ink-900">Une question ? La communauté vous répond</h2>
          <p className="mt-1 text-sm text-ink-600">Échangez avec les autres apprenants et le formateur sur le forum.</p>
        </div>
        <ButtonLink to="/forum" variant="secondary">
          Aller au forum
        </ButtonLink>
      </Card>
    </main>
  );
}

function ContinueCard({ course, lessonId, percent }: { course: WithId<Course>; lessonId: string; percent: number }) {
  const { data: lesson } = useDocument<Lesson>(paths.lesson(course.id, lessonId));
  return (
    <Link
      to={`/app/formations/${course.id}/${lessonId}`}
      className="group flex h-full flex-col justify-between gap-6 rounded-2xl bg-gradient-to-br from-ink-900 via-ink-900 to-brand-900 p-6 text-white shadow-lg sm:flex-row sm:items-center"
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-brand-300">Reprendre là où vous en étiez</p>
        <p className="mt-1 font-display text-2xl font-semibold">{course.title}</p>
        {lesson && <p className="mt-1 truncate text-sm text-ink-200">{lesson.title}</p>}
        <div className="mt-4 flex max-w-sm items-center gap-3">
          <ProgressBar value={percent} className="bg-white/15" label={`Progression : ${course.title}`} />
          <span className="text-sm font-semibold">{percent} %</span>
        </div>
      </div>
      <span className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg bg-gold-400 px-5 py-2.5 text-sm font-semibold text-ink-950 transition group-hover:bg-gold-300 sm:self-center">
        <PlayCircle className="size-4" aria-hidden />
        Continuer
      </span>
    </Link>
  );
}

function SubscriptionCard() {
  const { subscription, hasAll } = useAccess();
  if (hasAll && subscription) {
    const end = subscription.currentPeriodEnd ? formatDate(subscription.currentPeriodEnd) : null;
    return (
      <Card className="flex flex-col">
        <div className="flex items-center gap-2 text-gold-600">
          <Crown className="size-5" aria-hidden />
          <span className="text-sm font-semibold">Accès total actif</span>
        </div>
        <p className="mt-3 text-sm text-ink-600">
          {subscription.source === "admin"
            ? "Accès offert par l'équipe pédagogique."
            : subscription.cancelAtPeriodEnd
              ? `Votre abonnement prendra fin le ${end}.`
              : end
                ? `Prochain renouvellement le ${end}.`
                : "Tout le catalogue est débloqué."}
        </p>
        <Link to="/app/compte#abonnement" className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-brand-700 hover:underline">
          Gérer mon abonnement <ArrowRight className="size-4" aria-hidden />
        </Link>
      </Card>
    );
  }
  return (
    <Card className="flex flex-col bg-gradient-to-br from-gold-300/30 to-white">
      <div className="flex items-center gap-2 text-gold-600">
        <Sparkles className="size-5" aria-hidden />
        <span className="text-sm font-semibold">Accès total</span>
      </div>
      <p className="mt-3 text-sm text-ink-700">
        {subscription && !subscription.active
          ? "Votre abonnement n'est plus actif. Réactivez-le pour retrouver tout le catalogue."
          : "Toutes les formations, présentes et à venir, avec un seul abonnement résiliable en 1 clic."}
      </p>
      <ButtonLink to="/tarifs" variant="gold" size="sm" className="mt-auto self-start">
        Voir les offres
      </ButtonLink>
    </Card>
  );
}

function DiscoverCard({ course }: { course: WithId<Course> }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-ink-100">
      <CourseCover title={course.title} coverUrl={course.coverUrl} className="aspect-[16/9]" />
      <div className="flex flex-1 flex-col p-5">
        <Badge className="self-start">{LEVEL_LABEL[course.level] ?? course.level}</Badge>
        <h3 className="mt-3 font-semibold text-ink-900">{course.title}</h3>
        <p className="mt-1 text-sm text-ink-600 line-clamp-2">{course.subtitle}</p>
        <div className="mt-auto flex flex-wrap gap-2 pt-5">
          <ButtonLink to={`/app/commande/${courseProductId(course.slug || course.id)}`} size="sm">
            Acheter
          </ButtonLink>
          <ButtonLink to={`/formations/${course.slug || course.id}`} size="sm" variant="secondary">
            Voir le programme
          </ButtonLink>
        </div>
      </div>
    </li>
  );
}

/** Phase 2 — éditeur : formations en brouillon (admin uniquement), à éditer directement sur leur page. */
function StaffDraftCourses({ isStaff }: { isStaff: boolean }) {
  const { adminView } = useStaffView(isStaff);
  const drafts = useQuery<Course>(() => (adminView ? query(collection(db(), paths.courses()), where("status", "==", "draft"), orderBy("order")) : null), [adminView]);
  if (!adminView || !drafts.data.length) return null;
  return (
    <section aria-labelledby="brouillons" className="rounded-2xl border border-dashed border-gold-400 bg-gold-300/10 p-5">
      <h2 id="brouillons" className="flex items-center gap-2 font-semibold text-ink-900">
        Formations en brouillon <Badge tone="gold">Visible par vous uniquement</Badge>
      </h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {drafts.data.map((c) => (
          <li key={c.id}>
            <Link to={`/app/formations/${c.id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-medium text-ink-800 ring-1 ring-ink-200 hover:ring-gold-400">
              {c.title}
              <ArrowRight className="size-3.5 text-ink-400" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
