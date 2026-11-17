/**
 * Cartes réutilisables des pages marketing : formations, métiers, bandeau d'appel à l'action.
 */
import {
  ArrowRight,
  BookOpen,
  Calculator,
  ChartCandlestick,
  ChartLine,
  ClipboardCheck,
  Clock,
  Handshake,
  PiggyBank,
  CirclePlay,
  ShieldCheck,
  Sheet,
  type LucideIcon,
} from "lucide-react";
import { LEVEL_LABELS, countLessons, formatMinutes, getMetier, videoMinutes, type CourseMarketing, type MetierPage } from "@shared/catalog";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Badge, ButtonLink, cx } from "~/components/ui";
import { DarkBackdrop } from "./primitives";
import { eur } from "./prices";

export const METIER_ICONS: Record<string, LucideIcon> = {
  "analyste-financier": ChartLine,
  "controleur-de-gestion": Calculator,
  "auditeur-financier": ClipboardCheck,
  "gestionnaire-de-patrimoine": PiggyBank,
  "analyste-fusions-acquisitions": Handshake,
  "risk-manager-conformite": ShieldCheck,
  "trader-sales": ChartCandlestick,
};

const COURSE_ICONS: Record<string, LucideIcon> = {
  "fondamentaux-finance-entreprise": BookOpen,
  "excel-modelisation-financiere": Sheet,
};

export const courseIcon = (c: CourseMarketing): LucideIcon => COURSE_ICONS[c.slug] ?? METIER_ICONS[c.metier] ?? BookOpen;

export function CourseCard({ course, price, headingLevel = "h3" }: { course: CourseMarketing; price: number; headingLevel?: "h2" | "h3" }) {
  const Icon = courseIcon(course);
  const Heading = headingLevel;
  const metier = getMetier(course.metier);
  return (
    <article className="group relative flex flex-col rounded-2xl bg-white p-6 ring-1 ring-ink-100 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-ink-200">
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex size-11 items-center justify-center rounded-xl bg-ink-950 text-gold-300">
          <Icon aria-hidden className="size-5" />
        </span>
        <div className="flex flex-wrap justify-end gap-1.5">
          {course.transversal && <Badge tone="gold">Socle commun</Badge>}
          <Badge>{LEVEL_LABELS[course.level]}</Badge>
        </div>
      </div>
      <Heading className="mt-5 font-display text-xl font-semibold leading-snug text-ink-950">
        <Link to={`/formations/${course.slug}`} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">
          {course.title}
        </Link>
      </Heading>
      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-600">{course.subtitle}</p>
      <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-medium text-ink-500">
        <li className="inline-flex items-center gap-1.5">
          <Clock aria-hidden className="size-3.5" />
          {formatMinutes(videoMinutes(course))} de vidéo
        </li>
        <li className="inline-flex items-center gap-1.5">
          <CirclePlay aria-hidden className="size-3.5" />
          {countLessons(course, "video")} leçons · {countLessons(course, "quiz")} quiz
        </li>
      </ul>
      <div className="mt-auto flex items-end justify-between gap-3 border-t border-ink-100 pt-5">
        <div>
          {!course.transversal && metier && <p className="text-xs text-ink-500">Prépare au métier : {metier.name}</p>}
          {course.transversal && <p className="text-xs text-ink-500">Utile pour tous les métiers</p>}
          <p className="mt-0.5 text-lg font-semibold text-ink-950">{eur(price)}</p>
        </div>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 group-hover:gap-2 transition-all">
          Voir le programme
          <ArrowRight aria-hidden className="size-4" />
        </span>
      </div>
    </article>
  );
}

export function MetierCard({ metier, dark = false }: { metier: MetierPage; dark?: boolean }) {
  const Icon = METIER_ICONS[metier.slug] ?? ChartLine;
  return (
    <article
      className={cx(
        "group relative flex flex-col rounded-2xl p-6 transition",
        dark ? "bg-white/[0.04] ring-1 ring-white/10 hover:bg-white/[0.07] hover:ring-white/20" : "bg-white ring-1 ring-ink-100 shadow-sm hover:shadow-lg",
      )}
    >
      <span className={cx("inline-flex size-11 items-center justify-center rounded-xl", dark ? "bg-gold-400/15 text-gold-300" : "bg-brand-50 text-brand-700")}>
        <Icon aria-hidden className="size-5" />
      </span>
      <h3 className={cx("mt-5 font-display text-xl font-semibold", dark ? "text-white" : "text-ink-950")}>
        <Link to={`/metiers/${metier.slug}`} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">
          {metier.name}
        </Link>
      </h3>
      <p className={cx("mt-2 text-sm leading-relaxed", dark ? "text-ink-300" : "text-ink-600")}>{metier.tagline}</p>
      <span className={cx("mt-5 inline-flex items-center gap-1 text-sm font-semibold transition-all group-hover:gap-2", dark ? "text-gold-300" : "text-brand-700")}>
        Découvrir le métier
        <ArrowRight aria-hidden className="size-4" />
      </span>
    </article>
  );
}

/** Bandeau final d'appel à l'action (fond sombre). */
export function CtaBand({
  title,
  text,
  primary = { to: "/formations", label: "Découvrir les formations" },
  secondary = { to: "/inscription", label: "Créer mon compte gratuit" },
  children,
}: {
  title: ReactNode;
  text?: ReactNode;
  primary?: { to: string; label: string };
  secondary?: { to: string; label: string } | null;
  children?: ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden bg-ink-950 text-white">
      <DarkBackdrop />
      <div className="container-page relative py-20 text-center sm:py-24">
        <h2 className="mx-auto max-w-3xl font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
        {text && <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-ink-300">{text}</p>}
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <ButtonLink to={primary.to} size="lg" className="w-full sm:w-auto">
            {primary.label}
            <ArrowRight aria-hidden className="size-4" />
          </ButtonLink>
          {secondary && (
            <ButtonLink to={secondary.to} size="lg" variant="secondary" className="w-full bg-white/5 text-white ring-white/20 hover:bg-white/10 sm:w-auto">
              {secondary.label}
            </ButtonLink>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}
