/**
 * Bandeau d'annonce piloté depuis /admin/reglages (config/site.announcement).
 * Chargé uniquement côté client ; masquable pour la session (sessionStorage, try/catch).
 */
import { Megaphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSiteConfig } from "~/lib/firestore-hooks";

const KEY = "fc-announcement-dismissed";

export function AnnouncementBar() {
  const { announcement } = useSiteConfig();
  const text = announcement?.trim();
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    try {
      setDismissed(window.sessionStorage.getItem(KEY));
    } catch {
      /* stockage indisponible */
    }
  }, []);

  if (!text || dismissed === text) return null;

  const dismiss = () => {
    setDismissed(text);
    try {
      window.sessionStorage.setItem(KEY, text);
    } catch {
      /* stockage indisponible */
    }
  };

  return (
    <div role="region" aria-label="Annonce" className="bg-gold-400 text-ink-950">
      <div className="container-page flex items-center justify-between gap-3 py-2 text-sm font-medium">
        <p className="flex min-w-0 items-center gap-2">
          <Megaphone aria-hidden className="size-4 shrink-0" />
          <span>{text}</span>
        </p>
        <button type="button" onClick={dismiss} className="rounded p-1 hover:bg-ink-950/10" aria-label="Masquer l'annonce">
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
