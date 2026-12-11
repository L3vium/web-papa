import { Check, ChevronLeft, CreditCard, Lock, RefreshCcw, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { BRAND } from "@shared/brand";
import { catalogProduct } from "@shared/catalog";
import { paths, type Course, type Product } from "@shared/models";
import { isValidId, useAccess } from "~/components/app/data";
import { PageLoading, PageNotFound } from "~/components/app/PageState";
import { Alert, Button, ButtonLink, Card, formatEur } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { useDocument } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Commande");

/** N'accepte qu'une redirection vers Stripe Checkout (jamais une URL arbitraire renvoyée par le réseau). */
function isStripeCheckoutUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.origin === "https://checkout.stripe.com";
  } catch {
    return false;
  }
}

export default function Checkout() {
  const params = useParams();
  const productId = isValidId(params.productId) ? params.productId : null;
  const product = useDocument<Product>(productId ? paths.product(productId) : null);
  // Pas encore de tarif enregistré : prix du catalogue (le produit Stripe est créé à la première commande).
  const p = product.data ?? (product.loading || !productId ? null : catalogProduct(productId));
  const courseId = p?.kind === "course" ? p.courseId : undefined;
  const course = useDocument<Course>(courseId && isValidId(courseId) ? paths.course(courseId) : null);
  const access = useAccess();

  const [waiver, setWaiver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (product.loading || access.loading) return <PageLoading />;

  if (!productId || !p || !p.active) {
    return (
      <PageNotFound
        title="Cette offre n'est plus disponible"
        description="Le produit demandé n'existe pas ou n'est plus proposé à la vente."
        action={<ButtonLink to="/tarifs">Voir les offres disponibles</ButtonLink>}
      />
    );
  }

  const isSub = p.kind === "subscription";
  const owned = isSub ? access.hasAll : !!courseId && (access.hasAll || access.ownsCourse(courseId));

  if (owned) {
    return (
      <PageNotFound
        title={isSub ? "Vous êtes déjà abonné(e)" : "Vous avez déjà accès à cette formation"}
        description={isSub ? "Votre abonnement Accès total est actif : tout le catalogue est débloqué." : "Inutile de payer à nouveau : la formation est déjà dans votre espace."}
        action={
          <ButtonLink to={isSub || !courseId ? "/app" : `/formations/${courseId}`}>{isSub ? "Mes formations" : "Accéder à la formation"}</ButtonLink>
        }
      />
    );
  }

  const interval = p.interval === "year" ? "/an" : p.interval === "month" ? "/mois" : "";
  const included = isSub
    ? [
        "Toutes les formations du catalogue, y compris les nouveautés",
        "Vidéos, quiz corrigés et ressources téléchargeables",
        "Accès au forum et aux réponses du formateur",
        "Résiliable en 1 clic depuis votre espace",
      ]
    : [
        "Accès illimité à la formation, à vie",
        "Vidéos, quiz corrigés et ressources téléchargeables",
        "Accès au forum de la communauté",
        "Mises à jour de la formation incluses",
      ];

  async function pay() {
    if (!waiver || !productId) return;
    setBusy(true);
    setError(null);
    try {
      const { url } = await callFn("createCheckoutSession", { productId, waiverAccepted: true });
      if (!isStripeCheckoutUrl(url)) throw new Error("URL de paiement inattendue.");
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error && err.message === "URL de paiement inattendue." ? "Le paiement n'a pas pu être initialisé. Réessayez dans un instant." : errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <main className="container-page max-w-5xl py-8 sm:py-12">
      <Link to={courseId ? `/formations/${courseId}` : "/tarifs"} className="inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-800">
        <ChevronLeft className="size-4" aria-hidden />
        Retour
      </Link>
      <h1 className="mt-3 font-display text-3xl font-semibold text-ink-900">Finaliser votre commande</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Card>
            <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">{isSub ? "Abonnement" : "Formation"}</p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-ink-900">{p.label}</h2>
            {course.data && !isSub && <p className="mt-1 text-ink-600">{course.data.title}</p>}
            {p.description && <p className="mt-3 text-sm text-ink-600">{p.description}</p>}
            <ul className="mt-5 space-y-2.5">
              {included.map((it) => (
                <li key={it} className="flex items-start gap-2.5 text-sm text-ink-700">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                  {it}
                </li>
              ))}
            </ul>
          </Card>

          <ul className="grid gap-3 text-sm text-ink-600 sm:grid-cols-2">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
              Paiement 100 % sécurisé par Stripe. Vos données bancaires ne transitent jamais par nos serveurs.
            </li>
            <li className="flex items-start gap-2.5">
              <CreditCard className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
              Carte bancaire, Apple Pay, Google Pay{isSub ? "" : " et paiement en plusieurs fois avec Klarna"}.
            </li>
            {isSub && (
              <li className="flex items-start gap-2.5">
                <RefreshCcw className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
                Sans engagement : résiliation en 1 clic depuis « Mon compte ».
              </li>
            )}
            <li className="flex items-start gap-2.5">
              <Lock className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
              Facture disponible immédiatement dans votre espace.
            </li>
          </ul>
        </div>

        <aside>
          <Card className="lg:sticky lg:top-24">
            <h2 className="font-semibold text-ink-900">Récapitulatif</h2>
            <div className="mt-4 flex items-baseline justify-between gap-4 border-b border-ink-100 pb-4">
              <span className="text-sm text-ink-600">{p.label}</span>
              <span className="text-right">
                {p.compareAtAmount && p.compareAtAmount > p.amount && (
                  <span className="mr-2 text-sm text-ink-400 line-through">{formatEur(p.compareAtAmount)}</span>
                )}
                <span className="font-display text-2xl font-semibold text-ink-900">{formatEur(p.amount)}</span>
                <span className="text-sm text-ink-500">{interval}</span>
              </span>
            </div>
            <p className="mt-2 text-xs text-ink-500">Prix TTC. Codes promo applicables à l'étape suivante.</p>

            <div className="mt-5 flex items-start gap-2.5">
              <input
                id="waiver"
                type="checkbox"
                checked={waiver}
                onChange={(e) => setWaiver(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
                aria-describedby="waiver-cgv"
              />
              <label htmlFor="waiver" className="text-xs leading-relaxed text-ink-700">
                Je demande l'accès immédiat au contenu numérique et je reconnais renoncer expressément à mon droit de rétractation (article L221-28 13° du Code de la consommation).
              </label>
            </div>
            <p id="waiver-cgv" className="mt-2 pl-6.5 text-xs text-ink-500">
              Voir nos{" "}
              <Link to="/cgv" target="_blank" className="font-medium text-brand-700 underline underline-offset-2">
                conditions générales de vente
              </Link>
              .
            </p>

            {error && (
              <Alert tone="error" className="mt-4">
                {error}
              </Alert>
            )}

            <Button size="lg" className="mt-5 w-full" onClick={pay} disabled={!waiver} loading={busy}>
              <Lock className="size-4" aria-hidden />
              Payer en toute sécurité
            </Button>
            {!waiver && <p className="mt-2 text-center text-xs text-ink-500">Cochez la case ci-dessus pour continuer.</p>}
            <p className="mt-4 text-center text-xs text-ink-400">
              Vous serez redirigé(e) vers Stripe puis de retour sur {BRAND.name}.
            </p>
          </Card>
        </aside>
      </div>
    </main>
  );
}
