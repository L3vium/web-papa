/**
 * Bandeau cookies conforme aux lignes directrices CNIL :
 * - « Tout refuser » aussi visible et accessible que « Tout accepter » ;
 * - aucune case pré-cochée, refus par défaut ;
 * - panneau « Personnaliser » réouvrable à tout moment (pied de page, page /cookies).
 * Rien n'est affiché pendant le pré-rendu (état connu seulement côté navigateur).
 */
import { Cookie, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { Button, cx } from "~/components/ui";
import { useConsent } from "~/lib/consent";

const CATEGORIES = [
  {
    key: "analytics" as const,
    title: "Mesure d'audience",
    text: "Nous aide à comprendre quelles pages sont utiles pour améliorer le site. Aucun outil n'est actif pour le moment.",
  },
  {
    key: "marketing" as const,
    title: "Marketing",
    text: "Permettrait de mesurer l'efficacité de nos campagnes. Aucun traceur publicitaire n'est utilisé à ce jour.",
  },
];

function Toggle({ id, checked, onChange, disabled, label }: { id: string; checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={cx(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed",
        checked ? "bg-brand-600" : "bg-ink-300",
        disabled && "opacity-70",
      )}
    >
      <span className={cx("inline-block size-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-5.5" : "translate-x-0.5")} />
    </button>
  );
}

function PreferencesDialog() {
  const { consent, preferencesOpen, closePreferences, save, rejectAll, acceptAll } = useConsent();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [choices, setChoices] = useState({ analytics: false, marketing: false });

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (preferencesOpen && !dlg.open) {
      setChoices({ analytics: consent?.analytics ?? false, marketing: consent?.marketing ?? false });
      dlg.showModal();
    } else if (!preferencesOpen && dlg.open) {
      dlg.close();
    }
  }, [preferencesOpen, consent]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={closePreferences}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-0 text-ink-900 shadow-2xl backdrop:bg-ink-950/60 backdrop:backdrop-blur-sm"
    >
      <div className="flex items-start justify-between gap-4 border-b border-ink-100 p-6">
        <div>
          <h2 id={titleId} className="font-display text-xl font-semibold">
            Vos préférences cookies
          </h2>
          <p className="mt-1 text-sm text-ink-600">Choisissez les catégories que vous acceptez. Vous pouvez changer d'avis à tout moment.</p>
        </div>
        <button type="button" onClick={closePreferences} className="-mr-2 -mt-2 rounded-lg p-2 text-ink-500 hover:bg-ink-100" aria-label="Fermer">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <ul className="divide-y divide-ink-100 px-6">
        <li className="flex items-start justify-between gap-4 py-4">
          <div>
            <p className="font-semibold">Strictement nécessaires</p>
            <p className="mt-1 text-sm text-ink-600">Connexion, sécurité, paiement et mémorisation de votre choix. Toujours actifs.</p>
          </div>
          <Toggle id="consent-necessary" checked disabled label="Cookies strictement nécessaires (toujours actifs)" />
        </li>
        {CATEGORIES.map((c) => (
          <li key={c.key} className="flex items-start justify-between gap-4 py-4">
            <div>
              <p className="font-semibold">{c.title}</p>
              <p className="mt-1 text-sm text-ink-600">{c.text}</p>
            </div>
            <Toggle
              id={`consent-${c.key}`}
              checked={choices[c.key]}
              onChange={(v) => setChoices((s) => ({ ...s, [c.key]: v }))}
              label={c.title}
            />
          </li>
        ))}
      </ul>
      <div className="flex flex-col-reverse gap-2 border-t border-ink-100 p-6 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={rejectAll}>
          Tout refuser
        </Button>
        <Button variant="secondary" onClick={acceptAll}>
          Tout accepter
        </Button>
        <Button variant="dark" onClick={() => save(choices)}>
          Enregistrer mes choix
        </Button>
      </div>
    </dialog>
  );
}

export function CookieBanner() {
  const { ready, decided, preferencesOpen, acceptAll, rejectAll, openPreferences } = useConsent();
  const showBanner = ready && !decided && !preferencesOpen;

  return (
    <>
      {showBanner && (
        <section
          aria-label="Gestion des cookies"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl rounded-2xl bg-white p-5 text-ink-900 shadow-2xl ring-1 ring-ink-200 sm:inset-x-6 sm:bottom-6 sm:p-6"
        >
          <div className="flex gap-4">
            <Cookie aria-hidden className="mt-0.5 hidden size-6 shrink-0 text-gold-500 sm:block" />
            <div className="min-w-0">
              <h2 className="font-semibold">Votre vie privée, votre choix</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-600">
                Nous utilisons uniquement les traceurs nécessaires au fonctionnement du site (connexion, sécurité, paiement). Avec votre
                accord, nous pourrions mesurer l'audience pour améliorer nos contenus. Refuser n'a aucune conséquence sur votre accès.{" "}
                <Link to="/cookies" className="font-medium text-ink-900 underline underline-offset-2">
                  En savoir plus
                </Link>
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <Button variant="secondary" onClick={rejectAll}>
                  Tout refuser
                </Button>
                <Button variant="secondary" onClick={openPreferences}>
                  Personnaliser
                </Button>
                <Button variant="secondary" onClick={acceptAll}>
                  Tout accepter
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}
      {ready && <PreferencesDialog />}
    </>
  );
}
