/**
 * Identité de marque — SOURCE UNIQUE. Remplacer ces valeurs suffit à renommer tout le site
 * (titres, balises SEO, JSON-LD, emails transactionnels, pied de page).
 */
export const BRAND = {
  name: "Tier One",
  legalName: "[À COMPLÉTER : raison sociale]",
  tagline: "Formations vidéo aux risques bancaires, à la conformité et à la finance durable",
  /** Domaine public actuel (Firebase Hosting). À remplacer le jour où un nom de domaine est acheté. */
  domain: "bank-risk-formation.web.app",
  url: "https://bank-risk-formation.web.app",
  /** Vide tant qu'aucune adresse de contact n'existe : les pages l'affichent comme champ à compléter. */
  supportEmail: "",
  locale: "fr_FR",
  twitter: "",
  linkedin: "",
} as const;
