import { addDoc, collection, deleteDoc, doc, orderBy, query, updateDoc, where, writeBatch } from "firebase/firestore";
import { ArrowDown, ArrowUp, FileText, ListChecks, Pencil, Plus, Trash2, Video as VideoIcon } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { paths, type CourseModule, type Lesson, type LessonType, type Video } from "@shared/models";
import { db } from "~/lib/firebase";
import { useQuery, type WithId } from "~/lib/firestore-hooks";
import { Alert, Badge, Button, EmptyState, Field, formatDuration, Input, Select } from "~/components/ui";
import { IconButton, Modal, Section, Toggle, useAction, useConfirm } from "~/components/admin/ui";
import { commitLessonChanges, renumber } from "./data";
import { LESSON_TYPE_LABELS } from "./labels";

type L = WithId<Lesson>;
type M = WithId<CourseModule>;

export function CurriculumEditor({
  courseId,
  modules,
  lessons,
  onOpenContent,
  onOpenQuiz,
}: {
  courseId: string;
  modules: M[];
  lessons: L[];
  onOpenContent: (lessonId: string) => void;
  onOpenQuiz: (lessonId: string) => void;
}) {
  const { run, isPending, pending } = useAction();
  const confirm = useConfirm();
  const [newModule, setNewModule] = useState("");
  const [renaming, setRenaming] = useState<M | null>(null);
  const [editing, setEditing] = useState<{ lesson: L | null; moduleId: string } | null>(null);

  const byModule = useMemo(() => {
    const map = new Map<string, L[]>();
    for (const m of modules) map.set(m.id, []);
    for (const l of lessons) {
      if (!map.has(l.moduleId)) map.set(l.moduleId, []);
      map.get(l.moduleId)!.push(l);
    }
    for (const list of map.values()) list.sort((a, b) => a.order - b.order);
    return map;
  }, [modules, lessons]);
  const orphans = lessons.filter((l) => !modules.some((m) => m.id === l.moduleId));

  /* ── Modules ── */
  const addModule = (e: FormEvent) => {
    e.preventDefault();
    const title = newModule.trim();
    if (!title) return;
    void run(async () => {
      await addDoc(collection(db(), paths.modules(courseId)), { title: title.slice(0, 140), order: modules.length });
      setNewModule("");
    }, "Module ajouté.", "add-module");
  };

  const moveModule = (index: number, dir: -1 | 1) =>
    run(async () => {
      const list = [...modules];
      const j = index + dir;
      if (j < 0 || j >= list.length) return;
      [list[index], list[j]] = [list[j], list[index]];
      const batch = writeBatch(db());
      for (const m of renumber(list)) batch.update(doc(db(), paths.modules(courseId), m.id), { order: m.order });
      await batch.commit();
    }, undefined, "move");

  const deleteModule = async (m: M) => {
    if ((byModule.get(m.id)?.length ?? 0) > 0) {
      await confirm({ title: "Module non vide", message: "Supprimez ou déplacez d'abord les leçons de ce module.", confirmLabel: "Compris", tone: "primary" });
      return;
    }
    if (!(await confirm({ title: `Supprimer « ${m.title} » ?`, message: "Ce module est vide. Cette action est définitive.", confirmLabel: "Supprimer" }))) return;
    await run(() => deleteDoc(doc(db(), paths.modules(courseId), m.id)), "Module supprimé.");
  };

  /* ── Leçons ── */
  const moveLesson = (moduleId: string, index: number, dir: -1 | 1) =>
    run(async () => {
      const list = [...(byModule.get(moduleId) ?? [])];
      const j = index + dir;
      if (j < 0 || j >= list.length) return;
      [list[index], list[j]] = [list[j], list[index]];
      await commitLessonChanges(courseId, lessons, { upsert: renumber(list) });
    }, undefined, "move");

  const deleteLesson = async (l: L) => {
    const ok = await confirm({
      title: `Supprimer « ${l.title} » ?`,
      message: "La leçon, son contenu et son éventuel quiz seront supprimés. La vidéo associée reste disponible dans la médiathèque.",
      confirmLabel: "Supprimer",
    });
    if (!ok) return;
    await run(async () => {
      const rest = (byModule.get(l.moduleId) ?? []).filter((x) => x.id !== l.id);
      await commitLessonChanges(courseId, lessons, { remove: [l.id], upsert: renumber(rest) });
    }, "Leçon supprimée.");
  };

  const quickToggle = (l: L, field: "published" | "freePreview") =>
    run(() => commitLessonChanges(courseId, lessons, { upsert: [{ ...l, [field]: !l[field] }] }), undefined, `${field}-${l.id}`);

  const totalPublished = lessons.filter((l) => l.published).length;

  return (
    <div className="space-y-4">
      <Alert tone="info">
        {lessons.length} leçon{lessons.length > 1 ? "s" : ""} dont {totalPublished} publiée{totalPublished > 1 ? "s" : ""}. Le nombre de leçons et la durée totale de la formation sont recalculés automatiquement (leçons publiées uniquement).
      </Alert>

      {modules.length === 0 && <EmptyState title="Aucun module" description="Commencez par créer un module (chapitre), puis ajoutez-y des leçons." />}

      {modules.map((m, mi) => {
        const list = byModule.get(m.id) ?? [];
        return (
          <Section
            key={m.id}
            title={`${mi + 1}. ${m.title}`}
            description={`${list.length} leçon${list.length > 1 ? "s" : ""} · ${formatDuration(list.reduce((s, l) => s + (l.durationSec || 0), 0))}`}
            actions={
              <>
                <IconButton label="Monter le module" onClick={() => moveModule(mi, -1)} disabled={mi === 0 || !!pending}>
                  <ArrowUp className="size-4" />
                </IconButton>
                <IconButton label="Descendre le module" onClick={() => moveModule(mi, 1)} disabled={mi === modules.length - 1 || !!pending}>
                  <ArrowDown className="size-4" />
                </IconButton>
                <IconButton label="Renommer le module" onClick={() => setRenaming(m)}>
                  <Pencil className="size-4" />
                </IconButton>
                <IconButton label="Supprimer le module" tone="danger" onClick={() => deleteModule(m)}>
                  <Trash2 className="size-4" />
                </IconButton>
              </>
            }
          >
            {list.length === 0 ? (
              <p className="text-sm text-ink-500">Aucune leçon dans ce module.</p>
            ) : (
              <ul className="-mx-5 -my-2 divide-y divide-ink-50">
                {list.map((l, li) => (
                  <li key={l.id} className="flex flex-col gap-2 px-5 py-2.5 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <LessonIcon type={l.type} />
                      <div className="min-w-0">
                        <button type="button" onClick={() => setEditing({ lesson: l, moduleId: l.moduleId })} className="truncate text-left font-medium text-ink-900 hover:text-brand-700">
                          {l.title}
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
                          <span>{LESSON_TYPE_LABELS[l.type]}</span>
                          <span>· {formatDuration(l.durationSec || 0)}</span>
                          {l.type === "video" && !l.videoId && <Badge tone="red">Vidéo manquante</Badge>}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <Toggle label="Aperçu gratuit" checked={l.freePreview} onChange={() => quickToggle(l, "freePreview")} disabled={isPending(`freePreview-${l.id}`)} />
                      <Toggle label="Publiée" checked={l.published} onChange={() => quickToggle(l, "published")} disabled={isPending(`published-${l.id}`)} />
                      <div className="flex">
                        <IconButton label="Monter" onClick={() => moveLesson(m.id, li, -1)} disabled={li === 0 || !!pending}>
                          <ArrowUp className="size-4" />
                        </IconButton>
                        <IconButton label="Descendre" onClick={() => moveLesson(m.id, li, 1)} disabled={li === list.length - 1 || !!pending}>
                          <ArrowDown className="size-4" />
                        </IconButton>
                        <IconButton label="Contenu et ressources" onClick={() => onOpenContent(l.id)}>
                          <FileText className="size-4" />
                        </IconButton>
                        {l.type === "quiz" && (
                          <IconButton label="Éditer le quiz" onClick={() => onOpenQuiz(l.id)}>
                            <ListChecks className="size-4" />
                          </IconButton>
                        )}
                        <IconButton label="Modifier la leçon" onClick={() => setEditing({ lesson: l, moduleId: l.moduleId })}>
                          <Pencil className="size-4" />
                        </IconButton>
                        <IconButton label="Supprimer la leçon" tone="danger" onClick={() => deleteLesson(l)}>
                          <Trash2 className="size-4" />
                        </IconButton>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4">
              <Button variant="secondary" size="sm" onClick={() => setEditing({ lesson: null, moduleId: m.id })}>
                <Plus className="size-4" aria-hidden /> Ajouter une leçon
              </Button>
            </div>
          </Section>
        );
      })}

      {orphans.length > 0 && (
        <Alert tone="warning">
          {orphans.length} leçon(s) rattachée(s) à un module inexistant :{" "}
          {orphans.map((l) => (
            <button key={l.id} type="button" className="mr-2 font-semibold underline" onClick={() => setEditing({ lesson: l, moduleId: modules[0]?.id ?? "" })}>
              {l.title}
            </button>
          ))}
          — modifiez-les pour les rattacher à un module.
        </Alert>
      )}

      <form onSubmit={addModule} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="new-module" className="sr-only">
          Titre du nouveau module
        </label>
        <Input id="new-module" value={newModule} onChange={(e) => setNewModule(e.target.value)} placeholder="Titre du nouveau module…" maxLength={140} />
        <Button type="submit" variant="dark" loading={isPending("add-module")} disabled={!newModule.trim()} className="shrink-0">
          <Plus className="size-4" aria-hidden /> Ajouter le module
        </Button>
      </form>

      <RenameModuleModal courseId={courseId} module={renaming} onClose={() => setRenaming(null)} />
      {editing && (
        <LessonFormModal
          key={editing.lesson?.id ?? `new-${editing.moduleId}`}
          courseId={courseId}
          modules={modules}
          lessons={lessons}
          lesson={editing.lesson}
          defaultModuleId={editing.moduleId}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function LessonIcon({ type }: { type: LessonType }) {
  const Icon = type === "video" ? VideoIcon : type === "quiz" ? ListChecks : FileText;
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-ink-600">
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

function RenameModuleModal({ courseId, module, onClose }: { courseId: string; module: M | null; onClose: () => void }) {
  const [title, setTitle] = useState<string | null>(null);
  const { run, isPending } = useAction();
  const current = title ?? module?.title ?? "";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!module || !current.trim()) return;
    void run(async () => {
      await updateDoc(doc(db(), paths.modules(courseId), module.id), { title: current.trim().slice(0, 140) });
      setTitle(null);
      onClose();
    }, "Module renommé.");
  };
  return (
    <Modal
      open={!!module}
      onClose={() => {
        setTitle(null);
        onClose();
      }}
      title="Renommer le module"
      size="sm"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Titre" htmlFor="rename-module">
          <Input id="rename-module" value={current} onChange={(e) => setTitle(e.target.value)} maxLength={140} autoFocus required />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={isPending()}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function LessonFormModal({
  courseId,
  modules,
  lessons,
  lesson,
  defaultModuleId,
  onClose,
}: {
  courseId: string;
  modules: M[];
  lessons: L[];
  lesson: L | null;
  defaultModuleId: string;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    title: lesson?.title ?? "",
    moduleId: modules.some((m) => m.id === lesson?.moduleId) ? lesson!.moduleId : defaultModuleId,
    type: (lesson?.type ?? "video") as LessonType,
    durationMin: lesson ? String(Math.round(((lesson.durationSec || 0) / 60) * 10) / 10) : "",
    freePreview: lesson?.freePreview ?? false,
    published: lesson?.published ?? false,
    videoId: lesson?.videoId ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const { run, isPending } = useAction();
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const videos = useQuery<Video>(
    () => (form.type === "video" ? query(collection(db(), paths.videos()), where("status", "==", "ready")) : null),
    [form.type],
  );
  const sortedVideos = useMemo(() => [...videos.data].sort((a, b) => a.title.localeCompare(b.title, "fr")), [videos.data]);
  const selectedMissing = form.videoId && !videos.loading && !videos.data.some((v) => v.id === form.videoId);

  const pickVideo = (id: string) => {
    const v = videos.data.find((x) => x.id === id);
    setForm((f) => ({
      ...f,
      videoId: id,
      durationMin: v?.durationSec ? String(Math.round((v.durationSec / 60) * 10) / 10) : f.durationMin,
      title: f.title || v?.title || "",
    }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const title = form.title.trim();
    if (title.length < 2 || title.length > 140) return setError("Le titre doit contenir entre 2 et 140 caractères.");
    if (!form.moduleId) return setError("Choisissez un module.");
    const minutes = Number(form.durationMin.replace(",", ".") || 0);
    if (!Number.isFinite(minutes) || minutes < 0 || minutes > 600) return setError("Durée invalide (en minutes).");
    if (form.type === "video" && form.published && !form.videoId) return setError("Une leçon vidéo publiée doit être associée à une vidéo prête.");

    const id = lesson?.id ?? doc(collection(db(), paths.lessons(courseId))).id;
    const sameModule = lesson && lesson.moduleId === form.moduleId;
    const order = sameModule ? lesson.order : lessons.filter((l) => l.moduleId === form.moduleId && l.id !== id).length;
    const next: L = {
      id,
      moduleId: form.moduleId,
      title,
      order,
      type: form.type,
      durationSec: Math.round(minutes * 60),
      freePreview: form.freePreview,
      published: form.published,
      videoId: form.type === "video" ? form.videoId || undefined : undefined,
    };
    // Changement de module : on renumérote l'ancien module pour éviter les trous.
    const upsert: L[] = [next];
    if (lesson && !sameModule) {
      upsert.push(...renumber(lessons.filter((l) => l.moduleId === lesson.moduleId && l.id !== id).sort((a, b) => a.order - b.order)));
    }
    void run(async () => {
      await commitLessonChanges(courseId, lessons, { upsert });
      onClose();
    }, lesson ? "Leçon enregistrée." : "Leçon ajoutée.");
  };

  return (
    <Modal open onClose={onClose} title={lesson ? "Modifier la leçon" : "Nouvelle leçon"} size="lg">
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Titre" htmlFor="l-title">
          <Input id="l-title" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={140} required autoFocus />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Module" htmlFor="l-module">
            <Select id="l-module" value={form.moduleId} onChange={(e) => set("moduleId", e.target.value)}>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Type" htmlFor="l-type">
            <Select id="l-type" value={form.type} onChange={(e) => set("type", e.target.value as LessonType)}>
              {(Object.keys(LESSON_TYPE_LABELS) as LessonType[]).map((t) => (
                <option key={t} value={t}>
                  {LESSON_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Durée (minutes)" htmlFor="l-duration">
            <Input id="l-duration" inputMode="decimal" value={form.durationMin} onChange={(e) => set("durationMin", e.target.value)} placeholder="ex. 12,5" />
          </Field>
        </div>

        {form.type === "video" && (
          <Field
            label="Vidéo"
            htmlFor="l-video"
            hint={videos.loading ? "Chargement des vidéos…" : sortedVideos.length ? "Seules les vidéos encodées (statut « Prête ») sont proposées. La durée est remplie automatiquement." : "Aucune vidéo prête : envoyez-en une depuis l'onglet Vidéos."}
          >
            <Select id="l-video" value={form.videoId} onChange={(e) => pickVideo(e.target.value)}>
              <option value="">— Choisir une vidéo —</option>
              {selectedMissing && <option value={form.videoId}>Vidéo indisponible ({form.videoId})</option>}
              {sortedVideos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                  {v.durationSec ? ` — ${formatDuration(v.durationSec)}` : ""}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <div className="flex flex-wrap gap-6">
          <Toggle label="Aperçu gratuit" description="Accessible à tout compte connecté, sans achat." checked={form.freePreview} onChange={(v) => set("freePreview", v)} />
          <Toggle label="Publiée" description="Visible dans le plan de cours." checked={form.published} onChange={(v) => set("published", v)} />
        </div>

        <div className="flex justify-end gap-2 border-t border-ink-100 pt-4">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={isPending()}>
            {lesson ? "Enregistrer" : "Ajouter la leçon"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
