/**
 * Briques de mise en page des pages marketing (pré-rendues) : en-têtes de page, fil d'Ariane,
 * titres de section, FAQ accessible, motif de fond. Aucune dépendance à Firebase.
 */
import { ChevronDown, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "~/components/ui";

/** Motif de grille + halo, purement CSS (aucune image) — pour les sections sombres. */
export function DarkBackdrop({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cx("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse at 50% 0%, #000 30%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse at 50% 0%, #000 30%, transparent 75%)",
        }}
      />
      <div className="absolute -top-40 left-1/2 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-brand-500/15 blur-3xl" />
      <div className="absolute -bottom-32 right-[-10%] h-[320px] w-[520px] rounded-full bg-gold-400/10 blur-3xl" />
    </div>
  );
}

export interface Crumb {
  name: string;
  path: string;
}

/** Fil d'Ariane visible (le JSON-LD correspondant est ajouté dans `meta`). */
export function Breadcrumbs({ items, dark = false }: { items: Crumb[]; dark?: boolean }) {
  return (
    <nav aria-label="Fil d'Ariane" className="text-sm">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((it, i) => {
          const last = i === items.length - 1;
          return (
            <li key={it.path} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRight aria-hidden className={cx("size-3.5", dark ? "text-ink-500" : "text-ink-300")} />}
              {last ? (
                <span aria-current="page" className={dark ? "text-ink-200" : "text-ink-700"}>
                  {it.name}
                </span>
              ) : (
                <Link to={it.path} className={cx("hover:underline", dark ? "text-ink-400 hover:text-white" : "text-ink-500 hover:text-ink-900")}>
                  {it.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Eyebrow({ children, dark = false, className }: { children: ReactNode; dark?: boolean; className?: string }) {
  return (
    <p
      className={cx(
        "inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]",
        dark ? "text-gold-300" : "text-brand-700",
        className,
      )}
    >
      <span aria-hidden className={cx("h-px w-6", dark ? "bg-gold-400/70" : "bg-brand-500/70")} />
      {children}
    </p>
  );
}

/** En-tête de page sombre (pages intérieures) : fil d'Ariane + h1 + chapeau. */
export function PageHero({
  crumbs,
  eyebrow,
  title,
  lead,
  children,
}: {
  crumbs?: Crumb[];
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden bg-ink-950 text-white">
      <DarkBackdrop />
      <div className="container-page relative py-14 sm:py-20">
        {crumbs && <Breadcrumbs items={crumbs} dark />}
        <div className={cx("max-w-3xl", crumbs && "mt-8")}>
          {eyebrow && <Eyebrow dark>{eyebrow}</Eyebrow>}
          <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
          {lead && <div className="mt-5 text-lg leading-relaxed text-ink-200">{lead}</div>}
        </div>
        {children}
      </div>
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lead,
  dark = false,
  center = false,
  id,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  dark?: boolean;
  center?: boolean;
  id?: string;
}) {
  return (
    <div className={cx("max-w-3xl", center && "mx-auto text-center")}>
      {eyebrow && <Eyebrow dark={dark}>{eyebrow}</Eyebrow>}
      <h2
        id={id}
        className={cx("mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl", dark ? "text-white" : "text-ink-950")}
      >
        {title}
      </h2>
      {lead && <p className={cx("mt-4 text-lg leading-relaxed", dark ? "text-ink-300" : "text-ink-600")}>{lead}</p>}
    </div>
  );
}

/**
 * FAQ en <details>/<summary> : accessible nativement (clavier, lecteurs d'écran),
 * fonctionne sans JavaScript et le contenu reste dans le HTML pré-rendu (SEO).
 */
export function FaqList({ items, className }: { items: { q: string; a: string }[]; className?: string }) {
  return (
    <div className={cx("divide-y divide-ink-100 rounded-2xl bg-white ring-1 ring-ink-100", className)}>
      {items.map((f) => (
        <details key={f.q} className="group px-5 sm:px-6">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-5 text-left font-semibold text-ink-900 marker:hidden [&::-webkit-details-marker]:hidden">
            <h3 className="text-base">{f.q}</h3>
            <ChevronDown aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-400 transition-transform group-open:rotate-180" />
          </summary>
          <div className="-mt-1 pb-5 leading-relaxed text-ink-600">
            {f.a.split("\n\n").map((p, i) => (
              <p key={i} className={i ? "mt-3" : undefined}>
                {p}
              </p>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

/** Paragraphes à partir d'un texte contenant des « \n\n ». */
export function Paragraphs({ text, className }: { text: string; className?: string }) {
  return (
    <>
      {text.split("\n\n").map((p, i) => (
        <p key={i} className={cx(i ? "mt-4" : undefined, className)}>
          {p}
        </p>
      ))}
    </>
  );
}
