import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { paths, type UserDoc } from "@shared/models";
import { errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import type { WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, Button, EmptyState, formatDate, Input, Spinner } from "~/components/ui";
import { PageHeader, Section, table } from "~/components/admin/ui";
import { UserBadges } from "~/components/admin/UserBadges";

export const meta = () => privateMeta("Administration");

const PAGE = 25;
/** Dernier caractère Unicode du plan de base : borne haute d'une recherche par préfixe. */
const END_OF_RANGE = String.fromCharCode(0xf8ff);
type Row = WithId<UserDoc>;

export default function AdminUsers() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  // Recherche différée (évite une requête par frappe).
  useEffect(() => {
    const t = window.setTimeout(() => setTerm(q.trim().toLowerCase()), 300);
    return () => window.clearTimeout(t);
  }, [q]);

  const load = useCallback(async (search: string, after: QueryDocumentSnapshot | null) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const col = collection(db(), "users");
      const qy = search
        ? query(col, where("email", ">=", search), where("email", "<=", search + END_OF_RANGE), orderBy("email"), limit(20))
        : query(col, orderBy("createdAt", "desc"), ...(after ? [startAfter(after)] : []), limit(PAGE));
      const snap = await getDocs(qy);
      if (id !== requestId.current) return; // une recherche plus récente a été lancée
      const data = snap.docs.map((d) => ({ id: d.id, ...(d.data() as UserDoc) }));
      setRows((prev) => (after ? [...prev, ...data] : data));
      setCursor(snap.docs[snap.docs.length - 1] ?? null);
      setHasMore(!search && snap.size === PAGE);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(term, null);
  }, [term, load]);

  return (
    <>
      <PageHeader title="Utilisateurs" description="Recherche par début d'adresse email. Cliquez sur un compte pour gérer ses accès, rôles et sanctions." />

      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
        <label htmlFor="user-search" className="sr-only">
          Rechercher par email
        </label>
        <Input id="user-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="prenom.nom@…" className="pl-9" autoComplete="off" />
      </div>

      {error && <Alert tone="error" className="mb-4">{error}</Alert>}

      <Section title={term ? `Résultats pour « ${term} »` : "Derniers inscrits"}>
        {loading && rows.length === 0 ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <EmptyState title="Aucun utilisateur trouvé" description={term ? "La recherche porte sur le début de l'adresse email." : undefined} />
        ) : (
          <>
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>Utilisateur</th>
                    <th className={table.th}>Statut</th>
                    <th className={table.th}>Inscription</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={u.id} className="hover:bg-ink-50/60">
                      <td className={table.td}>
                        <Link to={`/admin/utilisateurs/${u.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                          {u.displayName || "—"}
                        </Link>
                        <p className="text-xs text-ink-500">{u.email}</p>
                      </td>
                      <td className={table.td}>
                        <UserBadges user={u} />
                      </td>
                      <td className={`${table.td} whitespace-nowrap text-ink-600`}>{formatDate(u.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {hasMore && (
              <div className="mt-4 text-center">
                <Button variant="secondary" size="sm" loading={loading} onClick={() => load(term, cursor)}>
                  Charger plus
                </Button>
              </div>
            )}
          </>
        )}
      </Section>
    </>
  );
}
