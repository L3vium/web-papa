import type { ReactNode } from "react";

/** Section de la page « Mon compte » : titre + description à gauche, contenu à droite (desktop). */
export function AccountSection({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 grid gap-6 border-b border-ink-100 py-10 last:border-0 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10">
      <div>
        <h2 id={`${id}-title`} className="font-display text-xl font-semibold text-ink-900">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-ink-600">{description}</p>}
      </div>
      <div className="min-w-0 space-y-6">{children}</div>
    </section>
  );
}
