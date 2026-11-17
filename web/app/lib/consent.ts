/**
 * Consentement cookies (RGPD / lignes directrices CNIL).
 *
 * - Par défaut : TOUT est refusé (aucun traceur non essentiel tant que l'utilisateur n'a pas accepté).
 * - Le choix est conservé dans localStorage (try/catch : navigation privée, stockage bloqué…).
 * - Le choix expire au bout de 6 mois (recommandation CNIL) → le bandeau réapparaît.
 * - Aucun outil d'analytics n'est chargé pour l'instant. Pour en ajouter un plus tard :
 *     const { consent } = useConsent();
 *     useEffect(() => { if (consent?.analytics) loadAnalytics(); }, [consent?.analytics]);
 *   et documenter le traceur dans /cookies et /confidentialite.
 */
import { useCallback, useSyncExternalStore } from "react";

export const CONSENT_STORAGE_KEY = "fc-consent-v1";
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 182; // ≈ 6 mois

export type ConsentCategory = "analytics" | "marketing";

export interface ConsentChoice {
  analytics: boolean;
  marketing: boolean;
  /** ISO date du choix. */
  decidedAt: string;
  version: 1;
}

interface Snapshot {
  /** false pendant le pré-rendu / avant hydratation : ne rien afficher. */
  ready: boolean;
  consent: ConsentChoice | null;
  /** Panneau « Personnaliser » ouvert (depuis le bandeau ou le lien « Gérer les cookies »). */
  preferencesOpen: boolean;
}

const SERVER_SNAPSHOT: Snapshot = { ready: false, consent: null, preferencesOpen: false };

let snapshot: Snapshot = SERVER_SNAPSHOT;
let initialized = false;
const listeners = new Set<() => void>();

function read(): ConsentChoice | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConsentChoice>;
    if (parsed?.version !== 1 || typeof parsed.decidedAt !== "string") return null;
    if (Date.now() - new Date(parsed.decidedAt).getTime() > MAX_AGE_MS) return null;
    return { version: 1, decidedAt: parsed.decidedAt, analytics: parsed.analytics === true, marketing: parsed.marketing === true };
  } catch {
    return null;
  }
}

function write(choice: ConsentChoice | null) {
  try {
    if (choice) window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(choice));
    else window.localStorage.removeItem(CONSENT_STORAGE_KEY);
  } catch {
    /* stockage indisponible : le choix vaut pour la session en cours uniquement */
  }
}

function set(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  if (!initialized && typeof window !== "undefined") {
    initialized = true;
    snapshot = { ready: true, consent: read(), preferencesOpen: false };
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => snapshot;
const getServerSnapshot = () => SERVER_SNAPSHOT;

function decide(analytics: boolean, marketing: boolean) {
  const choice: ConsentChoice = { version: 1, decidedAt: new Date().toISOString(), analytics, marketing };
  write(choice);
  set({ consent: choice, preferencesOpen: false });
}

export function useConsent() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return {
    ...state,
    /** true si l'utilisateur a déjà fait un choix (le bandeau est alors masqué). */
    decided: state.consent !== null,
    /** Autorisation effective d'une catégorie (false tant qu'aucun choix explicite). */
    allowed: (category: ConsentCategory) => state.consent?.[category] === true,
    acceptAll: useCallback(() => decide(true, true), []),
    rejectAll: useCallback(() => decide(false, false), []),
    save: useCallback((c: { analytics: boolean; marketing: boolean }) => decide(c.analytics, c.marketing), []),
    openPreferences: useCallback(() => set({ preferencesOpen: true }), []),
    closePreferences: useCallback(() => set({ preferencesOpen: false }), []),
  };
}
