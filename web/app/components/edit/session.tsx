/**
 * Phase 2 — éditeur : session d'édition d'une formation (contexte partagé par toutes les affordances).
 *
 *  - formation au statut `draft` : les écritures vont directement dans les documents (personne ne les voit) ;
 *  - sinon : chaque écriture devient un brouillon courses/{c}/drafts/{clé} (admin uniquement), superposé à
 *    l'affichage en mode édition et appliqué par la callable adminPublishDrafts.
 *
 * Toute écriture de l'éditeur passe par `session.commit([...])` : une liste d'opérations sur des cibles
 * relatives à la formation (voir shared/src/drafts.ts).
 */
import { collection, doc, getDoc, getDocs, serverTimestamp, writeBatch, type WriteBatch } from "firebase/firestore";
import { createContext, useCallback, useContext, useMemo, useRef, type ReactNode } from "react";
import {
  courseCounters,
  draftDocPath,
  draftsCollection,
  draftTarget,
  overlayDoc,
  parseTarget,
  targetPath,
  type DraftDoc,
  type DraftMap,
  type DraftOp,
} from "@shared/drafts";
import { paths, type Course, type Lesson } from "@shared/models";
import { AdminProviders } from "~/components/admin/ui";
import { useAuth } from "~/lib/auth";
import { DIRECT_EDITS } from "~/lib/edit-config";
import { db } from "~/lib/firebase";
import { useQuery, type WithId } from "~/lib/firestore-hooks";

export interface EditOp {
  target: string;
  op: DraftOp;
  data?: Record<string, unknown> | null;
}

export interface EditSession {
  courseId: string;
  course: WithId<Course> | null;
  /** Formation en brouillon : écritures directes (pas de brouillons). */
  direct: boolean;
  drafts: DraftMap;
  commit: (ops: EditOp[]) => Promise<void>;
  /** Lit un document tel qu'il apparaît en mode édition (publié + brouillon). */
  read: <T extends object>(target: string) => Promise<T | null>;
}

const EMPTY: DraftMap = new Map();

/** Brouillons d'une formation, indexés par cible (abonnement temps réel, admin uniquement). */
export function useCourseDrafts(courseId: string | null, enabled: boolean): { drafts: DraftMap; loading: boolean } {
  const q = useQuery<DraftDoc>(() => (enabled && courseId ? collection(db(), draftsCollection(courseId)) : null), [courseId, enabled]);
  const drafts = useMemo<DraftMap>(() => {
    if (!q.data.length) return EMPTY;
    const m = new Map<string, DraftDoc>();
    for (const d of q.data) {
      const target = draftTarget(d.id);
      if (target && d.target === target) m.set(target, d);
    }
    return m;
  }, [q.data]);
  return { drafts, loading: q.loading };
}

const MAX_BATCH = 450;

async function runBatches(writes: ((b: WriteBatch) => void)[]) {
  for (let i = 0; i < writes.length; i += MAX_BATCH) {
    const batch = writeBatch(db());
    for (const w of writes.slice(i, i + MAX_BATCH)) w(batch);
    await batch.commit();
  }
}

/** Leçons après application des opérations (compteurs de la formation). */
export function lessonsAfter(lessons: readonly WithId<Lesson>[], ops: readonly EditOp[]): Lesson[] {
  const m = new Map<string, Lesson>(lessons.map((l) => [l.id, l]));
  for (const op of ops) {
    const t = parseTarget(op.target);
    if (t?.kind !== "lesson") continue;
    if (op.op === "delete") m.delete(t.id);
    else m.set(t.id, { ...(op.op === "merge" ? m.get(t.id) : {}), ...(op.data as unknown as Lesson) });
  }
  return [...m.values()];
}

async function commitDirect(courseId: string, ops: readonly EditOp[], lessons: readonly WithId<Lesson>[]) {
  const fs = db();
  const writes: ((b: WriteBatch) => void)[] = [];
  const del = (path: string) => writes.push((b) => b.delete(doc(fs, path)));
  for (const op of ops) {
    const ref = doc(fs, targetPath(courseId, op.target));
    if (op.op === "set") writes.push((b) => b.set(ref, op.data ?? {}));
    else if (op.op === "merge") writes.push((b) => b.set(ref, op.data ?? {}, { merge: true }));
    else {
      writes.push((b) => b.delete(ref));
      const t = parseTarget(op.target);
      if (t?.kind === "lesson" || t?.kind === "deck") {
        const l = t.id;
        if (t.kind === "lesson") [paths.lessonContent(courseId, l), paths.quiz(courseId, l), paths.quizAnswers(courseId, l), paths.deck(courseId, l)].forEach(del);
        const slides = await getDocs(collection(fs, paths.slides(courseId, l)));
        slides.docs.forEach((s) => del(s.ref.path));
        const assets = await getDocs(collection(fs, paths.deckAssets(courseId, l)));
        assets.docs.forEach((s) => del(s.ref.path));
      }
    }
  }
  if (ops.some((o) => parseTarget(o.target)?.kind === "lesson")) {
    const counters = courseCounters(lessonsAfter(lessons, ops));
    writes.push((b) => b.set(doc(fs, paths.course(courseId)), { ...counters, updatedAt: serverTimestamp() }, { merge: true }));
  }
  await runBatches(writes);
}

async function commitDrafts(courseId: string, uid: string, ops: readonly EditOp[], drafts: DraftMap) {
  const fs = db();
  const writes = ops.map((op) => {
    // Fiche de formation : les champs modifiés s'accumulent dans un seul brouillon « merge ».
    const data = op.op === "merge" ? { ...(drafts.get(op.target)?.data ?? {}), ...(op.data ?? {}) } : op.op === "delete" ? null : (op.data ?? {});
    return (b: WriteBatch) => b.set(doc(fs, draftDocPath(courseId, op.target)), { target: op.target, op: op.op, data, updatedBy: uid, updatedAt: serverTimestamp() });
  });
  await runBatches(writes);
}

const Ctx = createContext<EditSession | null>(null);

/** Session d'édition de la page (null hors mode édition). */
export const useEditSession = () => useContext(Ctx);

export function useRequiredEditSession(): EditSession {
  const s = useContext(Ctx);
  if (!s) throw new Error("useRequiredEditSession hors d'une session d'édition");
  return s;
}

export function EditSessionProvider({
  courseId,
  course,
  lessons,
  drafts,
  enabled,
  children,
}: {
  courseId: string;
  /** Fiche publiée (sans brouillon) : son statut décide du mode d'écriture. */
  course: WithId<Course> | null;
  /** Leçons telles qu'affichées en mode édition (compteurs). */
  lessons: readonly WithId<Lesson>[];
  drafts: DraftMap;
  enabled: boolean;
  children: ReactNode;
}) {
  const { user } = useAuth();
  const direct = DIRECT_EDITS || course?.status === "draft";
  const ref = useRef({ lessons, drafts, direct, uid: user?.uid ?? "" });
  ref.current = { lessons, drafts, direct, uid: user?.uid ?? "" };

  const commit = useCallback(
    async (ops: EditOp[]) => {
      if (!ops.length) return;
      const { lessons: ls, drafts: ds, direct: d, uid } = ref.current;
      if (d) await commitDirect(courseId, ops, ls);
      else await commitDrafts(courseId, uid, ops, ds);
    },
    [courseId],
  );

  const read = useCallback(
    async <T extends object>(target: string) => {
      const snap = await getDoc(doc(db(), targetPath(courseId, target)));
      return overlayDoc<T>(snap.exists() ? (snap.data() as T) : null, ref.current.drafts.get(target));
    },
    [courseId],
  );

  const session = useMemo<EditSession | null>(
    () => (enabled ? { courseId, course, direct, drafts, commit, read } : null),
    [enabled, courseId, course, direct, drafts, commit, read],
  );
  return (
    <AdminProviders>
      <Ctx.Provider value={session}>{children}</Ctx.Provider>
    </AdminProviders>
  );
}
