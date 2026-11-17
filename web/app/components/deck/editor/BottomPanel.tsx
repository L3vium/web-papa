/**
 * Phase 2 — éditeur : panneau du bas — script oral (notes du formateur) et frise des étapes de construction.
 * La frise montre quels éléments apparaissent à chaque étape ; un clic sur une étape prévisualise la slide
 * à ce moment (les éléments suivants apparaissent en pointillés sur le canevas).
 */
import { ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { useId, useState } from "react";
import type { DeckElement } from "@shared/deck";
import { cx } from "~/components/ui";
import { plainText, stepCount } from "../model";
import { ANIM_LABELS } from "./Inspector";
import { KIND_LABELS } from "./factory";
import { useEditor, type EditorStore } from "./store";

const chipLabel = (el: DeckElement) => {
  const t = el.kind === "text" || el.kind === "callout" ? plainText(el.md) : el.kind === "check" ? el.prompt : el.kind === "chart" ? (el.title ?? "") : el.kind === "input" ? el.label : "";
  return t ? (t.length > 28 ? `${t.slice(0, 26)}…` : t) : KIND_LABELS[el.kind];
};

export function BottomPanel({ store }: { store: EditorStore }) {
  const [tab, setTab] = useState<"notes" | "steps">("notes");
  const id = useId();
  return (
    <div className="flex h-full flex-col">
      <div role="tablist" aria-label="Panneau du bas" className="flex gap-1 border-b border-ink-100 px-3 pt-1.5">
        {(
          [
            ["notes", "Script oral"],
            ["steps", "Étapes et animations"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`${id}-${k}`}
            aria-selected={tab === k}
            aria-controls={`${id}-${k}-p`}
            onClick={() => setTab(k)}
            className={cx("-mb-px border-b-2 px-2.5 py-1.5 text-xs font-semibold", tab === k ? "border-gold-400 text-ink-900" : "border-transparent text-ink-500 hover:text-ink-800")}
          >
            {label}
          </button>
        ))}
      </div>
      <div id={`${id}-${tab}-p`} role="tabpanel" aria-labelledby={`${id}-${tab}`} className="min-h-0 flex-1">
        {tab === "notes" ? <Notes store={store} /> : <Steps store={store} />}
      </div>
    </div>
  );
}

function Notes({ store }: { store: EditorStore }) {
  const slide = useEditor(store, (s) => s.doc.slides.find((x) => x.id === s.ui.slideId));
  if (!slide) return null;
  return (
    <div className="flex h-full flex-col px-3 py-2">
      <textarea
        key={slide.id}
        value={slide.notes ?? ""}
        maxLength={8000}
        aria-label="Script oral de la slide"
        placeholder="Ce que vous dites sur cette slide : utilisé par le prompteur, la synchronisation automatique et l'export PowerPoint."
        onChange={(e) => store.updateSlide(slide.id, (s) => ({ ...s, notes: e.target.value }), `notes:${slide.id}`)}
        className="min-h-0 w-full flex-1 resize-none rounded-md border-0 bg-ink-50 px-3 py-2 text-sm leading-relaxed text-ink-900 ring-1 ring-ink-100 focus:ring-2 focus:ring-brand-500"
      />
      <span className="mt-1 self-end text-[11px] text-ink-400 tabular-nums">{(slide.notes ?? "").length} / 8000</span>
    </div>
  );
}

function Steps({ store }: { store: EditorStore }) {
  const slide = useEditor(store, (s) => s.doc.slides.find((x) => x.id === s.ui.slideId));
  const preview = useEditor(store, (s) => s.ui.previewStep);
  const selection = useEditor(store, (s) => s.ui.selection);
  if (!slide) return null;
  const max = stepCount(slide);
  const columns = Array.from({ length: max + 2 }, (_, i) => i);
  const move = (el: DeckElement, step: number) => store.updateElements([el.id], (e) => ({ ...e, step: Math.max(0, Math.min(50, step)) }));
  return (
    <div className="flex h-full items-stretch gap-2 overflow-x-auto px-3 py-2">
      <button
        type="button"
        onClick={() => store.setUi({ previewStep: null })}
        aria-pressed={preview === null}
        className={cx("flex w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium ring-1", preview === null ? "bg-ink-900 text-white ring-ink-900" : "text-ink-600 ring-ink-200 hover:bg-ink-50")}
      >
        <Eye className="size-4" aria-hidden /> Tout
      </button>
      {columns.map((step) => {
        const els = slide.elements.filter((e) => (e.step ?? 0) === step);
        return (
          <div key={step} className={cx("flex w-44 shrink-0 flex-col rounded-lg ring-1", preview === step ? "bg-gold-300/15 ring-gold-400" : "ring-ink-100")}>
            <button
              type="button"
              onClick={() => store.setUi({ previewStep: preview === step ? null : step })}
              aria-pressed={preview === step}
              className="border-b border-ink-100 px-2 py-1 text-left text-[11px] font-semibold text-ink-600 hover:text-ink-900"
            >
              {step === 0 ? "À l'affichage" : `Étape ${step}`}
              {step > max && <span className="font-normal text-ink-400"> (nouvelle)</span>}
            </button>
            <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-1">
              {els.map((el) => (
                <li key={el.id} className={cx("flex items-center gap-0.5 rounded-md bg-white text-[11px] ring-1", selection.includes(el.id) ? "ring-gold-400" : "ring-ink-200")}>
                  <button type="button" onClick={() => move(el, step - 1)} disabled={step === 0} className="p-0.5 text-ink-400 hover:text-ink-900 disabled:opacity-20" aria-label={`Étape précédente pour ${chipLabel(el)}`}>
                    <ChevronLeft className="size-3" aria-hidden />
                  </button>
                  <button type="button" onClick={() => store.setUi({ selection: [el.id] })} className="min-w-0 flex-1 truncate py-1 text-left" title={`${KIND_LABELS[el.kind]} · ${ANIM_LABELS[el.anim ?? "none"]}`}>
                    {chipLabel(el)}
                    {el.anim && el.anim !== "none" && <span className="ml-1 text-gold-600">✦</span>}
                  </button>
                  <button type="button" onClick={() => move(el, step + 1)} className="p-0.5 text-ink-400 hover:text-ink-900" aria-label={`Étape suivante pour ${chipLabel(el)}`}>
                    <ChevronRight className="size-3" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
