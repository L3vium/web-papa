import { Crown, Lock, ShoppingBag } from "lucide-react";
import { paths, type Product } from "@shared/models";
import { ButtonLink, cx, formatEur } from "~/components/ui";
import { useDocument } from "~/lib/firestore-hooks";
import { courseProductId } from "./data";

/** Encart d'achat quand l'élève n'a pas accès : formation à l'unité + abonnement Accès total. */
export function PurchaseCta({ courseId, courseTitle, compact, className }: { courseId: string; courseTitle?: string; compact?: boolean; className?: string }) {
  const { data: product } = useDocument<Product>(paths.product(courseProductId(courseId)));
  const buyable = product?.active && product.kind === "course";

  return (
    <div className={cx("rounded-2xl bg-gradient-to-br from-ink-900 to-ink-800 p-6 text-white shadow-lg", className)}>
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
          <Lock className="size-5 text-gold-300" aria-hidden />
        </span>
        <div>
          <p className="font-display text-xl font-semibold">Débloquez {courseTitle ? `« ${courseTitle} »` : "cette formation"}</p>
          {!compact && (
            <p className="mt-1 text-sm text-ink-200">
              Accédez à toutes les vidéos, quiz corrigés et ressources téléchargeables, à vie ou via l'abonnement Accès total.
            </p>
          )}
        </div>
      </div>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        {buyable && (
          <ButtonLink to={`/app/commande/${courseProductId(courseId)}`} variant="gold">
            <ShoppingBag className="size-4" aria-hidden />
            Acheter la formation · {formatEur(product.amount)}
          </ButtonLink>
        )}
        <ButtonLink to="/tarifs" variant={buyable ? "secondary" : "gold"} className={buyable ? "bg-white/10 text-white ring-white/20 hover:bg-white/15" : undefined}>
          <Crown className="size-4" aria-hidden />
          Accès total à tout le catalogue
        </ButtonLink>
      </div>
    </div>
  );
}
