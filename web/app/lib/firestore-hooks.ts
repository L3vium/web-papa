/**
 * Hooks Firestore temps réel. Exemple :
 *   const { data: course } = useDocument<Course>(paths.course(id));
 *   const { data: lessons } = useQuery<Lesson>(() => query(collection(db(), paths.lessons(id)), orderBy("order")), [id]);
 */
import {
  doc,
  onSnapshot,
  type DocumentData,
  type Query,
} from "firebase/firestore";
import { useEffect, useState, type DependencyList } from "react";
import { SITE_CONFIG_DEFAULTS } from "./site-config";
import { db, isFirebaseConfigured } from "./firebase";
import type { SiteConfig } from "@shared/models";
import { paths } from "@shared/models";

export type WithId<T> = T & { id: string };

interface State<T> {
  data: T;
  loading: boolean;
  error: Error | null;
}

/** Abonnement à un document. `path` null = pas d'abonnement (ex. utilisateur non connecté). */
export function useDocument<T = DocumentData>(path: string | null): State<WithId<T> | null> {
  const [state, setState] = useState<State<WithId<T> | null>>({ data: null, loading: !!path, error: null });
  useEffect(() => {
    if (!path || !isFirebaseConfigured()) {
      setState({ data: null, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    return onSnapshot(
      doc(db(), path),
      (snap) => setState({ data: snap.exists() ? ({ id: snap.id, ...(snap.data() as T) } as WithId<T>) : null, loading: false, error: null }),
      (error) => setState({ data: null, loading: false, error }),
    );
  }, [path]);
  return state;
}

/** Abonnement à une requête. `build` renvoie null pour ne rien écouter. */
export function useQuery<T = DocumentData>(build: () => Query | null, deps: DependencyList): State<WithId<T>[]> {
  const [state, setState] = useState<State<WithId<T>[]>>({ data: [], loading: true, error: null });
  useEffect(() => {
    const q = isFirebaseConfigured() ? build() : null;
    if (!q) {
      setState({ data: [], loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    return onSnapshot(
      q,
      (snap) => setState({ data: snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) })), loading: false, error: null }),
      (error) => setState({ data: [], loading: false, error }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

/** Configuration publique du site (accès forum, maintenance, annonce). */
export function useSiteConfig(): SiteConfig & { loading: boolean } {
  const { data, loading } = useDocument<SiteConfig>(paths.siteConfig());
  return { ...SITE_CONFIG_DEFAULTS, ...(data ?? {}), loading };
}
