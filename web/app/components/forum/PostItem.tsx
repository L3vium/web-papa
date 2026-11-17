/**
 * Un message de fil : auteur + badge, corps Markdown sûr, votes « utile », réponse acceptée,
 * édition inline, suppression, signalement et masquage (modération).
 */
import { CircleCheckBig, Eye, EyeOff, Flag, Pencil, Quote, ThumbsUp, Trash } from "lucide-react";
import { useState } from "react";
import { LIMITS } from "@shared/constants";
import type { ForumPost, PublicProfile, Ts } from "@shared/models";
import { Markdown } from "~/components/Markdown";
import { Alert, Badge, Button, cx, formatDate, timeAgo } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import type { WithId } from "~/lib/firestore-hooks";
import { Avatar, RoleBadge } from "./Author";
import { MarkdownEditor } from "./MarkdownEditor";

export interface PostPermissions {
  me: string | null;
  isStaff: boolean;
  canWrite: boolean;
  /** Auteur du fil ou staff : peut choisir la réponse acceptée. */
  canAccept: boolean;
  locked: boolean;
}

interface Props {
  threadId: string;
  threadAuthorId: string;
  post: WithId<ForumPost>;
  profile?: PublicProfile | null;
  perms: PostPermissions;
  accepted: boolean;
  highlighted: boolean;
  votes: number;
  voted: boolean;
  onVote: () => void;
  onAccept: () => Promise<void>;
  onDelete: () => void;
  onReport: () => void;
  onQuote?: () => void;
}

function When({ ts, prefix }: { ts?: Ts | null; prefix?: string }) {
  if (!ts) return null;
  const d = ts.toDate();
  return (
    <time dateTime={d.toISOString()} title={formatDate(d, true)}>
      {prefix}
      {timeAgo(d)}
    </time>
  );
}

const actionCls =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-800 disabled:cursor-not-allowed disabled:opacity-50";

export function PostItem({ threadId, threadAuthorId, post, profile, perms, accepted, highlighted, votes, voted, onVote, onAccept, onDelete, onReport, onQuote }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [saving, setSaving] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [moderating, setModerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mine = perms.me === post.authorId;
  const isOp = post.authorId === threadAuthorId;
  const canEdit = !post.deleted && (perms.isStaff || (mine && perms.canWrite && !perms.locked));
  const canDelete = !post.deleted && (mine || perms.isStaff);
  const canVote = !post.deleted && !!perms.me && perms.canWrite && !mine;
  const showAccept = !post.isFirst && !post.deleted && !post.hidden && perms.canAccept;
  const name = profile?.displayName || post.authorName;

  async function save() {
    if (saving) return;
    const len = draft.trim().length;
    if (len < LIMITS.postBody.min || len > LIMITS.postBody.max) {
      setError(len < LIMITS.postBody.min ? "Votre message est trop court." : "Votre message est trop long.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await callFn("forumEditPost", { threadId, postId: post.id, body: draft });
      setEditing(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function accept() {
    setAccepting(true);
    setError(null);
    try {
      await onAccept();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setAccepting(false);
    }
  }

  async function toggleHidden() {
    setModerating(true);
    setError(null);
    try {
      await callFn("forumModerate", { action: post.hidden ? "unhidePost" : "hidePost", threadId, postId: post.id });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setModerating(false);
    }
  }

  return (
    <article
      id={post.id}
      aria-label={`Message de ${name}`}
      className={cx(
        "scroll-mt-28 rounded-2xl bg-white ring-1 transition-shadow",
        accepted ? "ring-2 ring-brand-400 shadow-md shadow-brand-900/5" : "ring-ink-100 shadow-sm",
        post.hidden && "bg-red-50/40 ring-red-200",
        highlighted && "ring-2 ring-gold-400 shadow-lg shadow-gold-400/20",
      )}
    >
      {accepted && (
        <div className="flex items-center gap-2 rounded-t-2xl bg-brand-50 px-5 py-2 text-sm font-semibold text-brand-800">
          <CircleCheckBig className="size-4" aria-hidden /> Réponse acceptée
        </div>
      )}
      <div className="flex gap-3 p-5 sm:gap-4 sm:p-6">
        <Avatar uid={post.authorId} name={name} profile={profile} />
        <div className="min-w-0 flex-1">
          <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-ink-900">{name}</span>
            <RoleBadge badge={profile?.badge} />
            {isOp && !post.isFirst && <Badge tone="neutral">Auteur</Badge>}
            {post.hidden && (
              <Badge tone="red">
                <EyeOff className="size-3" aria-hidden /> Masqué
              </Badge>
            )}
            <span className="text-xs text-ink-500">
              <When ts={post.createdAt} />
              {post.editedAt && !post.deleted && (
                <span className="italic" title={formatDate(post.editedAt.toDate(), true)}>
                  {" "}
                  · modifié
                </span>
              )}
            </span>
          </header>

          <div className="mt-3">
            {post.deleted ? (
              <p className="text-sm text-ink-400 italic">Message supprimé</p>
            ) : editing ? (
              <div className="space-y-3">
                <MarkdownEditor label="Modifier le message" hideLabel value={draft} onChange={setDraft} rows={8} disabled={saving} onSubmit={save} autoFocus />
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditing(false);
                      setDraft(post.body);
                      setError(null);
                    }}
                    disabled={saving}
                  >
                    Annuler
                  </Button>
                  <Button size="sm" onClick={save} loading={saving}>
                    Enregistrer
                  </Button>
                </div>
              </div>
            ) : (
              <Markdown className="prose-content break-words">{post.body}</Markdown>
            )}
          </div>

          <div aria-live="assertive">{error && <Alert tone="error" className="mt-3">{error}</Alert>}</div>

          {!editing && (
            <footer className="mt-4 flex flex-wrap items-center gap-1">
              <button
                type="button"
                className={cx(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ring-1 transition-colors disabled:cursor-not-allowed",
                  voted ? "bg-brand-50 text-brand-700 ring-brand-200" : "text-ink-600 ring-ink-200 hover:bg-ink-50",
                  !canVote && "opacity-70",
                )}
                aria-pressed={voted}
                aria-label={`${voted ? "Retirer mon vote utile" : "Marquer comme utile"} (${votes})`}
                title={mine ? "Vous ne pouvez pas voter pour votre propre message" : !canVote ? "Votes réservés aux participants" : undefined}
                disabled={!canVote}
                onClick={onVote}
              >
                <ThumbsUp className={cx("size-3.5", voted && "fill-current")} aria-hidden /> Utile
                <span className="tabular-nums">{votes}</span>
              </button>

              {showAccept && (
                <button type="button" className={cx(actionCls, accepted && "text-brand-700")} onClick={accept} disabled={accepting}>
                  <CircleCheckBig className="size-3.5" aria-hidden />
                  {accepted ? "Retirer la réponse acceptée" : "Accepter cette réponse"}
                </button>
              )}

              <span className="ml-auto flex flex-wrap items-center gap-1">
                {onQuote && !post.deleted && perms.canWrite && (!perms.locked || perms.isStaff) && (
                  <button type="button" className={actionCls} onClick={onQuote}>
                    <Quote className="size-3.5" aria-hidden /> Citer
                  </button>
                )}
                {canEdit && (
                  <button
                    type="button"
                    className={actionCls}
                    onClick={() => {
                      setDraft(post.body);
                      setEditing(true);
                    }}
                  >
                    <Pencil className="size-3.5" aria-hidden /> Modifier
                  </button>
                )}
                {canDelete && (
                  <button type="button" className={cx(actionCls, "hover:text-red-700")} onClick={onDelete}>
                    <Trash className="size-3.5" aria-hidden /> Supprimer
                  </button>
                )}
                {perms.me && !mine && !post.deleted && (
                  <button type="button" className={actionCls} onClick={onReport}>
                    <Flag className="size-3.5" aria-hidden /> Signaler
                  </button>
                )}
                {perms.isStaff && (
                  <button type="button" className={cx(actionCls, "text-red-700/80")} onClick={toggleHidden} disabled={moderating}>
                    {post.hidden ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
                    {post.hidden ? "Réafficher" : "Masquer"}
                  </button>
                )}
              </span>
            </footer>
          )}
        </div>
      </div>
    </article>
  );
}
