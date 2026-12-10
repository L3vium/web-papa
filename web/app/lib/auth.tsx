/**
 * Contexte d'authentification : utilisateur Firebase + custom claims (rôles/droits posés par le serveur).
 * Les claims ne sont qu'un confort d'affichage : la sécurité réelle est appliquée par les règles et les Functions.
 */
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getMultiFactorResolver,
  GoogleAuthProvider,
  onIdTokenChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  TotpMultiFactorGenerator,
  updateProfile,
  type MultiFactorError,
  type MultiFactorInfo,
  type MultiFactorResolver,
  type User,
} from "firebase/auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { auth, isFirebaseConfigured } from "./firebase";

export interface Claims {
  admin: boolean;
  moderator: boolean;
  member: boolean;
  banned: boolean;
  mfa: boolean;
}

const NO_CLAIMS: Claims = { admin: false, moderator: false, member: false, banned: false, mfa: false };

interface AuthState {
  user: User | null;
  claims: Claims;
  loading: boolean;
  /** Force le rafraîchissement du jeton (après un paiement, un changement de rôle…). */
  refresh: () => Promise<Claims>;
}

const AuthContext = createContext<AuthState>({
  user: null,
  claims: NO_CLAIMS,
  loading: true,
  refresh: async () => NO_CLAIMS,
});

async function readClaims(user: User, force = false): Promise<Claims> {
  const { claims } = await user.getIdTokenResult(force);
  const firebaseClaim = claims.firebase as { sign_in_second_factor?: string } | undefined;
  return {
    admin: claims.admin === true,
    moderator: claims.moderator === true,
    member: claims.member === true,
    banned: claims.banned === true,
    mfa: Boolean(firebaseClaim?.sign_in_second_factor) || claims.mfaExempt === true,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ user: User | null; claims: Claims; loading: boolean; v: number }>({
    user: null,
    claims: NO_CLAIMS,
    loading: true,
    v: 0,
  });

  useEffect(() => {
    let seq = 0;
    if (!isFirebaseConfigured()) {
      // Build sans configuration Firebase : le site public reste consultable, l'espace membre est indisponible.
      console.error("Configuration Firebase absente (VITE_FIREBASE_*) — voir docs/SETUP.md.");
      setState((s) => ({ ...s, loading: false, v: s.v + 1 }));
      return;
    }
    return onIdTokenChanged(auth(), async (u) => {
      const mine = ++seq;
      let claims = NO_CLAIMS;
      if (u) {
        try {
          claims = await readClaims(u);
        } catch {
          claims = NO_CLAIMS;
        }
      }
      // Ignore les réponses obsolètes (plusieurs changements de jeton rapprochés).
      if (mine !== seq) return;
      // user + claims publiés ensemble : jamais d'état intermédiaire « connecté sans claims ».
      setState((s) => ({ user: u, claims, loading: false, v: s.v + 1 }));
    });
  }, []);

  const refresh = useCallback(async () => {
    const u = auth().currentUser;
    if (!u) return NO_CLAIMS;
    await u.reload();
    const c = await readClaims(u, true);
    // `v` force un nouveau rendu : reload() mute l'objet User (emailVerified…) sans changer sa référence.
    setState((s) => ({ user: auth().currentUser, claims: c, loading: false, v: s.v + 1 }));
    return c;
  }, []);

  const value = useMemo(
    () => ({ user: state.user, claims: state.claims, loading: state.loading, refresh }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/* ───────────── Actions ───────────── */

const actionUrl = () => `${window.location.origin}/connexion?verifie=1`;

const VERIF_KEY = "fc.verificationSentAt";
/** Mémorise l'heure du dernier envoi d'email de vérification (délai anti-spam côté UI). */
function markVerificationSent() {
  try {
    sessionStorage.setItem(VERIF_KEY, String(Date.now()));
  } catch {
    /* stockage indisponible : pas de délai mémorisé */
  }
}
/** Secondes restantes avant de pouvoir renvoyer l'email de vérification. */
export function verificationCooldownLeft(cooldownSec = 60): number {
  try {
    const at = Number(sessionStorage.getItem(VERIF_KEY) ?? 0);
    return Math.max(0, Math.ceil((at + cooldownSec * 1000 - Date.now()) / 1000));
  } catch {
    return 0;
  }
}

export async function signUpWithEmail(email: string, password: string, displayName: string) {
  const cred = await createUserWithEmailAndPassword(auth(), email.trim(), password);
  await updateProfile(cred.user, { displayName: displayName.trim() });
  await sendEmailVerification(cred.user, { url: actionUrl() });
  markVerificationSent();
  return cred.user;
}

/** Peut lever `auth/multi-factor-auth-required` → utiliser getMultiFactorResolver (page connexion). */
export const signInWithEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth(), email.trim(), password);

function googleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

export function signInWithGoogle() {
  return signInWithPopup(auth(), googleProvider());
}

export const resendVerification = async () => {
  const u = auth().currentUser;
  if (!u) return;
  await sendEmailVerification(u, { url: actionUrl() });
  markVerificationSent();
};

/** Ne révèle jamais si l'email existe (anti-énumération) : l'UI affiche toujours le même message. */
export async function requestPasswordReset(email: string) {
  try {
    await sendPasswordResetEmail(auth(), email.trim(), { url: `${window.location.origin}/connexion` });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "auth/too-many-requests" || code === "auth/invalid-email") throw e;
  }
}

export const signOut = () => fbSignOut(auth());

/* ───────────── Ré-authentification & MFA ───────────── */

/** L'utilisateur possède-t-il un mot de passe (sinon : Google uniquement) ? */
export const hasPasswordProvider = (user: User | null) =>
  !!user?.providerData.some((p) => p.providerId === EmailAuthProvider.PROVIDER_ID);
export const hasGoogleProvider = (user: User | null) =>
  !!user?.providerData.some((p) => p.providerId === GoogleAuthProvider.PROVIDER_ID);

/** Ré-authentification par mot de passe. Peut lever `auth/multi-factor-auth-required`. */
export async function reauthWithPassword(password: string) {
  const u = auth().currentUser;
  if (!u?.email) throw Object.assign(new Error("Aucun utilisateur connecté."), { code: "auth/no-current-user" });
  return reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, password));
}

/** Ré-authentification Google (popup). Peut lever `auth/multi-factor-auth-required`. */
export async function reauthWithGoogle() {
  const u = auth().currentUser;
  if (!u) throw Object.assign(new Error("Aucun utilisateur connecté."), { code: "auth/no-current-user" });
  return reauthenticateWithPopup(u, googleProvider());
}

/** Si l'erreur exige un second facteur, renvoie le résolveur + l'indice TOTP (sinon null). */
export function totpChallengeFrom(err: unknown): { resolver: MultiFactorResolver; hint: MultiFactorInfo | null } | null {
  if ((err as { code?: string })?.code !== "auth/multi-factor-auth-required") return null;
  const resolver = getMultiFactorResolver(auth(), err as MultiFactorError);
  const hint = resolver.hints.find((h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID) ?? null;
  return { resolver, hint };
}

/** Termine une connexion / ré-authentification avec un code TOTP à 6 chiffres. */
export function resolveTotp(resolver: MultiFactorResolver, hint: MultiFactorInfo, code: string) {
  const assertion = TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code.replace(/\s/g, ""));
  return resolver.resolveSignIn(assertion);
}

/**
 * Redirection post-connexion sûre : uniquement un chemin relatif du même site
 * (pas de `//evil.com`, `/\evil.com`, schéma, caractère de contrôle ni boucle vers les pages d'auth).
 */
export function safeRedirect(raw: string | null | undefined, fallback = "/formations"): string {
  if (!raw || raw.length > 2048) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;
  if (/^\/(connexion|inscription|mot-de-passe-oublie|verifier-email)(\/|\?|#|$)/.test(raw)) return fallback;
  return raw;
}

/* ───────────── Gardes de routes ───────────── */

export function FullPageSpinner() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Chargement">
      <span className="size-8 animate-spin rounded-full border-2 border-ink-200 border-t-brand-600" />
    </div>
  );
}

/**
 * Protège une zone : connexion requise, email vérifié requis (sauf Google), non banni,
 * et rôle optionnel (admin exige aussi la MFA).
 */
export function RequireAuth({ children, role }: { children: ReactNode; role?: "admin" | "moderator" }) {
  const { user, claims, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to={`/connexion?suite=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (!user.emailVerified) return <Navigate to="/verifier-email" replace />;
  if (claims.banned) return <Navigate to="/compte-suspendu" replace />;
  if (role === "admin" && !claims.admin) return <Navigate to="/app" replace />;
  if (role === "admin" && !claims.mfa) return <Navigate to="/app/compte?mfa=requis" replace />;
  if (role === "moderator" && !(claims.admin || claims.moderator)) return <Navigate to="/app" replace />;
  return <>{children}</>;
}
