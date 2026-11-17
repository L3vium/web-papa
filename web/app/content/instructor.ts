/**
 * Formateur / fondateur — TODO PROPRIÉTAIRE : remplacer TOUTES ces valeurs par les vraies informations
 * (nom, parcours bancaire, fonctions occupées, expériences vérifiables, photo éventuelle). Ne rien inventer :
 * les expériences citées doivent être exactes et démontrables (E-E-A-T, et pratiques commerciales loyales).
 *
 * Tant que `placeholder` vaut true :
 *  - le site public N'AFFICHE PAS ce profil : la section « formateur » présente la méthode pédagogique ;
 *  - aucun balisage Person (JSON-LD) n'est émis ;
 *  - en développement, un repère « [DEV] Profil à compléter » s'affiche à la place.
 * Une fois les champs remplis, passer `placeholder` à false.
 */
export const INSTRUCTOR = {
  placeholder: true,
  /** TODO : nom complet. */
  name: "Prénom Nom",
  /** Initiales affichées dans le monogramme si aucune photo. */
  initials: "PN",
  /** TODO : URL d'une photo optimisée (AVIF ou WebP, ≤ 80 Ko, 400×400) dans web/public, ou laisser vide. */
  photoUrl: "",
  /** TODO : titre court, ex. « Ancien responsable conformité, formateur ». */
  title: "Fondateur & formateur principal",
  /** TODO : 2–3 phrases de parcours vérifiables (établissements, fonctions, années). */
  bio: "[À COMPLÉTER : parcours vérifiable du formateur — fonctions occupées en risques, conformité ou finance durable, établissements, années d'expérience.]",
  /** TODO : jalons de carrière réels (employeurs, fonctions, années), certifications éventuelles. */
  highlights: [
    "[À COMPLÉTER : fonction et établissement n° 1, années]",
    "[À COMPLÉTER : fonction et établissement n° 2, années]",
    "[À COMPLÉTER : expérience de formation ou d'enseignement]",
  ],
  /** TODO : URL du profil LinkedIn (laisser vide pour masquer). */
  linkedinUrl: "",
};
