import { GLOBAL_FAQ, LEVEL_LABELS, formatMinutes } from "@shared/catalog";
import { courseStats, useMarketingShell } from "~/lib/marketing-data";
import { Check, CreditCard, Lock, Minus, Receipt, RefreshCw } from "lucide-react";
import { Link } from "react-router";
import type { Route } from "./+types/pricing";
import { CtaBand } from "~/components/marketing/cards";
import { PricingPlans } from "~/components/marketing/PricingPlans";
import { eur, usePrices } from "~/components/marketing/prices";
import { FaqList, PageHero, SectionHeading } from "~/components/marketing/primitives";
import { RiskReversal } from "~/components/marketing/sections";
import { buttonClass } from "~/components/ui";
import { PRODUCT_IDS, checkoutPath } from "~/content/pricing";
import { breadcrumbJsonLd, faqJsonLd, seo } from "~/lib/seo";

const CRUMBS = [
  { name: "Accueil", path: "/" },
  { name: "Tarifs", path: "/tarifs" },
];

const PRICING_FAQ = [
  {
    q: "Les prix sont-ils TTC ?",
    a: "Oui, tous les prix affichés sont en euros toutes taxes comprises (TVA incluse). Le montant exact est rappelé avant le paiement, et une facture est disponible dans votre espace.",
  },
  ...[2, 1, 3, 4, 9, 10, 11, 12].map((i) => GLOBAL_FAQ[i]).filter(Boolean),
];

export const meta: Route.MetaFunction = () =>
  seo({
    title: "Tarifs : formation à l'unité ou Accès total",
    description:
      "Une formation à l'unité (paiement en 3x/4x avec Klarna) ou tout le catalogue avec l'abonnement Accès total, mensuel ou annuel, sans engagement.",
    path: "/tarifs",
    jsonLd: [breadcrumbJsonLd(CRUMBS), faqJsonLd(PRICING_FAQ)],
  });

const COMPARISON: { label: string; unit: boolean | string; sub: boolean | string }[] = [
  { label: "Formations incluses", unit: "1 formation au choix", sub: "Toutes, sans exception" },
  { label: "Nouvelles formations", unit: false, sub: "Incluses dès leur sortie" },
  { label: "Vidéos, quiz et ressources", unit: "De la formation achetée", sub: true },
  { label: "Forum d'entraide", unit: true, sub: true },
  { label: "Mises à jour des contenus", unit: true, sub: true },
  { label: "Durée d'accès", unit: "Durable", sub: "Tant que l'abonnement est actif" },
  { label: "Paiement en 3x/4x (Klarna)", unit: true, sub: false },
  { label: "Engagement", unit: "Aucun", sub: "Aucun, résiliable en 1 clic" },
];

function Cell({ v }: { v: boolean | string }) {
  if (v === true) return <Check role="img" aria-label="Inclus" className="mx-auto size-5 text-brand-600" />;
  if (v === false) return <Minus role="img" aria-label="Non inclus" className="mx-auto size-5 text-ink-300" />;
  return <span>{v}</span>;
}

export default function Pricing() {
  const prices = usePrices();
  const courses = useMarketingShell()?.courses ?? [];
  return (
    <main>
      <PageHero
        crumbs={CRUMBS}
        eyebrow="Tarifs"
        title="Des tarifs simples pour vous former à votre rythme"
        lead={
          <p>
            Deux façons d'apprendre : achetez uniquement la formation dont vous avez besoin, ou accédez à tout le catalogue avec l'Accès
            total. Prix TTC, paiement sécurisé, sans engagement.
          </p>
        }
      />

      <section aria-labelledby="offres-titre" className="bg-ink-50 py-14 sm:py-20">
        <div className="container-page">
          <h2 id="offres-titre" className="sr-only">
            Les offres
          </h2>
          <PricingPlans />
        </div>
      </section>

      <section aria-labelledby="unite-titre" className="bg-white py-16 sm:py-20">
        <div className="container-page">
          <SectionHeading
            id="unite-titre"
            eyebrow="À l'unité"
            title="Le prix de chaque formation"
            lead="Paiement unique, accès durable, mises à jour incluses. Paiement possible en 3 ou 4 fois avec Klarna, sous réserve d'acceptation."
          />
          <div className="mt-10 overflow-x-auto rounded-2xl ring-1 ring-ink-100">
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">Prix des formations à l'unité</caption>
              <thead className="bg-ink-50 text-ink-600">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Formation
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Niveau
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Vidéo
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Prix TTC
                  </th>
                  <th scope="col" className="px-5 py-3">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {courses.map((c) => (
                  <tr key={c.slug} className="hover:bg-ink-50/50">
                    <th scope="row" className="px-5 py-4 font-semibold text-ink-950">
                      <Link to={`/formations/${c.slug}`} className="hover:text-brand-700 hover:underline">
                        {c.title}
                      </Link>
                    </th>
                    <td className="px-5 py-4 text-ink-600">{LEVEL_LABELS[c.level]}</td>
                    <td className="px-5 py-4 text-ink-600">{formatMinutes(courseStats(c).videoMin)}</td>
                    <td className="px-5 py-4 text-right font-semibold tabular-nums text-ink-950">{eur(prices.course(c.slug))}</td>
                    <td className="px-5 py-4 text-right">
                      <Link
                        to={checkoutPath(PRODUCT_IDS.course(c.slug))}
                        className={buttonClass("secondary", "sm")}
                        aria-label={`Acheter la formation ${c.title}`}
                      >
                        Acheter
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section aria-labelledby="comparatif-titre" className="bg-ink-50 py-16 sm:py-20">
        <div className="container-page">
          <SectionHeading id="comparatif-titre" eyebrow="Comparatif" title="Quelle offre vous correspond ?" center />
          <div className="mx-auto mt-10 max-w-4xl overflow-x-auto rounded-2xl bg-white ring-1 ring-ink-100">
            <table className="w-full min-w-[560px] text-sm">
              <caption className="sr-only">Comparaison entre l'achat à l'unité et l'abonnement Accès total</caption>
              <thead>
                <tr className="border-b border-ink-100">
                  <th scope="col" className="px-5 py-4 text-left font-semibold text-ink-500">
                    <span className="sr-only">Critère</span>
                  </th>
                  <th scope="col" className="px-5 py-4 text-center font-semibold text-ink-950">
                    À l'unité
                  </th>
                  <th scope="col" className="bg-ink-950 px-5 py-4 text-center font-semibold text-gold-300">
                    Accès total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {COMPARISON.map((r) => (
                  <tr key={r.label}>
                    <th scope="row" className="px-5 py-4 text-left font-medium text-ink-800">
                      {r.label}
                    </th>
                    <td className="px-5 py-4 text-center text-ink-700">
                      <Cell v={r.unit} />
                    </td>
                    <td className="bg-ink-950/[0.03] px-5 py-4 text-center font-medium text-ink-900">
                      <Cell v={r.sub} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mx-auto mt-6 max-w-3xl text-center text-ink-600">
            <strong className="text-ink-900">Notre conseil :</strong> si votre besoin porte sur un sujet précis (LCB-FT, IFRS 9, DORA…), l'achat à l'unité
            suffit. Dès que vous envisagez deux formations ou plus, l'Accès total est plus avantageux.
          </p>
        </div>
      </section>

      <section aria-labelledby="paiement-titre" className="bg-white py-16 sm:py-20">
        <div className="container-page">
          <SectionHeading id="paiement-titre" eyebrow="Paiement" title="Simple, sécurisé, transparent" center />
          <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Lock, t: "Paiement sécurisé", d: "Traité par Stripe, certifié PCI-DSS niveau 1. Nous ne voyons jamais vos données bancaires." },
              { icon: CreditCard, t: "Carte, Apple Pay, Google Pay", d: "Et paiement en 3x/4x avec Klarna pour les formations à l'unité, selon éligibilité." },
              { icon: RefreshCw, t: "Résiliation en 1 clic", d: "Depuis votre espace, à tout moment. L'accès reste ouvert jusqu'à la fin de la période payée." },
              { icon: Receipt, t: "Factures et TVA", d: "Prix TTC. Factures téléchargeables dans votre espace, idéales pour une prise en charge employeur." },
            ].map(({ icon: Icon, t, d }) => (
              <li key={t} className="rounded-2xl bg-ink-50 p-6 ring-1 ring-ink-100">
                <Icon aria-hidden className="size-6 text-brand-600" />
                <h3 className="mt-4 font-semibold text-ink-950">{t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <RiskReversal />

      <section aria-labelledby="faq-tarifs-titre" className="bg-ink-50 py-16 sm:py-20">
        <div className="container-page max-w-4xl">
          <SectionHeading id="faq-tarifs-titre" eyebrow="FAQ" title="Questions sur les tarifs et le paiement" center />
          <FaqList items={PRICING_FAQ} className="mt-10" />
          <p className="mt-6 text-center text-sm text-ink-500">
            Conditions complètes dans nos{" "}
            <Link to="/cgv" className="font-semibold text-brand-700 hover:underline">
              conditions générales de vente
            </Link>
            .
          </p>
        </div>
      </section>

      <CtaBand
        title="Pas encore décidé ? Essayez d'abord."
        text="Créez votre compte gratuit et regardez les leçons en aperçu. Vous choisirez votre formule ensuite."
        primary={{ to: "/inscription", label: "Créer mon compte gratuit" }}
        secondary={{ to: "/formations", label: "Voir les formations" }}
      />
    </main>
  );
}
