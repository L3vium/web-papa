/**
 * Appels typés aux Cloud Functions callables. Contrat : shared/src/api.ts.
 *   const { url } = await callFn("createCheckoutSession", { productId, waiverAccepted: true });
 */
import { httpsCallable, FunctionsError } from "firebase/functions";
import type { FnInput, FnName, FnOutputs } from "@shared/api";
import { functions } from "./firebase";

export async function callFn<N extends FnName>(name: N, data: FnInput<N>): Promise<FnOutputs[N]> {
  const fn = httpsCallable<FnInput<N>, FnOutputs[N]>(functions(), name);
  const res = await fn(dropUndefined(data));
  return res.data;
}

/**
 * Le SDK encode `undefined` en `null`, que les schémas zod `.optional()` refusent :
 * on retire donc les clés `undefined` des objets simples avant l'envoi.
 */
function dropUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.map(dropUndefined) as T;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, dropUndefined(v)]),
    ) as T;
  }
  return value;
}

/** Message d'erreur lisible en français pour l'UI. */
export function errorMessage(err: unknown): string {
  if (err instanceof FunctionsError) {
    // Les Functions renvoient des messages déjà rédigés en français pour les erreurs métier.
    if (err.message && err.code !== "functions/internal") return err.message;
    return "Une erreur est survenue. Réessayez dans un instant.";
  }
  const code = (err as { code?: string })?.code ?? "";
  const map: Record<string, string> = {
    "auth/invalid-credential": "Email ou mot de passe incorrect.",
    "auth/wrong-password": "Email ou mot de passe incorrect.",
    "auth/user-not-found": "Email ou mot de passe incorrect.",
    "auth/email-already-in-use": "Impossible de créer ce compte. Essayez de vous connecter ou de réinitialiser votre mot de passe.",
    "auth/weak-password": "Mot de passe trop faible.",
    "auth/password-does-not-meet-requirements":
      "Le mot de passe doit contenir au moins 12 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.",
    "auth/too-many-requests": "Trop de tentatives. Patientez quelques minutes.",
    "auth/invalid-email": "Adresse email invalide.",
    "auth/popup-closed-by-user": "Connexion annulée.",
    "auth/network-request-failed": "Problème de connexion réseau.",
    "auth/invalid-verification-code": "Code de vérification invalide.",
    "auth/requires-recent-login": "Pour des raisons de sécurité, reconnectez-vous puis réessayez.",
    "permission-denied": "Accès refusé.",
    "storage/unauthorized": "Accès refusé.",
  };
  return map[code] ?? "Une erreur est survenue. Réessayez dans un instant.";
}
