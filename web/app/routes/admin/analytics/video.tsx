/**
 * Phase 4 — statistiques : /admin/statistiques/:courseId/:lessonId — audience détaillée d'une vidéo.
 * Courbe d'attention (spectateurs encore présents), carte de chaleur des revisionnages, repères de slides,
 * slides les plus revues. Clic sur la courbe = ouverture de la leçon à cet instant (?t=).
 */
import { collection, documentId, getDocs, query, where } from "firebase/firestore";
import { ExternalLink } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import {
  attentionCurve,
  averageWatchedPct,
  completionRate,
  formatTimecode,
  mergeVideoStats,
  rankSlidesByRewatch,
  slideWindows,
  type MergedVideoStats,
  type VideoStatsLike,
} from "@shared/analytics";
import { paths, statsPaths, WATCH_BUCKET_SEC, type Course, type Lesson, type SlideCue, type VideoStats } from "@shared/models";
import { errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useDocument, useQuery } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, EmptyState, Spinner } from "~/components/ui";
import { PageHeader, Section, table } from "~/components/admin/ui";
import {
  addDaysKey,
  DataTableDetails,
  fmtInt,
  fmtPct,
  KpiCard,
  lessonPlayerUrl,
  parisDay,
  PeriodPicker,
} from "~/components/admin/analytics";
import { Chart } from "~/components/admin/charts/Chart";
import { attentionOption } from "~/components/admin/charts/options";

export const meta = () => privateMeta("Audience vidéo");

type Range = "all" | "7" | "30" | "90";
const RANGES: { id: Range; label: string }[] = [
  { id: "all", label: "Depuis le début" },
  { id: "90", label: "90 jours" },
  { id: "30", label: "30 jours" },
  { id: "7", label: "7 jours" },
];

type StatsDoc = VideoStats & { plays?: number };

export default function AdminVideoAnalytics() {
  const { courseId = "", lessonId = "" } = useParams();
  const course = useDocument<Course>(paths.course(courseId));
  const lesson = useDocument<Lesson>(paths.lesson(courseId, lessonId));
  const statsDocs = useQuery<StatsDoc>(
    () => query(collection(db(), statsPaths.videoStats()), where("courseId", "==", courseId), where("lessonId", "==", lessonId)),
    [courseId, lessonId],
  );
  // Vidéo actuelle de la leçon si elle a des statistiques, sinon la première trouvée pour cette leçon.
  const stats = statsDocs.data.find((d) => d.id === lesson.data?.videoId) ?? statsDocs.data[0] ?? null;

  const back = { to: `/admin/statistiques?formation=${encodeURIComponent(courseId)}`, label: course.data?.title ?? "Statistiques" };
  const loading = lesson.loading || statsDocs.loading;

  return (
    <>
      <PageHeader title={lesson.data?.title ?? "Audience vidéo"} description="Courbe d'attention, revisionnages et repères de slides." back={back} />
      {loading ? (
        <Spinner />
      ) : statsDocs.error ? (
        <Alert tone="error">{errorMessage(statsDocs.error)}</Alert>
      ) : !stats ? (
        <EmptyState title="Aucune audience enregistrée pour cette leçon" description="Les statistiques apparaissent dès les premiers visionnages." />
      ) : (
        <VideoAnalytics courseId={courseId} lessonId={lessonId} stats={stats} cues={lesson.data?.cues} lessonDurationSec={lesson.data?.durationSec} />
      )}
    </>
  );
}

function VideoAnalytics({
  courseId,
  lessonId,
  stats,
  cues,
  lessonDurationSec,
}: {
  courseId: string;
  lessonId: string;
  stats: StatsDoc & { id: string };
  cues?: SlideCue[];
  lessonDurationSec?: number;
}) {
  const [range, setRange] = useState<Range>("all");
  const [days, setDays] = useState<{ loading: boolean; error: string | null; docs: VideoStatsLike[] }>({ loading: false, error: null, docs: [] });
  const durationSec = stats.durationSec || lessonDurationSec || 0;

  // Période : somme des documents videoStats/{id}/days/{jour} (au plus 90 lectures, ponctuelles).
  useEffect(() => {
    if (range === "all") return;
    let cancelled = false;
    const today = parisDay();
    const from = addDaysKey(today, -(Number(range) - 1));
    setDays({ loading: true, error: null, docs: [] });
    getDocs(query(collection(db(), statsPaths.videoStatsDays(stats.id)), where(documentId(), ">=", from), where(documentId(), "<=", today)))
      .then((snap) => !cancelled && setDays({ loading: false, error: null, docs: snap.docs.map((d) => d.data() as VideoStatsLike) }))
      .catch((err) => !cancelled && setDays({ loading: false, error: errorMessage(err), docs: [] }));
    return () => {
      cancelled = true;
    };
  }, [range, stats.id]);

  const merged = useMemo(
    () => mergeVideoStats(range === "all" ? [stats] : days.docs, durationSec),
    [range, stats, days.docs, durationSec],
  );

  const openAt = (sec: number) => window.open(lessonPlayerUrl(courseId, lessonId, sec), "_blank", "noopener");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodPicker label="Période" value={range} onChange={setRange} options={RANGES} />
        <a
          href={lessonPlayerUrl(courseId, lessonId)}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"
        >
          Ouvrir la leçon
          <ExternalLink className="size-3.5" aria-hidden />
          <span className="sr-only">(nouvel onglet)</span>
        </a>
      </div>

      {days.error && <Alert tone="error">{days.error}</Alert>}
      {range !== "all" && days.loading ? (
        <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <KpiCard label="Vues" value={fmtInt(merged.plays ?? merged.uniqueViewers)} hint={merged.plays == null ? "spectateurs (lectures non comptées)" : undefined} />
            <KpiCard label="Spectateurs uniques" value={fmtInt(merged.uniqueViewers)} />
            <KpiCard label="% moyen regardé" value={fmtPct(averageWatchedPct(merged))} />
            <KpiCard label="Complétion" value={fmtPct(completionRate(merged))} hint={`${fmtInt(merged.completions)} élèves`} />
            <KpiCard label="Temps visionné" value={formatHours(merged.watchedSec)} />
          </div>

          {merged.uniqueViewers === 0 && Math.max(0, ...merged.viewers) === 0 ? (
            <EmptyState title="Aucun visionnage sur cette période" />
          ) : (
            <>
              <AttentionSection merged={merged} cues={cues} onOpenAt={openAt} />
              <SlidesSection merged={merged} cues={cues} courseId={courseId} lessonId={lessonId} />
            </>
          )}
        </>
      )}
    </div>
  );
}

const formatHours = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? `${h.toLocaleString("fr-FR")} h ${m.toString().padStart(2, "0")}` : `${m} min`;
};

function AttentionSection({ merged, cues, onOpenAt }: { merged: MergedVideoStats; cues?: SlideCue[]; onOpenAt: (sec: number) => void }) {
  const curve = useMemo(() => attentionCurve(merged), [merged]);
  const windows = useMemo(() => slideWindows(cues, merged.durationSec), [cues, merged.durationSec]);

  const summary = useMemo(() => {
    const at = (pct: number) => curve.findIndex((v) => v < pct);
    const half = at(50);
    const maxRw = Math.max(0, ...merged.rewatches);
    const peak = merged.rewatches.indexOf(maxRw);
    return [
      `Courbe d'attention sur ${formatTimecode(merged.durationSec)}.`,
      half >= 0 ? `La moitié des spectateurs est partie à ${formatTimecode(half * WATCH_BUCKET_SEC)}.` : "Plus de la moitié des spectateurs regardent jusqu'à la fin.",
      `${curve[curve.length - 1]?.toLocaleString("fr-FR") ?? 0} % sont encore présents à la fin.`,
      maxRw > 0 ? `Pic de revisionnage à ${formatTimecode(peak * WATCH_BUCKET_SEC)} (${maxRw} revisionnages).` : "",
      windows.length ? `${new Set(windows.map((w) => w.slide)).size} slides repérées.` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }, [curve, merged, windows]);

  const option = useMemo(() => attentionOption(merged, curve, windows), [merged, curve, windows]);

  return (
    <Section
      title="Courbe d'attention et revisionnages"
      description="Haut : % des spectateurs encore présents · bas : intensité des revisionnages (tranches de 5 s)"
    >
      <Chart option={option} height={380} ariaLabel={summary} onAxisClick={(idx) => onOpenAt(Math.max(0, Math.round(idx)) * WATCH_BUCKET_SEC)} />
      <p className="mt-2 text-xs text-ink-500">
        Cliquez sur le graphique pour ouvrir la leçon à cet instant (nouvel onglet). Les lignes verticales marquent les changements de slide.
      </p>
      {!windows.length && <p className="mt-1 text-xs text-ink-500">Cette leçon n'a pas de synchronisation de slides : aucun repère affiché.</p>}
      <DataTableDetails summary="Afficher les données de la courbe (tableau)">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-ink-500">
              <th className="py-1.5">Instant</th>
              <th className="py-1.5 text-right">Spectateurs présents</th>
              <th className="py-1.5 text-right">Spectateurs</th>
              <th className="py-1.5 text-right">Revisionnages</th>
            </tr>
          </thead>
          <tbody>
            {curve.map((pct, i) => (
              <tr key={i} className="border-t border-ink-50">
                <td className="py-1 tabular-nums">{formatTimecode(i * WATCH_BUCKET_SEC)}</td>
                <td className="py-1 text-right tabular-nums">{fmtPct(pct, 1)}</td>
                <td className="py-1 text-right tabular-nums">{fmtInt(merged.viewers[i])}</td>
                <td className="py-1 text-right tabular-nums">{fmtInt(merged.rewatches[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableDetails>
    </Section>
  );
}

function SlidesSection({ merged, cues, courseId, lessonId }: { merged: MergedVideoStats; cues?: SlideCue[]; courseId: string; lessonId: string }) {
  const ranking = useMemo(() => rankSlidesByRewatch(merged.rewatches, cues, merged.durationSec), [merged, cues]);
  const firstStart = useMemo(() => {
    const map = new Map<number, number>();
    for (const w of slideWindows(cues, merged.durationSec)) if (!map.has(w.slide)) map.set(w.slide, w.start);
    return map;
  }, [cues, merged.durationSec]);

  if (!ranking.length) return null;
  const top = ranking[0];
  const ratioText = (r: number | null) => {
    if (r === null) return "—";
    const v = r.toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    if (r >= 1.05) return `${v}× plus revue`;
    if (r <= 0.95) return `${v}× (moins revue)`;
    return "dans la moyenne";
  };

  return (
    <Section title="Slides les plus revues" description="Revisionnages par seconde d'affichage, comparés à la moyenne de la vidéo">
      {top.ratio !== null && top.ratio >= 1.5 && (
        <Alert tone="info" className="mb-4">
          La slide {top.slide + 1} est revue {top.ratio.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} fois plus que la moyenne de la vidéo :
          un passage à clarifier ou un contenu de référence très consulté.
        </Alert>
      )}
      <div className={table.wrap}>
        <table className={table.table}>
          <thead>
            <tr>
              <th className={table.th}>Rang</th>
              <th className={table.th}>Slide</th>
              <th className={`${table.th} text-right`}>À l'écran</th>
              <th className={`${table.th} text-right`}>Revisionnages</th>
              <th className={`${table.th} text-right`}>Par minute</th>
              <th className={table.th}>Comparaison</th>
              <th className={table.th}>
                <span className="sr-only">Ouvrir</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((s, i) => (
              <tr key={s.slide}>
                <td className={`${table.td} tabular-nums text-ink-500`}>{i + 1}</td>
                <td className={`${table.td} font-medium`}>Slide {s.slide + 1}</td>
                <td className={`${table.td} text-right tabular-nums`}>{formatTimecode(s.seconds)}</td>
                <td className={`${table.td} text-right tabular-nums`}>{fmtInt(s.rewatches)}</td>
                <td className={`${table.td} text-right tabular-nums`}>
                  {(s.perSecond * 60).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
                </td>
                <td className={`${table.td} ${s.ratio !== null && s.ratio >= 1.5 ? "font-semibold text-gold-600" : "text-ink-700"}`}>
                  {ratioText(s.ratio)}
                </td>
                <td className={`${table.td} text-right`}>
                  <Link
                    to={lessonPlayerUrl(courseId, lessonId, firstStart.get(s.slide) ?? 0)}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline"
                  >
                    {formatTimecode(firstStart.get(s.slide) ?? 0)}
                    <ExternalLink className="size-3.5" aria-hidden />
                    <span className="sr-only">ouvrir la leçon à la slide {s.slide + 1} (nouvel onglet)</span>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
