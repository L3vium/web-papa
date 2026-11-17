/**
 * Sections partagées entre l'accueil, les fiches formation, /tarifs et /a-propos : formateur, preuves sociales, réassurance.
 */
import { BRAND } from "@shared/brand";
import { BadgeCheck, BookMarked, CalendarClock, CreditCard, Eye, FileCheck2, Lock, Quote, RefreshCw, ShieldCheck } from "lucide-react";
import { INSTRUCTOR } from "~/content/instructor";
import { GUARANTEE } from "~/content/pricing";
import { PROOF_STATS, TESTIMONIALS } from "~/content/social-proof";
import { SectionHeading } from "./primitives";

/** Engagements éditoriaux affichés tant que le profil du formateur n'est pas renseigné (aucune biographie inventée). */
const EDITORIAL_COMMITMENTS = [
  {
    icon: BookMarked,
    title: "Construites à partir des textes",
    text: "Règlements européens, orientations de l'EBA, guides de la BCE, positions de l'ACPR et de l'AMF : chaque leçon renvoie à ses sources primaires.",
  },
  {
    icon: CalendarClock,
    title: "Datées et mises à jour",
    text: "Les échéances réglementaires sont datées et vérifiées. Quand un calendrier change, la leçon concernée est révisée.",
  },
  {
    icon: FileCheck2,
    title: "Orientées vers la preuve",
    text: "Cas pratiques, modèles de documents et quiz corrigés : l'objectif est de produire un travail qui tient face à un contrôle.",
  },
];

export function InstructorSection({ headingLevel = "h2" }: { headingLevel?: "h2" | "h3" }) {
  const H = headingLevel;

  if (INSTRUCTOR.placeholder) {
    return (
      <section aria-labelledby="formateur-titre" className="bg-white py-20 sm:py-24">
        <div className="container-page">
          {import.meta.env.DEV && (
            <p className="mb-6 inline-block rounded bg-gold-300/50 px-2 py-1 text-xs font-semibold text-ink-900">
              [DEV] Profil du formateur à compléter dans web/app/content/instructor.ts (placeholder: true) — section de remplacement affichée.
            </p>
          )}
          <SectionHeading
            id="formateur-titre"
            eyebrow="Notre exigence éditoriale"
            title="Des formations écrites pour être exactes, pas seulement accessibles"
            lead="En risques et en conformité, une approximation coûte cher. Chaque formation suit les mêmes règles de rédaction."
          />
          <ul className="mt-10 grid gap-6 md:grid-cols-3">
            {EDITORIAL_COMMITMENTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-2xl bg-ink-50 p-6 ring-1 ring-ink-100">
                <Icon aria-hidden className="size-6 text-brand-600" />
                <H className="mt-4 text-lg font-semibold text-ink-950">{title}</H>
                <p className="mt-2 leading-relaxed text-ink-600">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="formateur-titre" className="bg-white py-20 sm:py-24">
      <div className="container-page grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative mx-auto w-full max-w-sm">
          <div aria-hidden className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-gold-300/40 via-transparent to-brand-200/50 blur-2xl" />
          <div className="relative aspect-square overflow-hidden rounded-[2rem] bg-ink-950 ring-1 ring-ink-900">
            {INSTRUCTOR.photoUrl ? (
              <img src={INSTRUCTOR.photoUrl} alt={INSTRUCTOR.name} width={400} height={400} loading="lazy" decoding="async" className="size-full object-cover" />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-4">
                <span aria-hidden className="font-display text-7xl font-semibold text-gold-300">
                  {INSTRUCTOR.initials}
                </span>
                <span aria-hidden className="h-px w-16 bg-gold-400/50" />
                <span className="text-sm text-ink-300">{INSTRUCTOR.title}</span>
              </div>
            )}
          </div>
        </div>
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
            <span aria-hidden className="h-px w-6 bg-brand-500/70" />
            Votre formateur
          </p>
          <H id="formateur-titre" className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
            {INSTRUCTOR.name}
          </H>
          <p className="mt-1 font-medium text-ink-500">{INSTRUCTOR.title}</p>
          <p className="mt-6 text-lg leading-relaxed text-ink-700">{INSTRUCTOR.bio}</p>
          <ul className="mt-6 space-y-3">
            {INSTRUCTOR.highlights.map((h) => (
              <li key={h} className="flex gap-3 text-ink-700">
                <BadgeCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-600" />
                {h}
              </li>
            ))}
          </ul>
          {INSTRUCTOR.linkedinUrl && (
            <a href={INSTRUCTOR.linkedinUrl} target="_blank" rel="noopener noreferrer" className="mt-6 inline-block font-semibold text-brand-700 hover:underline">
              Voir le profil LinkedIn
            </a>
          )}
        </div>
      </div>
    </section>
  );
}


/** Masquée tant que web/app/content/social-proof.ts ne contient pas de preuves réelles. */
export function SocialProofSection() {
  if (TESTIMONIALS.length === 0 && PROOF_STATS.length === 0) return null;
  return (
    <section aria-labelledby="temoignages-titre" className="bg-ink-50 py-20 sm:py-24">
      <div className="container-page">
        <SectionHeading id="temoignages-titre" eyebrow="Ils se sont formés" title="Ce qu'en disent les apprenants" center />
        {PROOF_STATS.length > 0 && (
          <dl className="mx-auto mt-12 grid max-w-4xl gap-6 sm:grid-cols-3">
            {PROOF_STATS.map((s) => (
              <div key={s.label} className="rounded-2xl bg-white p-6 text-center ring-1 ring-ink-100">
                <dt className="text-sm text-ink-500">{s.label}</dt>
                <dd className="order-first font-display text-4xl font-semibold text-ink-950">{s.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {TESTIMONIALS.length > 0 && (
          <ul className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <li key={t.name + t.quote.slice(0, 12)}>
                <figure className="flex h-full flex-col rounded-2xl bg-white p-6 ring-1 ring-ink-100 shadow-sm">
                  <Quote aria-hidden className="size-6 text-gold-400" />
                  <blockquote className="mt-4 flex-1 leading-relaxed text-ink-800">« {t.quote} »</blockquote>
                  <figcaption className="mt-6 border-t border-ink-100 pt-4 text-sm">
                    <span className="block font-semibold text-ink-950">{t.name}</span>
                    <span className="block text-ink-500">{t.role}</span>
                    {t.context && <span className="mt-1 block text-xs text-ink-400">{t.context}</span>}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Réassurance honnête : garantie commerciale uniquement si le propriétaire l'a activée. */
export function RiskReversal() {
  const items = [
    {
      icon: Eye,
      title: "Essayez avant d'acheter",
      text: "Chaque formation propose des leçons en aperçu gratuit et un programme détaillé public. Un simple compte suffit, sans carte bancaire.",
    },
    {
      icon: RefreshCw,
      title: "Sans engagement",
      text: "L'abonnement mensuel se résilie en un clic depuis votre espace. Vous gardez l'accès jusqu'à la fin de la période payée.",
    },
    {
      icon: Lock,
      title: "Paiement sécurisé",
      text: "Paiement par Stripe (carte, Apple Pay, Google Pay) et en 3x/4x avec Klarna pour les formations à l'unité. Nous ne voyons jamais vos données bancaires.",
    },
    {
      icon: CreditCard,
      title: "Prix clairs",
      text: "Prix TTC affichés, aucun frais caché, facture disponible dans votre espace pour chaque paiement.",
    },
  ];
  return (
    <section aria-labelledby="garantie-titre" className="bg-white py-20 sm:py-24">
      <div className="container-page">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-50 via-white to-gold-300/20 p-8 ring-1 ring-brand-100 sm:p-12">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div>
              <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-ink-950 text-gold-300">
                <ShieldCheck aria-hidden className="size-7" />
              </span>
              {GUARANTEE.enabled ? (
                <>
                  <h2 id="garantie-titre" className="mt-6 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
                    Satisfait ou remboursé pendant {GUARANTEE.days} jours
                  </h2>
                  <p className="mt-4 text-lg leading-relaxed text-ink-700">
                    Si la formation ne vous convient pas, écrivez-nous dans les {GUARANTEE.days} jours suivant l'achat {GUARANTEE.condition} :
                    nous vous remboursons, sans discussion. Conditions détaillées dans nos CGV.
                  </p>
                </>
              ) : (
                <>
                  <h2 id="garantie-titre" className="mt-6 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
                    Vous ne prenez aucun risque à essayer
                  </h2>
                  <p className="mt-4 text-lg leading-relaxed text-ink-700">
                    Nous préférons que vous jugiez sur pièce. Regardez les leçons gratuites, parcourez chaque programme en détail, et ne
                    vous décidez que lorsque vous êtes convaincu que {BRAND.name} vous fera progresser.
                  </p>
                </>
              )}
            </div>
            <ul className="grid gap-5 sm:grid-cols-2">
              {items.map(({ icon: Icon, title, text }) => (
                <li key={title} className="rounded-2xl bg-white/80 p-5 ring-1 ring-ink-100 backdrop-blur">
                  <Icon aria-hidden className="size-5 text-brand-600" />
                  <p className="mt-3 font-semibold text-ink-950">{title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
