/**
 * Éléments de liste du forum : icône de catégorie, ligne de fil, fil d'Ariane, squelettes de chargement.
 */
import type { LucideIcon } from "lucide-react";
import {
  Award,
  BookOpen,
  Briefcase,
  Calculator,
  ChartLine,
  ChevronRight,
  CircleCheckBig,
  Coffee,
  EyeOff,
  GraduationCap,
  Landmark,
  Lightbulb,
  Lock,
  Megaphone,
  MessageSquare,
  MessagesSquare,
  PiggyBank,
  Pin,
  Scale,
  TrendingUp,
  Users,
} from "lucide-react";
import { Link } from "react-router";
import type { ForumThread } from "@shared/models";
import { Badge, cx, timeAgo } from "~/components/ui";
import type { WithId } from "~/lib/firestore-hooks";

const ICONS: Record<string, LucideIcon> = {
  award: Award,
  "book-open": BookOpen,
  briefcase: Briefcase,
  calculator: Calculator,
  "chart-line": ChartLine,
  coffee: Coffee,
  "graduation-cap": GraduationCap,
  landmark: Landmark,
  lightbulb: Lightbulb,
  megaphone: Megaphone,
  "message-square": MessageSquare,
  "messages-square": MessagesSquare,
  "piggy-bank": PiggyBank,
  scale: Scale,
  "trending-up": TrendingUp,
  users: Users,
};

/** Icône d'une catégorie : nom lucide (kebab-case ou PascalCase), emoji, ou icône par défaut. */
export function CategoryIcon({ icon, className }: { icon?: string; className?: string }) {
  const key = (icon ?? "").trim().replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
  const Icon = ICONS[key];
  const base = cx("flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100", className);
  // Nom inconnu (pas un emoji) : icône par défaut plutôt que du texte brut.
  if (Icon || !icon || !/\p{Extended_Pictographic}/u.test(icon)) {
    const I = Icon ?? MessagesSquare;
    return (
      <span className={base} aria-hidden>
        <I className="size-5" />
      </span>
    );
  }
  return (
    <span className={cx(base, "text-xl")} aria-hidden>
      {icon.slice(0, 4)}
    </span>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Fil d'Ariane" className="text-sm text-ink-500">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((it, i) => (
          <li key={`${it.label}-${i}`} className="flex min-w-0 items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-ink-300" aria-hidden />}
            {it.to ? (
              <Link to={it.to} className="truncate hover:text-brand-700">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className="truncate font-medium text-ink-700">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function ThreadStatusBadges({ thread, showHidden }: { thread: ForumThread; showHidden?: boolean }) {
  return (
    <>
      {thread.pinned && (
        <Badge tone="gold">
          <Pin className="size-3" aria-hidden /> Épinglé
        </Badge>
      )}
      {thread.locked && (
        <Badge tone="neutral">
          <Lock className="size-3" aria-hidden /> Verrouillé
        </Badge>
      )}
      {thread.acceptedPostId && (
        <Badge tone="brand">
          <CircleCheckBig className="size-3" aria-hidden /> Résolu
        </Badge>
      )}
      {showHidden && thread.hidden && (
        <Badge tone="red">
          <EyeOff className="size-3" aria-hidden /> Masqué
        </Badge>
      )}
    </>
  );
}

const replies = (n: number) => Math.max(0, (n ?? 1) - 1);

/** Ligne d'un fil dans une liste. */
export function ThreadRow({ thread, categoryTitle }: { thread: WithId<ForumThread>; categoryTitle?: string }) {
  const r = replies(thread.postCount);
  return (
    <li className={cx("group relative flex gap-4 px-4 py-4 transition-colors hover:bg-ink-50/70 sm:px-6", thread.pinned && "bg-gold-300/10")}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <ThreadStatusBadges thread={thread} showHidden />
          {categoryTitle && <span className="text-xs font-medium text-brand-700">{categoryTitle}</span>}
        </div>
        <h3 className="mt-1 font-semibold text-ink-900 group-hover:text-brand-700">
          <Link to={`/forum/t/${thread.id}`} className="before:absolute before:inset-0 focus-visible:outline-none">
            {thread.title}
          </Link>
        </h3>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
          <span>
            par <span className="font-medium text-ink-700">{thread.authorName}</span>
          </span>
          {thread.tags?.length > 0 && (
            <span className="flex flex-wrap gap-1">
              {thread.tags.map((t) => (
                <span key={t} className="rounded bg-ink-100 px-1.5 py-0.5 text-[11px] text-ink-600">
                  #{t}
                </span>
              ))}
            </span>
          )}
        </div>
      </div>
      <div className="hidden shrink-0 flex-col items-end justify-center text-right sm:flex">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-800">
          <MessageSquare className="size-4 text-ink-400" aria-hidden />
          {r}
          <span className="sr-only">{r > 1 ? "réponses" : "réponse"}</span>
        </span>
        <span className="mt-1 text-xs text-ink-500">
          {timeAgo(thread.lastPostAt)}
          {thread.lastPostAuthorName && <span className="block max-w-40 truncate">par {thread.lastPostAuthorName}</span>}
        </span>
      </div>
      <div className="flex shrink-0 items-start text-xs text-ink-500 sm:hidden">
        <span className="flex items-center gap-1">
          <MessageSquare className="size-3.5" aria-hidden /> {r}
        </span>
      </div>
    </li>
  );
}

export function ThreadListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <ul aria-hidden className="divide-y divide-ink-100">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="animate-pulse px-6 py-5">
          <div className="h-4 w-2/3 rounded bg-ink-100" />
          <div className="mt-2 h-3 w-1/3 rounded bg-ink-100" />
        </li>
      ))}
    </ul>
  );
}
