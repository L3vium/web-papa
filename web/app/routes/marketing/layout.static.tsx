/**
 * Build statique (STATIC_SITE=1, forfait gratuit) : même gabarit que layout.tsx, SANS loader, pour les URL
 * dynamiques qui ne peuvent pas être pré-rendues (fils du forum). Sans données de gabarit, le pied de page
 * retombe sur le catalogue éditorial (useMarketingShell() renvoie undefined). Voir routes.ts.
 */
export { default, ErrorBoundary, meta } from "./layout";
