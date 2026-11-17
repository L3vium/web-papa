/**
 * Phase 2 — éditeur : canevas d'édition d'une slide. Le rendu est celui du lecteur (<SlideView mode="edit">) ;
 * une couche transparente par-dessus, dans le même repère 1920×1080, gère la sélection (clic, Maj+clic, lasso),
 * le déplacement, le redimensionnement (8 poignées), la rotation (Maj : pas de 15°), les repères magnétiques
 * (Alt : désactivés) et l'édition directe du texte (double-clic).
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { DECK_HEIGHT, DECK_WIDTH, type DeckElement } from "@shared/deck";
import { cx } from "~/components/ui";
import { DeckStage } from "../DeckStage";
import { SlideView } from "../SlideView";
import { bounds, handleEdges, HANDLES, intersects, rectFromPoints, resizeBox, rotationAngle, snapBox, snapTargets, type Box, type Guide, type Handle } from "./snap";
import { useEditor, type EditorStore } from "./store";

const CURSORS: Record<Handle, string> = { n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", ne: "nesw-resize", sw: "nesw-resize", nw: "nwse-resize", se: "nwse-resize" };
const HANDLE_POS: Record<Handle, [number, number]> = { nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] };
const ACCENT = "#d6a23f";

type Pt = { x: number; y: number };

export function Canvas({
  store,
  elementErrors,
  toolbar,
  onDropFiles,
  onInspect,
}: {
  store: EditorStore;
  elementErrors: Map<string, string>;
  /** Barre contextuelle affichée au-dessus de la sélection. */
  toolbar?: ReactNode;
  onDropFiles?: (files: File[], at: Pt) => void;
  onInspect?: () => void;
}) {
  const slide = useEditor(store, (s) => s.doc.slides.find((x) => x.id === s.ui.slideId) ?? null);
  const theme = useEditor(store, (s) => s.doc.theme);
  const selection = useEditor(store, (s) => s.ui.selection);
  const previewStep = useEditor(store, (s) => s.ui.previewStep);
  const editingText = useEditor(store, (s) => s.ui.editingText);
  const wrap = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [lasso, setLasso] = useState<Box | null>(null);
  const [tb, setTb] = useState<{ left: number; top: number; below: boolean } | null>(null);
  const [dropping, setDropping] = useState(false);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const r = layer.current?.getBoundingClientRect();
      if (r?.width) setScale(r.width / DECK_WIDTH);
    };
    measure();
    const ro = new ResizeObserver(() => requestAnimationFrame(measure));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const selected = slide?.elements.filter((e) => selection.includes(e.id)) ?? [];
  const selBox = bounds(selected);

  // Position de la barre contextuelle (repère écran du conteneur).
  useLayoutEffect(() => {
    const l = layer.current?.getBoundingClientRect();
    const w = wrap.current?.getBoundingClientRect();
    if (!l || !w || !selBox || editingText) return setTb(null);
    const top = l.top - w.top + selBox.y * scale;
    const below = top < 56;
    setTb({ left: l.left - w.left + (selBox.x + selBox.w / 2) * scale, top: below ? l.top - w.top + (selBox.y + selBox.h) * scale + 10 : top - 10, below });
  }, [selBox?.x, selBox?.y, selBox?.w, selBox?.h, scale, editingText]); // eslint-disable-line react-hooks/exhaustive-deps

  const toVirtual = (e: { clientX: number; clientY: number }): Pt => {
    const r = layer.current!.getBoundingClientRect();
    const s = r.width / DECK_WIDTH;
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  };

  function gesture(onMove: (p: Pt, ev: PointerEvent) => void, onEnd?: () => void) {
    const move = (ev: PointerEvent) => onMove(toVirtual(ev), ev);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      onEnd?.();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  const others = (ids: readonly string[]) => snapTargets(slide?.elements.filter((x) => !ids.includes(x.id)) ?? [], { w: DECK_WIDTH, h: DECK_HEIGHT });
  const threshold = () => 7 / (scale || 1);

  const startMove = (e: RPointerEvent, el: DeckElement) => {
    if (e.button !== 0 || editingText === el.id) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      store.setUi({ selection: selection.includes(el.id) ? selection.filter((x) => x !== el.id) : [...selection, el.id], editingText: null });
      return;
    }
    const sel = selection.includes(el.id) ? selection : [el.id];
    if (sel !== selection) store.setUi({ selection: sel, editingText: null });
    const start = toVirtual(e);
    const origin = new Map((slide?.elements ?? []).filter((x) => sel.includes(x.id)).map((x) => [x.id, { x: x.x, y: x.y }]));
    const box0 = bounds((slide?.elements ?? []).filter((x) => sel.includes(x.id)))!;
    const targets = others(sel);
    const key = `g:move:${Date.now()}`;
    let moved = false;
    gesture(
      (p, ev) => {
        let dx = p.x - start.x;
        let dy = p.y - start.y;
        if (!moved && Math.hypot(dx, dy) * scale < 3) return;
        moved = true;
        if (ev.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
        let g: Guide[] = [];
        if (!ev.altKey) {
          const s = snapBox({ ...box0, x: box0.x + dx, y: box0.y + dy }, targets, threshold());
          dx += s.dx;
          dy += s.dy;
          g = s.guides;
        }
        setGuides(g);
        store.updateElements(sel, (x) => ({ ...x, x: Math.round(origin.get(x.id)!.x + dx), y: Math.round(origin.get(x.id)!.y + dy) }), key);
      },
      () => {
        setGuides([]);
        store.seal();
      },
    );
  };

  const startResize = (e: RPointerEvent, el: DeckElement, handle: Handle) => {
    e.stopPropagation();
    e.preventDefault();
    const start = toVirtual(e);
    const box0 = { x: el.x, y: el.y, w: el.w, h: el.h };
    const targets = others([el.id]);
    const key = `g:resize:${Date.now()}`;
    gesture(
      (p, ev) => {
        const keepRatio = ev.shiftKey !== (el.kind === "image");
        const b = resizeBox(box0, handle, p.x - start.x, p.y - start.y, { keepRatio, min: 12 });
        let g: Guide[] = [];
        if (!ev.altKey && !el.rotate && !keepRatio) {
          const s = snapBox(b, targets, threshold(), handleEdges(handle));
          if (s.dx) handle.includes("e") ? (b.w += s.dx) : ((b.x += s.dx), (b.w -= s.dx));
          if (s.dy) handle.includes("s") ? (b.h += s.dy) : ((b.y += s.dy), (b.h -= s.dy));
          g = s.guides;
        }
        setGuides(g);
        store.updateElements([el.id], (x) => ({ ...x, x: Math.round(b.x), y: Math.round(b.y), w: Math.max(1, Math.round(b.w)), h: Math.max(1, Math.round(b.h)) }), key);
      },
      () => {
        setGuides([]);
        store.seal();
      },
    );
  };

  const startRotate = (e: RPointerEvent, el: DeckElement) => {
    e.stopPropagation();
    e.preventDefault();
    const center = { x: el.x + el.w / 2, y: el.y + el.h / 2 };
    const key = `g:rotate:${Date.now()}`;
    gesture(
      (p, ev) => {
        let a = rotationAngle(center, p, ev.shiftKey ? 15 : undefined);
        for (const snap of [0, 90, -90, 180, -180]) if (Math.abs(a - snap) < 3) a = snap === -180 ? 180 : snap;
        store.updateElements([el.id], (x) => ({ ...x, rotate: a === 0 ? undefined : a }), key);
      },
      () => store.seal(),
    );
  };

  const startLasso = (e: RPointerEvent) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return;
    const start = toVirtual(e);
    const additive = e.shiftKey;
    let rect: Box | null = null;
    store.setUi({ editingText: null });
    gesture(
      (p) => {
        rect = rectFromPoints(start, p);
        setLasso(rect);
      },
      () => {
        setLasso(null);
        if (!rect || rect.w * scale < 4 || rect.h * scale < 4) return store.setUi({ selection: additive ? selection : [] });
        const hit = (slide?.elements ?? []).filter((x) => intersects(x, rect!)).map((x) => x.id);
        store.setUi({ selection: additive ? [...new Set([...selection, ...hit])] : hit });
      },
    );
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDropping(false);
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"));
    if (files.length) onDropFiles?.(files, toVirtual(e));
  };

  if (!slide)
    return (
      <div ref={wrap} className="flex size-full items-center justify-center text-sm text-ink-500">
        <div ref={layer} />
        Ajoutez une slide pour commencer.
      </div>
    );

  const shown = previewStep === null ? slide : { ...slide, elements: slide.elements.filter((x) => (x.step ?? 0) <= previewStep) };
  const px = (n: number) => n / (scale || 1);

  return (
    <div
      ref={wrap}
      className="relative flex size-full items-center justify-center"
      onDragOver={(e) => {
        if ([...e.dataTransfer.types].includes("Files")) {
          e.preventDefault();
          setDropping(true);
        }
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={onDrop}
    >
      <div className={cx("w-full max-w-[min(100%,calc((100dvh-19rem)*16/9))] shadow-xl ring-1 ring-ink-200", dropping && "ring-4 ring-gold-400")}>
        <DeckStage>
          <SlideView slide={shown} theme={theme} mode="edit" label="Slide en cours d'édition" />
          <div
            ref={layer}
            className="absolute inset-0"
            style={{ width: DECK_WIDTH, height: DECK_HEIGHT, cursor: "default" }}
            onPointerDown={startLasso}
            data-testid="deck-canvas"
          >
            {slide.elements.map((el) => {
              const ghost = previewStep !== null && (el.step ?? 0) > previewStep;
              const isSel = selection.includes(el.id);
              const err = elementErrors.get(el.id);
              const style: CSSProperties = { left: el.x, top: el.y, width: el.w, height: el.h, transform: el.rotate ? `rotate(${el.rotate}deg)` : undefined };
              return (
                <div
                  key={el.id}
                  className={cx("absolute", editingText === el.id ? "cursor-text" : "cursor-move")}
                  style={{
                    ...style,
                    outline: err ? `${px(2)}px solid #dc2626` : isSel ? `${px(2)}px solid ${ACCENT}` : ghost ? `${px(1.5)}px dashed #94a3b8` : undefined,
                    background: ghost ? "rgb(148 163 184 / 0.08)" : undefined,
                  }}
                  title={err}
                  onPointerDown={(e) => startMove(e, el)}
                  onDoubleClick={() => (el.kind === "text" || el.kind === "callout" ? store.setUi({ selection: [el.id], editingText: el.id }) : onInspect?.())}
                  data-el-overlay={el.id}
                >
                  {editingText === el.id && <InlineText store={store} el={el} />}
                  {isSel && selection.length === 1 && editingText !== el.id && (
                    <>
                      {HANDLES.map((h) => (
                        <span
                          key={h}
                          onPointerDown={(e) => startResize(e, el, h)}
                          className="absolute rounded-full bg-white"
                          style={{
                            width: px(12),
                            height: px(12),
                            left: `calc(${HANDLE_POS[h][0] * 100}% - ${px(6)}px)`,
                            top: `calc(${HANDLE_POS[h][1] * 100}% - ${px(6)}px)`,
                            border: `${px(2)}px solid ${ACCENT}`,
                            cursor: CURSORS[h],
                          }}
                        />
                      ))}
                      <span
                        onPointerDown={(e) => startRotate(e, el)}
                        title="Faire pivoter (Maj : par pas de 15°)"
                        className="absolute rounded-full"
                        style={{ width: px(14), height: px(14), left: `calc(50% - ${px(7)}px)`, top: -px(34), background: ACCENT, cursor: "grab" }}
                      />
                    </>
                  )}
                </div>
              );
            })}
            {selection.length > 1 && selBox && (
              <div className="pointer-events-none absolute" style={{ left: selBox.x, top: selBox.y, width: selBox.w, height: selBox.h, outline: `${px(1)}px dashed ${ACCENT}` }} />
            )}
            {guides.map((g, i) => (
              <div
                key={i}
                className="pointer-events-none absolute"
                style={g.axis === "x" ? { left: g.pos - px(1) / 2, top: 0, width: px(1), height: DECK_HEIGHT, background: "#e11d74" } : { top: g.pos - px(1) / 2, left: 0, height: px(1), width: DECK_WIDTH, background: "#e11d74" }}
              />
            ))}
            {lasso && <div className="pointer-events-none absolute" style={{ left: lasso.x, top: lasso.y, width: lasso.w, height: lasso.h, background: "rgb(214 162 63 / 0.12)", outline: `${px(1)}px solid ${ACCENT}` }} />}
          </div>
        </DeckStage>
      </div>
      {tb && toolbar && (
        <div className="pointer-events-auto absolute z-20" style={{ left: tb.left, top: tb.top, transform: `translate(-50%, ${tb.below ? "0" : "-100%"})` }}>
          {toolbar}
        </div>
      )}
    </div>
  );
}

/** Édition directe du Markdown d'un texte ou d'un encadré, à la taille réelle du canevas. */
function InlineText({ store, el }: { store: EditorStore; el: DeckElement }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const md = el.kind === "text" || el.kind === "callout" ? el.md : "";
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  }, []);
  const size = el.kind === "text" ? (el.style.size ?? 36) : 28;
  return (
    <textarea
      ref={ref}
      aria-label="Texte de l'élément (Markdown)"
      defaultValue={md}
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => store.updateElements([el.id], (x) => ({ ...x, md: e.target.value }) as DeckElement, `text:${el.id}`)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
          e.preventDefault();
          store.setUi({ editingText: null });
          store.seal();
        }
      }}
      onBlur={() => {
        store.setUi({ editingText: null });
        store.seal();
      }}
      className="absolute inset-0 size-full resize-none border-0 bg-white/95 p-2 font-mono text-ink-900 shadow-xl outline-none"
      style={{ fontSize: Math.max(18, size * 0.8), lineHeight: 1.3 }}
    />
  );
}
