import { ChevronLeft, Infinity as InfinityIcon, Lock, RefreshCcw, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { BRAND } from "@shared/brand";
import { catalogProduct } from "@shared/catalog";
import { paths, type Course, type Product } from "@shared/models";
import { isValidId, useAccess } from "~/components/app/data";
import { PageLoading, PageNotFound } from "~/components/app/PageState";
import { Alert, Button, ButtonLink, formatEur } from "~/components/ui";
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
        action={<ButtonLink to="/formations">Formations</ButtonLink>}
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
  const perks = isSub
    ? [
        { icon: InfinityIcon, label: "Tout le catalogue" },
        { icon: RefreshCcw, label: "Sans engagement" },
        { icon: ShieldCheck, label: "Paiement sécurisé par Stripe" },
      ]
    : [
        { icon: InfinityIcon, label: "Accès à vie" },
        { icon: RefreshCcw, label: "Mises à jour incluses" },
        { icon: ShieldCheck, label: "Paiement sécurisé par Stripe" },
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
    <main className="mx-auto max-w-md px-6 py-10 sm:py-14">
      <Link to={courseId ? `/formations/${courseId}` : "/formations"} title="Retour" className="inline-flex size-9 items-center justify-center rounded-full text-ink-500 hover:bg-ink-100 hover:text-ink-800">
        <ChevronLeft className="size-5" aria-hidden />
        <span className="sr-only">Retour</span>
      </Link>
      <h1 className="mt-4 font-display text-2xl font-semibold text-ink-900">{p.label}</h1>
      <p className="mt-3 flex items-baseline gap-2">
        {p.compareAtAmount && p.compareAtAmount > p.amount && <span className="text-ink-400 line-through">{formatEur(p.compareAtAmount)}</span>}
        <span className="font-display text-4xl font-bold text-ink-900">{formatEur(p.amount)}</span>
        <span className="text-sm text-ink-500">TTC{interval}</span>
      </p>
      <ul className="mt-5 flex gap-2">
        {perks.map(({ icon: Icon, label }) => (
          <li key={label} title={label} className="flex size-10 items-center justify-center rounded-full bg-ink-100 text-ink-700">
            <Icon aria-hidden className="size-4" />
            <span className="sr-only">{label}</span>
          </li>
        ))}
      </ul>

      <div className="mt-8 flex items-start gap-2.5">
        <input
          id="waiver"
          type="checkbox"
          checked={waiver}
          onChange={(e) => setWaiver(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
          aria-describedby="waiver-cgv"
        />
        <label htmlFor="waiver" className="text-xs leading-relaxed text-ink-600">
          Je demande l'accès immédiat au contenu numérique et je renonce expressément à mon droit de rétractation (art. L221-28 13° C. conso.).{" "}
          <Link id="waiver-cgv" to="/cgv" target="_blank" className="font-medium text-brand-700 underline underline-offset-2">
            CGV
          </Link>
        </label>
      </div>

      {error && (
        <Alert tone="error" className="mt-4">
          {error}
        </Alert>
      )}

      <Button size="lg" className="mt-6 w-full" onClick={pay} disabled={!waiver} loading={busy}>
        <Lock className="size-4" aria-hidden />
        Payer {formatEur(p.amount)}
      </Button>
      <p className="sr-only">Vous serez redirigé(e) vers Stripe puis de retour sur {BRAND.name}.</p>
    </main>
  );
}
