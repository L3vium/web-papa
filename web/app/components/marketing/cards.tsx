/**
 * Cartes réutilisables des pages marketing : formations, pôles, bandeau d'appel à l'action.
 */
import { getDomain, LEVEL_LABELS, formatMinutes, type CourseMarketing } from "@shared/catalog";
import type { CourseDomain } from "@shared/models";
import {
  ArrowRight,
  Ban,
  BookOpen,
  Building2,
  ChartLine,
  CircleGauge,
  CirclePlay,
  Clock,
  CloudSun,
  Landmark,
  Leaf,
  Scale,
  ServerCog,
  ShieldCheck,
  Star,
  UserSearch,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Badge, ButtonLink, cx } from "~/components/ui";
import { courseStats, formatRating, type PublicCourse } from "~/lib/marketing-data";
import { DarkBackdrop } from "./primitives";
import { eur } from "./prices";

export const DOMAIN_ICONS: Record<CourseDomain, LucideIcon> = {
  risques: CircleGauge,
  conformite: Scale,
  rse: Leaf,
};

const COURSE_ICONS: Record<string, LucideIcon> = {
  "risk-management-conformite": ShieldCheck,
  "risque-de-credit-ifrs-9": Building2,
  "risques-de-marche-liquidite": ChartLine,
  "risque-operationnel-dora": ServerCog,
  "bale-3-crr3-solvabilite": Landmark,
  "lcb-ft-kyc-tracfin": UserSearch,
  "sanctions-embargos-gel-avoirs": Ban,
  "protection-clientele-mif2-abus-de-marche": Scale,
  "finance-durable-csrd-sfdr-taxonomie": Leaf,
  "risques-climatiques-esg-banque": CloudSun,
};

export const courseIcon = (c: Pick<CourseMarketing, "slug" | "domain">): LucideIcon => COURSE_ICONS[c.slug] ?? DOMAIN_ICONS[c.domain] ?? BookOpen;

/** Note moyenne (affichée uniquement s'il existe au moins un avis réel). */
export function RatingInline({ avg, count, dark = false }: { avg: number; count: number; dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <Star aria-hidden className="size-4 fill-gold-400 text-gold-400" />
      <span className={cx("font-semibold", dark ? "text-white" : "text-ink-900")}>{formatRating(avg)}</span>
      <span className={dark ? "text-ink-300" : "text-ink-500"}>({count} avis)</span>
      <span className="sr-only">Note moyenne {formatRating(avg)} sur 5</span>
    </span>
  );
}

export function CourseCard({
  course,
  price,
  headingLevel = "h3",
}: {
  course: PublicCourse | CourseMarketing;
  price: number;
  headingLevel?: "h2" | "h3";
}) {
  const Icon = courseIcon(course);
  const Heading = headingLevel;
  const stats = courseStats(course);
  const rating = "ratingCount" in course && course.ratingCount && course.ratingAvg ? course : null;
  return (
    <article className="group relative flex flex-col rounded-2xl bg-white p-6 ring-1 ring-ink-100 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-ink-200">
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex size-11 items-center justify-center rounded-xl bg-ink-950 text-gold-300">
          <Icon aria-hidden className="size-5" />
        </span>
        <div className="flex flex-wrap justify-end gap-1.5">
          <Badge tone="brand">{getDomain(course.domain).shortName}</Badge>
          <Badge>{LEVEL_LABELS[course.level]}</Badge>
        </div>
      </div>
      <Heading className="mt-5 font-display text-xl font-semibold leading-snug text-ink-950">
        <Link to={`/formations/${course.slug}`} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">
          {course.title}
        </Link>
      </Heading>
      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-600">{course.subtitle}</p>
      {rating && (
        <p className="mt-3">
          <RatingInline avg={rating.ratingAvg!} count={rating.ratingCount!} />
        </p>
      )}
      <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-medium text-ink-500">
        {stats.videoMin > 0 && (
          <li className="inline-flex items-center gap-1.5">
            <Clock aria-hidden className="size-3.5" />
            {formatMinutes(stats.videoMin)} de vidéo
          </li>
        )}
        {stats.lessons > 0 && (
          <li className="inline-flex items-center gap-1.5">
            <CirclePlay aria-hidden className="size-3.5" />
            {stats.lessons} leçons{stats.quizzes ? ` · ${stats.quizzes} quiz` : ""}
          </li>
        )}
      </ul>
      <div className="mt-auto flex items-end justify-between gap-3 border-t border-ink-100 pt-5">
        <p className="text-lg font-semibold text-ink-950">{price > 0 ? eur(price) : "Inclus dans l'Accès total"}</p>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 transition-all group-hover:gap-2">
          Voir le programme
          <ArrowRight aria-hidden className="size-4" />
        </span>
      </div>
    </article>
  );
}

/** Carte d'un pôle (page pilier). */
export function PillarCard({
  domain,
  title,
  text,
  path,
  count,
  dark = false,
}: {
  domain: CourseDomain;
  title: string;
  text: string;
  path: string;
  count: number;
  dark?: boolean;
}) {
  const Icon = DOMAIN_ICONS[domain];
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
        <Link to={path} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">
          {title}
        </Link>
      </h3>
      <p className={cx("mt-2 flex-1 text-sm leading-relaxed", dark ? "text-ink-300" : "text-ink-600")}>{text}</p>
      <span className={cx("mt-5 inline-flex items-center gap-1 text-sm font-semibold transition-all group-hover:gap-2", dark ? "text-gold-300" : "text-brand-700")}>
        {count} formation{count > 1 ? "s" : ""} · Explorer le pôle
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
