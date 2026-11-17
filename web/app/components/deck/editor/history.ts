/**
 * Phase 2 — éditeur : historique annuler / rétablir (fonctions pures, testées dans web/test/history.test.ts).
 *
 * Les modifications rapprochées d'une même « clé » (un glisser, une saisie dans un champ) sont fusionnées
 * en une seule entrée : un Ctrl+Z annule tout le déplacement, pas chaque pixel.
 */
export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  lastKey: string | null;
  lastAt: number;
}

export const HISTORY_LIMIT = 100;
export const MERGE_WINDOW_MS = 800;

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], lastKey: null, lastAt: 0 };
}

export function pushHistory<T>(h: History<T>, next: T, opts: { key?: string; now?: number; limit?: number; mergeWindowMs?: number } = {}): History<T> {
  if (Object.is(next, h.present)) return h;
  const now = opts.now ?? Date.now();
  const key = opts.key ?? null;
  if (key && key === h.lastKey && now - h.lastAt <= (opts.mergeWindowMs ?? MERGE_WINDOW_MS)) {
    return { ...h, present: next, future: [], lastAt: now };
  }
  const limit = opts.limit ?? HISTORY_LIMIT;
  const past = [...h.past, h.present];
  return { past: past.length > limit ? past.slice(past.length - limit) : past, present: next, future: [], lastKey: key, lastAt: now };
}

export const canUndo = (h: History<unknown>) => h.past.length > 0;
export const canRedo = (h: History<unknown>) => h.future.length > 0;

export function undoHistory<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  const present = h.past[h.past.length - 1]!;
  return { past: h.past.slice(0, -1), present, future: [h.present, ...h.future], lastKey: null, lastAt: 0 };
}

export function redoHistory<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  const [present, ...future] = h.future;
  return { past: [...h.past, h.present], present: present!, future, lastKey: null, lastAt: 0 };
}

/** Coupe la fusion en cours (fin d'un glisser) : la prochaine modification crée une nouvelle entrée. */
export const sealHistory = <T>(h: History<T>): History<T> => (h.lastKey ? { ...h, lastKey: null } : h);
