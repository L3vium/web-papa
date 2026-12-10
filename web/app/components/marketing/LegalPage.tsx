/**
 * Gabarit commun des pages légales : en-tête, avertissement « modèle à faire valider »,
 * sommaire ancré, sections numérotées. Usage :
 *
 *   <LegalPage title="Mentions légales" path="/mentions-legales" lead="…" sections={[{ id: "editeur", title: "Éditeur du site", content: <>…</> }]} />
 */
import { Scale } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { LEGAL, isTodo } from "~/content/legal";

export interface LegalSection {
  id: string;
  title: string;
  content: ReactNode;
}

/** Affiche une valeur légale ; surligne les champs encore à compléter. */
export function LegalValue({ children }: { children: string }) {
  if (!isTodo(children)) return <>{children}</>;
  return <mark className="rounded bg-gold-300/50 px-1 font-medium text-ink-900">{children}</mark>;
}

/** Marqueur visible pour une information que le propriétaire doit renseigner. */
export function Todo({ children }: { children: string }) {
  return <LegalValue>{`[À COMPLÉTER : ${children}]`}</LegalValue>;
}

const LEGAL_LINKS = [
  { to: "/mentions-legales", label: "Mentions légales" },
  { to: "/cgv", label: "CGV" },
  { to: "/confidentialite", label: "Confidentialité" },
  { to: "/cookies", label: "Cookies" },
];

export function LegalPage({
  title,
  path,
  lead,
  sections,
}: {
  title: string;
  path: string;
  lead?: ReactNode;
  sections: LegalSection[];
}) {
  return (
    <main className="container-page pt-14 pb-20">
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
      {lead && <div className="mt-4 max-w-2xl text-mute">{lead}</div>}
      <p className="mt-3 text-sm text-mute">Dernière mise à jour : {LEGAL.updatedAt}</p>
      <div className="light-sheet mt-10 overflow-hidden rounded-2xl bg-white">

      <div className="container-page grid gap-10 py-12 lg:grid-cols-[240px_1fr] lg:py-16">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <nav aria-label="Sommaire" className="rounded-2xl bg-ink-50 p-5 ring-1 ring-ink-100">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-500">Sommaire</p>
            <ol className="mt-3 space-y-2 text-sm">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="text-ink-700 hover:text-brand-700 hover:underline">
                    {i + 1}. {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <nav aria-label="Autres pages légales" className="mt-4 hidden px-1 text-sm lg:block">
            <ul className="space-y-1.5">
              {LEGAL_LINKS.filter((l) => l.to !== path).map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-ink-500 hover:text-ink-900 hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <div className="min-w-0">
          <div role="note" className="mb-10 flex gap-3 rounded-2xl bg-gold-300/20 p-5 text-sm text-ink-800 ring-1 ring-gold-400/40">
            <Scale aria-hidden className="mt-0.5 size-5 shrink-0 text-gold-600" />
            <p>
              <strong>Modèle à faire valider par un professionnel du droit.</strong> Ce document est un modèle de travail : les
              mentions surlignées doivent être complétées et l'ensemble doit être relu par un avocat ou un juriste avant la mise en
              ligne.
            </p>
          </div>

          <div className="prose-content legal-content max-w-3xl">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-titre`} className="scroll-mt-24">
                <h2 id={`${s.id}-titre`}>
                  {i + 1}. {s.title}
                </h2>
                {s.content}
              </section>
            ))}
          </div>
        </div>
      </div>
      </div>
    </main>
  );
}
