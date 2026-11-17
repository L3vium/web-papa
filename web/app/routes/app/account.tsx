import { useEffect } from "react";
import { useLocation, useSearchParams } from "react-router";
import { BillingSection } from "~/components/app/account/BillingSection";
import { DataSection } from "~/components/app/account/DataSection";
import { ProfileSection } from "~/components/app/account/ProfileSection";
import { SecuritySection } from "~/components/app/account/SecuritySection";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Mon compte");

const TABS = [
  { id: "profil", label: "Profil" },
  { id: "securite", label: "Sécurité" },
  { id: "abonnement", label: "Abonnement" },
  { id: "donnees", label: "Données" },
];

export default function Account() {
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const mfaRequired = params.get("mfa") === "requis";

  // Ancre (#abonnement…) ou exigence MFA : défilement vers la bonne section une fois rendue.
  useEffect(() => {
    const id = mfaRequired ? "securite" : hash.slice(1);
    if (!id) return;
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    return () => clearTimeout(t);
  }, [hash, mfaRequired]);

  return (
    <main className="container-page max-w-5xl py-8 sm:py-12">
      <h1 className="font-display text-3xl font-semibold text-ink-900">Mon compte</h1>
      <nav aria-label="Sections du compte" className="sticky top-16 z-10 -mx-4 mt-4 overflow-x-auto bg-ink-50/90 px-4 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:px-2">
        <ul className="flex gap-1">
          {TABS.map((t) => (
            <li key={t.id}>
              <a href={`#${t.id}`} className="block rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap text-ink-600 hover:bg-white hover:text-ink-900">
                {t.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <ProfileSection />
      <SecuritySection mfaRequired={mfaRequired} />
      <BillingSection />
      <DataSection />
    </main>
  );
}
