/**
 * Briques UI du back-office : notifications (toasts), boîtes de confirmation accessibles,
 * fenêtres modales (<dialog> natif : focus piégé + Échap), en-têtes de page, cartes de stats, onglets.
 */
import { CircleAlert, CircleCheck, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import { errorMessage } from "~/lib/api";
import { Button, cx } from "~/components/ui";

/* ───────────────────────────── Toasts ───────────────────────────── */

type ToastTone = "success" | "error";
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}
interface ToastApi {
  success: (message: string) => void;
  error: (errOrMessage: unknown) => void;
}
const ToastContext = createContext<ToastApi>({ success: () => {}, error: () => {} });

function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = nextId.current++;
      setItems((all) => [...all.slice(-3), { id, tone, message }]);
      window.setTimeout(() => dismiss(id), tone === "error" ? 8000 : 4000);
    },
    [dismiss],
  );
  const api = useMemo<ToastApi>(
    () => ({
      success: (m) => push("success", m),
      error: (e) => push("error", typeof e === "string" ? e : errorMessage(e)),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end">
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={cx(
              "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl px-4 py-3 text-sm shadow-lg ring-1",
              t.tone === "success" ? "bg-white text-ink-900 ring-brand-200" : "bg-red-50 text-red-900 ring-red-200",
            )}
          >
            {t.tone === "success" ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
            ) : (
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-600" aria-hidden />
            )}
            <p className="flex-1">{t.message}</p>
            <button type="button" onClick={() => dismiss(t.id)} className="text-ink-400 hover:text-ink-700" aria-label="Fermer la notification">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/* ───────────────────────────── Modale ───────────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const downOnBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const widths = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault(); // Échap : on laisse le parent décider (état contrôlé)
        onClose();
      }}
      onMouseDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        // Clic sur le fond uniquement (pas une sélection de texte commencée dans la fenêtre).
        if (e.target === e.currentTarget && downOnBackdrop.current) onClose();
        downOnBackdrop.current = false;
      }}
      className={cx(
        "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-visible rounded-2xl bg-transparent p-0 backdrop:bg-ink-950/50",
        widths[size],
      )}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col rounded-2xl bg-white shadow-xl ring-1 ring-ink-100">
          <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-5 py-4">
            <div>
              <h2 id={titleId} className="text-lg font-semibold text-ink-900">
                {title}
              </h2>
              {description && <div className="mt-1 text-sm text-ink-600">{description}</div>}
            </div>
            <button type="button" onClick={onClose} className="rounded-md p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label="Fermer">
              <X className="size-5" />
            </button>
          </div>
          {children && <div className="overflow-y-auto px-5 py-4">{children}</div>}
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-ink-100 px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/* ───────────────────────────── Confirmation ───────────────────────────── */

interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
}
type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn>(async () => false);

function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);

  const confirm = useCallback<ConfirmFn>(
    (opts) =>
      new Promise<boolean>((resolve) => {
        setState({ ...opts, resolve });
      }),
    [],
  );
  const close = (ok: boolean) => {
    state?.resolve(ok);
    setState(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        onClose={() => close(false)}
        size="sm"
        title={state?.title ?? ""}
        description={state?.message}
        footer={
          <>
            {/* Le focus initial va sur « Annuler » : une validation accidentelle (Entrée) ne détruit rien. */}
            <Button variant="secondary" size="sm" autoFocus onClick={() => close(false)}>
              {state?.cancelLabel ?? "Annuler"}
            </Button>
            <Button variant={state?.tone === "primary" ? "primary" : "danger"} size="sm" onClick={() => close(true)}>
              {state?.confirmLabel ?? "Confirmer"}
            </Button>
          </>
        }
      />
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);

export function AdminProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmProvider>{children}</ConfirmProvider>
    </ToastProvider>
  );
}

/**
 * Édition marketing : relaie les toasts et confirmations d'un <AdminProviders> vers des composants rendus ailleurs
 * dans l'arbre (textes modifiables posés dans le contenu de la page publique).
 */
export function AdminBridge({ toast, confirm, children }: { toast: ToastApi; confirm: ConfirmFn; children: ReactNode }) {
  return (
    <ToastContext.Provider value={toast}>
      <ConfirmContext.Provider value={confirm}>{children}</ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}
export type { ConfirmFn, ToastApi };

/* ───────────────────────────── Actions asynchrones ───────────────────────────── */

/**
 * Exécute une action avec état « en cours » et toasts automatiques.
 *   const { run, pending } = useAction();
 *   run(() => callFn(...), "Enregistré.");
 */
export function useAction() {
  const toast = useToast();
  const [pending, setPending] = useState<string | null>(null);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, success?: string, key = "default"): Promise<T | undefined> => {
      setPending(key);
      try {
        const res = await fn();
        if (success) toast.success(success);
        return res;
      } catch (err) {
        toast.error(err);
        return undefined;
      } finally {
        setPending(null);
      }
    },
    [toast],
  );
  return { run, pending, isPending: (key = "default") => pending === key };
}

/* ───────────────────────────── Mise en page ───────────────────────────── */

export function PageHeader({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { to: string; label: string } }) {
  return (
    <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && (
          <Link to={back.to} className="mb-1 inline-block text-sm text-ink-500 hover:text-ink-800">
            ← {back.label}
          </Link>
        )}
        <h1 className="truncate font-display text-2xl font-semibold text-ink-900 sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Section({ title, description, actions, children, className }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-2xl bg-white ring-1 ring-ink-100 shadow-sm", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-3.5">
        <div>
          <h2 className="font-semibold text-ink-900">{title}</h2>
          {description && <p className="text-xs text-ink-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function StatCard({ label, value, hint, to, tone }: { label: string; value: ReactNode; hint?: string; to?: string; tone?: "warning" }) {
  const body = (
    <>
      <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</p>
      <p className={cx("mt-1 text-2xl font-semibold tabular-nums", tone === "warning" ? "text-amber-700" : "text-ink-900")}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-500">{hint}</p>}
    </>
  );
  const cls = "block rounded-2xl bg-white p-4 ring-1 ring-ink-100 shadow-sm";
  return to ? (
    <Link to={to} className={cx(cls, "transition hover:ring-brand-300")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; badge?: ReactNode }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="-mx-1 mb-6 flex gap-1 overflow-x-auto border-b border-ink-100 px-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            "-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
            value === t.id ? "border-brand-600 text-brand-700" : "border-transparent text-ink-500 hover:text-ink-800",
          )}
        >
          {t.label}
          {t.badge}
        </button>
      ))}
    </div>
  );
}

/** Classes communes des tableaux denses. */
export const table = {
  wrap: "-mx-5 overflow-x-auto",
  table: "w-full min-w-[640px] text-left text-sm",
  th: "border-b border-ink-100 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-ink-500",
  td: "border-b border-ink-50 px-5 py-2.5 align-middle",
};

export function IconButton({ label, onClick, children, disabled, tone }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; tone?: "danger" }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "inline-flex size-8 items-center justify-center rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        tone === "danger" ? "text-red-600 hover:bg-red-50" : "text-ink-500 hover:bg-ink-100 hover:text-ink-800",
      )}
    >
      {children}
    </button>
  );
}

/** Interrupteur accessible (role="switch"). */
export function Toggle({
  checked,
  onChange,
  label,
  disabled,
  description,
  hideLabel,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
  description?: ReactNode;
  hideLabel?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative mt-0.5 inline-flex h-5 w-9 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "bg-brand-600" : "bg-ink-200",
        )}
      >
        <span className={cx("absolute top-0.5 size-4 rounded-full bg-white shadow transition-transform", checked ? "translate-x-4.5" : "translate-x-0.5")} />
      </button>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-sm"}>
        <span className="font-medium text-ink-800">{label}</span>
        {description && <span className="block text-xs text-ink-500">{description}</span>}
      </label>
    </div>
  );
}

/** Barre de progression. */
export function Progress({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cx("h-2 w-full overflow-hidden rounded-full bg-ink-100", className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <div className="h-full rounded-full bg-brand-500 transition-[width]" style={{ width: `${v}%` }} />
    </div>
  );
}

/* ───────────────────────────── Utilitaires ───────────────────────────── */

/** « Analyse financière : les bases » → « analyse-financiere-les-bases » */
export function slugify(text: string, max = 80): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

export const SLUG_RE = /^[a-z0-9-]+$/;

/** Identifiant court compatible avec les schémas (A-Za-z0-9_-). */
export const shortId = (prefix = "") => `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;

export const formatBytes = (n: number) => {
  if (n < 1024) return `${n} o`;
  const units = ["Ko", "Mo", "Go"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ${units[i]}`;
};

/** « 49,90 » → 4990 centimes ; null si invalide. */
export function parseEuros(input: string): number | null {
  const s = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}
export const centsToInput = (cents?: number | null) => (cents == null ? "" : (cents / 100).toFixed(2).replace(".", ",").replace(",00", ""));
