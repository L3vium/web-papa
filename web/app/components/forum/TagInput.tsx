/**
 * Saisie de tags en « puces » : Entrée, virgule ou espace pour valider, Retour arrière pour retirer le dernier.
 * Mêmes contraintes que le schéma serveur (2–24 caractères, lettres/chiffres/tirets, 5 max).
 */
import { Hash, X } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { LIMITS } from "@shared/constants";

const TAG_RE = /^[\p{L}\p{N}-]+$/u;

export function TagInput({ value, onChange, disabled }: { value: string[]; onChange: (tags: string[]) => void; disabled?: boolean }) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const full = value.length >= LIMITS.tagsPerThread;

  function commit(raw: string) {
    const tag = raw.trim().replace(/^#/, "").toLowerCase();
    if (!tag) return true;
    if (full) return fail(`${LIMITS.tagsPerThread} tags maximum.`);
    if (tag.length < 2 || tag.length > LIMITS.tagLength) return fail(`Un tag fait entre 2 et ${LIMITS.tagLength} caractères.`);
    if (!TAG_RE.test(tag)) return fail("Lettres, chiffres et tirets uniquement.");
    if (!value.includes(tag)) onChange([...value, tag]);
    setDraft("");
    setError(null);
    return true;
  }
  function fail(msg: string) {
    setError(msg);
    return false;
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === "," || e.key === " ") {
      if (draft.trim()) {
        e.preventDefault();
        commit(draft);
      } else if (e.key !== "Enter") e.preventDefault();
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink-800">
        Tags <span className="font-normal text-ink-500">(optionnel, {LIMITS.tagsPerThread} max)</span>
      </label>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg bg-white px-2 py-1.5 ring-1 ring-ink-200 ring-inset focus-within:ring-2 focus-within:ring-brand-500">
        <ul className="contents" aria-label="Tags sélectionnés">
          {value.map((t) => (
            <li key={t} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-0.5 pr-1 pl-2.5 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
              #{t}
              <button
                type="button"
                className="rounded-full p-0.5 text-brand-700 hover:bg-brand-100"
                onClick={() => onChange(value.filter((x) => x !== t))}
                disabled={disabled}
                aria-label={`Retirer le tag ${t}`}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <div className="flex min-w-32 flex-1 items-center gap-1 pl-1">
          {!value.length && <Hash className="size-4 text-ink-400" aria-hidden />}
          <input
            id={id}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setError(null);
            }}
            onKeyDown={onKeyDown}
            onBlur={() => draft.trim() && commit(draft)}
            disabled={disabled || full}
            placeholder={full ? "Nombre maximum atteint" : "ex. entretien, m-and-a, excel"}
            aria-describedby={`${id}-hint`}
            aria-invalid={!!error || undefined}
            className="h-8 w-full border-0 bg-transparent p-0 text-sm text-ink-900 placeholder:text-ink-400 focus:ring-0 focus:outline-none"
          />
        </div>
      </div>
      <p id={`${id}-hint`} className={error ? "text-sm text-red-600" : "text-xs text-ink-500"} aria-live="polite">
        {error ?? "Validez chaque tag avec Entrée ou une virgule. Les tags aident à retrouver la discussion."}
      </p>
    </div>
  );
}
