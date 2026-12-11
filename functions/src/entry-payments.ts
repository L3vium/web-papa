/**
 * Point d'entrée réduit au paiement Stripe (codebase « payments », dossier functions-payments/).
 * C'est la seule partie déployée en production : bundle léger (firebase-admin, firebase-functions, stripe, zod),
 * pour rester dans les quotas gratuits (Artifact Registry 0,5 Go). Construit par scripts/build-payments.mjs.
 */
import { setGlobalOptions } from "firebase-functions/v2";
import { FUNCTIONS_REGION } from "@shared/constants";

setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 5 });

export { createCheckoutSession, createPortalSession, stripeWebhook } from "./payments";
export { adminUpsertProduct } from "./admin";
