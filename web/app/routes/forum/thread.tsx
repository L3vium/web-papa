import { collection, doc, getDoc, limit, orderBy, query, where, type QueryConstraint } from "firebase/firestore";
import { Bell, BellOff, CircleCheckBig, EyeOff, Flag, Lock, LockOpen, Eye, Pin, PinOff, Send, ShieldCheck, Trash } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { LIMITS } from "@shared/constants";
import type { ForumCategory, ForumPost, ForumThread } from "@shared/models";
import { paths } from "@shared/models";
import { ConfirmDialog, ReportDialog } from "~/components/forum/Dialog";
import { ForumGate, WriteCta } from "~/components/forum/ForumGate";
import { MarkdownEditor } from "~/components/forum/MarkdownEditor";
import { PostItem, type PostPermissions } from "~/components/forum/PostItem";
import { Breadcrumbs, ThreadStatusBadges } from "~/components/forum/ThreadList";
import { useForumAccess } from "~/components/forum/access";
import { useProfiles } from "~/components/forum/useProfiles";
import { Alert, Button, ButtonLink, EmptyState, cx, formatDate, timeAgo } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { FullPageSpinner } from "~/lib/auth";
import { db } from "~/lib/firebase";
import { useDocument, useQuery, type WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Forum");

/** Garde-fou : nombre max de messages écoutés en temps réel sur un fil. */
const MAX_POSTS = 1000;

export default function ForumThreadPage() {
  return (
    <ForumGate>
      <ThreadView />
    </ForumGate>
  );
}

type Pending = { kind: "deletePost"; postId: string; isFirst: boolean } | { kind: "deleteThread" } | null;
type ReportTarget = { postId?: string } | null;

function ThreadView() {
  const { threadId = "" } = useParams();
  const { uid, isStaff, canWrite } = useForumAccess();
  const navigate = useNavigate();
  const location = useLocation();

  const thread = useDocument<ForumThread>(threadId ? paths.thread(threadId) : null);
  const t = thread.data;
  const category = useDocument<ForumCategory>(t ? `${paths.forumCategories()}/${t.categoryId}` : null);
  const hasThread = !!t;
  const posts = useQuery<ForumPost>(() => {
    if (!threadId || !hasThread) return null;
    const c: QueryConstraint[] = [];
    // Les règles n'autorisent les messages masqués qu'aux modérateurs.
    if (!isStaff) c.push(where("hidden", "==", false));
    c.push(orderBy("createdAt", "asc"), limit(MAX_POSTS));
    return query(collection(db(), paths.posts(threadId)), ...c);
  }, [threadId, hasThread, isStaff]);

  const profiles = useProfiles(posts.data.map((p) => p.authorId));
  const postIds = useMemo(() => posts.data.map((p) => p.id), [posts.data]);
  const votes = useMyVotes(threadId, postIds, uid);

  const [pending, setPending] = useState<Pending>(null);
  const [report, setReport] = useState<ReportTarget>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [scrollTo, setScrollTo] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const replyRef = useRef<HTMLTextAreaElement>(null);

  // Défilement vers l'ancre (#postId) une fois les messages chargés, ou vers une réponse que l'on vient de publier.
  const handledHash = useRef<string | null>(null);
  useEffect(() => {
    const hash = location.hash ? decodeURIComponent(location.hash.slice(1)) : null;
    const id = scrollTo ?? (hash && hash !== handledHash.current ? hash : null);
    if (!id || !postIds.includes(id)) return;
    const el = document.getElementById(id);
    if (!el) return;
    if (!scrollTo) handledHash.current = hash;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    setHighlight(id);
    setScrollTo(null);
  }, [scrollTo, location.hash, postIds]);
  useEffect(() => {
    if (!highlight) return;
    const timer = window.setTimeout(() => setHighlight(null), 2500);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  const quote = useCallback((post: WithId<ForumPost>) => {
    const quoted = post.body
      .split("\n")
      .slice(0, 12)
      .map((l) => `> ${l}`)
      .join("\n");
    setReply((r) => `${r ? `${r.trimEnd()}\n\n` : ""}**${post.authorName}** a écrit :\n${quoted}\n\n`);
    replyRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => replyRef.current?.focus(), 300);
  }, []);

  if (thread.loading) return <FullPageSpinner />;
  if (!t) {
    return (
      <main className="container-page py-16">
        <EmptyState
          title="Discussion introuvable"
          description="Cette discussion n'existe pas, a été supprimée ou n'est plus visible."
          action={<ButtonLink to="/forum" variant="secondary">Retour au forum</ButtonLink>}
        />
      </main>
    );
  }

  const isThreadAuthor = uid === t.authorId;
  const perms: PostPermissions = {
    me: uid,
    isStaff,
    canWrite,
    canAccept: isStaff || (isThreadAuthor && canWrite),
    locked: t.locked,
  };
  const first = posts.data.find((p) => p.isFirst);
  const replies = posts.data.filter((p) => !p.isFirst);
  const acceptedVisible = !!t.acceptedPostId && postIds.includes(t.acceptedPostId);

  async function confirmPending() {
    if (!pending) return;
    if (pending.kind === "deletePost") {
      await callFn("forumDeletePost", { threadId, postId: pending.postId });
      if (pending.isFirst && replies.length === 0 && !isStaff) navigate(`/forum/c/${t!.categoryId}`);
    } else {
      await callFn("forumModerate", { action: "deleteThread", threadId });
      navigate(`/forum/c/${t!.categoryId}`, { replace: true });
    }
  }

  const renderPost = (p: WithId<ForumPost>) => (
    <PostItem
      key={p.id}
      threadId={threadId}
      threadAuthorId={t.authorId}
      post={p}
      profile={profiles[p.authorId]}
      perms={perms}
      accepted={t.acceptedPostId === p.id}
      highlighted={highlight === p.id}
      votes={votes.display(p)}
      voted={!!votes.mine[p.id]}
      onVote={() => votes.toggle(p)}
      onAccept={() => callFn("forumAcceptAnswer", { threadId, postId: t.acceptedPostId === p.id ? null : p.id }).then(() => undefined)}
      onDelete={() => setPending({ kind: "deletePost", postId: p.id, isFirst: p.isFirst })}
      onReport={() => setReport({ postId: p.id })}
      onQuote={() => quote(p)}
    />
  );

  return (
    <main className="container-page max-w-4xl py-8 sm:py-12">
      <Breadcrumbs
        items={[
          { label: "Forum", to: "/forum" },
          { label: category.data?.title ?? "Catégorie", to: `/forum/c/${t.categoryId}` },
          { label: t.title },
        ]}
      />

      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-1.5">
          <ThreadStatusBadges thread={t} showHidden={isStaff} />
        </div>
        <h1 className="mt-2 font-display text-3xl leading-tight font-semibold text-ink-950 sm:text-4xl">{t.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-500">
          <span>
            Lancée par <span className="font-medium text-ink-700">{t.authorName}</span>{" "}
            {t.createdAt && (
              <time dateTime={t.createdAt.toDate().toISOString()} title={formatDate(t.createdAt, true)}>
                {timeAgo(t.createdAt)}
              </time>
            )}
          </span>
          <span>
            {Math.max(0, t.postCount - 1)} {t.postCount - 1 > 1 ? "réponses" : "réponse"}
          </span>
          {t.tags?.length > 0 && (
            <span className="flex flex-wrap gap-1">
              {t.tags.map((tag) => (
                <Link key={tag} to={`/forum?q=${encodeURIComponent(`#${tag}`)}`} className="rounded bg-ink-100 px-1.5 py-0.5 text-xs text-ink-600 hover:bg-brand-50 hover:text-brand-700">
                  #{tag}
                </Link>
              ))}
            </span>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {uid && <SubscribeButton threadId={threadId} uid={uid} />}
          {uid && (
            <Button variant="ghost" size="sm" onClick={() => setReport({})}>
              <Flag className="size-4" aria-hidden /> Signaler
            </Button>
          )}
          {t.courseId && (
            <Link to={`/formations/${t.courseId}`} className="text-sm font-medium text-brand-700 hover:underline">
              Formation liée
            </Link>
          )}
        </div>
      </header>

      {isStaff && <ModeratorToolbar threadId={threadId} thread={t} onDelete={() => setPending({ kind: "deleteThread" })} />}

      <div className="mt-6 space-y-3">
        {t.hidden && (
          <Alert tone="warning">
            <EyeOff className="mr-1.5 inline size-4 align-[-3px]" aria-hidden />
            Discussion masquée : elle n'est visible que par l'équipe de modération.
          </Alert>
        )}
        {t.locked && (
          <Alert tone="info">
            <Lock className="mr-1.5 inline size-4 align-[-3px]" aria-hidden />
            Cette discussion est verrouillée : les nouvelles réponses sont désactivées.
          </Alert>
        )}
        {acceptedVisible && (
          <a
            href={`#${t.acceptedPostId}`}
            className="flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-100"
          >
            <CircleCheckBig className="size-4" aria-hidden /> Cette question a une réponse acceptée — la consulter
          </a>
        )}
      </div>

      {posts.error ? (
        <Alert tone="error" className="mt-6">
          Impossible de charger les messages.
        </Alert>
      ) : posts.loading && posts.data.length === 0 ? (
        <div className="mt-6 h-48 animate-pulse rounded-2xl bg-ink-50" aria-hidden />
      ) : (
        <>
          <div className="mt-6">{first && renderPost(first)}</div>

          <section aria-labelledby="replies-title" className="mt-10">
            <h2 id="replies-title" className="font-display text-xl font-semibold">
              {replies.length === 0 ? "Aucune réponse pour l'instant" : `${replies.length} ${replies.length > 1 ? "réponses" : "réponse"}`}
            </h2>
            <div className="mt-4 space-y-4">{replies.map(renderPost)}</div>
          </section>
        </>
      )}

      <section aria-labelledby="reply-title" className="mt-10">
        <h2 id="reply-title" className="sr-only">
          Répondre
        </h2>
        {canWrite ? (
          t.locked && !isStaff ? (
            <div className="flex items-center gap-2 rounded-2xl bg-ink-50 p-5 text-sm text-ink-600 ring-1 ring-ink-100">
              <Lock className="size-4" aria-hidden /> Les réponses sont fermées sur cette discussion.
            </div>
          ) : (
            <ReplyBox
              threadId={threadId}
              value={reply}
              onChange={setReply}
              textareaRef={replyRef}
              locked={t.locked}
              onPosted={(postId) => setScrollTo(postId)}
            />
          )
        ) : (
          <WriteCta action="répondre" />
        )}
      </section>

      <div aria-live="assertive" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center">
        {votes.error && <Alert tone="error" className="pointer-events-auto shadow-lg">{votes.error}</Alert>}
      </div>

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending?.kind === "deleteThread" ? "Supprimer définitivement la discussion ?" : "Supprimer ce message ?"}
        description={
          pending?.kind === "deleteThread"
            ? "La discussion et tous ses messages seront supprimés définitivement. Cette action est irréversible et sera journalisée."
            : "Le message sera remplacé par la mention « Message supprimé »."
        }
        confirmLabel="Supprimer"
        danger
        onConfirm={confirmPending}
      />
      <ReportDialog
        open={report !== null}
        onClose={() => setReport(null)}
        target={report?.postId ? "message" : "fil"}
        onSubmit={async (reason) => {
          await callFn("forumReport", { threadId, postId: report?.postId, reason });
        }}
      />
    </main>
  );
}

/* ───────────── Réponse ───────────── */

function ReplyBox({
  threadId,
  value,
  onChange,
  textareaRef,
  locked,
  onPosted,
}: {
  threadId: string;
  value: string;
  onChange: (v: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  locked: boolean;
  onPosted: (postId: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (pending) return;
    const len = value.trim().length;
    if (len < LIMITS.postBody.min) return setError("Votre message est trop court.");
    if (len > LIMITS.postBody.max) return setError("Votre message est trop long.");
    setPending(true);
    setError(null);
    try {
      const { postId } = await callFn("forumCreatePost", { threadId, body: value });
      onChange("");
      onPosted(postId);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="space-y-3"
      noValidate
    >
      {locked && (
        <p className="flex items-center gap-1.5 text-sm text-ink-500">
          <ShieldCheck className="size-4 text-brand-600" aria-hidden /> Discussion verrouillée : vous répondez en tant que membre de l'équipe.
        </p>
      )}
      <MarkdownEditor
        ref={textareaRef}
        label="Votre réponse"
        value={value}
        onChange={onChange}
        rows={6}
        disabled={pending}
        onSubmit={submit}
        placeholder="Partagez votre expérience, une piste ou une ressource utile…"
      />
      <div aria-live="assertive">{error && <Alert tone="error">{error}</Alert>}</div>
      <div className="flex items-center justify-between gap-3">
        <p className="hidden text-xs text-ink-500 sm:block">Ctrl + Entrée pour publier. Vous serez notifié des nouvelles réponses.</p>
        <Button type="submit" loading={pending} className="ml-auto">
          <Send className="size-4" aria-hidden /> Publier la réponse
        </Button>
      </div>
    </form>
  );
}

/* ───────────── Abonnement ───────────── */

function SubscribeButton({ threadId, uid }: { threadId: string; uid: string }) {
  const sub = useDocument(`${paths.thread(threadId)}/subscribers/${uid}`);
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subscribed = optimistic ?? !!sub.data;

  useEffect(() => setOptimistic(null), [sub.data]);

  async function toggle() {
    const next = !subscribed;
    setOptimistic(next);
    setPending(true);
    setError(null);
    try {
      await callFn("forumSubscribe", { threadId, subscribe: next });
    } catch (e) {
      setOptimistic(null);
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <Button variant={subscribed ? "secondary" : "ghost"} size="sm" onClick={toggle} disabled={pending || sub.loading} aria-pressed={subscribed}>
        {subscribed ? <BellOff className="size-4" aria-hidden /> : <Bell className="size-4" aria-hidden />}
        {subscribed ? "Ne plus suivre" : "Suivre la discussion"}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-red-600">
          {error}
        </span>
      )}
    </span>
  );
}

/* ───────────── Modération ───────────── */

function ModeratorToolbar({ threadId, thread, onDelete }: { threadId: string; thread: ForumThread; onDelete: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: "pin" | "unpin" | "lock" | "unlock" | "hide" | "unhide") {
    setBusy(action);
    setError(null);
    try {
      await callFn("forumModerate", { action, threadId });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const btn = "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-ink-100 hover:bg-white/10 disabled:opacity-50";
  return (
    <div className="mt-6 rounded-2xl bg-ink-900 p-3 text-white shadow-sm" role="toolbar" aria-label="Outils de modération">
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-2 inline-flex items-center gap-1.5 px-2 text-xs font-semibold tracking-wide text-gold-300 uppercase">
          <ShieldCheck className="size-4" aria-hidden /> Modération
        </span>
        <button type="button" className={btn} disabled={!!busy} onClick={() => run(thread.pinned ? "unpin" : "pin")}>
          {thread.pinned ? <PinOff className="size-4" aria-hidden /> : <Pin className="size-4" aria-hidden />}
          {thread.pinned ? "Désépingler" : "Épingler"}
        </button>
        <button type="button" className={btn} disabled={!!busy} onClick={() => run(thread.locked ? "unlock" : "lock")}>
          {thread.locked ? <LockOpen className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
          {thread.locked ? "Déverrouiller" : "Verrouiller"}
        </button>
        <button type="button" className={btn} disabled={!!busy} onClick={() => run(thread.hidden ? "unhide" : "hide")}>
          {thread.hidden ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
          {thread.hidden ? "Réafficher" : "Masquer"}
        </button>
        <button type="button" className={cx(btn, "ml-auto text-red-300 hover:bg-red-500/20")} disabled={!!busy} onClick={onDelete}>
          <Trash className="size-4" aria-hidden /> Supprimer
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 px-2 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

/* ───────────── Votes ───────────── */

/**
 * Votes de l'utilisateur courant (posts/{p}/votes/{uid}) : une lecture par message, puis état local
 * avec mise à jour optimiste. Le compteur affiché suit le temps réel dès que le serveur l'a mis à jour.
 */
function useMyVotes(threadId: string, postIds: string[], uid: string | null) {
  const [mine, setMine] = useState<Record<string, boolean>>({});
  const [overrides, setOverrides] = useState<Record<string, { from: number; value: number }>>({});
  const [error, setError] = useState<string | null>(null);
  const requested = useRef(new Set<string>());
  const inFlight = useRef(new Set<string>());

  useEffect(() => {
    requested.current = new Set();
    setMine({});
    setOverrides({});
  }, [threadId, uid]);

  useEffect(() => {
    if (!uid) return;
    const missing = postIds.filter((id) => !requested.current.has(id));
    if (!missing.length) return;
    missing.forEach((id) => requested.current.add(id));
    let alive = true;
    Promise.all(
      missing.map((id) =>
        getDoc(doc(db(), `${paths.post(threadId, id)}/votes/${uid}`))
          .then((s) => [id, s.exists()] as const)
          .catch(() => [id, false] as const),
      ),
    ).then((entries) => {
      if (alive) setMine((m) => ({ ...Object.fromEntries(entries), ...m }));
    });
    return () => {
      alive = false;
    };
  }, [threadId, uid, postIds]);

  const display = useCallback(
    (p: WithId<ForumPost>) => {
      const o = overrides[p.id];
      return o && o.from === (p.votes ?? 0) ? o.value : (p.votes ?? 0);
    },
    [overrides],
  );

  const toggle = useCallback(
    async (p: WithId<ForumPost>) => {
      if (inFlight.current.has(p.id)) return;
      inFlight.current.add(p.id);
      const was = !!mine[p.id];
      const base = p.votes ?? 0;
      const current = display(p);
      setMine((m) => ({ ...m, [p.id]: !was }));
      setOverrides((o) => ({ ...o, [p.id]: { from: base, value: Math.max(0, current + (was ? -1 : 1)) } }));
      try {
        const res = await callFn("forumVote", { threadId, postId: p.id, value: was ? 0 : 1 });
        setOverrides((o) => ({ ...o, [p.id]: { from: base, value: res.votes } }));
      } catch (e) {
        setError(errorMessage(e));
        setMine((m) => ({ ...m, [p.id]: was }));
        setOverrides((o) => {
          const { [p.id]: _drop, ...rest } = o;
          return rest;
        });
      } finally {
        inFlight.current.delete(p.id);
      }
    },
    [mine, display, threadId],
  );

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), 5000);
    return () => window.clearTimeout(timer);
  }, [error]);

  return { mine, display, toggle, error };
}
