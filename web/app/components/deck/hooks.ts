/**
 * Hooks de données du moteur de slides : chargement d'un support, URL Storage des images,
 * saisies de l'apprenant (users/{uid}/deckData/{courseId}__{lessonId}, sauvegarde différée).
 */
import { collection, doc, orderBy, query, serverTimestamp, setDoc } from "firebase/firestore";
import { getDownloadURL, ref } from "firebase/storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Deck } from "@shared/deck";
import { draftTargets, overlayCollection, overlayDoc, type DraftMap } from "@shared/drafts";
import { DECK_DATA_MAX_CHANGED, DECK_DATA_MAX_VALUE, deckDataPath, paths, type DeckLearnerData } from "@shared/models";
import { useAuth } from "~/lib/auth";
import { db, storage } from "~/lib/firebase";
import { useDocument, useQuery } from "~/lib/firestore-hooks";
import { isFsAsset, readFsAsset } from "./fs-assets";
import { normalizeSlide, normalizeTheme, type SlideWithId } from "./model";

/**
 * Support d'une leçon : métadonnées + slides triées par `order` et normalisées.
 * Par défaut, les slides masquées sont exclues : les index obtenus sont ceux des cues (SlideCue.slide).
 * L'éditeur passe `includeHidden` pour tout voir.
 * Phase 2 — éditeur : `drafts` superpose les brouillons de la formation (mode édition d'un admin).
 */
export function useDeck(
  courseId: string | null,
  lessonId: string | null,
  enabled: boolean,
  { includeHidden = false, drafts }: { includeHidden?: boolean; drafts?: DraftMap } = {},
) {
  const on = enabled && !!courseId && !!lessonId;
  const deck = useDocument<Deck>(on ? paths.deck(courseId!, lessonId!) : null);
  const raw = useQuery<Record<string, unknown>>(
    () => (on ? query(collection(db(), paths.slides(courseId!, lessonId!)), orderBy("order")) : null),
    [courseId, lessonId, on],
  );
  const deckData = useMemo(
    () => (drafts?.size && lessonId ? overlayDoc<Deck>(deck.data, drafts.get(draftTargets.deck(lessonId))) : deck.data),
    [deck.data, drafts, lessonId],
  );
  const rawSlides = useMemo(() => {
    if (!drafts?.size || !lessonId) return raw.data;
    if (drafts.get(draftTargets.deck(lessonId))?.op === "delete") return [];
    return overlayCollection(raw.data, drafts, `decks/${lessonId}/slides`).sort((a, b) => Number(a.order) - Number(b.order));
  }, [raw.data, drafts, lessonId]);
  const slides = useMemo<SlideWithId[]>(
    () =>
      rawSlides.flatMap((s) => {
        const n = normalizeSlide(s);
        return n && (includeHidden || !n.hidden) ? [{ ...n, id: s.id }] : [];
      }),
    [rawSlides, includeHidden],
  );
  const theme = useMemo(() => normalizeTheme(deckData?.theme), [deckData?.theme]);
  return {
    title: deckData?.title ?? "",
    theme,
    slides,
    /** Le document support existe (publié ou en brouillon). */
    exists: !!deckData,
    loading: on && (deck.loading || raw.loading),
    error: deck.error ?? raw.error,
  };
}

const urlCache = new Map<string, Promise<string>>();

/** URL affichable d'une image : https telle quelle, image Firestore fs:… → data URL, chemin Storage deck-assets/… → URL de téléchargement. */
export function useStorageUrl(src: string | undefined): { url: string | null; error: boolean } {
  const [state, setState] = useState<{ url: string | null; error: boolean }>({ url: null, error: false });
  useEffect(() => {
    if (!src) return setState({ url: null, error: false });
    if (/^https:\/\//i.test(src)) return setState({ url: src, error: false });
    const fsAsset = isFsAsset(src);
    if (!fsAsset && (!src.startsWith("deck-assets/") || src.includes(".."))) return setState({ url: null, error: true });
    let alive = true;
    let p = fsAsset ? readFsAsset(src) : urlCache.get(src);
    if (!p) {
      p = getDownloadURL(ref(storage(), src));
      urlCache.set(src, p);
      p.catch(() => urlCache.delete(src));
    }
    p.then(
      (url) => alive && setState({ url, error: false }),
      () => alive && setState({ url: null, error: true }),
    );
    return () => {
      alive = false;
    };
  }, [src]);
  return state;
}

export type SaveState = "idle" | "saving" | "saved" | "error";

export interface LearnerData {
  /** false : pas d'utilisateur connecté (saisies non sauvegardées). */
  enabled: boolean;
  values: Record<string, string>;
  setValue: (key: string, value: string) => void;
  saveState: SaveState;
}

const SAVE_DELAY_MS = 800;

/**
 * Saisies de l'apprenant pour un support. Les modifications sont regroupées (≤ 10 clés par écriture,
 * contrainte des règles) et envoyées après 800 ms d'inactivité, puis au démontage.
 */
export function useDeckLearnerData(courseId: string | null, lessonId: string | null): LearnerData {
  const { user } = useAuth();
  const path = user && courseId && lessonId ? deckDataPath(user.uid, courseId, lessonId) : null;
  const remote = useDocument<DeckLearnerData>(path);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const pending = useRef(new Map<string, string>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pathRef = useRef(path);
  pathRef.current = path;

  /** Envoie les saisies en attente vers `p` (instantané pris immédiatement, écritures par lots de 10 clés). */
  const flush = useCallback(async (p: string | null) => {
    if (!p || pending.current.size === 0) return;
    const entries = [...pending.current.entries()];
    pending.current.clear();
    setSaveState("saving");
    try {
      for (let i = 0; i < entries.length; i += DECK_DATA_MAX_CHANGED) {
        const batch = entries.slice(i, i + DECK_DATA_MAX_CHANGED);
        await setDoc(
          doc(db(), p),
          { values: Object.fromEntries(batch), changed: batch.map(([k]) => k), updatedAt: serverTimestamp() },
          { merge: true },
        );
      }
      if (pending.current.size === 0) setSaveState("saved");
    } catch (err) {
      console.warn("Saisie non enregistrée", err);
      setSaveState("error");
    }
  }, []);

  const setValue = useCallback(
    (key: string, value: string) => {
      const v = value.slice(0, DECK_DATA_MAX_VALUE);
      setLocal((l) => ({ ...l, [key]: v }));
      const p = pathRef.current;
      if (!p) return;
      pending.current.set(key, v);
      setSaveState("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(p), SAVE_DELAY_MS);
    },
    [flush],
  );

  // Changement de leçon / démontage : envoie ce qui reste vers l'ancien document.
  useEffect(() => {
    const p = path;
    return () => {
      clearTimeout(timer.current);
      void flush(p);
    };
  }, [path, flush]);
  useEffect(() => setLocal({}), [path]);

  const values = useMemo(() => ({ ...(remote.data?.values ?? {}), ...local }), [remote.data?.values, local]);
  return { enabled: !!path, values, setValue, saveState };
}
