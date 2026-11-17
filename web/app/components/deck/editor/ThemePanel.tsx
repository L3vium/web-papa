/**
 * Phase 2 — éditeur : thème du support (couleurs principale, accent, fond, texte) avec quelques palettes sobres.
 */
import { useId } from "react";
import { DEFAULT_DECK_THEME, type DeckTheme } from "@shared/deck";
import { cx } from "~/components/ui";

const PRESETS: { name: string; theme: DeckTheme }[] = [
  { name: "Charte du site", theme: DEFAULT_DECK_THEME },
  { name: "Ardoise", theme: { primary: "#1f2937", accent: "#d6a23f", background: "#f8fafc", text: "#111827" } },
  { name: "Nuit", theme: { primary: "#d6a23f", accent: "#12b386", background: "#0d1e31", text: "#f4f7fa" } },
  { name: "Conformité", theme: { primary: "#1e3a8a", accent: "#0ea5e9", background: "#ffffff", text: "#0f172a" } },
  { name: "RSE", theme: { primary: "#14532d", accent: "#65a30d", background: "#fbfdf7", text: "#1a2e05" } },
];

const FIELDS: { key: keyof DeckTheme; label: string }[] = [
  { key: "primary", label: "Principale" },
  { key: "accent", label: "Accent" },
  { key: "background", label: "Fond" },
  { key: "text", label: "Texte" },
];

export function ThemePanel({ theme, onChange }: { theme: DeckTheme; onChange: (t: DeckTheme) => void }) {
  const id = useId();
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {FIELDS.map((f) => (
          <label key={f.key} htmlFor={`${id}-${f.key}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 ring-1 ring-ink-200">
            <span className="relative size-6 overflow-hidden rounded-full ring-1 ring-ink-200" style={{ background: theme[f.key] }}>
              <input id={`${id}-${f.key}`} type="color" value={theme[f.key]} onChange={(e) => onChange({ ...theme, [f.key]: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" />
            </span>
            <span className="text-xs">
              <span className="block font-medium text-ink-800">{f.label}</span>
              <span className="font-mono text-ink-500">{theme[f.key]}</span>
            </span>
          </label>
        ))}
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-ink-600">Palettes</p>
        <div className="grid gap-1">
          {PRESETS.map((p) => {
            const active = FIELDS.every((f) => p.theme[f.key].toLowerCase() === theme[f.key].toLowerCase());
            return (
              <button key={p.name} type="button" onClick={() => onChange(p.theme)} aria-pressed={active} className={cx("flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ring-1", active ? "ring-brand-500" : "ring-ink-100 hover:bg-ink-50")}>
                <span className="flex overflow-hidden rounded ring-1 ring-ink-200">
                  {FIELDS.map((f) => (
                    <span key={f.key} className="size-4" style={{ background: p.theme[f.key] }} />
                  ))}
                </span>
                {p.name}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
