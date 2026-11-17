/**
 * Phase 2 — éditeur : programme de la formation en mode édition (remplace le plan de cours sur la fiche).
 * Modules et leçons : ajout, renommage en place, réordonnancement par glisser-déposer (souris, tactile ou
 * clavier : Espace pour saisir, flèches pour déplacer), déplacement d'une leçon d'un module à l'autre,
 * réglages, suppression avec confirmation. Toutes les écritures passent par la session d'édition.
 */
import {
  closestCorners,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowRight, FileText, GripVertical, ListChecks, Plus, Presentation, Trash2, Video } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { draftTargets } from "@shared/drafts";
import type { CourseModule, Lesson, LessonType } from "@shared/models";
import { LESSON_LAYOUT_LABELS } from "~/components/admin/course/labels";
import { shortId, useConfirm, useToast } from "~/components/admin/ui";
import { LessonTypeIcon } from "~/components/app/CourseVisuals";
import { Badge, Button, cx, formatDuration, Input } from "~/components/ui";
import type { WithId } from "~/lib/firestore-hooks";
import { EditableTextImpl } from "./Editable";
import { LessonSettingsButton } from "./lesson/LessonSettings";
import { useRequiredEditSession, type EditOp } from "./session";
import { lessonOp, Popover } from "./ui";

type M = WithId<CourseModule>;
type L = WithId<Lesson>;
interface Layout {
  order: string[];
  items: Record<string, string[]>;
}

const ORPHANS = "_autres";
const mKey = (id: string) => `m:${id}`;
const lKey = (id: string) => `l:${id}`;
const zKey = (id: string) => `z:${id}`;
const raw = (key: string | number) => String(key).slice(2);
const kind = (key: string | number) => String(key).slice(0, 1);

function layoutOf(modules: M[], lessons: L[]): Layout {
  const items: Record<string, string[]> = Object.fromEntries(modules.map((m) => [m.id, [] as string[]]));
  for (const l of [...lessons].sort((a, b) => a.order - b.order)) (items[l.moduleId] ?? (items[ORPHANS] ??= [])).push(l.id);
  return { order: modules.map((m) => m.id), items };
}

const NEW_TYPES: { type: LessonType; label: string; icon: typeof Video }[] = [
  { type: "video", label: "Vidéo", icon: Video },
  { type: "slides", label: "Support interactif", icon: Presentation },
  { type: "quiz", label: "Quiz", icon: ListChecks },
  { type: "text", label: "Texte", icon: FileText },
];

export default function CurriculumBoard({ courseId, modules, lessons }: { courseId: string; modules: M[]; lessons: L[] }) {
  const session = useRequiredEditSession();
  const confirm = useConfirm();
  const toast = useToast();
  const [layout, setLayout] = useState<Layout>(() => layoutOf(modules, lessons));
  const dragging = useRef(false);
  const [newModule, setNewModule] = useState("");
  const byId = useMemo(() => new Map(lessons.map((l) => [l.id, l])), [lessons]);
  const moduleById = useMemo(() => new Map(modules.map((m) => [m.id, m])), [modules]);

  useEffect(() => {
    if (!dragging.current) setLayout(layoutOf(modules, lessons));
  }, [modules, lessons]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const run = async (ops: EditOp[], ok?: string) => {
    try {
      await session.commit(ops);
      if (ok) toast.success(ok);
    } catch (err) {
      toast.error(err);
      setLayout(layoutOf(modules, lessons));
    }
  };

  const containerOf = (key: string | number, l: Layout = layout): string | null => {
    const k = kind(key);
    if (k === "z" || k === "m") return raw(key);
    if (k === "l") return Object.keys(l.items).find((m) => l.items[m]!.includes(raw(key))) ?? null;
    return null;
  };

  const onDragStart = (_e: DragStartEvent) => {
    dragging.current = true;
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || kind(active.id) !== "l") return;
    setLayout((l) => {
      const from = containerOf(active.id, l);
      const to = containerOf(over.id, l);
      if (!from || !to || from === to || to === ORPHANS) return l;
      const id = raw(active.id);
      const target = l.items[to] ?? [];
      const overIndex = kind(over.id) === "l" ? target.indexOf(raw(over.id)) : target.length;
      return {
        ...l,
        items: {
          ...l.items,
          [from]: l.items[from]!.filter((x) => x !== id),
          [to]: [...target.slice(0, overIndex < 0 ? target.length : overIndex), id, ...target.slice(overIndex < 0 ? target.length : overIndex)],
        },
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    dragging.current = false;
    if (!over) return setLayout(layoutOf(modules, lessons));
    let next = layout;
    if (kind(active.id) === "m") {
      const from = next.order.indexOf(raw(active.id));
      const to = next.order.indexOf(containerOf(over.id) ?? "");
      if (from >= 0 && to >= 0 && from !== to) next = { ...next, order: arrayMove(next.order, from, to) };
    } else if (kind(active.id) === "l" && kind(over.id) === "l") {
      const c = containerOf(active.id);
      if (c && c === containerOf(over.id)) {
        const list = next.items[c]!;
        next = { ...next, items: { ...next.items, [c]: arrayMove(list, list.indexOf(raw(active.id)), list.indexOf(raw(over.id))) } };
      }
    }
    setLayout(next);
    // Opérations : modules dont l'ordre change, leçons dont le module ou l'ordre change.
    const ops: EditOp[] = [];
    next.order.forEach((id, i) => {
      const m = moduleById.get(id);
      if (m && m.order !== i) ops.push({ target: draftTargets.module(id), op: "set", data: { title: m.title, order: i } });
    });
    for (const [moduleId, ids] of Object.entries(next.items)) {
      if (moduleId === ORPHANS) continue;
      ids.forEach((id, i) => {
        const l = byId.get(id);
        if (l && (l.moduleId !== moduleId || l.order !== i)) ops.push(lessonOp(l, { moduleId, order: i }));
      });
    }
    if (ops.length) void run(ops);
  };

  const addModule = (e: FormEvent) => {
    e.preventDefault();
    const title = newModule.trim().slice(0, 140);
    if (!title) return;
    setNewModule("");
    void run([{ target: draftTargets.module(shortId("m")), op: "set", data: { title, order: modules.length } }], "Module ajouté.");
  };

  const addLesson = (moduleId: string, type: LessonType) => {
    const data: Lesson = { moduleId, title: "Nouvelle leçon", order: layout.items[moduleId]?.length ?? 0, type, durationSec: 0, freePreview: false, published: false };
    void run([{ target: draftTargets.lesson(shortId("l")), op: "set", data: data as unknown as Record<string, unknown> }], "Leçon ajoutée (non publiée).");
  };

  const deleteLesson = async (l: L) => {
    if (!(await confirm({ title: `Supprimer « ${l.title} » ?`, message: "Son contenu, son support, son quiz et ses réponses seront supprimés." + (session.direct ? " Cette action est définitive." : " La suppression sera appliquée à la publication."), confirmLabel: "Supprimer" })))
      return;
    void run([{ target: draftTargets.lesson(l.id), op: "delete" }], "Leçon supprimée.");
  };

  const deleteModule = async (m: M) => {
    const ids = layout.items[m.id] ?? [];
    if (
      !(await confirm({
        title: `Supprimer le module « ${m.title} » ?`,
        message: ids.length ? `Ses ${ids.length} leçon${ids.length > 1 ? "s seront supprimées" : " sera supprimée"} avec leur contenu.` : "Ce module est vide.",
        confirmLabel: "Supprimer",
      }))
    )
      return;
    void run([{ target: draftTargets.module(m.id), op: "delete" }, ...ids.map((id) => ({ target: draftTargets.lesson(id), op: "delete" as const }))], "Module supprimé.");
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => `${label(active.id)} saisi.`,
    onDragOver: ({ active, over }) => (over ? `${label(active.id)} au-dessus de ${label(over.id)}.` : `${label(active.id)} hors d'une zone de dépôt.`),
    onDragEnd: ({ active, over }) => (over ? `${label(active.id)} déposé.` : `${label(active.id)} relâché.`),
    onDragCancel: ({ active }) => `Déplacement de ${label(active.id)} annulé.`,
  };
  function label(key: string | number) {
    const id = raw(key);
    return kind(key) === "l" ? `la leçon « ${byId.get(id)?.title ?? id} »` : `le module « ${moduleById.get(id)?.title ?? id} »`;
  }

  const orphans = layout.items[ORPHANS] ?? [];

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        dragging.current = false;
        setLayout(layoutOf(modules, lessons));
      }}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: "Appuyez sur Espace pour saisir l'élément, utilisez les flèches pour le déplacer, Espace pour le déposer, Échap pour annuler." },
      }}
    >
      <div className="space-y-4">
        <SortableContext items={layout.order.map(mKey)} strategy={verticalListSortingStrategy}>
          {layout.order.map((id, i) => {
            const m = moduleById.get(id);
            if (!m) return null;
            return (
              <ModuleCard
                key={id}
                module={m}
                index={i}
                lessonIds={layout.items[id] ?? []}
                onRename={(title) => run([{ target: draftTargets.module(id), op: "set", data: { title, order: m.order } }])}
                onAdd={(t) => addLesson(id, t)}
                onDelete={() => void deleteModule(m)}
              >
                {(layout.items[id] ?? []).map((lid) => {
                  const l = byId.get(lid);
                  return l ? <LessonRow key={lid} courseId={courseId} lesson={l} onRename={(title) => run([lessonOp(l, { title })])} onDelete={() => void deleteLesson(l)} /> : null;
                })}
              </ModuleCard>
            );
          })}
        </SortableContext>

        {orphans.length > 0 && (
          <section className="rounded-xl bg-white ring-1 ring-amber-200">
            <h3 className="border-b border-amber-100 px-5 py-3 text-sm font-semibold text-amber-900">Leçons sans module — glissez-les dans un module</h3>
            <SortableContext items={orphans.map(lKey)} strategy={verticalListSortingStrategy}>
              <ol>
                {orphans.map((lid) => {
                  const l = byId.get(lid);
                  return l ? <LessonRow key={lid} courseId={courseId} lesson={l} onRename={(title) => run([lessonOp(l, { title })])} onDelete={() => void deleteLesson(l)} /> : null;
                })}
              </ol>
            </SortableContext>
          </section>
        )}

        <form onSubmit={addModule} className="flex gap-2 rounded-xl border border-dashed border-ink-200 p-3">
          <Input value={newModule} onChange={(e) => setNewModule(e.target.value)} placeholder="Titre du nouveau module" aria-label="Titre du nouveau module" maxLength={140} />
          <Button type="submit" variant="secondary" disabled={!newModule.trim()}>
            <Plus className="size-4" aria-hidden /> Module
          </Button>
        </form>
      </div>
    </DndContext>
  );
}

function ModuleCard({
  module: m,
  index,
  lessonIds,
  onRename,
  onAdd,
  onDelete,
  children,
}: {
  module: M;
  index: number;
  lessonIds: string[];
  onRename: (title: string) => Promise<void>;
  onAdd: (type: LessonType) => void;
  onDelete: () => void;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: mKey(m.id) });
  const drop = useDroppable({ id: zKey(m.id) });
  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cx("rounded-xl bg-white shadow-sm ring-1 ring-ink-100", isDragging && "relative z-10 opacity-80 shadow-xl ring-gold-400")}
    >
      <div className="flex items-center gap-2 px-3 py-3 sm:px-4">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Déplacer le module « ${m.title} »`}
          className="cursor-grab touch-none rounded p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700 active:cursor-grabbing"
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <span className="block text-xs font-semibold tracking-wide text-ink-500 uppercase">Module {index + 1}</span>
          <EditableTextImpl as="h3" className="block font-semibold text-ink-900" value={m.title} label={`Titre du module ${index + 1}`} required maxLength={140} onSave={onRename} />
        </div>
        <span className="shrink-0 text-xs text-ink-500">
          {lessonIds.length} leçon{lessonIds.length > 1 ? "s" : ""}
        </span>
        <Popover
          label="Ajouter une leçon"
          align="right"
          className="w-56"
          trigger={(p) => (
            <button type="button" {...p} className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50">
              <Plus className="size-4" aria-hidden /> Leçon
            </button>
          )}
        >
          {(close) => (
            <div className="grid gap-1">
              {NEW_TYPES.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  onClick={() => {
                    onAdd(t.type);
                    close();
                  }}
                  className="flex items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-ink-50"
                >
                  <t.icon className="size-4 text-ink-500" aria-hidden /> {t.label}
                </button>
              ))}
            </div>
          )}
        </Popover>
        <button type="button" onClick={onDelete} className="rounded-md p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600" aria-label={`Supprimer le module « ${m.title} »`} title="Supprimer le module">
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>
      <SortableContext items={lessonIds.map(lKey)} strategy={verticalListSortingStrategy}>
        <ol ref={drop.setNodeRef} className={cx("min-h-10 border-t border-ink-100", drop.isOver && "bg-gold-300/10")}>
          {children}
          {lessonIds.length === 0 && <li className="px-5 py-3 text-sm text-ink-400">Module vide : ajoutez ou déposez une leçon ici.</li>}
        </ol>
      </SortableContext>
    </section>
  );
}

function LessonRow({ courseId, lesson: l, onRename, onDelete }: { courseId: string; lesson: L; onRename: (title: string) => Promise<void>; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: lKey(l.id) });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cx("group flex items-center gap-2 border-b border-ink-50 px-3 py-2 last:border-b-0 sm:px-4", isDragging ? "relative z-10 bg-white shadow-lg ring-1 ring-gold-400" : "hover:bg-ink-50/60")}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Déplacer la leçon « ${l.title} »`}
        className="cursor-grab touch-none rounded p-1 text-ink-300 hover:bg-ink-100 hover:text-ink-700 active:cursor-grabbing"
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      <LessonTypeIcon type={l.type} className="size-4 shrink-0 text-ink-500" />
      <div className="min-w-0 flex-1">
        <EditableTextImpl className="block truncate text-sm text-ink-900" value={l.title} label="Titre de la leçon" required maxLength={200} onSave={onRename} />
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
          {!l.published && <Badge tone="gold">Non publiée</Badge>}
          {l.freePreview && <Badge tone="brand">Aperçu gratuit</Badge>}
          {l.type === "video" && !l.videoId && <Badge tone="red">Vidéo manquante</Badge>}
          {l.type === "video" && l.layout && l.layout !== "talking-head" && <span className="text-xs text-ink-500">{LESSON_LAYOUT_LABELS[l.layout].label}</span>}
          {l.hasExercise && <span className="text-xs text-ink-500">· exercice</span>}
        </span>
      </div>
      {l.durationSec > 0 && <span className="hidden shrink-0 text-xs text-ink-500 tabular-nums sm:inline">{formatDuration(l.durationSec)}</span>}
      <LessonSettingsButton lesson={l} compact align="right" />
      {(l.type === "slides" || l.type === "video") && (
        <Link to={`/app/formations/${courseId}/${l.id}?editer=support`} className="rounded-md p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900" aria-label={`Modifier le support de « ${l.title} »`} title="Modifier le support">
          <Presentation className="size-4" aria-hidden />
        </Link>
      )}
      <Link to={`/app/formations/${courseId}/${l.id}`} className="rounded-md p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900" aria-label={`Ouvrir « ${l.title} »`} title="Ouvrir la leçon">
        <ArrowRight className="size-4" aria-hidden />
      </Link>
      <button type="button" onClick={onDelete} className="rounded-md p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600" aria-label={`Supprimer « ${l.title} »`} title="Supprimer la leçon">
        <Trash2 className="size-4" aria-hidden />
      </button>
    </li>
  );
}

