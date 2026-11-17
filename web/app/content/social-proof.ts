/**
 * PREUVES SOCIALES — À REMPLIR UNIQUEMENT AVEC DU VRAI.
 *
 * Tant que ces tableaux sont vides, les sections correspondantes sont automatiquement MASQUÉES
 * sur le site. N'ajoutez que des témoignages réels, recueillis avec l'accord écrit de leur auteur
 * (conservez la preuve), et des chiffres vérifiables. Les faux avis sont une pratique commerciale
 * trompeuse sanctionnée (art. L121-2 et L121-4 du Code de la consommation).
 *
 * Exemple de témoignage :
 *   {
 *     name: "Camille D.",
 *     role: "Analyste financière junior",
 *     context: "A suivi « Analyse financière & valorisation »",
 *     quote: "…texte exact fourni par l'apprenante…",
 *     courseSlug: "analyse-financiere-valorisation",
 *   }
 */

export interface Testimonial {
  name: string;
  role: string;
  context?: string;
  quote: string;
  courseSlug?: string;
}

export interface ProofStat {
  /** ex. "1 200" */
  value: string;
  /** ex. "apprenants inscrits" */
  label: string;
  /** Source/date pour vous-même (non affichée), ex. "export Firestore du 01/03/2027". */
  source: string;
}

export const TESTIMONIALS: Testimonial[] = [];

export const PROOF_STATS: ProofStat[] = [];
