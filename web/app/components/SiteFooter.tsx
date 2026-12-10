/** Pied de page : une ligne, liens légaux. */
import { BRAND } from "@shared/brand";
import { Link } from "react-router";
import { useConsent } from "~/lib/consent";

const LEGAL = [
  { to: "/mentions-legales", label: "Mentions légales" },
  { to: "/cgv", label: "CGV" },
  { to: "/confidentialite", label: "Confidentialité" },
] as const;

export function SiteFooter() {
  const { openPreferences } = useConsent();
  return (
    <footer className="border-t border-line/70">
      <div className="container-wide flex flex-col gap-3 py-8 text-sm text-mute sm:flex-row sm:items-center sm:justify-between">
        <p>
          © {new Date().getFullYear()} {BRAND.name}
        </p>
        <nav aria-label="Informations légales">
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {LEGAL.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="hover:text-fg">
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <button type="button" onClick={openPreferences} className="hover:text-fg">
                Cookies
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
