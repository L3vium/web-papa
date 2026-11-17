import type { ReactNode } from "react";

/** Carte centrée des pages d'authentification (rendue dans le layout marketing). */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="relative isolate flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12 sm:py-20">
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-ink-50 via-white to-white" />
      <div className="w-full max-w-md">
        <div className="rounded-2xl bg-white p-6 shadow-xl shadow-ink-900/5 ring-1 ring-ink-100 sm:p-8">
          <h1 className="font-display text-2xl font-semibold text-ink-900 sm:text-3xl">{title}</h1>
          {subtitle && <div className="mt-2 text-sm text-ink-600">{subtitle}</div>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="mt-6 text-center text-sm text-ink-600">{footer}</div>}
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
