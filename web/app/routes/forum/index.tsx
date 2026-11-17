import { collection, getDocs, limit, orderBy, query, where, type Query } from "firebase/firestore";
import { MessagesSquare, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { toKeywords } from "@shared/api";
import type { ForumCategory, ForumThread } from "@shared/models";
import { paths } from "@shared/models";
import { ForumGate, WriteCta } from "~/components/forum/ForumGate";
import { useForumAccess } from "~/components/forum/access";
import { CategoryIcon, ThreadListSkeleton, ThreadRow } from "~/components/forum/ThreadList";
import { Alert, Badge, ButtonLink, EmptyState, Spinner } from "~/components/ui";
import { db } from "~/lib/firebase";
import { useQuery, type WithId } from "~/lib/firestore-hooks";
import { seo } from "~/lib/seo";

export const meta = () =>
  seo({
    title: "Forum — la communauté",
    description: "Échangez avec des étudiants, jeunes diplômés et professionnels de la finance : entretiens, cas techniques, carrières.",
    path: "/forum",
    noindex: true,
  });

export default function ForumIndex() {
  return (
    <ForumGate>
      <ForumHome />
    </ForumGate>
  );
}

function ForumHome() {
  const { canWrite } = useForumAccess();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";

  const categories = useQuery<ForumCategory>(() => query(collection(db(), paths.forumCategories()), orderBy("order")), []);
  const recent = useQuery<ForumThread>(
    () => query(collection(db(), paths.threads()), where("hidden", "==", false), orderBy("lastPostAt", "desc"), limit(15)),
    [],
  );
  const categoryTitles = useMemo(() => Object.fromEntries(categories.data.map((c) => [c.id, c.title])), [categories.data]);

  return (
    <main>
      <section className="relative overflow-hidden bg-ink-950 text-white">
        <div aria-hidden className="pointer-events-none absolute -top-40 right-0 size-[28rem] rounded-full bg-brand-500/15 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-24 size-[26rem] rounded-full bg-gold-400/10 blur-3xl" />
        <div className="container-page relative py-14 sm:py-20">
          <p className="inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-gold-300 uppercase">
            <MessagesSquare className="size-4" aria-hidden /> Forum
          </p>
          <h1 className="mt-3 max-w-2xl font-display text-4xl font-semibold sm:text-5xl">La communauté</h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-200">
            Questions techniques, préparation d'entretiens, retours d'expérience : avancez plus vite en apprenant des autres.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <SearchBox initial={q} onSearch={(value) => setParams(value ? { q: value } : {}, { replace: !value })} />
            {canWrite && (
              <ButtonLink to="/forum/nouveau" variant="gold" size="lg" className="shrink-0">
                <Plus className="size-4" aria-hidden /> Nouvelle discussion
              </ButtonLink>
            )}
          </div>
        </div>
      </section>

      <div className="container-page space-y-12 py-10 sm:py-14">
        <WriteCta action="lancer une discussion" />

        {q ? (
          <SearchResults q={q} categoryTitles={categoryTitles} onClear={() => setParams({})} />
        ) : (
          <>
            <section aria-labelledby="forum-categories">
              <h2 id="forum-categories" className="font-display text-2xl font-semibold">
                Catégories
              </h2>
              {categories.error ? (
                <Alert tone="error" className="mt-4">
                  Impossible de charger les catégories.
                </Alert>
              ) : categories.loading ? (
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-36 animate-pulse rounded-2xl bg-ink-50" />
                  ))}
                </div>
              ) : categories.data.length === 0 ? (
                <div className="mt-5">
                  <EmptyState title="Le forum ouvre bientôt" description="Les catégories seront disponibles très prochainement." />
                </div>
              ) : (
                <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {categories.data.map((c) => (
                    <CategoryCard key={c.id} category={c} />
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="forum-recent">
              <div className="flex items-end justify-between gap-4">
                <h2 id="forum-recent" className="font-display text-2xl font-semibold">
                  Discussions récentes
                </h2>
              </div>
              <div className="mt-5 overflow-hidden rounded-2xl bg-white ring-1 ring-ink-100 shadow-sm">
                {recent.error ? (
                  <div className="p-6">
                    <Alert tone="error">Impossible de charger les discussions.</Alert>
                  </div>
                ) : recent.loading ? (
                  <ThreadListSkeleton />
                ) : recent.data.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="Aucune discussion pour le moment"
                      description="Lancez la première conversation de la communauté."
                      action={canWrite ? <ButtonLink to="/forum/nouveau">Nouvelle discussion</ButtonLink> : undefined}
                    />
                  </div>
                ) : (
                  <ul className="divide-y divide-ink-100">
                    {recent.data.map((t) => (
                      <ThreadRow key={t.id} thread={t} categoryTitle={categoryTitles[t.categoryId]} />
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function CategoryCard({ category }: { category: WithId<ForumCategory> }) {
  const n = category.threadCount ?? 0;
  return (
    <li className="group relative flex flex-col rounded-2xl bg-white p-5 ring-1 ring-ink-100 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md hover:ring-brand-200">
      <div className="flex items-start gap-4">
        <CategoryIcon icon={category.icon} />
        <div className="min-w-0">
          <h3 className="font-semibold text-ink-900 group-hover:text-brand-700">
            <Link to={`/forum/c/${category.id}`} className="before:absolute before:inset-0 focus-visible:outline-none">
              {category.title}
            </Link>
          </h3>
          {category.staffOnly && (
            <Badge tone="dark" className="mt-1">
              Annonces de l'équipe
            </Badge>
          )}
        </div>
      </div>
      <p className="mt-3 line-clamp-3 flex-1 text-sm text-ink-600">{category.description}</p>
      <p className="mt-4 text-xs font-medium text-ink-500">
        {n} {n > 1 ? "discussions" : "discussion"}
      </p>
    </li>
  );
}

function SearchBox({ initial, onSearch }: { initial: string; onSearch: (q: string) => void }) {
  const [value, setValue] = useState(initial);
  useEffect(() => setValue(initial), [initial]);
  function submit(e: FormEvent) {
    e.preventDefault();
    onSearch(value.trim());
  }
  return (
    <form role="search" onSubmit={submit} className="relative w-full max-w-xl">
      <label htmlFor="forum-search" className="sr-only">
        Rechercher dans le forum
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" aria-hidden />
      <input
        id="forum-search"
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Rechercher un sujet, ou #tag"
        maxLength={100}
        className="h-13 w-full rounded-xl border-0 bg-white pr-28 pl-12 text-ink-900 shadow-lg ring-1 ring-white/20 placeholder:text-ink-400 focus:ring-2 focus:ring-gold-400"
      />
      <button type="submit" className="absolute top-1/2 right-2 h-9 -translate-y-1/2 rounded-lg bg-ink-900 px-4 text-sm font-semibold text-white hover:bg-ink-800">
        Rechercher
      </button>
    </form>
  );
}

type SearchPlan = { ok: true; q: Query; rest: string[]; label: string } | { ok: false; error: string };

function planSearch(raw: string): SearchPlan {
  const threads = collection(db(), paths.threads());
  const text = raw.trim();
  if (text.startsWith("#")) {
    const tag = text.slice(1).trim().toLowerCase().split(/\s+/)[0] ?? "";
    if (tag.length < 2) return { ok: false, error: "Saisissez un tag d'au moins 2 caractères après #." };
    return {
      ok: true,
      q: query(threads, where("tags", "array-contains", tag), where("hidden", "==", false), orderBy("lastPostAt", "desc"), limit(30)),
      rest: [],
      label: `#${tag}`,
    };
  }
  const words = toKeywords(text);
  if (!words.length) return { ok: false, error: "Saisissez au moins un mot de 3 lettres." };
  return {
    ok: true,
    q: query(threads, where("keywords", "array-contains", words[0]), where("hidden", "==", false), orderBy("lastPostAt", "desc"), limit(50)),
    rest: words.slice(1),
    label: text,
  };
}

function SearchResults({ q, categoryTitles, onClear }: { q: string; categoryTitles: Record<string, string>; onClear: () => void }) {
  const [state, setState] = useState<{ loading: boolean; error: string | null; results: WithId<ForumThread>[] }>({ loading: true, error: null, results: [] });

  useEffect(() => {
    let alive = true;
    const plan = planSearch(q);
    if (!plan.ok) {
      setState({ loading: false, error: plan.error, results: [] });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    getDocs(plan.q)
      .then((snap) => {
        if (!alive) return;
        const results = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as ForumThread) }))
          .filter((t) => plan.rest.every((w) => t.keywords?.includes(w)));
        setState({ loading: false, error: null, results });
      })
      .catch(() => alive && setState({ loading: false, error: "La recherche a échoué. Réessayez dans un instant.", results: [] }));
    return () => {
      alive = false;
    };
  }, [q]);

  return (
    <section aria-labelledby="forum-search-results">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="forum-search-results" className="font-display text-2xl font-semibold">
          Résultats pour « {q} »
        </h2>
        <button type="button" onClick={onClear} className="inline-flex items-center gap-1 text-sm font-medium text-ink-600 hover:text-ink-900">
          <X className="size-4" aria-hidden /> Effacer la recherche
        </button>
      </div>
      <div className="mt-5 overflow-hidden rounded-2xl bg-white ring-1 ring-ink-100 shadow-sm" aria-live="polite" aria-busy={state.loading}>
        {state.loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-500">
            <Spinner className="size-4" /> Recherche en cours…
          </div>
        ) : state.error ? (
          <div className="p-6">
            <Alert tone="warning">{state.error}</Alert>
          </div>
        ) : state.results.length === 0 ? (
          <div className="p-6">
            <EmptyState title="Aucun résultat" description="Essayez un autre mot-clé ou un tag (ex. #entretien)." />
          </div>
        ) : (
          <ul className="divide-y divide-ink-100">
            {state.results.map((t) => (
              <ThreadRow key={t.id} thread={t} categoryTitle={categoryTitles[t.categoryId]} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
