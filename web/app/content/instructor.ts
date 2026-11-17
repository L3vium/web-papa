/**
 * Formateur / fondateur — TODO PROPRIÉTAIRE : remplacer TOUTES ces valeurs par les vraies informations
 * (nom, parcours, expériences vérifiables, photo éventuelle). Ne rien inventer : les expériences citées
 * doivent être exactes et démontrables. Ces textes provisoires SONT affichés sur l'accueil et /a-propos :
 * à remplacer avant la mise en ligne, puis passer `placeholder` à false (en dev, un repère « à compléter » s'affiche).
 */
export const INSTRUCTOR = {
  placeholder: true,
  /** TODO : nom complet. */
  name: "Prénom Nom",
  /** Initiales affichées dans le monogramme si aucune photo. */
  initials: "PN",
  /** TODO : URL d'une photo optimisée (WebP, ≤ 80 Ko, 400×400) dans web/public, ou laisser vide. */
  photoUrl: "",
  /** TODO : titre court. */
  title: "Fondateur & formateur principal",
  /** TODO : 2–3 phrases de parcours vérifiables. */
  bio: "Professionnel de la finance d'entreprise et des marchés, il a exercé en audit, en analyse financière et en conseil avant de se consacrer à la formation. Sa conviction : on apprend un métier en le pratiquant sur des cas réels, pas en empilant de la théorie.",
  /** TODO : jalons de carrière réels (employeurs, fonctions, années). */
  highlights: [
    "Expérience en cabinet d'audit et en direction financière",
    "Accompagnement de candidats aux entretiens en banque, audit et conseil",
    "Conception de programmes de formation pour étudiants et professionnels",
  ],
  /** TODO : URL du profil LinkedIn (laisser vide pour masquer). */
  linkedinUrl: "",
};
