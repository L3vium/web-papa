import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router";
import type { ForumCategory, ForumThread } from "@shared/models";
import { paths } from "@shared/models";
import { ForumGate, WriteCta } from "~/components/forum/ForumGate";
import { useForumAccess } from "~/components/forum/access";
import { Breadcrumbs, CategoryIcon, ThreadListSkeleton, ThreadRow } from "~/components/forum/ThreadList";
import { Alert, Badge, Button, ButtonLink, EmptyState } from "~/components/ui";
import { FullPageSpinner } from "~/lib/auth";
import { db } from "~/lib/firebase";
import { useDocument, type WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Forum");

const PAGE = 20;

export default function ForumCategoryPage() {
  return (
    <ForumGate>
      <CategoryView />
    </ForumGate>
  );
}

function CategoryView() {
  const { categoryId = "" } = useParams();
  const { canWrite, isStaff } = useForumAccess();
  const { data: category, loading, error } = useDocument<ForumCategory>(categoryId ? `${paths.forumCategories()}/${categoryId}` : null);
  const threads = usePagedThreads(categoryId, isStaff);

  if (loading) return <FullPageSpinner />;
  if (error || !category) {
    return (
      <main className="container-page py-16">
        <EmptyState
          title="Catégorie introuvable"
          description="Cette catégorie n'existe pas ou a été supprimée."
          action={<ButtonLink to="/forum" variant="secondary">Retour au forum</ButtonLink>}
        />
      </main>
    );
  }

  const canCreate = canWrite && (!category.staffOnly || isStaff);

  return (
    <main className="container-page py-8 sm:py-12">
      <Breadcrumbs items={[{ label: "Forum", to: "/forum" }, { label: category.title }]} />

      <header className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <CategoryIcon icon={category.icon} className="size-14 rounded-2xl" />
          <div>
            <h1 className="font-display text-3xl font-semibold sm:text-4xl">{category.title}</h1>
            {category.description && <p className="mt-2 max-w-2xl text-ink-600">{category.description}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-500">
              <span>
                {category.threadCount ?? 0} {(category.threadCount ?? 0) > 1 ? "discussions" : "discussion"}
              </span>
              {category.staffOnly && <Badge tone="dark">Réservé à l'équipe</Badge>}
            </div>
          </div>
        </div>
        {canCreate && (
          <ButtonLink to={`/forum/nouveau?categorie=${encodeURIComponent(category.id)}`} className="shrink-0">
            <Plus className="size-4" aria-hidden /> Nouvelle discussion
          </ButtonLink>
        )}
      </header>

      {!category.staffOnly && <WriteCta className="mt-8" action="lancer une discussion" />}

      <section aria-label="Discussions" className="mt-8 overflow-hidden rounded-2xl bg-white ring-1 ring-ink-100 shadow-sm">
        {threads.error ? (
          <div className="p-6">
            <Alert tone="error">{threads.error}</Alert>
          </div>
        ) : threads.initialLoading ? (
          <ThreadListSkeleton rows={8} />
        ) : threads.items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Aucune discussion dans cette catégorie"
              description={canCreate ? "Soyez la première personne à lancer le sujet." : undefined}
              action={
                canCreate ? (
                  <ButtonLink to={`/forum/nouveau?categorie=${encodeURIComponent(category.id)}`}>Nouvelle discussion</ButtonLink>
                ) : undefined
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-ink-100">
            {threads.items.map((t) => (
              <ThreadRow key={t.id} thread={t} />
            ))}
          </ul>
        )}
      </section>

      {threads.hasMore && !threads.error && (
        <div className="mt-6 flex justify-center">
          <Button variant="secondary" onClick={threads.loadMore} loading={threads.loadingMore}>
            Charger plus
          </Button>
        </div>
      )}
    </main>
  );
}

/** Pagination par curseur (getDocs + startAfter) : épinglés d'abord, puis activité récente. */
function usePagedThreads(categoryId: string, isStaff: boolean) {
  const [items, setItems] = useState<WithId<ForumThread>[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPage = useCallback(
    async (after: QueryDocumentSnapshot | null) => {
      const constraints: QueryConstraint[] = [where("categoryId", "==", categoryId)];
      // Les règles n'autorisent la lecture des fils masqués qu'aux modérateurs.
      if (!isStaff) constraints.push(where("hidden", "==", false));
      constraints.push(orderBy("pinned", "desc"), orderBy("lastPostAt", "desc"));
      if (after) constraints.push(startAfter(after));
      constraints.push(limit(PAGE));
      const snap = await getDocs(query(collection(db(), paths.threads()), ...constraints));
      return {
        docs: snap.docs.map((d) => ({ id: d.id, ...(d.data() as ForumThread) })),
        last: snap.docs[snap.docs.length - 1] ?? null,
        more: snap.size === PAGE,
      };
    },
    [categoryId, isStaff],
  );

  useEffect(() => {
    let alive = true;
    setInitialLoading(true);
    setError(null);
    setItems([]);
    fetchPage(null)
      .then((page) => {
        if (!alive) return;
        setItems(page.docs);
        setCursor(page.last);
        setHasMore(page.more);
      })
      .catch(() => alive && setError("Impossible de charger les discussions."))
      .finally(() => alive && setInitialLoading(false));
    return () => {
      alive = false;
    };
  }, [fetchPage]);

  const loadMore = useCallback(async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage(cursor);
      setItems((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        return [...prev, ...page.docs.filter((t) => !seen.has(t.id))];
      });
      setCursor(page.last);
      setHasMore(page.more);
    } catch {
      setError("Impossible de charger la suite des discussions.");
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, fetchPage]);

  return { items, hasMore, initialLoading, loadingMore, error, loadMore };
}
