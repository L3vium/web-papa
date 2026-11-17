import { data, Link } from "react-router";
import { privateMeta } from "~/lib/seo";

/** Vrai statut HTTP 404 (rendu serveur) : indispensable pour que les moteurs n'indexent pas des « soft 404 ». */
export function loader() {
  return data(null, { status: 404 });
}

export const meta = () => privateMeta("Page introuvable");

export default function NotFound() {
  return (
    <main className="container-page flex min-h-[60vh] flex-col items-center justify-center gap-4 py-24 text-center">
      <p className="font-display text-6xl font-semibold text-brand-600">404</p>
      <h1 className="font-display text-3xl font-semibold">Page introuvable</h1>
      <p className="text-ink-600">Cette page n'existe pas ou a été déplacée.</p>
      <Link to="/" className="rounded-lg bg-ink-900 px-5 py-2.5 font-medium text-white hover:bg-ink-800">
        Retour à l'accueil
      </Link>
    </main>
  );
}
