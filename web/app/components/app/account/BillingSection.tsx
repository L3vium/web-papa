import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { Crown, ExternalLink, Receipt } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { ALL_ACCESS_ENTITLEMENT } from "@shared/constants";
import { paths, type Order, type Product } from "@shared/models";
import { Alert, Badge, Button, ButtonLink, Card, formatDate, formatEur, Spinner } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { useAuth } from "~/lib/auth";
import { db } from "~/lib/firebase";
import { useQuery } from "~/lib/firestore-hooks";
import { useAccess, usePublishedCourses } from "../data";
import { AccountSection } from "./Section";

const STATUS_LABEL: Record<string, string> = {
  active: "Actif",
  trialing: "Période d'essai",
  past_due: "Paiement en attente",
  unpaid: "Impayé",
  canceled: "Résilié",
  incomplete: "Incomplet",
  incomplete_expired: "Expiré",
  paused: "En pause",
};

function isStripePortalUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "billing.stripe.com";
  } catch {
    return false;
  }
}

export function BillingSection() {
  const { user } = useAuth();
  const uid = user!.uid;
  const access = useAccess();
  const courses = usePublishedCourses();
  const products = useQuery<Product>(() => collection(db(), paths.products()), []);
  const orders = useQuery<Order>(() => query(collection(db(), paths.orders()), where("uid", "==", uid), orderBy("createdAt", "desc"), limit(50)), [uid]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const courseTitle = (id: string) => courses.data.find((c) => c.id === id)?.title ?? id;
  const productLabel = (id: string) => products.data.find((p) => p.id === id)?.label ?? id;

  const sub = access.subscription;
  const ownedCourses = access.entitlements.filter((e) => e.id !== ALL_ACCESS_ENTITLEMENT && e.active);

  async function openPortal() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await callFn("createPortalSession", {});
      if (!isStripePortalUrl(url)) throw new Error("portal-url");
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error && err.message === "portal-url" ? "Le portail de facturation n'a pas pu être ouvert. Réessayez dans un instant." : errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <AccountSection id="abonnement" title="Abonnement et factures" description="Vos accès, vos achats et vos factures.">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h3 className="flex items-center gap-2 font-semibold text-ink-900">
            <Crown className="size-4 text-gold-500" aria-hidden />
            Accès total
          </h3>
          {sub ? <Badge tone={sub.active ? "brand" : "neutral"}>{sub.active ? "Actif" : "Inactif"}</Badge> : <Badge>Aucun abonnement</Badge>}
        </div>
        {access.loading ? (
          <Spinner className="mt-4 size-5 text-ink-400" />
        ) : sub ? (
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            {sub.status && (
              <div>
                <dt className="text-ink-500">Statut</dt>
                <dd className="font-medium text-ink-900">{STATUS_LABEL[sub.status] ?? sub.status}</dd>
              </div>
            )}
            {sub.source === "admin" && (
              <div>
                <dt className="text-ink-500">Origine</dt>
                <dd className="font-medium text-ink-900">Accès offert</dd>
              </div>
            )}
            {sub.currentPeriodEnd && (
              <div>
                <dt className="text-ink-500">{sub.cancelAtPeriodEnd ? "Fin de l'accès" : "Prochain renouvellement"}</dt>
                <dd className="font-medium text-ink-900">{formatDate(sub.currentPeriodEnd)}</dd>
              </div>
            )}
            {sub.cancelAtPeriodEnd && (
              <div className="sm:col-span-2">
                <Alert tone="warning">Résiliation programmée : vous gardez l'accès jusqu'à la fin de la période payée.</Alert>
              </div>
            )}
          </dl>
        ) : (
          <p className="mt-3 text-sm text-ink-600">
            Débloquez tout le catalogue avec l'abonnement Accès total.{" "}
            <Link to="/tarifs" className="font-semibold text-brand-700 hover:underline">
              Voir les offres
            </Link>
          </p>
        )}
      </Card>

      <Card>
        <h3 className="font-semibold text-ink-900">Formations achetées</h3>
        {ownedCourses.length === 0 ? (
          <p className="mt-2 text-sm text-ink-600">Aucune formation achetée à l'unité.</p>
        ) : (
          <ul className="mt-3 divide-y divide-ink-100">
            {ownedCourses.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="font-medium text-ink-900">{courseTitle(e.courseId ?? e.id)}</span>
                <Link to={`/app/formations/${e.courseId ?? e.id}`} className="shrink-0 font-semibold text-brand-700 hover:underline">
                  Ouvrir
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h3 className="flex items-center gap-2 font-semibold text-ink-900">
          <Receipt className="size-4 text-ink-500" aria-hidden />
          Historique des commandes
        </h3>
        {orders.loading ? (
          <Spinner className="mt-4 size-5 text-ink-400" />
        ) : orders.error ? (
          <Alert tone="error" className="mt-3">
            Impossible de charger vos commandes.
          </Alert>
        ) : orders.data.length === 0 ? (
          <p className="mt-2 text-sm text-ink-600">Aucune commande pour le moment.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[28rem] text-left text-sm">
              <thead className="text-xs text-ink-500 uppercase">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-semibold">Date</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Produit</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Montant</th>
                  <th scope="col" className="py-2 text-right font-semibold">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {orders.data.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-ink-600">{formatDate(o.createdAt)}</td>
                    <td className="py-2.5 pr-3 text-ink-900">{productLabel(o.productId)}</td>
                    <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">{formatEur(o.amount)}</td>
                    <td className="py-2.5 text-right">
                      <Badge tone={o.status === "paid" ? "brand" : "neutral"}>{o.status === "paid" ? "Payée" : "Remboursée"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="space-y-3">
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex flex-wrap gap-3">
          <Button variant="dark" onClick={openPortal} loading={busy}>
            <ExternalLink className="size-4" aria-hidden />
            Gérer mon abonnement et mes factures
          </Button>
          {!access.hasAll && (
            <ButtonLink to="/tarifs" variant="secondary">
              Découvrir l'Accès total
            </ButtonLink>
          )}
        </div>
        <p className="text-xs text-ink-500">Factures, moyen de paiement et résiliation en 1 clic via notre partenaire de paiement sécurisé Stripe.</p>
      </div>
    </AccountSection>
  );
}
