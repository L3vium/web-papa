import { collection, limit, orderBy, query } from "firebase/firestore";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import type { FnOutputs } from "@shared/api";
import { paths, statsPaths, type AuditLog, type Order, type StatsSummary } from "@shared/models";
import { callFn, errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useDocument, useQuery } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, Badge, ButtonLink, Button, EmptyState, formatEur, Spinner, timeAgo } from "~/components/ui";
import { PageHeader, Section, StatCard, table, useAction } from "~/components/admin/ui";
import { actionLabel } from "~/components/admin/audit-labels";
import {
  DataTableDetails,
  fmtDay,
  fmtInt,
  fmtRatio,
  KpiCard,
  PeriodPicker,
  periodOptions,
  TrendBadge,
  type Period,
} from "~/components/admin/analytics";
import { Chart } from "~/components/admin/charts/Chart";
import { CHART_COLORS as C, lineOption } from "~/components/admin/charts/options";

export const meta = () => privateMeta("Administration");

type Stats = FnOutputs["adminStats"];

export default function AdminOverview() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    setStatsError(null);
    try {
      setStats(await callFn("adminStats", {}));
    } catch (err) {
      setStatsError(errorMessage(err));
    } finally {
      setLoadingStats(false);
    }
  }, []);
  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const summary = useDocument<StatsSummary>(statsPaths.summary());
  const orders = useQuery<Order>(() => query(collection(db(), paths.orders()), orderBy("createdAt", "desc"), limit(10)), []);
  const logs = useQuery<AuditLog>(() => query(collection(db(), paths.auditLogs()), orderBy("createdAt", "desc"), limit(8)), []);

  const n = (v: number | undefined) => (v === undefined ? "—" : v.toLocaleString("fr-FR"));

  return (
    <>
      <PageHeader
        title="Vue d'ensemble"
        description="Activité de la plateforme et raccourcis."
        actions={
          <Button variant="secondary" size="sm" onClick={loadStats} loading={loadingStats}>
            {!loadingStats && <RefreshCw className="size-4" aria-hidden />}
            Actualiser
          </Button>
        }
      />

      {statsError && <Alert tone="error" className="mb-4">{statsError}</Alert>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Inscrits" value={n(stats?.users)} />
        <StatCard label="Membres" value={n(stats?.members)} hint="au moins un accès actif" />
        <StatCard label="Abonnements actifs" value={n(stats?.activeSubscriptions)} hint="Stripe + accès offerts" />
        <StatCard label="CA 30 jours" value={stats ? formatEur(stats.revenue30dCents) : "—"} hint="TTC, commandes payées" />
        <StatCard label="Commandes 30 j" value={n(stats?.orders30d)} />
        <StatCard
          label="Signalements"
          value={n(stats?.openReports)}
          hint="en attente de modération"
          to="/admin/forum"
          tone={stats && stats.openReports > 0 ? "warning" : undefined}
        />
      </div>

      {/* Phase 4 — statistiques */}
      <PerformanceSection summary={summary.data} loading={summary.loading} error={summary.error} liveUsers={stats?.users} />

      <div className="mt-6 flex flex-wrap gap-2">
        <ButtonLink to="/admin/videos" size="sm">Envoyer une vidéo</ButtonLink>
        <ButtonLink to="/admin/statistiques" size="sm" variant="secondary">Statistiques détaillées</ButtonLink>
        <ButtonLink to="/admin/formations" size="sm" variant="secondary">Gérer les formations</ButtonLink>
        <ButtonLink to="/admin/tarifs" size="sm" variant="secondary">Modifier les tarifs</ButtonLink>
        <ButtonLink to="/admin/forum" size="sm" variant="secondary">Modérer le forum</ButtonLink>
        <ButtonLink to="/admin/reglages" size="sm" variant="secondary">Réglages</ButtonLink>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Section title="Dernières commandes" className="xl:col-span-3">
          {orders.loading ? (
            <Spinner />
          ) : orders.error ? (
            <Alert tone="error">{errorMessage(orders.error)}</Alert>
          ) : orders.data.length === 0 ? (
            <EmptyState title="Aucune commande pour l'instant" />
          ) : (
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>Date</th>
                    <th className={table.th}>Produit</th>
                    <th className={table.th}>Client</th>
                    <th className={`${table.th} text-right`}>Montant</th>
                    <th className={table.th}>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.data.map((o) => (
                    <tr key={o.id}>
                      <td className={`${table.td} whitespace-nowrap text-ink-600`}>{timeAgo(o.createdAt)}</td>
                      <td className={`${table.td} font-medium`}>{o.productId}</td>
                      <td className={table.td}>
                        <Link to={`/admin/utilisateurs/${o.uid}`} className="font-mono text-xs text-brand-700 hover:underline">
                          {o.uid.slice(0, 10)}…
                        </Link>
                      </td>
                      <td className={`${table.td} text-right tabular-nums`}>{formatEur(o.amount)}</td>
                      <td className={table.td}>
                        <Badge tone={o.status === "paid" ? "brand" : "red"}>{o.status === "paid" ? "Payée" : "Remboursée"}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section title="Journal récent" className="xl:col-span-2" actions={<Link to="/admin/journal" className="text-sm font-medium text-brand-700 hover:underline">Tout voir</Link>}>
          {logs.loading ? (
            <Spinner />
          ) : logs.data.length === 0 ? (
            <EmptyState title="Aucune action enregistrée" />
          ) : (
            <ul className="divide-y divide-ink-50">
              {logs.data.map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-ink-800">{actionLabel(l.action)}</p>
                    {l.target && <p className="truncate font-mono text-xs text-ink-500">{l.target}</p>}
                  </div>
                  <span className="shrink-0 text-xs text-ink-500">{timeAgo(l.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}

/* ───────────────────────────── Phase 4 — statistiques ───────────────────────────── */

function PerformanceSection({
  summary,
  loading,
  error,
  liveUsers,
}: {
  summary: StatsSummary | null;
  loading: boolean;
  error: Error | null;
  liveUsers?: number;
}) {
  const [period, setPeriod] = useState<Period>(30);
  const { run, pending } = useAction();

  const refresh = () => run(() => callFn("adminRefreshStats", {}), "Statistiques recalculées.");

  const header = (
    <div className="mt-8 mb-3 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-display text-xl font-semibold text-ink-900">Performance</h2>
        <p className="text-sm text-ink-500">
          {summary
            ? `Données consolidées jusqu'au ${fmtDay(summary.asOf, true)}${summary.computedAt ? ` · calculées ${timeAgo(summary.computedAt)}` : ""}.`
            : "Agrégats calculés chaque nuit (03:00)."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PeriodPicker label="Période" value={period} onChange={setPeriod} options={periodOptions} />
        <Button variant="secondary" size="sm" onClick={refresh} loading={pending !== null}>
          {pending === null && <RefreshCw className="size-4" aria-hidden />}
          Recalculer
        </Button>
      </div>
    </div>
  );

  if (loading) return <>{header}<Spinner /></>;
  if (error) return <>{header}<Alert tone="error">{errorMessage(error)}</Alert></>;
  if (!summary) {
    return (
      <>
        {header}
        <EmptyState
          title="Statistiques pas encore calculées"
          description="Le calcul s'exécute chaque nuit. Lancez-le maintenant avec « Recalculer »."
        />
      </>
    );
  }
  return (
    <>
      {header}
      <PerformanceBody summary={summary} period={period} liveUsers={liveUsers} />
    </>
  );
}

function PerformanceBody({ summary, period, liveUsers }: { summary: StatsSummary; period: Period; liveUsers?: number }) {
  const w = summary.windows[`d${period}`];
  const users = liveUsers ?? summary.totals.users;
  const conversion = users > 0 ? summary.totals.buyers / users : null;
  const series = useMemo(() => summary.series.slice(-period), [summary.series, period]);

  const revenueOption = useMemo(() => lineOption(series.map((p) => [p.day, p.revenueCents / 100]), C.brand600, "€"), [series]);
  const signupOption = useMemo(() => lineOption(series.map((p) => [p.day, p.newUsers]), C.ink700, ""), [series]);

  const topCourses = useMemo(
    () =>
      Object.entries(summary.courses)
        .map(([id, c]) => ({ id, ...c }))
        .filter((c) => c.buyers > 0 || c.revenueCents > 0 || c.started > 0)
        .sort((a, b) => b.revenueCents - a.revenueCents || b.buyers - a.buyers)
        .slice(0, 8),
    [summary.courses],
  );

  const peakRevenue = series.reduce((m, p) => (p.revenueCents > m.revenueCents ? p : m), series[0] ?? { day: "", revenueCents: 0 });

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label={`Chiffre d'affaires ${period} j`}
          value={formatEur(w.revenueCents)}
          footer={<TrendBadge current={w.revenueCents} previous={w.prevRevenueCents} />}
          hint={w.refundsCents ? `dont ${formatEur(w.refundsCents)} remboursés` : "TTC, brut"}
        />
        <KpiCard label={`Commandes ${period} j`} value={fmtInt(w.orders)} footer={<TrendBadge current={w.orders} previous={w.prevOrders} />} />
        <KpiCard label={`Inscriptions ${period} j`} value={fmtInt(w.newUsers)} footer={<TrendBadge current={w.newUsers} previous={w.prevNewUsers} />} />
        <KpiCard label="Acheteurs" value={fmtInt(summary.totals.buyers)} hint={`${fmtInt(summary.totals.activeSubscriptions)} abonnés actifs`} />
        <KpiCard label="Conversion inscription → achat" value={fmtRatio(conversion, 1)} hint="acheteurs / inscrits, depuis l'ouverture" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Section title="Chiffre d'affaires quotidien" description={`TTC, ${period} derniers jours`}>
          <Chart
            option={revenueOption}
            height={240}
            ariaLabel={`Courbe du chiffre d'affaires quotidien sur ${period} jours : total ${formatEur(w.revenueCents)}${
              peakRevenue?.day ? `, pic le ${fmtDay(peakRevenue.day)} (${formatEur(peakRevenue.revenueCents)})` : ""
            }.`}
          />
          <SeriesTable series={series} />
        </Section>
        <Section title="Inscriptions quotidiennes" description={`${period} derniers jours`}>
          <Chart option={signupOption} height={240} ariaLabel={`Courbe des inscriptions quotidiennes sur ${period} jours : ${fmtInt(w.newUsers)} au total.`} />
        </Section>
      </div>

      <Section
        title="Formations les plus performantes"
        description="Cumul depuis l'ouverture"
        className="mt-4"
        actions={<Link to="/admin/statistiques" className="text-sm font-medium text-brand-700 hover:underline">Détail par formation</Link>}
      >
        {topCourses.length === 0 ? (
          <EmptyState title="Aucune vente ni progression pour l'instant" />
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>Formation</th>
                  <th className={`${table.th} text-right`}>Acheteurs</th>
                  <th className={`${table.th} text-right`}>CA</th>
                  <th className={`${table.th} text-right`}>Commencée</th>
                  <th className={`${table.th} text-right`}>Terminée</th>
                  <th className={`${table.th} text-right`}>Réussite quiz</th>
                </tr>
              </thead>
              <tbody>
                {topCourses.map((c) => (
                  <tr key={c.id}>
                    <td className={`${table.td} font-medium`}>
                      <Link to={`/admin/statistiques?formation=${encodeURIComponent(c.id)}`} className="text-ink-900 hover:text-brand-700 hover:underline">
                        {c.title}
                      </Link>
                    </td>
                    <td className={`${table.td} text-right tabular-nums`}>{fmtInt(c.buyers)}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{formatEur(c.revenueCents)}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{fmtInt(c.started)}</td>
                    <td className={`${table.td} text-right tabular-nums`}>
                      {fmtInt(c.completed)}
                      <span className="ml-1 text-xs text-ink-500">({fmtRatio(c.started ? c.completed / c.started : null)})</span>
                    </td>
                    <td className={`${table.td} text-right tabular-nums`}>{fmtRatio(c.quizPassRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}

function SeriesTable({ series }: { series: StatsSummary["series"] }) {
  return (
    <DataTableDetails summary="Afficher les données (tableau)">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wide text-ink-500">
            <th className="py-1.5">Jour</th>
            <th className="py-1.5 text-right">Inscriptions</th>
            <th className="py-1.5 text-right">Commandes</th>
            <th className="py-1.5 text-right">CA</th>
          </tr>
        </thead>
        <tbody>
          {[...series].reverse().map((p) => (
            <tr key={p.day} className="border-t border-ink-50">
              <td className="py-1">{fmtDay(p.day, true)}</td>
              <td className="py-1 text-right tabular-nums">{fmtInt(p.newUsers)}</td>
              <td className="py-1 text-right tabular-nums">{fmtInt(p.orders)}</td>
              <td className="py-1 text-right tabular-nums">{formatEur(p.revenueCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </DataTableDetails>
  );
}
