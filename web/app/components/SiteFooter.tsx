/**
 * Pied de page du site public : promesse, maillage interne vers chaque pôle, formation et ressource (SEO),
 * liens légaux et gestion des cookies.
 */
import { BRAND } from "@shared/brand";
import { COURSES, DOMAINS } from "@shared/catalog";
import { Mail } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Logo } from "~/components/marketing/Logo";
import { useConsent } from "~/lib/consent";
import { useMarketingShell } from "~/lib/marketing-data";

const THEMES = [
  ...DOMAINS.map((d) => ({ to: d.path, label: d.name })),
  { to: "/ressources", label: "Articles de fond" },
  { to: "/ressources/glossaire", label: "Glossaire" },
];

const RESOURCES = [
  { to: "/formations", label: "Toutes les formations" },
  { to: "/tarifs", label: "Tarifs & abonnement" },
  { to: "/forum", label: "Forum d'entraide" },
  { to: "/faq", label: "Questions fréquentes" },
  { to: "/a-propos", label: "À propos" },
];

const LEGAL_LINKS = [
  { to: "/mentions-legales", label: "Mentions légales" },
  { to: "/cgv", label: "Conditions générales de vente" },
  { to: "/confidentialite", label: "Politique de confidentialité" },
  { to: "/cookies", label: "Politique cookies" },
];

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-300">{title}</h2>
      <ul className="mt-4 space-y-2.5 text-sm">{children}</ul>
    </div>
  );
}

const linkClass = "text-ink-300 transition-colors hover:text-white";

export function SiteFooter() {
  const { openPreferences } = useConsent();
  const year = new Date().getFullYear();
  const courses = useMarketingShell()?.courses ?? COURSES;

  return (
    <footer className="border-t border-white/10 bg-ink-950 text-ink-300" aria-labelledby="footer-title">
      <h2 id="footer-title" className="sr-only">
        Pied de page
      </h2>
      <div className="container-page py-16">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_2fr]">
          <div className="max-w-sm">
            <Link to="/" aria-label={`${BRAND.name} — accueil`} className="inline-block rounded-lg">
              <Logo />
            </Link>
            <p className="mt-5 text-sm leading-relaxed text-ink-300">
              Des formations en ligne précises et à jour aux risques bancaires, à la conformité et à la finance durable : vidéos courtes, cas pratiques,
              quiz corrigés et un forum d'entraide entre apprenants.
            </p>
            <a href={`mailto:${BRAND.supportEmail}`} className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-ink-100 hover:text-white">
              <Mail aria-hidden className="size-4 text-gold-400" />
              {BRAND.supportEmail}
            </a>
          </div>

          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
            <FooterColumn title="Formations">
              {courses.map((c) => (
                <li key={c.slug}>
                  <Link to={`/formations/${c.slug}`} className={linkClass}>
                    {c.title.split(" : ")[0]}
                  </Link>
                </li>
              ))}
            </FooterColumn>
            <FooterColumn title="Pôles & ressources">
              {THEMES.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className={linkClass}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </FooterColumn>
            <FooterColumn title="Plateforme">
              {RESOURCES.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className={linkClass}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </FooterColumn>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-6 border-t border-white/10 pt-8 text-sm lg:flex-row lg:items-center lg:justify-between">
          <p className="text-ink-400">
            © {year} {BRAND.legalName}. Tous droits réservés.
          </p>
          <nav aria-label="Liens légaux">
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              {LEGAL_LINKS.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-ink-400 hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
              <li>
                <button type="button" onClick={openPreferences} className="text-ink-400 underline-offset-2 hover:text-white hover:underline">
                  Gérer les cookies
                </button>
              </li>
            </ul>
          </nav>
        </div>
        <p className="mt-6 max-w-3xl text-xs leading-relaxed text-ink-500">
          Les contenus de {BRAND.name} sont proposés à des fins pédagogiques. Ils ne constituent ni un conseil en investissement, ni un
          conseil juridique ou réglementaire personnalisé. Référez-vous aux textes officiels et aux positions de votre autorité de supervision.
        </p>
      </div>
    </footer>
  );
}
