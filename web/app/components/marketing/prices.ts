/**
 * Prix affichés : valeurs par défaut (catalogue + content/pricing.ts) dans le HTML pré-rendu,
 * remplacées côté client par les produits actifs de Firestore (`products`, lecture publique).
 */
import { getCourse } from "@shared/catalog";
import type { Product } from "@shared/models";
import { collection, orderBy, query, where } from "firebase/firestore";
import { formatEur } from "~/components/ui";
import { PRODUCT_IDS, SUBSCRIPTION_DEFAULTS } from "~/content/pricing";
import { db } from "~/lib/firebase";
import { useQuery } from "~/lib/firestore-hooks";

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

export function usePrices(): Prices {
  const { data } = useQuery<Product>(
    () => {
      try {
        return query(collection(db(), "products"), where("active", "==", true), orderBy("order"));
      } catch {
        return null; // Firebase indisponible : on garde les prix par défaut
      }
    },
    [],
  );
  const byId = new Map(data.map((p) => [p.id, p]));
  const amount = (id: string, fallback: number) => {
    const p = byId.get(id);
    return p && typeof p.amount === "number" ? p.amount / 100 : fallback;
  };
  return {
    monthly: amount(PRODUCT_IDS.monthly, SUBSCRIPTION_DEFAULTS.monthlyEur),
    yearly: amount(PRODUCT_IDS.yearly, SUBSCRIPTION_DEFAULTS.yearlyEur),
    compareAt: (id) => {
      const c = byId.get(id)?.compareAtAmount;
      return typeof c === "number" ? c / 100 : undefined;
    },
    course: (slug) => amount(PRODUCT_IDS.course(slug), getCourse(slug)?.priceEur ?? 0),
    live: data.length > 0,
  };
}

/** Économie de l'annuel par rapport à 12 mensualités. */
export function yearlySavings(monthly: number, yearly: number) {
  const full = monthly * 12;
  const saved = Math.max(0, full - yearly);
  return { saved, percent: full ? Math.round((saved / full) * 100) : 0, perMonth: yearly / 12 };
}
