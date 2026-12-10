/**
 * Informations légales de l'éditeur — À COMPLÉTER PAR LE PROPRIÉTAIRE avant la mise en ligne.
 * Toutes les pages légales (/mentions-legales, /cgv, /confidentialite, /cookies) lisent ces valeurs.
 * Tant qu'une valeur commence par « [À COMPLÉTER », elle est surlignée sur le site pour être repérée.
 */
import { BRAND } from "@shared/brand";

export const LEGAL = {
  /** Date de dernière mise à jour affichée en tête des pages légales. */
  updatedAt: "13 octobre 2026",
  companyName: BRAND.legalName,
  legalForm: "[À COMPLÉTER : forme juridique, ex. SAS]",
  shareCapital: "[À COMPLÉTER : capital social]",
  siren: "[À COMPLÉTER : SIREN]",
  rcs: "[À COMPLÉTER : RCS + ville]",
  vatNumber: "[À COMPLÉTER : n° TVA intracommunautaire]",
  address: "[À COMPLÉTER : adresse du siège social]",
  phone: "[À COMPLÉTER : téléphone]",
  email: BRAND.supportEmail || "[À COMPLÉTER : email de contact]",
  publicationDirector: "[À COMPLÉTER : nom du directeur de la publication]",
  /** Délégué à la protection des données ou référent RGPD (facultatif pour une petite structure). */
  dpoContact: BRAND.supportEmail || "[À COMPLÉTER : contact RGPD]",
  /** Médiateur de la consommation (obligatoire — art. L612-1 du Code de la consommation). */
  mediator: {
    name: "[À COMPLÉTER : nom du médiateur de la consommation]",
    url: "[À COMPLÉTER : site du médiateur]",
    address: "[À COMPLÉTER : adresse du médiateur]",
  },
  host: {
    name: "Google Ireland Limited (Firebase Hosting)",
    address: "Gordon House, Barrow Street, Dublin 4, Irlande",
    website: "https://firebase.google.com",
  },
} as const;

export const isTodo = (v: string) => v.startsWith("[À COMPLÉTER");
