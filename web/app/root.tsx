import { isRouteErrorResponse, Link, Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import type { Route } from "./+types/root";
import { AuthProvider, FullPageSpinner } from "./lib/auth";
import { orgJsonLd } from "./lib/seo";
import "./app.css";
// Phase 8 — SEO (Core Web Vitals) : préchargement des polices variables latines utilisées au-dessus de la ligne de flottaison.
import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import frauncesLatin from "@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2?url";

export const links: Route.LinksFunction = () => [
  { rel: "preload", href: interLatin, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
  { rel: "preload", href: frauncesLatin, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
  { rel: "manifest", href: "/site.webmanifest" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr-FR">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#0d1e31" />
        <meta name="format-detection" content="telephone=no" />
        <Meta />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd()) }} />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

/** Affiché pendant l'hydratation des routes non pré-rendues (espace membre). */
export function HydrateFallback() {
  return <FullPageSpinner />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = "Une erreur est survenue";
  let details = "Nous n'avons pas pu afficher cette page. Réessayez dans un instant.";
  if (isRouteErrorResponse(error) && error.status === 404) {
    title = "Page introuvable";
    details = "Cette page n'existe pas ou a été déplacée.";
  } else if (import.meta.env.DEV && error instanceof Error) {
    details = error.message;
  }
  return (
    <main className="container-page flex min-h-[60vh] flex-col items-center justify-center gap-4 py-24 text-center">
      <h1 className="font-display text-4xl font-semibold">{title}</h1>
      <p className="text-ink-600">{details}</p>
      <Link to="/" className="rounded-lg bg-ink-900 px-5 py-2.5 font-medium text-white hover:bg-ink-800">
        Retour à l'accueil
      </Link>
    </main>
  );
}
