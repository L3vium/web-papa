import { BRAND } from "@shared/brand";
import { GLOBAL_FAQ, type FaqItem } from "@shared/catalog";
import { Mail } from "lucide-react";
import { Link } from "react-router";
import type { Route } from "./+types/faq";
import { CtaBand } from "~/components/marketing/cards";
import { FaqList, PageHero } from "~/components/marketing/primitives";
import { breadcrumbJsonLd, faqJsonLd, seo } from "~/lib/seo";

const CRUMBS = [
  { name: "Accueil", path: "/" },
  { name: "FAQ", path: "/faq" },
];

/** Regroupement thématique (indices dans GLOBAL_FAQ). Toute question non classée tombe dans « Autres questions ». */
const GROUPS: { id: string; title: string; indexes: number[] }[] = [
  { id: "formations", title: "Les formations", indexes: [0, 5, 6, 13] },
  { id: "tarifs", title: "Tarifs et paiement", indexes: [2, 1, 9, 10, 11, 12] },
  { id: "abonnement", title: "Abonnement, résiliation et remboursement", indexes: [3, 4] },
  { id: "communaute", title: "Communauté et support", indexes: [7, 8] },
];

const grouped = (() => {
  const used = new Set<number>();
  const groups = GROUPS.map((g) => {
    const items = g.indexes.map((i) => GLOBAL_FAQ[i]).filter((x): x is FaqItem => Boolean(x));
    g.indexes.forEach((i) => used.add(i));
    return { ...g, items };
  });
  const rest = GLOBAL_FAQ.filter((_, i) => !used.has(i));
  if (rest.length) groups.push({ id: "autres", title: "Autres questions", indexes: [], items: rest });
  return groups.filter((g) => g.items.length);
})();

export const meta: Route.MetaFunction = () =>
  seo({
    title: "Questions fréquentes (FAQ)",
    description:
      "Niveau requis, accès, abonnement, résiliation, remboursement, paiement en plusieurs fois, forum, CPF : toutes les réponses avant de vous former.",
    path: "/faq",
    jsonLd: [breadcrumbJsonLd(CRUMBS), faqJsonLd(GLOBAL_FAQ)],
  });

export default function Faq() {
  return (
    <main>
      <PageHero
        crumbs={CRUMBS}
        eyebrow="FAQ"
        title="Questions fréquentes"
        lead={<p>Les réponses franches aux questions que l'on nous pose le plus souvent avant de commencer.</p>}
      />
      <div className="container-page grid gap-12 py-14 lg:grid-cols-[14rem_1fr] lg:py-20">
        <nav aria-label="Thèmes de la FAQ" className="hidden lg:block">
          <ul className="sticky top-24 space-y-1 text-sm">
            {grouped.map((g) => (
              <li key={g.id}>
                <a href={`#${g.id}`} className="block rounded-lg px-3 py-2 text-ink-600 hover:bg-ink-50 hover:text-ink-950">
                  {g.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 max-w-3xl space-y-12">
          {grouped.map((g) => (
            <section key={g.id} id={g.id} aria-labelledby={`${g.id}-titre`} className="scroll-mt-24">
              <h2 id={`${g.id}-titre`} className="font-display text-2xl font-semibold text-ink-950">
                {g.title}
              </h2>
              <FaqList items={g.items} className="mt-5" />
            </section>
          ))}
          <aside className="flex flex-col gap-4 rounded-2xl bg-ink-50 p-6 ring-1 ring-ink-100 sm:flex-row sm:items-center">
            <Mail aria-hidden className="size-6 shrink-0 text-brand-600" />
            <p className="text-ink-700">
              Une autre question ? Écrivez-nous à{" "}
              <a href={`mailto:${BRAND.supportEmail}`} className="font-semibold text-brand-700 hover:underline">
                {BRAND.supportEmail}
              </a>
              . Pour les conditions détaillées, consultez nos{" "}
              <Link to="/cgv" className="font-semibold text-brand-700 hover:underline">
                CGV
              </Link>
              .
            </p>
          </aside>
        </div>
      </div>
      <CtaBand
        title="La meilleure réponse reste d'essayer."
        text="Créez votre compte gratuit et regardez les leçons en aperçu, sans carte bancaire."
        primary={{ to: "/inscription", label: "Commencer gratuitement" }}
        secondary={{ to: "/formations", label: "Voir les formations" }}
      />
    </main>
  );
}
