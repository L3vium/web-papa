import { collection, getDocs, limit, orderBy, query, startAfter, type QueryDocumentSnapshot } from "firebase/firestore";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { paths, type AuditLog } from "@shared/models";
import { errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import type { WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, Button, EmptyState, formatDate, Select, Spinner } from "~/components/ui";
import { PageHeader, Section, table } from "~/components/admin/ui";
import { actionLabel, SYSTEM_ACTORS } from "~/components/admin/audit-labels";

export const meta = () => privateMeta("Administration");

const PAGE = 50;

export default function AdminAudit() {
  const [rows, setRows] = useState<WithId<AuditLog>[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const load = useCallback(async (after: QueryDocumentSnapshot | null) => {
    setLoading(true);
    setError(null);
    try {
      const snap = await getDocs(
        query(collection(db(), paths.auditLogs()), orderBy("createdAt", "desc"), ...(after ? [startAfter(after)] : []), limit(PAGE)),
      );
      const data = snap.docs.map((d) => ({ id: d.id, ...(d.data() as AuditLog) }));
      setRows((prev) => (after ? [...prev, ...data] : data));
      setCursor(snap.docs[snap.docs.length - 1] ?? null);
      setHasMore(snap.size === PAGE);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(null);
  }, [load]);

  const actions = useMemo(() => [...new Set(rows.map((r) => r.action))].sort(), [rows]);
  const visible = filter ? rows.filter((r) => r.action === filter) : rows;

  return (
    <>
      <PageHeader
        title="Journal d'audit"
        description="Toutes les actions sensibles (administration, modération, paiements). Lecture seule."
        actions={
          <Button variant="secondary" size="sm" onClick={() => load(null)} loading={loading}>
            Actualiser
          </Button>
        }
      />

      {error && <Alert tone="error" className="mb-4">{error}</Alert>}

      <Section
        title={`${visible.length} entrée${visible.length > 1 ? "s" : ""}${filter ? " filtrée" + (visible.length > 1 ? "s" : "") : " chargée" + (visible.length > 1 ? "s" : "")}`}
        actions={
          <div className="w-60">
            <label htmlFor="audit-filter" className="sr-only">
              Filtrer par action
            </label>
            <Select id="audit-filter" value={filter} onChange={(e) => setFilter(e.target.value)} className="py-1.5">
              <option value="">Toutes les actions</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {actionLabel(a)}
                </option>
              ))}
            </Select>
          </div>
        }
      >
        {loading && rows.length === 0 ? (
          <Spinner />
        ) : visible.length === 0 ? (
          <EmptyState title="Aucune entrée" />
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>Date</th>
                  <th className={table.th}>Action</th>
                  <th className={table.th}>Auteur</th>
                  <th className={table.th}>Cible</th>
                  <th className={table.th}>Détails</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className={`${table.td} whitespace-nowrap text-ink-600`}>{formatDate(r.createdAt, true)}</td>
                    <td className={table.td}>
                      <p className="font-medium text-ink-900">{actionLabel(r.action)}</p>
                      <p className="font-mono text-xs text-ink-400">{r.action}</p>
                    </td>
                    <td className={table.td}>
                      {r.actorId && !SYSTEM_ACTORS[r.actorId] ? (
                        <Link to={`/admin/utilisateurs/${r.actorId}`} className="font-mono text-xs text-brand-700 hover:underline">
                          {r.actorId.slice(0, 10)}…
                        </Link>
                      ) : (
                        <span className="text-xs text-ink-500">{SYSTEM_ACTORS[r.actorId] ?? "Système"}</span>
                      )}
                    </td>
                    <td className={`${table.td} max-w-56 truncate font-mono text-xs text-ink-600`} title={r.target ?? ""}>
                      {r.target ?? "—"}
                    </td>
                    <td className={table.td}>
                      {r.details && Object.keys(r.details).length > 0 ? (
                        <details>
                          <summary className="cursor-pointer text-xs font-medium text-brand-700">Voir</summary>
                          <pre className="mt-1 max-w-md overflow-x-auto rounded-md bg-ink-50 p-2 text-xs text-ink-700">{JSON.stringify(r.details, null, 2)}</pre>
                        </details>
                      ) : (
                        <span className="text-ink-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {hasMore && (
          <div className="mt-4 text-center">
            <Button variant="secondary" size="sm" loading={loading} onClick={() => load(cursor)}>
              Charger plus
            </Button>
          </div>
        )}
      </Section>
    </>
  );
}
