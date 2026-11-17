import { collection, limit, orderBy, query } from "firebase/firestore";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import type { FnOutputs } from "@shared/api";
import { paths, type AuditLog, type Order } from "@shared/models";
import { callFn, errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useQuery } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, Badge, ButtonLink, Button, EmptyState, formatEur, Spinner, timeAgo } from "~/components/ui";
import { PageHeader, Section, StatCard, table } from "~/components/admin/ui";
import { actionLabel } from "~/components/admin/audit-labels";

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

      <div className="mt-6 flex flex-wrap gap-2">
        <ButtonLink to="/admin/videos" size="sm">Envoyer une vidéo</ButtonLink>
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
