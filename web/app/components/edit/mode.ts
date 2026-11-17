/**
 * Phase 2 — éditeur : état « Mode édition » / « Voir comme apprenant » de l'administrateur.
 * Mémorisé par onglet (sessionStorage) et partagé par toutes les pages via un petit store externe.
 * Module léger : il fait partie du bundle apprenant, tout le reste de l'éditeur est chargé à la demande.
 */
import { useSyncExternalStore } from "react";

export interface EditModeState {
  /** Affordances « Modifier » visibles, brouillons superposés. */
  editing: boolean;
  /** Masque toute l'interface admin et n'affiche que le contenu publié. */
  learnerView: boolean;
}

const KEY = "fc.editMode";
const DEFAULT: EditModeState = { editing: false, learnerView: false };
const listeners = new Set<() => void>();
let state: EditModeState | null = null;

function load(): EditModeState {
  if (state) return state;
  try {
    const raw = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<EditModeState>) : {};
    state = { editing: parsed.editing === true, learnerView: parsed.learnerView === true };
  } catch {
    state = DEFAULT;
  }
  return state;
}

export function setEditMode(patch: Partial<EditModeState>) {
  const next = { ...load(), ...patch };
  // Les deux modes s'excluent : voir comme apprenant quitte l'édition, et inversement.
  if (patch.learnerView) next.editing = false;
  if (patch.editing) next.learnerView = false;
  state = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* préférence non mémorisée */
  }
  for (const l of listeners) l();
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useEditMode(): EditModeState {
  return useSyncExternalStore(subscribe, load, () => DEFAULT);
}

/**
 * Vue effective pour la page : `adminView` (admin hors « vue apprenant » : leçons non publiées visibles et badgées),
 * `editing` (affordances d'édition + brouillons).
 */
export function useStaffView(isStaff: boolean) {
  const mode = useEditMode();
  const adminView = isStaff && !mode.learnerView;
  return { adminView, editing: adminView && mode.editing, learnerView: isStaff && mode.learnerView };
}
