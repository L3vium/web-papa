/**
 * Phase 2 — éditeur : petites briques partagées par l'édition sur la page (chargées à la demande).
 */
import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from "react";
import { draftTargets } from "@shared/drafts";
import type { Lesson } from "@shared/models";
import { cx } from "~/components/ui";
import type { WithId } from "~/lib/firestore-hooks";
import type { EditOp } from "./session";

/** Données d'une leçon sans son identifiant (document Firestore). */
export function lessonData(l: WithId<Lesson> | Lesson): Lesson {
  const { id: _id, ...rest } = l as WithId<Lesson>;
  return rest as Lesson;
}

/** Opération « remplacer la leçon » avec un correctif (les brouillons contiennent le document complet). */
export function lessonOp(l: WithId<Lesson>, patch: Partial<Lesson>): EditOp {
  const data: Record<string, unknown> = { ...lessonData(l), ...patch };
  for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
  return { target: draftTargets.lesson(l.id), op: "set", data };
}

/** Badge « Modifier » posé sur un bloc en mode édition. */
export function EditChip({ onClick, children = "Modifier", icon, className, label }: { onClick: () => void; children?: ReactNode; icon?: ReactNode; className?: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full bg-gold-400 px-3 py-1.5 text-xs font-semibold text-ink-950 shadow-sm ring-1 ring-gold-500/40 transition-colors hover:bg-gold-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500",
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

/** Fenêtre ancrée à un bouton (Échap / clic extérieur ferment, focus rendu au bouton). */
export function Popover({
  trigger,
  label,
  children,
  align = "left",
  className,
  open: controlled,
  onOpenChange,
}: {
  trigger: (props: { onClick: () => void; "aria-expanded": boolean; "aria-controls": string; ref: Ref<HTMLButtonElement> }) => ReactNode;
  label: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: "left" | "right";
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [inner, setInner] = useState(false);
  const open = controlled ?? inner;
  const setOpen = (v: boolean) => (onOpenChange ? onOpenChange(v) : setInner(v));
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus());
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <span className="relative inline-flex">
      {trigger({ onClick: () => setOpen(!open), "aria-expanded": open, "aria-controls": id, ref: btn })}
      {open && (
        <div
          ref={box}
          id={id}
          role="dialog"
          aria-label={label}
          className={cx(
            "absolute top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-white p-4 text-left text-ink-900 shadow-xl ring-1 ring-ink-100",
            align === "right" ? "right-0" : "left-0",
            className,
          )}
        >
          {typeof children === "function" ? children(() => setOpen(false)) : children}
        </div>
      )}
    </span>
  );
}
