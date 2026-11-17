/**
 * Boîte de dialogue modale accessible, basée sur <dialog> natif (showModal) :
 * piège de focus, fermeture par Échap, focus restauré à la fermeture, clic sur le fond pour fermer.
 */
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Alert, Button, Field, Textarea } from "~/components/ui";
import { errorMessage } from "~/lib/api";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}

export function Dialog({ open, onClose, title, description, children, footer }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      const opener = document.activeElement as HTMLElement | null;
      el.showModal();
      return () => {
        if (el.open) el.close();
        opener?.focus?.();
      };
    }
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-0 text-ink-900 shadow-2xl ring-1 ring-ink-100 backdrop:bg-ink-950/50 backdrop:backdrop-blur-sm"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="font-display text-xl font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="-m-1.5 rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label="Fermer">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {description && (
          <div id={descId} className="mt-2 text-sm text-ink-600">
            {description}
          </div>
        )}
        {children && <div className="mt-5">{children}</div>}
        {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </dialog>
  );
}

/** Confirmation d'une action (souvent destructive). `onConfirm` peut être asynchrone ; les erreurs sont affichées. */
export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel = "Confirmer",
  danger,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !pending && onClose()}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Annuler
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={confirm} loading={pending} autoFocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {error && (
        <div aria-live="assertive">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
    </Dialog>
  );
}

/** Signalement d'un fil ou d'un message aux modérateurs. */
export function ReportDialog({ open, onClose, onSubmit, target }: { open: boolean; onClose: () => void; onSubmit: (reason: string) => Promise<void>; target: "fil" | "message" }) {
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const id = useId();

  useEffect(() => {
    if (open) {
      setReason("");
      setError(null);
      setDone(false);
    }
  }, [open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (reason.trim().length < 5) {
      setError("Merci de préciser le motif (5 caractères minimum).");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSubmit(reason.trim());
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => !pending && onClose()}
      title={target === "fil" ? "Signaler cette discussion" : "Signaler ce message"}
      description={done ? undefined : "Les signalements sont examinés par l'équipe de modération. Ils restent confidentiels."}
    >
      {done ? (
        <div className="space-y-5">
          <Alert tone="success">Merci, votre signalement a bien été transmis à l'équipe de modération.</Alert>
          <div className="flex justify-end">
            <Button onClick={onClose} autoFocus>
              Fermer
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Motif du signalement" htmlFor={id} hint="Spam, propos inappropriés, informations erronées…">
            <Textarea id={id} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={4} required autoFocus aria-invalid={!!error || undefined} />
          </Field>
          <div aria-live="assertive">{error && <Alert tone="error">{error}</Alert>}</div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={pending}>
              Annuler
            </Button>
            <Button type="submit" variant="danger" loading={pending}>
              Envoyer le signalement
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
