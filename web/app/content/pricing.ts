/**
 * Prix par défaut affichés dans le HTML pré-rendu (SEO, premier affichage).
 * Les prix RÉELS viennent de la collection Firestore `products` (gérée dans /admin/tarifs) et remplacent
 * ces valeurs côté client dès qu'ils sont chargés. Garder ces valeurs synchronisées avec l'admin.
 *
 * Convention d'identifiants produits : `sub-monthly`, `sub-yearly`, `course-{slug}`.
 */
import { COURSES } from "@shared/catalog";

export const SUBSCRIPTION_DEFAULTS = {
  /** Euros TTC par mois. */
  monthlyEur: 29,
  /** Euros TTC par an. */
  yearlyEur: 249,
} as const;

export const PRODUCT_IDS = {
  monthly: "sub-monthly",
  yearly: "sub-yearly",
  course: (slug: string) => `course-${slug}`,
} as const;

export const checkoutPath = (productId: string) => `/app/commande/${productId}`;

/** Ce que comprend l'abonnement Accès total (affiché sur /tarifs et l'accueil). */
export const SUBSCRIPTION_FEATURES = [
  "Toutes les formations du catalogue, sans exception",
  "Les nouvelles formations dès leur sortie",
  "Accès complet au forum d'entraide",
  "Quiz corrigés et suivi de progression",
  "Fichiers Excel, fiches et modèles téléchargeables",
  "Mises à jour des contenus incluses",
  "Résiliation en 1 clic, sans engagement",
];

export const COURSE_PURCHASE_FEATURES = [
  "Une formation au choix, accès durable",
  "Toutes les vidéos, quiz et ressources de la formation",
  "Mises à jour de la formation incluses",
  "Accès au forum d'entraide",
  "Paiement en 3x ou 4x avec Klarna",
];

/** Valeur du catalogue complet au prix unitaire (sert à l'ancrage de prix). */
export const catalogTotalEur = () => COURSES.reduce((n, c) => n + c.priceEur, 0);

/**
 * Garantie commerciale « satisfait ou remboursé » — DÉCISION DU PROPRIÉTAIRE.
 * Désactivée par défaut : le droit de rétractation ne s'applique pas aux contenus numériques fournis
 * immédiatement avec renonciation expresse (art. L221-28 13° du Code de la consommation).
 * Si vous l'activez : mettez à jour les CGV (/cgv), la FAQ (shared/src/catalog.ts → GLOBAL_FAQ)
 * et prévoyez le traitement des remboursements (Stripe + retrait des droits via le webhook charge.refunded).
 */
export const GUARANTEE = {
  enabled: false,
  days: 14,
  /** Condition affichée, ex. « si vous avez consulté moins de 20 % de la formation ». */
  condition: "si vous avez consulté moins de 20 % de la formation",
};
