import Stripe from "stripe";
import { BRAND } from "@shared/brand";
import { STRIPE_SECRET_KEY } from "./params";

let client: Stripe | null = null;

/**
 * Client Stripe (version d'API figée par le SDK installé).
 * Toute fonction qui l'utilise doit déclarer `secrets: [STRIPE_SECRET_KEY]`.
 */
export function getStripe(): Stripe {
  return (client ??= new Stripe(STRIPE_SECRET_KEY.value(), {
    appInfo: { name: BRAND.name },
    maxNetworkRetries: 2,
  }));
}

export { STRIPE_SECRET_KEY };
