/**
 * Phase 2 — éditeur : barre contextuelle minimaliste au-dessus de la sélection (style du texte, couleurs du
 * thème, alignement, ordre d'empilement, duplication, suppression). Le détail reste dans le panneau de droite.
 */
import { AlignCenter, AlignLeft, AlignRight, Bold, BringToFront, Copy, SendToBack, SlidersHorizontal, Trash2, Type } from "lucide-react";
import type { ReactNode } from "react";
import type { DeckElement } from "@shared/deck";
import { cx } from "~/components/ui";
import type { El } from "./factory";
import { useEditor, type EditorStore } from "./store";

function Btn({ label, onClick, children, active }: { label: string; onClick: () => void; children: ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClick}
      className={cx("inline-flex size-8 items-center justify-center rounded-md transition-colors", active ? "bg-white/20 text-white" : "text-ink-200 hover:bg-white/10 hover:text-white")}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-0.5 h-5 w-px bg-white/15" aria-hidden />;

export function FloatingToolbar({ store, onInspect }: { store: EditorStore; onInspect: () => void }) {
  const selection = useEditor(store, (s) => s.ui.selection);
  const slide = useEditor(store, (s) => s.doc.slides.find((x) => x.id === s.ui.slideId));
  const theme = useEditor(store, (s) => s.doc.theme);
  const els = slide?.elements.filter((e) => selection.includes(e.id)) ?? [];
  if (!els.length) return null;
  const first = els[0]!;
  const ids = els.map((e) => e.id);
  const texts = els.filter((e): e is El<"text"> => e.kind === "text");
  const style = (patch: Partial<El<"text">["style"]>) =>
    store.updateElements(
      texts.map((t) => t.id),
      (e) => (e.kind === "text" ? { ...e, style: { ...e.style, ...patch } } : e),
      `tb:${Object.keys(patch).join()}`,
    );
  const swatches = [theme.primary, theme.accent, theme.text, "#ffffff"];
  const color = (c: string) => {
    store.updateElements(ids, (e): DeckElement => {
      if (e.kind === "text") return { ...e, style: { ...e.style, color: c } };
      if (e.kind === "shape") return e.shape === "line" || e.shape === "arrow" ? { ...e, stroke: c } : { ...e, fill: c };
      return e;
    });
  };
  const colorable = els.some((e) => e.kind === "text" || e.kind === "shape");

  return (
    <div role="toolbar" aria-label="Mise en forme de la sélection" className="flex items-center gap-0.5 rounded-xl bg-ink-950 p-1 text-white shadow-xl ring-1 ring-white/10" onPointerDown={(e) => e.stopPropagation()}>
      {texts.length > 0 && (
        <>
          <Btn label="Police titre / texte" active={texts[0]!.style.font === "display"} onClick={() => style({ font: texts[0]!.style.font === "display" ? "body" : "display" })}>
            <Type className="size-4" aria-hidden />
          </Btn>
          <Btn label="Réduire la taille" onClick={() => style({ size: Math.max(8, Math.round((texts[0]!.style.size ?? 36) / 1.15)) })}>
            <span className="text-xs font-bold">A−</span>
          </Btn>
          <span className="w-8 text-center text-xs text-ink-300 tabular-nums" aria-label="Taille de police">
            {texts[0]!.style.size}
          </span>
          <Btn label="Augmenter la taille" onClick={() => style({ size: Math.min(240, Math.round((texts[0]!.style.size ?? 36) * 1.15)) })}>
            <span className="text-sm font-bold">A+</span>
          </Btn>
          <Btn label="Gras" active={texts[0]!.style.weight === "bold"} onClick={() => style({ weight: texts[0]!.style.weight === "bold" ? "regular" : "bold" })}>
            <Bold className="size-4" aria-hidden />
          </Btn>
          <Btn label="Aligner à gauche" active={texts[0]!.style.align === "left"} onClick={() => style({ align: "left" })}>
            <AlignLeft className="size-4" aria-hidden />
          </Btn>
          <Btn label="Centrer" active={texts[0]!.style.align === "center"} onClick={() => style({ align: "center" })}>
            <AlignCenter className="size-4" aria-hidden />
          </Btn>
          <Btn label="Aligner à droite" active={texts[0]!.style.align === "right"} onClick={() => style({ align: "right" })}>
            <AlignRight className="size-4" aria-hidden />
          </Btn>
          <Sep />
        </>
      )}
      {colorable && (
        <>
          {swatches.map((c) => (
            <button
              key={c}
              type="button"
              title={`Couleur ${c}`}
              aria-label={`Couleur ${c}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => color(c)}
              className="mx-0.5 size-5 rounded-full ring-1 ring-white/30 hover:scale-110"
              style={{ background: c }}
            />
          ))}
          <Sep />
        </>
      )}
      <Btn label="Premier plan" onClick={() => store.zOrder("front")}>
        <BringToFront className="size-4" aria-hidden />
      </Btn>
      <Btn label="Arrière-plan" onClick={() => store.zOrder("back")}>
        <SendToBack className="size-4" aria-hidden />
      </Btn>
      <Btn label="Dupliquer (Ctrl+D)" onClick={() => store.duplicateSelection()}>
        <Copy className="size-4" aria-hidden />
      </Btn>
      {els.length === 1 && (
        <Btn label={`Propriétés : ${first.kind}`} onClick={onInspect}>
          <SlidersHorizontal className="size-4" aria-hidden />
        </Btn>
      )}
      <Btn label="Supprimer (Suppr)" onClick={() => store.removeSelection()}>
        <Trash2 className="size-4 text-red-300" aria-hidden />
      </Btn>
    </div>
  );
}
