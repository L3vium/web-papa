/**
 * Page 404 du build statique (STATIC_SITE=1) : même rendu que not-found.tsx, sans loader (pas de serveur pour
 * poser le statut HTTP ; Firebase Hosting sert le gabarit SPA pour les URL inconnues).
 */
export { default, meta } from "./not-found";
