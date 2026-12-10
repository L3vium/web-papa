/**
 * Fabrique de callables sécurisées : région UE, App Check, authentification, rôles, validation zod.
 * Toute callable du projet DOIT passer par `callable()` — c'est le point de contrôle unique.
 */
import { onCall, HttpsError, type CallableRequest, type CallableOptions } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import type { z } from "zod";
import { schemas, type FnName, type FnOutputs } from "@shared/api";
import { FUNCTIONS_REGION } from "@shared/constants";
import { IS_EMULATOR } from "./admin";

export interface AuthedContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  token: Record<string, unknown>;
  isAdmin: boolean;
  isModerator: boolean;
  isMember: boolean;
  raw: CallableRequest<unknown>;
}

interface Options {
  /** Rôle requis. "admin" exige aussi la MFA (sauf compte de dev mfaExempt). */
  role?: "admin" | "moderator";
  /** Email vérifié requis (défaut : true). */
  requireVerifiedEmail?: boolean;
  /** Options Cloud Functions supplémentaires (secrets, mémoire, timeout…). */
  fn?: Omit<CallableOptions, "region" | "enforceAppCheck">;
}

/**
 * App Check exigé sauf émulateur ou APP_CHECK_ENFORCE=false (variable non secrète, lue au déploiement et à
 * l'exécution) : la production n'a pas encore de clé reCAPTCHA Enterprise, le client n'envoie donc pas de jeton.
 */
const ENFORCE_APP_CHECK = !IS_EMULATOR && process.env.APP_CHECK_ENFORCE !== "false";

export function callable<N extends FnName>(
  name: N,
  opts: Options,
  handler: (data: z.output<(typeof schemas)[N]>, ctx: AuthedContext) => Promise<FnOutputs[N]>,
) {
  return onCall(
    {
      region: FUNCTIONS_REGION,
      enforceAppCheck: ENFORCE_APP_CHECK,
      ...opts.fn,
    },
    async (req) => {
      if (!req.auth) throw new HttpsError("unauthenticated", "Connexion requise.");
      const token = req.auth.token as Record<string, unknown> & { firebase?: { sign_in_second_factor?: string } };
      if (token.banned === true) throw new HttpsError("permission-denied", "Votre compte est suspendu.");
      if ((opts.requireVerifiedEmail ?? true) && token.email_verified !== true) {
        throw new HttpsError("failed-precondition", "Veuillez d'abord vérifier votre adresse email.");
      }
      const hasMfa = token.mfaExempt === true || Boolean(token.firebase?.sign_in_second_factor);
      const isAdmin = token.admin === true && hasMfa;
      const isModerator = isAdmin || token.moderator === true;
      if (opts.role === "admin" && !isAdmin) {
        throw new HttpsError("permission-denied", token.admin === true ? "Double authentification requise." : "Accès refusé.");
      }
      if (opts.role === "moderator" && !isModerator) throw new HttpsError("permission-denied", "Accès refusé.");

      const parsed = schemas[name].safeParse(req.data ?? {});
      if (!parsed.success) {
        const first = parsed.error.issues[0];
        const where = first?.path.join(".") || "requête";
        throw new HttpsError("invalid-argument", first ? `Donnée invalide (${where}) : ${first.message}` : "Requête invalide.");
      }

      try {
        return await handler(parsed.data as z.output<(typeof schemas)[N]>, {
          uid: req.auth.uid,
          email: String(token.email ?? ""),
          emailVerified: token.email_verified === true,
          token,
          isAdmin,
          isModerator,
          isMember: token.member === true,
          raw: req as CallableRequest<unknown>,
        });
      } catch (err) {
        if (err instanceof HttpsError) throw err;
        logger.error(`[${name}] erreur inattendue`, err);
        throw new HttpsError("internal", "Erreur interne. Réessayez dans un instant.");
      }
    },
  );
}

export { HttpsError };
