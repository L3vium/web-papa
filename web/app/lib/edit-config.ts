/**
 * Mode d'enregistrement de l'éditeur.
 *
 * VITE_EDIT_DIRECT=true (forfait gratuit Spark, sans Cloud Functions) : chaque modification de l'admin est écrite
 * directement dans les documents publiés (les règles Firestore l'autorisent à un admin). Pas de brouillons :
 * leur publication passe par la callable adminPublishDrafts, indisponible sans Functions.
 * Sinon : écriture directe seulement pour une formation au statut « draft », brouillons pour les autres.
 */
export const DIRECT_EDITS = import.meta.env.VITE_EDIT_DIRECT === "true";
