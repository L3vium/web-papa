import type { ReactNode } from "react";

/** Connexion Google proposée seulement si le fournisseur est activé dans Firebase Auth (VITE_GOOGLE_SIGNIN). */
export const GOOGLE_SIGNIN = import.meta.env.VITE_GOOGLE_SIGNIN !== "false";

/** Carte centrée des pages d'authentification (rendue dans le layout marketing) : feuille claire sur le site sombre. */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12 sm:py-20">
      <div className="w-full max-w-md">
        <div className="light-sheet rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink-950 sm:text-3xl">{title}</h1>
          {subtitle && <div className="mt-2 text-sm text-ink-600">{subtitle}</div>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 border-t border-ink-100 pt-5 text-center text-sm text-ink-600">{footer}</div>}
        </div>
      </div>
    </main>
  );
}

/** Séparateur « ou ». */
export function OrDivider() {
  return (
    <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-ink-400" role="separator">
      <span className="h-px flex-1 bg-ink-100" />
      ou
      <span className="h-px flex-1 bg-ink-100" />
    </div>
  );
}
