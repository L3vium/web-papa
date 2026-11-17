/**
 * Les deux offres côte à côte : achat à l'unité vs abonnement « Accès total » (mensuel / annuel).
 * Prix lus côté serveur (products/ dans Firestore) par le gabarit marketing, repli sur les valeurs par défaut.
 */
import { COURSES } from "@shared/catalog";
import { useMarketingShell } from "~/lib/marketing-data";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { useId, useState } from "react";
import { Link } from "react-router";
import { buttonClass, cx } from "~/components/ui";
import { COURSE_PURCHASE_FEATURES, PRODUCT_IDS, SUBSCRIPTION_FEATURES, checkoutPath } from "~/content/pricing";
import { eur, usePrices, yearlySavings } from "./prices";

export type Billing = "monthly" | "yearly";

export function BillingToggle({ value, onChange, savingsPercent }: { value: Billing; onChange: (b: Billing) => void; savingsPercent: number }) {
  const labelId = useId();
  return (
    <div className="flex flex-col items-center gap-2">
      <span id={labelId} className="sr-only">
        Périodicité de facturation de l'abonnement
      </span>
      <div role="group" aria-labelledby={labelId} className="inline-flex rounded-xl bg-ink-100 p-1 ring-1 ring-ink-200">
        {(["monthly", "yearly"] as const).map((b) => (
          <button
            key={b}
            type="button"
            aria-pressed={value === b}
            onClick={() => onChange(b)}
            className={cx(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition",
              value === b ? "bg-white text-ink-950 shadow-sm" : "text-ink-600 hover:text-ink-900",
            )}
          >
            {b === "monthly" ? "Mensuel" : "Annuel"}
            {b === "yearly" && savingsPercent > 0 && (
              <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-bold text-brand-800">−{savingsPercent} %</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PricingPlans({ headingLevel = "h3" }: { headingLevel?: "h2" | "h3" }) {
  const prices = usePrices();
  const [billing, setBilling] = useState<Billing>("yearly");
  const savings = yearlySavings(prices.monthly, prices.yearly);
  const courses = useMarketingShell()?.courses ?? COURSES;
  const minCourse = Math.min(...courses.map((c) => prices.course(c.slug)));
  const catalogValue = courses.reduce((n, c) => n + prices.course(c.slug), 0);
  const H = headingLevel;
  const subId = billing === "monthly" ? PRODUCT_IDS.monthly : PRODUCT_IDS.yearly;
  const compareAt = prices.compareAt(subId);

  return (
    <div>
      <BillingToggle value={billing} onChange={setBilling} savingsPercent={savings.percent} />

      <div className="mx-auto mt-10 grid max-w-5xl gap-6 lg:grid-cols-[1fr_1.15fr] lg:items-stretch">
        {/* Achat à l'unité */}
        <div className="flex flex-col rounded-2xl bg-white p-7 ring-1 ring-ink-200 sm:p-8">
          <H className="font-display text-2xl font-semibold text-ink-950">Formation à l'unité</H>
          <p className="mt-2 text-sm text-ink-600">Un besoin ciblé (LCB-FT, IFRS 9, DORA…) ? Achetez uniquement la formation dont vous avez besoin.</p>
          <p className="mt-6 flex items-baseline gap-2">
            <span className="text-sm text-ink-500">dès</span>
            <span className="font-display text-4xl font-semibold tracking-tight text-ink-950">{eur(minCourse)}</span>
          </p>
          <p className="mt-1 text-sm text-ink-500">par formation · paiement unique · ou en 3x/4x avec Klarna</p>
          <ul className="mt-7 space-y-3 text-sm">
            {COURSE_PURCHASE_FEATURES.map((f) => (
              <li key={f} className="flex gap-3 text-ink-700">
                <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-600" />
                {f}
              </li>
            ))}
          </ul>
          <Link to="/formations" className={buttonClass("secondary", "lg", "mt-8 w-full")}>
            Choisir ma formation
          </Link>
        </div>

        {/* Accès total */}
        <div className="relative flex flex-col overflow-hidden rounded-2xl bg-ink-950 p-7 text-white shadow-xl ring-1 ring-gold-400/40 sm:p-8">
          <div aria-hidden className="absolute -right-24 -top-24 size-64 rounded-full bg-brand-500/20 blur-3xl" />
          <div className="relative flex items-start justify-between gap-3">
            <H className="font-display text-2xl font-semibold">Accès total</H>
            <span className="inline-flex items-center gap-1 rounded-full bg-gold-400 px-3 py-1 text-xs font-bold text-ink-950">
              <Sparkles aria-hidden className="size-3.5" />
              Le plus avantageux
            </span>
          </div>
          <p className="relative mt-2 text-sm text-ink-300">Toutes les formations, le forum et chaque nouveauté réunis dans un seul abonnement.</p>

          <div className="relative mt-6" aria-live="polite">
            {billing === "yearly" ? (
              <>
                <p className="flex flex-wrap items-baseline gap-2">
                  <span className="font-display text-4xl font-semibold tracking-tight">{eur(savings.perMonth)}</span>
                  <span className="text-ink-300">/ mois</span>
                </p>
                <p className="mt-1 text-sm text-ink-300">
                  soit {eur(prices.yearly)} facturés une fois par an
                  {savings.saved > 0 && (
                    <>
                      {" "}
                      · <strong className="font-semibold text-gold-300">{eur(savings.saved)} d'économie</strong> par rapport au mensuel
                    </>
                  )}
                </p>
              </>
            ) : (
              <>
                <p className="flex flex-wrap items-baseline gap-2">
                  {compareAt && <s className="text-lg text-ink-400">{eur(compareAt)}</s>}
                  <span className="font-display text-4xl font-semibold tracking-tight">{eur(prices.monthly)}</span>
                  <span className="text-ink-300">/ mois</span>
                </p>
                <p className="mt-1 text-sm text-ink-300">sans engagement · résiliable en 1 clic</p>
              </>
            )}
            <p className="mt-3 text-xs text-ink-400">
              Valeur des {courses.length} formations à l'unité : <s>{eur(catalogValue)}</s>
            </p>
          </div>

          <ul className="relative mt-7 space-y-3 text-sm">
            {SUBSCRIPTION_FEATURES.map((f) => (
              <li key={f} className="flex gap-3 text-ink-100">
                <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-gold-400" />
                {f}
              </li>
            ))}
          </ul>
          <Link to={checkoutPath(subId)} className={buttonClass("primary", "lg", "relative mt-8 w-full")}>
            {billing === "yearly" ? "Choisir l'Accès total annuel" : "Choisir l'Accès total mensuel"}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
          <p className="relative mt-3 text-center text-xs text-ink-400">Paiement sécurisé par Stripe · Prix TTC</p>
        </div>
      </div>
    </div>
  );
}
