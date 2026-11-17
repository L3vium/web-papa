import type { ReactNode } from "react";
import { Alert, EmptyState, Spinner } from "~/components/ui";

/** États de page homogènes : chargement, erreur, introuvable. */
export function PageLoading({ label = "Chargement…" }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-3 text-ink-500" role="status">
      <Spinner className="size-6 text-brand-600" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function PageError({ message, children }: { message?: string; children?: ReactNode }) {
  return (
    <div className="container-page py-12">
      <Alert tone="error">{message ?? "Impossible de charger cette page. Vérifiez votre connexion puis réessayez."}</Alert>
      {children}
    </div>
  );
}

export function PageNotFound({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="container-page py-16">
      <EmptyState title={title} description={description} action={action} />
    </div>
  );
}
