/**
 * Éléments interactifs : accordéon, vidéo YouTube, champ de saisie, question d'entraînement, tableur.
 * En mode « edit » / « thumb », ils sont rendus mais inertes (pas d'iframe, pas de saisie).
 */
import { Check, ChevronDown, CircleCheck, CircleX, RotateCcw, MonitorPlay } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { getDownloadURL, ref } from "firebase/storage";
import { Markdown } from "~/components/Markdown";
import { cx } from "~/components/ui";
import { storage } from "~/lib/firebase";
import { useDeckContext } from "../context";
import { columnLabel, sheetCellKey } from "../model";
import type { El } from "./basic";

/* ── Accordéon ── */

export function AccordionElement({ el }: { el: El<"accordion"> }) {
  const { mode, theme } = useDeckContext();
  const [open, setOpen] = useState<number | null>(mode === "present" ? null : 0);
  const baseId = useId();
  const live = mode === "present";
  return (
    <div className="flex size-full flex-col overflow-auto" style={{ gap: 12, color: theme.text }}>
      {el.items.map((it, i) => {
        const isOpen = open === i;
        const panelId = `${baseId}-p${i}`;
        return (
          <div key={i} className="overflow-hidden bg-white" style={{ borderRadius: 14, boxShadow: `0 0 0 2px ${theme.primary}1f` }}>
            <button
              type="button"
              className="flex w-full items-center text-left font-semibold"
              style={{ padding: "18px 24px", fontSize: 28, gap: 16 }}
              aria-expanded={isOpen}
              aria-controls={panelId}
              tabIndex={live ? 0 : -1}
              onClick={() => live && setOpen(isOpen ? null : i)}
            >
              <span className="flex-1">{it.title}</span>
              <ChevronDown style={{ width: 30, height: 30, transform: isOpen ? "rotate(180deg)" : undefined, transition: "transform .2s", color: theme.accent }} aria-hidden />
            </button>
            <div id={panelId} hidden={!isOpen} style={{ padding: "0 24px 20px", fontSize: 25, lineHeight: 1.45 }}>
              <Markdown className="deck-md">{it.md}</Markdown>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── YouTube (youtube-nocookie, autorisé dans la CSP frame-src) ── */

export function YoutubeElement({ el }: { el: El<"youtube"> }) {
  const { mode } = useDeckContext();
  if (mode !== "present")
    return (
      <div className="flex size-full flex-col items-center justify-center bg-ink-900 text-white" style={{ gap: 16 }}>
        <MonitorPlay style={{ width: 96, height: 96 }} aria-hidden />
        <span style={{ fontSize: 28 }}>Vidéo YouTube</span>
      </div>
    );
  const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(el.videoId)}?rel=0&modestbranding=1${el.start ? `&start=${el.start}` : ""}`;
  return (
    <iframe
      src={src}
      title="Vidéo YouTube intégrée"
      className="size-full border-0 bg-black"
      loading="lazy"
      referrerPolicy="strict-origin-when-cross-origin"
      allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowFullScreen
    />
  );
}

/* ── Champ de saisie apprenant ── */

export function InputElement({ el }: { el: El<"input"> }) {
  const { mode, theme, learner } = useDeckContext();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const stored = learner?.values[el.id] ?? "";
  const value = draft ?? stored;
  const live = mode === "present";
  const onChange = (v: string) => {
    setDraft(v);
    learner?.setValue(el.id, v);
  };
  const common = {
    id,
    value,
    disabled: !live,
    placeholder: el.placeholder,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    className: "w-full flex-1 resize-none rounded-[12px] border-0 bg-white outline-none focus:ring-4",
    style: { fontSize: 26, padding: "16px 20px", boxShadow: `0 0 0 2px ${theme.primary}33`, color: theme.text, ["--tw-ring-color" as string]: `${theme.accent}66` },
    maxLength: 5000,
  };
  return (
    <div className="flex size-full flex-col" style={{ gap: 12 }}>
      <label htmlFor={id} className="font-semibold" style={{ fontSize: 28, color: theme.text }}>
        {el.label}
      </label>
      {el.multiline ? <textarea {...common} /> : <input type="text" {...common} className={cx(common.className, "flex-none")} />}
      {live && (
        <span style={{ fontSize: 20 }} className="text-ink-500" aria-live="polite">
          {!learner?.enabled
            ? "Votre réponse n'est pas enregistrée."
            : learner.saveState === "saving"
              ? "Enregistrement…"
              : learner.saveState === "error"
                ? "Échec de l'enregistrement — réessayez."
                : value
                  ? "Réponse enregistrée dans votre espace."
                  : "Votre réponse est privée et enregistrée automatiquement."}
        </span>
      )}
    </div>
  );
}

/* ── Question d'entraînement (correction immédiate, non notée) ── */

export function CheckElement({ el }: { el: El<"check"> }) {
  const { mode, theme } = useDeckContext();
  const multiple = el.options.filter((o) => o.correct).length > 1;
  const [picked, setPicked] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const name = useId();
  const live = mode === "present";
  const correct = useMemo(() => {
    const good = new Set(el.options.filter((o) => o.correct).map((o) => o.id));
    return picked.length === good.size && picked.every((p) => good.has(p));
  }, [picked, el.options]);

  const toggle = (id: string) => {
    if (!live || checked) return;
    setPicked((p) => (multiple ? (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]) : [id]));
  };

  return (
    <fieldset className="flex size-full flex-col overflow-auto" style={{ gap: 14, color: theme.text }}>
      <legend className="font-semibold" style={{ fontSize: 32, marginBottom: 14, lineHeight: 1.3 }}>
        {el.prompt}
        {multiple && (
          <span className="block font-normal text-ink-500" style={{ fontSize: 22 }}>
            Plusieurs réponses possibles
          </span>
        )}
      </legend>
      {el.options.map((o) => {
        const isPicked = picked.includes(o.id);
        const state = checked ? (o.correct ? "good" : isPicked ? "bad" : "idle") : isPicked ? "picked" : "idle";
        return (
          <label
            key={o.id}
            className={cx("flex cursor-pointer items-center bg-white transition-colors", !live && "cursor-default")}
            style={{
              gap: 18,
              padding: "16px 22px",
              borderRadius: 14,
              fontSize: 26,
              boxShadow: `0 0 0 ${state === "idle" ? 2 : 3}px ${
                state === "good" ? "#16a34a" : state === "bad" ? "#dc2626" : state === "picked" ? theme.accent : `${theme.primary}26`
              }`,
              background: state === "good" ? "#effaf3" : state === "bad" ? "#fef2f2" : "#ffffff",
            }}
          >
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              checked={isPicked}
              disabled={!live || checked}
              onChange={() => toggle(o.id)}
              style={{ width: 26, height: 26, accentColor: theme.accent }}
            />
            <span className="flex-1">{o.text}</span>
            {checked && o.correct && <CircleCheck style={{ width: 30, height: 30, color: "#16a34a" }} aria-label="Bonne réponse" />}
            {checked && !o.correct && isPicked && <CircleX style={{ width: 30, height: 30, color: "#dc2626" }} aria-label="Mauvaise réponse" />}
          </label>
        );
      })}
      {live && (
        <div className="flex items-center" style={{ gap: 16, marginTop: 6 }}>
          {!checked ? (
            <button
              type="button"
              disabled={picked.length === 0}
              onClick={() => setChecked(true)}
              className="inline-flex items-center font-semibold text-white disabled:opacity-50"
              style={{ background: theme.primary, borderRadius: 12, padding: "12px 24px", fontSize: 24, gap: 10 }}
            >
              <Check style={{ width: 26, height: 26 }} aria-hidden />
              Vérifier
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPicked([]);
                setChecked(false);
              }}
              className="inline-flex items-center font-semibold"
              style={{ borderRadius: 12, padding: "12px 24px", fontSize: 24, gap: 10, boxShadow: `0 0 0 2px ${theme.primary}40`, color: theme.text }}
            >
              <RotateCcw style={{ width: 24, height: 24 }} aria-hidden />
              Réessayer
            </button>
          )}
          <div aria-live="polite" style={{ fontSize: 26 }} className="font-semibold">
            {checked && (correct ? <span style={{ color: "#15803d" }}>Bonne réponse !</span> : <span style={{ color: "#b91c1c" }}>Ce n'est pas tout à fait ça.</span>)}
          </div>
        </div>
      )}
      {live && checked && el.explanation && (
        <div style={{ fontSize: 24, lineHeight: 1.45, background: `${theme.primary}0d`, borderRadius: 12, padding: "14px 20px" }}>
          <Markdown className="deck-md">{el.explanation}</Markdown>
        </div>
      )}
    </fieldset>
  );
}

/* ── Tableur (grille ; cellules modifiables par l'apprenant si learnerEditable) ── */

type Rows = { cells: string[] }[];

function useSheetRows(el: El<"sheet">): { rows: Rows | null; error: boolean } {
  const [state, setState] = useState<{ rows: Rows | null; error: boolean }>({ rows: el.rows ?? null, error: false });
  useEffect(() => {
    if (el.rows || !el.ref) return setState({ rows: el.rows ?? [], error: false });
    if (!el.ref.startsWith("deck-assets/") || el.ref.includes("..")) return setState({ rows: null, error: true });
    let alive = true;
    getDownloadURL(ref(storage(), el.ref))
      .then((u) => fetch(u))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json: { rows?: Rows }) => {
        const rows = Array.isArray(json?.rows) ? json.rows.filter((r) => Array.isArray(r?.cells)).map((r) => ({ cells: r.cells.map((c) => String(c ?? "")) })) : [];
        if (alive) setState({ rows, error: false });
      })
      .catch(() => alive && setState({ rows: null, error: true }));
    return () => {
      alive = false;
    };
  }, [el.rows, el.ref]);
  return state;
}

export function SheetElement({ el }: { el: El<"sheet"> }) {
  const { mode, theme, learner } = useDeckContext();
  const { rows, error } = useSheetRows(el);
  const [local, setLocal] = useState<Record<string, string>>({});
  const editable = el.learnerEditable && mode === "present";
  if (error) return <div className="flex size-full items-center justify-center bg-ink-50 text-ink-500" style={{ fontSize: 24 }}>Tableur indisponible</div>;
  if (!rows) return <div className="size-full animate-pulse bg-ink-100" aria-hidden />;
  const cols = Math.max(1, ...rows.map((r) => r.cells.length));
  const cellStyle = { padding: "8px 12px", borderRight: `1px solid ${theme.primary}1f`, borderBottom: `1px solid ${theme.primary}1f` };
  return (
    <div className="size-full overflow-auto bg-white" style={{ borderRadius: 10, boxShadow: `0 0 0 2px ${theme.primary}26` }}>
      <table className="border-separate border-spacing-0" style={{ fontSize: 22, color: theme.text, fontVariantNumeric: "tabular-nums" }}>
        <thead>
          <tr>
            <th aria-hidden style={{ ...cellStyle, background: "#f4f7fa", minWidth: 48 }} />
            {Array.from({ length: cols }, (_, c) => (
              <th key={c} scope="col" className="font-medium text-ink-500" style={{ ...cellStyle, background: "#f4f7fa", minWidth: 130 }}>
                {columnLabel(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri}>
              <th scope="row" className="font-medium text-ink-500" style={{ ...cellStyle, background: "#f4f7fa" }}>
                {ri + 1}
              </th>
              {Array.from({ length: cols }, (_, ci) => {
                const original = r.cells[ci] ?? "";
                const key = sheetCellKey(el.id, ri, ci);
                const value = local[key] ?? learner?.values[key] ?? original;
                const isFormula = original.startsWith("=");
                return (
                  <td key={ci} style={{ ...cellStyle, padding: editable ? 0 : cellStyle.padding }}>
                    {editable ? (
                      <input
                        value={value}
                        aria-label={`Cellule ${columnLabel(ci)}${ri + 1}`}
                        onChange={(e) => {
                          const v = e.target.value;
                          setLocal((l) => ({ ...l, [key]: v }));
                          learner?.setValue(key, v);
                        }}
                        className="w-full border-0 bg-transparent outline-none focus:bg-brand-50"
                        style={{ padding: "8px 12px", fontSize: 22, minWidth: 130 }}
                        maxLength={500}
                      />
                    ) : (
                      <span className={cx(isFormula && "font-mono text-ink-500")}>{value}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

