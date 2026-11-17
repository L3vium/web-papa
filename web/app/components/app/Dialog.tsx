/**
 * Boîte de dialogue modale accessible, basée sur <dialog> natif (showModal) :
 * piège de focus, Échap pour fermer, fond inerte, restauration du focus à la fermeture.
 */
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "~/components/ui";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** Empêche la fermeture (Échap / croix) pendant une opération en cours. */
  busy?: boolean;
  size?: "sm" | "md" | "lg";
}

export function Dialog({ open, onClose, title, description, children, busy, size = "md" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const restoreRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      restoreRef.current = document.activeElement as HTMLElement | null;
      el.showModal();
    } else if (!open && el.open) {
      el.close();
      restoreRef.current?.focus?.();
    }
  }, [open]);

  // Fermeture si le composant est démonté alors que la modale est ouverte.
  useEffect(() => () => restoreRef.current?.focus?.(), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (!busyRef.current) onCloseRef.current();
      }}
      onClick={(e) => {
        // Clic sur le fond (hors du panneau).
        if (e.target === ref.current && !busyRef.current) onCloseRef.current();
      }}
      className={cx(
        "m-auto w-[calc(100%-2rem)] rounded-2xl bg-white p-0 text-ink-900 shadow-2xl ring-1 ring-ink-100 backdrop:bg-ink-950/50 backdrop:backdrop-blur-sm",
        size === "sm" && "max-w-md",
        size === "md" && "max-w-lg",
        size === "lg" && "max-w-2xl",
      )}
    >
      {open && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="font-display text-xl font-semibold">
              {title}
            </h2>
            <button
              type="button"
              onClick={() => !busy && onClose()}
              disabled={busy}
              className="-m-1.5 rounded-lg p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900 disabled:opacity-50"
              aria-label="Fermer"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          {description && (
            <div id={descId} className="mt-2 text-sm text-ink-600">
              {description}
            </div>
          )}
          <div className="mt-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}
