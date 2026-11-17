/**
 * Phase 2 — éditeur : textes modifiables en place (chargé à la demande, admin uniquement).
 *
 *  - <EditableTextImpl> : texte brut (titres, sous-titres) en contentEditable « texte seul » — Entrée valide
 *    (sauf multiligne), Échap annule, la perte de focus enregistre ;
 *  - <EditableMarkdownImpl> : Markdown restreint (gras, italique, listes, liens, titres) — bouton « Modifier »,
 *    barre de mise en forme minimaliste, aperçu, Ctrl+Entrée enregistre.
 *
 * Choix : un éditeur léger plutôt que TipTap — le stockage est du Markdown restreint ; un éditeur WYSIWYG
 * imposerait une conversion aller-retour avec pertes et ~150 Ko de dépendances pour un gain faible.
 */
import { Bold, Check, Eye, Heading2, Italic, Link2, List, ListOrdered, Pencil, X } from "lucide-react";
import { createElement, useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type ElementType, type KeyboardEvent, type ReactNode } from "react";
import { Markdown } from "~/components/Markdown";
import { Button, cx, Spinner } from "~/components/ui";
import { useToast } from "~/components/admin/ui";
import { applyFormat, type Wrap } from "./format";

export interface EditableTextProps {
  value: string;
  onSave: (value: string) => Promise<void> | void;
  as?: ElementType;
  className?: string;
  /** Nom accessible du champ (ex. « Titre de la formation »). */
  label: string;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
  /** Refuse une valeur vide (titre). */
  required?: boolean;
}

export function EditableTextImpl({ value, onSave, as = "span", className, label, placeholder, multiline, maxLength = 300, required }: EditableTextProps) {
  const ref = useRef<HTMLElement>(null);
  const [saving, setSaving] = useState(false);
  const focused = useRef(false);
  const toast = useToast();

  // Le texte est écrit hors de React pendant l'édition (contentEditable) : on le resynchronise hors focus.
  useLayoutEffect(() => {
    if (ref.current && !focused.current && ref.current.textContent !== value) ref.current.textContent = value;
  }, [value]);

  const commit = async () => {
    const el = ref.current;
    if (!el) return;
    let next = (el.textContent ?? "").replace(/ /g, " ");
    next = multiline ? next.trim() : next.replace(/\s+/g, " ").trim();
    next = next.slice(0, maxLength);
    if (next === value) return;
    if (required && !next) {
      el.textContent = value;
      toast.error("Ce texte ne peut pas être vide.");
      return;
    }
    setSaving(true);
    try {
      await onSave(next);
    } catch (err) {
      el.textContent = value;
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (ref.current) ref.current.textContent = value;
      ref.current?.blur();
    } else if (e.key === "Enter" && (!multiline || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      ref.current?.blur();
    }
  };

  return createElement(
    as,
    {
      ref,
      role: "textbox",
      "aria-label": label,
      "aria-multiline": multiline || undefined,
      "data-placeholder": placeholder,
      contentEditable: saving ? false : "plaintext-only",
      suppressContentEditableWarning: true,
      spellCheck: true,
      title: `${label} — cliquer pour modifier`,
      className: cx(
        className,
        "edit-text cursor-text rounded-md outline-2 outline-offset-4 outline-transparent transition-[outline-color] hover:outline-dashed hover:outline-gold-400 focus:outline-solid focus:outline-gold-400",
        "empty:before:text-current/40 empty:before:content-[attr(data-placeholder)]",
        saving && "opacity-60",
      ),
      onFocus: () => (focused.current = true),
      onBlur: () => {
        focused.current = false;
        void commit();
      },
      onKeyDown,
      onPaste: (e: ClipboardEvent) => {
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      },
    },
  );
}

/* ───────────────────────────── Markdown ───────────────────────────── */

export interface EditableMarkdownProps {
  value: string;
  onSave: (value: string) => Promise<void> | void;
  label: string;
  placeholder?: string;
  maxLength?: number;
  /** Rendu en lecture (par défaut <Markdown>). */
  children?: ReactNode;
  className?: string;
  /** Fond sombre (bandeau de la fiche formation). */
  dark?: boolean;
}

export function EditableMarkdownImpl({ value, onSave, label, placeholder = "Ajouter un texte…", maxLength = 20_000, children, className, dark }: EditableMarkdownProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const toast = useToast();
  const id = useId();

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);
  useLayoutEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(640, el.scrollHeight + 2)}px`;
  }, [draft, editing, preview]);

  const format = (w: Wrap) => {
    const el = ta.current;
    if (!el) return;
    const r = applyFormat(draft, el.selectionStart, el.selectionEnd, w);
    setDraft(r.text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.start, r.end);
    });
  };

  const save = async () => {
    const next = draft.trim().slice(0, maxLength);
    if (next === value.trim()) return setEditing(false);
    setSaving(true);
    try {
      await onSave(next);
      setEditing(false);
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  if (!editing)
    return (
      <div className={cx("group/edit relative rounded-lg outline-2 outline-offset-4 outline-transparent hover:outline-dashed hover:outline-gold-400", className)}>
        {value.trim() ? (children ?? <Markdown>{value}</Markdown>) : <p className={cx("italic", dark ? "text-ink-300" : "text-ink-400")}>{placeholder}</p>}
        <button
          type="button"
          onClick={() => {
            setEditing(true);
            requestAnimationFrame(() => ta.current?.focus());
          }}
          className="absolute -top-3 right-0 inline-flex items-center gap-1 rounded-full bg-gold-400 px-2.5 py-1 text-xs font-semibold text-ink-950 opacity-0 shadow-sm transition-opacity group-hover/edit:opacity-100 focus:opacity-100"
          aria-label={`Modifier : ${label}`}
        >
          <Pencil className="size-3" aria-hidden /> Modifier
        </button>
      </div>
    );

  const tools: { icon: typeof Bold; label: string; w: Wrap }[] = [
    { icon: Bold, label: "Gras (Ctrl+B)", w: { before: "**", placeholder: "texte" } },
    { icon: Italic, label: "Italique (Ctrl+I)", w: { before: "*", placeholder: "texte" } },
    { icon: Heading2, label: "Intertitre", w: { before: "## ", line: true } },
    { icon: List, label: "Liste à puces", w: { before: "- ", line: true } },
    { icon: ListOrdered, label: "Liste numérotée", w: { before: "1. ", line: true } },
    { icon: Link2, label: "Lien", w: { before: "[", after: "](https://)", placeholder: "lien" } },
  ];

  return (
    <div className={cx("rounded-xl bg-white text-ink-900 shadow-lg ring-2 ring-gold-400", className)} role="group" aria-labelledby={`${id}-l`}>
      <div className="flex flex-wrap items-center gap-0.5 border-b border-ink-100 px-2 py-1.5">
        <span id={`${id}-l`} className="mr-2 text-xs font-semibold text-ink-500">
          {label}
        </span>
        {tools.map((t) => (
          <button
            key={t.label}
            type="button"
            title={t.label}
            aria-label={t.label}
            disabled={preview}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => format(t.w)}
            className="rounded-md p-1.5 text-ink-600 hover:bg-ink-100 hover:text-ink-900 disabled:opacity-40"
          >
            <t.icon className="size-4" aria-hidden />
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPreview((p) => !p)}
          aria-pressed={preview}
          className={cx("ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium", preview ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-100")}
        >
          <Eye className="size-3.5" aria-hidden /> Aperçu
        </button>
      </div>
      {preview ? (
        <div className="min-h-24 px-4 py-3">
          <Markdown>{draft}</Markdown>
        </div>
      ) : (
        <textarea
          ref={ta}
          value={draft}
          maxLength={maxLength}
          aria-label={label}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              setDraft(value);
              setEditing(false);
            } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void save();
            } else if ((e.ctrlKey || e.metaKey) && (e.key === "b" || e.key === "i")) {
              e.preventDefault();
              format(tools[e.key === "b" ? 0 : 1]!.w);
            }
          }}
          className="block min-h-28 w-full resize-none border-0 bg-transparent px-4 py-3 font-mono text-sm leading-relaxed text-ink-900 focus:ring-0"
        />
      )}
      <div className="flex items-center justify-between gap-2 border-t border-ink-100 px-3 py-2">
        <span className="text-xs text-ink-500">Markdown · Ctrl+Entrée pour enregistrer · Échap pour annuler</span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft(value);
              setEditing(false);
            }}
          >
            <X className="size-4" aria-hidden /> Annuler
          </Button>
          <Button size="sm" onClick={() => void save()} disabled={saving}>
            {saving ? <Spinner className="size-4" /> : <Check className="size-4" aria-hidden />} Enregistrer
          </Button>
        </div>
      </div>
    </div>
  );
}
