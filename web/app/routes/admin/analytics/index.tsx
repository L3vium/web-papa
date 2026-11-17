/**
 * Phase 4 — statistiques : /admin/statistiques — par formation : entonnoir, quiz, questions ratées, vidéos.
 * Lectures : stats/summary (1 doc) + quizStats / videoStats / leçons de la formation choisie.
 */
import { collection, doc, getDoc, orderBy, query, where } from "firebase/firestore";
import { ArrowRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  averageWatchedPct,
  completionRate,
  mergeVideoStats,
  mostMissedQuestions,
  quizPassRate,
  type VideoStatsLike,
} from "@shared/analytics";
import { paths, statsPaths, type Course, type Lesson, type Quiz, type QuizStatsDoc, type StatsSummary, type VideoStats } from "@shared/models";
import { errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useDocument, useQuery } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, EmptyState, Field, formatDuration, formatEur, Select, Spinner } from "~/components/ui";
import { PageHeader, Section, table } from "~/components/admin/ui";
import { fmtDay, fmtInt, fmtPct, fmtRatio, KpiCard } from "~/components/admin/analytics";

export const meta = () => privateMeta("Statistiques");

export default function AdminAnalytics() {
  const [params, setParams] = useSearchParams();
  const summary = useDocument<StatsSummary>(statsPaths.summary());
  const courses = useQuery<Course>(() => query(collection(db(), paths.courses()), orderBy("order")), []);

  const courseId = params.get("formation") ?? courses.data[0]?.id ?? "";
  const course = courses.data.find((c) => c.id === courseId);

  return (
    <>
      <PageHeader
        title="Statistiques"
        description="Entonnoir, quiz et audience vidéo par formation."
        actions={
          courses.data.length > 0 && (
            <div className="w-full sm:w-80">
              <Field label="Formation" htmlFor="stats-course">
                <Select id="stats-course" value={courseId} onChange={(e) => setParams({ formation: e.target.value }, { replace: true })}>
                  {courses.data.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                      {c.status !== "published" ? ` (${c.status})` : ""}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )
        }
      />

      {courses.loading ? (
        <Spinner />
      ) : courses.error ? (
        <Alert tone="error">{errorMessage(courses.error)}</Alert>
      ) : !course ? (
        <EmptyState title="Aucune formation" description="Créez une formation pour voir ses statistiques." />
      ) : (
        <CourseAnalytics key={course.id} courseId={course.id} course={course} summary={summary.data} summaryLoading={summary.loading} />
      )}
    </>
  );
}

function CourseAnalytics({ courseId, course, summary, summaryLoading }: { courseId: string; course: Course; summary: StatsSummary | null; summaryLoading: boolean }) {
  const lessons = useQuery<Lesson>(() => query(collection(db(), paths.lessons(courseId)), orderBy("order")), [courseId]);
  const quizStats = useQuery<QuizStatsDoc>(() => query(collection(db(), statsPaths.quizStats()), where("courseId", "==", courseId)), [courseId]);
  const videoStats = useQuery<VideoStats & { plays?: number }>(
    () => query(collection(db(), statsPaths.videoStats()), where("courseId", "==", courseId)),
    [courseId],
  );
  const lessonTitle = useMemo(() => new Map(lessons.data.map((l) => [l.id, l.title])), [lessons.data]);
  const lessonOrder = useMemo(() => new Map(lessons.data.map((l) => [l.id, l.order])), [lessons.data]);
  const cs = summary?.courses[courseId];

  return (
    <div className="space-y-6">
      <Section
        title="Entonnoir de la formation"
        description={summary ? `Agrégat du ${fmtDay(summary.asOf, true)} · ${fmtInt(course.lessonCount)} leçons` : undefined}
      >
        {summaryLoading ? (
          <Spinner />
        ) : !cs || !summary ? (
          <EmptyState title="Pas encore de données consolidées" description="Lancez « Recalculer » depuis la vue d'ensemble." />
        ) : (
          <>
            <Funnel
              steps={[
                { label: "Accès", value: cs.buyers + summary.totals.activeSubscriptions, hint: `${fmtInt(cs.buyers)} achats · ${fmtInt(summary.totals.activeSubscriptions)} abonnés` },
                { label: "Commencé", value: cs.started },
                { label: "50 % des leçons", value: cs.reached50 },
                { label: "Terminé", value: cs.completed },
              ]}
            />
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              <KpiCard label="CA cumulé" value={formatEur(cs.revenueCents)} />
              <KpiCard label="Achats actifs" value={fmtInt(cs.buyers)} />
              <KpiCard label="Taux d'achèvement" value={fmtRatio(cs.started ? cs.completed / cs.started : null)} hint="terminé / commencé" />
              <KpiCard label="Réussite moyenne aux quiz" value={fmtRatio(cs.quizPassRate)} hint={`${fmtInt(cs.quizAttempts)} tentatives`} />
            </div>
          </>
        )}
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Taux de réussite des quiz" description="Données en temps réel">
          {quizStats.loading ? (
            <Spinner />
          ) : quizStats.error ? (
            <Alert tone="error">{errorMessage(quizStats.error)}</Alert>
          ) : quizStats.data.length === 0 ? (
            <EmptyState title="Aucune tentative de quiz" />
          ) : (
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>Leçon</th>
                    <th className={`${table.th} text-right`}>Tentatives</th>
                    <th className={`${table.th} text-right`}>Réussites</th>
                    <th className={`${table.th} w-40`}>Taux</th>
                  </tr>
                </thead>
                <tbody>
                  {[...quizStats.data]
                    .sort((a, b) => (lessonOrder.get(a.lessonId) ?? 0) - (lessonOrder.get(b.lessonId) ?? 0))
                    .map((q) => {
                      const rate = quizPassRate(q);
                      return (
                        <tr key={q.id}>
                          <td className={`${table.td} font-medium`}>{lessonTitle.get(q.lessonId) ?? q.lessonId}</td>
                          <td className={`${table.td} text-right tabular-nums`}>{fmtInt(q.attempts)}</td>
                          <td className={`${table.td} text-right tabular-nums`}>{fmtInt(q.passes)}</td>
                          <td className={table.td}>
                            <RateBar value={rate} />
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <MissedQuestions courseId={courseId} docs={quizStats.data} lessonTitle={lessonTitle} loading={quizStats.loading} />
      </div>

      <Section title="Vidéos" description="Audience cumulée depuis la mise en ligne">
        {videoStats.loading ? (
          <Spinner />
        ) : videoStats.error ? (
          <Alert tone="error">{errorMessage(videoStats.error)}</Alert>
        ) : videoStats.data.length === 0 ? (
          <EmptyState title="Aucune audience vidéo enregistrée" />
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>Leçon</th>
                  <th className={`${table.th} text-right`}>Durée</th>
                  <th className={`${table.th} text-right`}>Vues</th>
                  <th className={`${table.th} text-right`}>Spectateurs uniques</th>
                  <th className={`${table.th} text-right`}>% moyen regardé</th>
                  <th className={`${table.th} text-right`}>Complétion</th>
                  <th className={table.th}>
                    <span className="sr-only">Détail</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...videoStats.data]
                  .sort((a, b) => (lessonOrder.get(a.lessonId) ?? 0) - (lessonOrder.get(b.lessonId) ?? 0))
                  .map((v) => {
                    const m = mergeVideoStats([v as VideoStatsLike], v.durationSec);
                    const title = lessonTitle.get(v.lessonId) ?? v.lessonId;
                    return (
                      <tr key={v.id}>
                        <td className={`${table.td} font-medium`}>{title}</td>
                        <td className={`${table.td} text-right tabular-nums`}>{formatDuration(v.durationSec)}</td>
                        <td className={`${table.td} text-right tabular-nums`}>{fmtInt(m.plays ?? m.uniqueViewers)}</td>
                        <td className={`${table.td} text-right tabular-nums`}>{fmtInt(m.uniqueViewers)}</td>
                        <td className={`${table.td} text-right tabular-nums`}>{fmtPct(averageWatchedPct(m))}</td>
                        <td className={`${table.td} text-right tabular-nums`}>{fmtPct(completionRate(m))}</td>
                        <td className={`${table.td} text-right`}>
                          <Link
                            to={`/admin/statistiques/${encodeURIComponent(courseId)}/${encodeURIComponent(v.lessonId)}`}
                            className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline"
                            aria-label={`Courbe d'attention : ${title}`}
                          >
                            Courbe
                            <ArrowRight className="size-3.5" aria-hidden />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

/** Entonnoir en barres horizontales (HTML : lisible, accessible, sans dépendance). */
function Funnel({ steps }: { steps: { label: string; value: number; hint?: string }[] }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <ol className="space-y-3" aria-label="Entonnoir de la formation">
      {steps.map((s, i) => {
        const prev = i > 0 ? steps[i - 1].value : null;
        const ofPrev = prev ? s.value / prev : null;
        return (
          <li key={s.label} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 sm:grid-cols-[10rem_1fr_9rem]">
            <div>
              <p className="text-sm font-medium text-ink-800">{s.label}</p>
              {s.hint && <p className="text-xs text-ink-500">{s.hint}</p>}
            </div>
            <div className="h-7 rounded-md bg-ink-50">
              <div
                className="flex h-full items-center rounded-md bg-brand-600 px-2 text-xs font-semibold text-white tabular-nums"
                style={{ width: `${Math.max(2, (s.value / max) * 100)}%`, opacity: 1 - i * 0.15 }}
              >
                {s.value > 0 && fmtInt(s.value)}
              </div>
            </div>
            <p className="col-span-2 text-xs text-ink-600 sm:col-span-1 sm:text-right">
              <span className="sr-only">{fmtInt(s.value)} élèves. </span>
              {ofPrev === null ? "point de départ" : `${fmtRatio(ofPrev)} de l'étape précédente`}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function RateBar({ value }: { value: number | null }) {
  if (value === null) return <span className="text-ink-500">—</span>;
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100" aria-hidden>
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${value * 100}%` }} />
      </div>
      <span className="w-12 text-right text-sm tabular-nums">{fmtRatio(value)}</span>
    </div>
  );
}

function MissedQuestions({
  courseId,
  docs,
  lessonTitle,
  loading,
}: {
  courseId: string;
  docs: QuizStatsDoc[];
  lessonTitle: Map<string, string>;
  loading: boolean;
}) {
  const missed = useMemo(() => mostMissedQuestions(docs, { minAttempts: 5, limit: 10 }), [docs]);
  const lessonIds = useMemo(() => [...new Set(missed.map((m) => m.lessonId))].sort().join(","), [missed]);
  const [prompts, setPrompts] = useState<Record<string, string>>({});

  // Énoncés des questions (≤ 10 leçons) : lecture ponctuelle des quiz concernés.
  useEffect(() => {
    if (!lessonIds) return;
    let cancelled = false;
    void Promise.all(
      lessonIds.split(",").map(async (l) => {
        const snap = await getDoc(doc(db(), paths.quiz(courseId, l))).catch(() => null);
        const quiz = snap?.data() as Quiz | undefined;
        return (quiz?.questions ?? []).map((q) => [`${l}/${q.id}`, q.prompt] as const);
      }),
    ).then((entries) => !cancelled && setPrompts(Object.fromEntries(entries.flat())));
    return () => {
      cancelled = true;
    };
  }, [courseId, lessonIds]);

  return (
    <Section title="Questions les plus ratées" description="Au moins 5 réponses · taux d'erreur décroissant">
      {loading ? (
        <Spinner />
      ) : missed.length === 0 ? (
        <EmptyState title="Pas assez de réponses pour l'instant" />
      ) : (
        <ol className="divide-y divide-ink-50">
          {missed.map((m) => (
            <li key={`${m.lessonId}/${m.questionId}`} className="flex items-start justify-between gap-4 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink-900">{prompts[`${m.lessonId}/${m.questionId}`] ?? `Question ${m.questionId}`}</p>
                <p className="text-xs text-ink-500">
                  {lessonTitle.get(m.lessonId) ?? m.lessonId} · {fmtInt(m.attempts)} réponses
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-red-700">{fmtRatio(m.errorRate)} d'erreurs</span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
