/**
 * Phase 2 — éditeur : liste des slides (vignettes) — glisser-déposer pour réordonner (souris, tactile, clavier),
 * dupliquer, masquer / afficher (travail en cours), supprimer, ajouter depuis un modèle.
 */
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CircleAlert, Copy, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { DeckTheme } from "@shared/deck";
import { cx } from "~/components/ui";
import { DeckStage } from "../DeckStage";
import { slideTitle, type SlideWithId } from "../model";
import { SlideView } from "../SlideView";
import { SLIDE_TEMPLATES, type SlideTemplate } from "./factory";
import { useEditor, type EditorStore } from "./store";

export function SlideList({ store, errors, onDelete }: { store: EditorStore; errors: Map<string, string>; onDelete: (id: string) => void }) {
  const slides = useEditor(store, (s) => s.doc.slides);
  const theme = useEditor(store, (s) => s.doc.theme);
  const current = useEditor(store, (s) => s.ui.slideId);
  const [adding, setAdding] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    store.moveSlide(
      slides.findIndex((s) => s.id === active.id),
      slides.findIndex((s) => s.id === over.id),
    );
  };

  let visibleIndex = 0;
  return (
    <div className="flex h-full flex-col">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{
          screenReaderInstructions: { draggable: "Espace pour saisir la slide, flèches pour la déplacer, Espace pour la déposer, Échap pour annuler." },
          announcements: {
            onDragStart: ({ active }) => `Slide ${slides.findIndex((s) => s.id === active.id) + 1} saisie.`,
            onDragOver: ({ over }) => (over ? `Position ${slides.findIndex((s) => s.id === over.id) + 1}.` : "Hors de la liste."),
            onDragEnd: ({ over }) => (over ? `Slide déposée en position ${slides.findIndex((s) => s.id === over.id) + 1}.` : "Slide relâchée."),
            onDragCancel: () => "Déplacement annulé.",
          },
        }}
      >
        <SortableContext items={slides.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3" aria-label="Slides">
            {slides.map((s, i) => {
              const n = s.hidden ? null : ++visibleIndex;
              return (
                <Thumb
                  key={s.id}
                  slide={s}
                  index={i}
                  visibleNumber={n}
                  theme={theme}
                  active={s.id === current}
                  error={errors.get(s.id)}
                  onSelect={() => store.setUi({ slideId: s.id, selection: [], previewStep: null, editingText: null })}
                  onDuplicate={() => store.duplicateSlide(s.id)}
                  onToggle={() => store.toggleHidden(s.id)}
                  onDelete={() => onDelete(s.id)}
                />
              );
            })}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="relative border-t border-ink-100 p-3">
        <button
          type="button"
          onClick={() => setAdding((a) => !a)}
          aria-expanded={adding}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-ink-300 py-2 text-sm font-medium text-ink-600 hover:border-brand-500 hover:text-brand-700"
        >
          <Plus className="size-4" aria-hidden /> Nouvelle slide
        </button>
        {adding && (
          <div className="absolute bottom-full left-3 right-3 mb-1 grid gap-1 rounded-xl bg-white p-1.5 shadow-xl ring-1 ring-ink-200" role="menu">
            {(Object.keys(SLIDE_TEMPLATES) as SlideTemplate[]).map((t) => (
              <button
                key={t}
                type="button"
                role="menuitem"
                onClick={() => {
                  store.addSlide(t);
                  setAdding(false);
                }}
                className="rounded-lg px-3 py-2 text-left text-sm hover:bg-ink-50"
              >
                {SLIDE_TEMPLATES[t].label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Thumb({
  slide,
  index,
  visibleNumber,
  theme,
  active,
  error,
  onSelect,
  onDuplicate,
  onToggle,
  onDelete,
}: {
  slide: SlideWithId;
  index: number;
  visibleNumber: number | null;
  theme: DeckTheme;
  active: boolean;
  error?: string;
  onSelect: () => void;
  onDuplicate: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: slide.id });
  const title = slideTitle(slide, index);
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cx("group relative flex gap-2", isDragging && "z-10 opacity-80")}>
      <span className={cx("w-5 shrink-0 pt-1 text-right text-xs tabular-nums", active ? "font-semibold text-ink-900" : "text-ink-400")} aria-hidden>
        {visibleNumber ?? "–"}
      </span>
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={onSelect}
        aria-current={active ? "true" : undefined}
        aria-label={`Slide ${index + 1} : ${title}${slide.hidden ? " (masquée)" : ""}`}
        className={cx("relative min-w-0 flex-1 overflow-hidden rounded-md ring-2 transition-shadow", active ? "ring-gold-400" : "ring-ink-200 hover:ring-ink-300", slide.hidden && "opacity-45")}
      >
        <DeckStage>
          <SlideView slide={slide} theme={theme} mode="thumb" />
        </DeckStage>
        {slide.hidden && (
          <span className="absolute inset-0 flex items-center justify-center bg-ink-950/10">
            <EyeOff className="size-5 text-ink-700" aria-hidden />
          </span>
        )}
        {error && (
          <span className="absolute top-1 left-1 rounded-full bg-white" title={error}>
            <CircleAlert className="size-4 text-red-600" aria-hidden />
          </span>
        )}
      </button>
      <span className="absolute top-1 right-1 flex gap-0.5 rounded-md bg-white/95 p-0.5 opacity-0 shadow-sm ring-1 ring-ink-100 group-focus-within:opacity-100 group-hover:opacity-100">
        <button type="button" onClick={onDuplicate} className="rounded p-1 text-ink-500 hover:text-ink-900" aria-label={`Dupliquer la slide ${index + 1}`} title="Dupliquer">
          <Copy className="size-3.5" aria-hidden />
        </button>
        <button type="button" onClick={onToggle} className="rounded p-1 text-ink-500 hover:text-ink-900" aria-label={slide.hidden ? `Afficher la slide ${index + 1}` : `Masquer la slide ${index + 1}`} title={slide.hidden ? "Afficher" : "Masquer (travail en cours)"}>
          {slide.hidden ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
        </button>
        <button type="button" onClick={onDelete} className="rounded p-1 text-ink-500 hover:text-red-600" aria-label={`Supprimer la slide ${index + 1}`} title="Supprimer">
          <Trash2 className="size-3.5" aria-hidden />
        </button>
      </span>
    </li>
  );
}
