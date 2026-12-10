import { CheckCircle2, Clock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BRAND } from "@shared/brand";
import { ButtonLink, Card, Spinner } from "~/components/ui";
import { callFn } from "~/lib/api";
import { useAccess } from "~/components/app/data";
import { useAuth } from "~/lib/auth";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Paiement reçu");

const POLL_MS = 2_000;
const MAX_MS = 40_000;

export default function CheckoutSuccess() {
  const { refresh, claims } = useAuth();
  const { entitlements } = useAccess();
  const [state, setState] = useState<"pending" | "active" | "delayed">("pending");
  const stopped = useRef(false);
  const openedAt = useRef(Date.now());
  // Déjà membre (autre achat) : le claim ne suffit pas, on attend un droit fraîchement créé/mis à jour.
  const wasMember = useRef(claims.member);

  const freshEntitlement = entitlements.some((e) => e.active && ((e.updatedAt ?? e.createdAt)?.toMillis?.() ?? 0) >= openedAt.current - 15 * 60_000);

  useEffect(() => {
    if (freshEntitlement && state !== "active") {
      stopped.current = true;
      setState("active");
      void refresh().catch(() => {});
    }
  }, [freshEntitlement, state, refresh]);

  useEffect(() => {
    stopped.current = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout>;

    const tick = async () => {
      if (stopped.current) return;
      try {
        const { member } = await callFn("refreshClaims", {});
        const c = await refresh();
        if (!wasMember.current && (member || c.member)) {
          stopped.current = true;
          setState("active");
          return;
        }
      } catch {
        /* le webhook peut ne pas être encore traité : on réessaie */
      }
      if (stopped.current) return;
      if (Date.now() - started >= MAX_MS) {
        setState("delayed");
        return;
      }
      timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      stopped.current = true;
      clearTimeout(timer);
    };
  }, [refresh]);

  return (
    <main className="container-page flex min-h-[60vh] max-w-xl items-center py-12">
      <Card className="w-full p-8 text-center" >
        <div aria-live="polite">
          {state === "pending" && (
            <>
              <Spinner className="mx-auto size-10 text-brand-600" />
              <h1 className="mt-5 font-display text-2xl font-semibold text-ink-900">Paiement reçu, activation de votre accès…</h1>
              <p className="mt-2 text-sm text-ink-600">Merci ! Cela ne prend généralement que quelques secondes. Ne fermez pas cette page.</p>
            </>
          )}
          {state === "active" && (
            <>
              <CheckCircle2 className="mx-auto size-14 text-brand-600" aria-hidden />
              <h1 className="mt-5 font-display text-2xl font-semibold text-ink-900">Votre accès est activé !</h1>
              <p className="mt-2 text-sm text-ink-600">Merci pour votre confiance. Votre facture est disponible dans « Mon compte ». Bonne formation !</p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <ButtonLink to="/app">Mes formations</ButtonLink>
                <ButtonLink to="/forum" variant="secondary">
                  Découvrir le forum
                </ButtonLink>
              </div>
            </>
          )}
          {state === "delayed" && (
            <>
              <Clock className="mx-auto size-12 text-gold-500" aria-hidden />
              <h1 className="mt-5 font-display text-2xl font-semibold text-ink-900">Paiement bien reçu</h1>
              <p className="mt-2 text-sm text-ink-600">
                Votre accès sera activé dans quelques minutes. Si ce n'est pas le cas d'ici 15 minutes, contactez-nous
                {BRAND.supportEmail && (
                  <>
                    {" "}à{" "}
                    <a href={`mailto:${BRAND.supportEmail}`} className="font-semibold text-brand-700 hover:underline">
                      {BRAND.supportEmail}
                    </a>
                  </>
                )}{" "}
                : nous réglerons cela rapidement.
              </p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <ButtonLink to="/app">Aller à mes formations</ButtonLink>
              </div>
            </>
          )}
        </div>
      </Card>
    </main>
  );
}
