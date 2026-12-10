/**
 * Barre flottante d'administration des pages publiques (accueil, catalogue…) : interrupteur « Mode édition »
 * (cartes réordonnables, « Nouvelle formation ») et « Voir comme visiteur » (masque toute l'interface admin).
 * Rien pour un visiteur : la barre est chargée à la demande, pour un admin uniquement.
 */
import { lazy, Suspense } from "react";
import { useAccess } from "~/components/app/data";

const EditToolbar = lazy(() => import("./EditBar").then((m) => ({ default: m.EditToolbar })));
const noop = () => {};

export function SiteAdminDock() {
  const { isStaff } = useAccess();
  if (!isStaff) return null;
  return (
    <Suspense fallback={null}>
      <EditToolbar label="Administration du site" audience="visiteur" status="Formations : enregistrement immédiat" count={0} showPublish={false} busy={null} onPublish={noop} onDiscard={noop} />
    </Suspense>
  );
}
