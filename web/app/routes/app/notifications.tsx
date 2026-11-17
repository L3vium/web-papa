import { collection, doc, limit, orderBy, query, updateDoc, writeBatch } from "firebase/firestore";
import { Bell, CheckCheck, MessageSquareReply, Award, Info } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { paths, type AppNotification } from "@shared/models";
import { isInternalPath } from "~/components/app/data";
import { PageError, PageLoading } from "~/components/app/PageState";
import { Alert, Button, cx, EmptyState, timeAgo } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { useAuth } from "~/lib/auth";
import { db } from "~/lib/firebase";
import { useQuery, type WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Notifications");

const ICONS = { forum_reply: MessageSquareReply, forum_accepted: Award, system: Info } as const;

export default function Notifications() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const navigate = useNavigate();
  const { data, loading, error } = useQuery<AppNotification>(
    () => (uid ? query(collection(db(), paths.notifications(uid)), orderBy("createdAt", "desc"), limit(50)) : null),
    [uid],
  );
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const unread = data.filter((n) => !n.read);

  async function markRead(n: WithId<AppNotification>) {
    if (!uid || n.read) return;
    await updateDoc(doc(db(), paths.notifications(uid), n.id), { read: true });
  }

  async function open(n: WithId<AppNotification>) {
    setActionError(null);
    try {
      await markRead(n);
    } catch (err) {
      setActionError(errorMessage(err));
    }
    if (isInternalPath(n.link)) navigate(n.link);
  }

  async function markAll() {
    if (!uid || !unread.length) return;
    setBusy(true);
    setActionError(null);
    try {
      const batch = writeBatch(db());
      for (const n of unread) batch.update(doc(db(), paths.notifications(uid), n.id), { read: true });
      await batch.commit();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <PageLoading />;
  if (error) return <PageError />;

  return (
    <main className="container-page max-w-3xl py-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink-900">Notifications</h1>
          <p className="mt-1 text-sm text-ink-600" aria-live="polite">
            {unread.length ? `${unread.length} non lue${unread.length > 1 ? "s" : ""}` : "Vous êtes à jour."}
          </p>
        </div>
        {unread.length > 0 && (
          <Button variant="secondary" size="sm" onClick={markAll} loading={busy}>
            <CheckCheck className="size-4" aria-hidden />
            Tout marquer comme lu
          </Button>
        )}
      </div>

      {actionError && (
        <Alert tone="error" className="mt-4">
          {actionError}
        </Alert>
      )}

      <div className="mt-6">
        {data.length === 0 ? (
          <EmptyState title="Aucune notification" description="Vous serez prévenu(e) ici des réponses à vos questions sur le forum et des annonces importantes." />
        ) : (
          <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl bg-white ring-1 ring-ink-100">
            {data.map((n) => {
              const Icon = ICONS[n.kind] ?? Bell;
              return (
                <li key={n.id} className={cx("flex items-start gap-3 px-4 py-4 sm:px-5", !n.read && "bg-brand-50/40")}>
                  <span className={cx("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full", n.read ? "bg-ink-100 text-ink-500" : "bg-brand-100 text-brand-700")}>
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <button type="button" onClick={() => open(n)} className="min-w-0 flex-1 text-left">
                    <span className={cx("block text-sm", n.read ? "text-ink-700" : "font-semibold text-ink-900")}>
                      {!n.read && <span className="sr-only">Non lue : </span>}
                      {n.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-500">{timeAgo(n.createdAt)}</span>
                  </button>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => markRead(n).catch((err) => setActionError(errorMessage(err)))}
                      className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                    >
                      Marquer comme lue
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
