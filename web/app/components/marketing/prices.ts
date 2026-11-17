/**
 * Prix affichés — Phase 8 : lus côté serveur (products/ dans Firestore) par le loader du gabarit marketing,
 * avec repli sur les valeurs par défaut (catalogue + content/pricing.ts). Aucune requête Firestore côté client.
 */
import { getCourse } from "@shared/catalog";
import { formatEur } from "~/components/ui";
import { PRODUCT_IDS, SUBSCRIPTION_DEFAULTS } from "~/content/pricing";
import { useMarketingShell, type PriceTable } from "~/lib/marketing-data";

/** Formate un montant en euros (entiers sans décimales) : 249 → « 249 € ». */
export const eur = (euros: number) => formatEur(Math.round(euros * 100));

export interface Prices {
  monthly: number;
  yearly: number;
  /** Prix barré éventuel (euros) défini dans l'admin. */
  compareAt: (productId: string) => number | undefined;
  course: (slug: string) => number;
  /** true quand les prix viennent de Firestore. */
  live: boolean;
}

export function pricesFrom(table: PriceTable | undefined): Prices {
  return {
    monthly: table?.monthly ?? SUBSCRIPTION_DEFAULTS.monthlyEur,
    yearly: table?.yearly ?? SUBSCRIPTION_DEFAULTS.yearlyEur,
    compareAt: (id) => table?.compareAt[id],
    course: (slug) => table?.course[slug] ?? getCourse(slug)?.priceEur ?? 0,
    live: table?.live ?? false,
  };
}

export function usePrices(): Prices {
  return pricesFrom(useMarketingShell()?.prices);
}

export { PRODUCT_IDS };

/** Économie de l'annuel par rapport à 12 mensualités. */
export function yearlySavings(monthly: number, yearly: number) {
  const full = monthly * 12;
  const saved = Math.max(0, full - yearly);
  return { saved, percent: full ? Math.round((saved / full) * 100) : 0, perMonth: yearly / 12 };
}
