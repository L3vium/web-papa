/**
 * Éditeur Markdown du forum : onglets Écrire / Aperçu, compteur de caractères, aide syntaxe,
 * Ctrl/Cmd + Entrée pour envoyer. L'aperçu utilise le même rendu sûr que l'affichage final.
 */
import { Info } from "lucide-react";
import { forwardRef, useId, useState, type KeyboardEvent } from "react";
import { LIMITS } from "@shared/constants";
import { Markdown } from "~/components/Markdown";
import { cx } from "~/components/ui";

interface Props {
  value: string;
  onChange: (v: string) => void;
  label: string;
  /** Masque visuellement le libellé (reste accessible). */
  hideLabel?: boolean;
  placeholder?: string;
  disabled?: boolean;
  rows?: number;
  max?: number;
  onSubmit?: () => void;
  autoFocus?: boolean;
}

const nf = new Intl.NumberFormat("fr-FR");

export const MarkdownEditor = forwardRef<HTMLTextAreaElement, Props>(function MarkdownEditor(
  { value, onChange, label, hideLabel, placeholder, disabled, rows = 6, max = LIMITS.postBody.max, onSubmit, autoFocus },
  ref,
) {
  const id = useId();
  const [tab, setTab] = useState<"write" | "preview">("write");
  const length = value.trim().length;
  const over = length > max;

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && onSubmit) {
      e.preventDefault();
      onSubmit();
    }
  }

  const tabCls = (active: boolean) =>
    cx(
      "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
      active ? "bg-white text-ink-900 shadow-sm ring-1 ring-ink-100" : "text-ink-500 hover:text-ink-800",
    );

  return (
    <div className="rounded-xl bg-white ring-1 ring-ink-200 focus-within:ring-2 focus-within:ring-brand-500">
      <div className="flex items-center justify-between gap-2 border-b border-ink-100 bg-ink-50/60 px-2 py-1.5 rounded-t-xl">
        <label htmlFor={`${id}-input`} className={cx("px-2 text-sm font-medium text-ink-800", hideLabel && "sr-only")}>
          {label}
        </label>
        <div role="tablist" aria-label="Mode d'édition" className="ml-auto flex gap-1 rounded-lg bg-ink-100/70 p-0.5">
          <button type="button" role="tab" id={`${id}-tab-write`} aria-selected={tab === "write"} aria-controls={`${id}-panel-write`} className={tabCls(tab === "write")} onClick={() => setTab("write")}>
            Écrire
          </button>
          <button type="button" role="tab" id={`${id}-tab-preview`} aria-selected={tab === "preview"} aria-controls={`${id}-panel-preview`} className={tabCls(tab === "preview")} onClick={() => setTab("preview")}>
            Aperçu
          </button>
        </div>
      </div>

      <div id={`${id}-panel-write`} role="tabpanel" aria-labelledby={`${id}-tab-write`} hidden={tab !== "write"}>
        <textarea
          ref={ref}
          id={`${id}-input`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          rows={rows}
          autoFocus={autoFocus}
          maxLength={max + 500}
          aria-describedby={`${id}-help ${id}-count`}
          aria-invalid={over || undefined}
          className="block w-full resize-y border-0 bg-transparent px-4 py-3 text-[15px] leading-relaxed text-ink-900 placeholder:text-ink-400 focus:ring-0 focus:outline-none disabled:cursor-not-allowed disabled:text-ink-400"
        />
      </div>
      <div id={`${id}-panel-preview`} role="tabpanel" aria-labelledby={`${id}-tab-preview`} hidden={tab !== "preview"} className="min-h-32 px-4 py-3">
        {value.trim() ? <Markdown>{value}</Markdown> : <p className="text-sm text-ink-400">Rien à prévisualiser pour l'instant.</p>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 px-4 py-2 text-xs text-ink-500">
        <p id={`${id}-help`} className="flex items-center gap-1.5">
          <Info className="size-3.5" aria-hidden />
          <span>
            Markdown : <code className="rounded bg-ink-100 px-1">**gras**</code> <code className="rounded bg-ink-100 px-1">*italique*</code>{" "}
            <code className="rounded bg-ink-100 px-1">`code`</code> <code className="rounded bg-ink-100 px-1">- liste</code>{" "}
            <code className="hidden rounded bg-ink-100 px-1 sm:inline">[lien](https://…)</code>
          </span>
        </p>
        <p id={`${id}-count`} className={cx("tabular-nums", over ? "font-semibold text-red-600" : length > max * 0.9 ? "text-gold-600" : "")} aria-live={over ? "polite" : "off"}>
          {nf.format(length)} / {nf.format(max)}
        </p>
      </div>
    </div>
  );
});
