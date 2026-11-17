import { collection, doc, getDoc, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { METIERS } from "@shared/catalog";
import { COURSE_STATUSES, paths, type Course, type CourseStatus } from "@shared/models";
import { errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useQuery, type WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, Button, EmptyState, Field, formatDuration, Input, Select, Spinner } from "~/components/ui";
import { IconButton, Modal, PageHeader, Section, slugify, SLUG_RE, table, useAction } from "~/components/admin/ui";
import { COURSE_STATUS_LABELS, LEVEL_LABELS, metierName } from "~/components/admin/course/labels";

export const meta = () => privateMeta("Administration");

export default function AdminCourses() {
  const courses = useQuery<Course>(() => query(collection(db(), paths.courses()), orderBy("order")), []);
  const [creating, setCreating] = useState(false);
  const { run, isPending } = useAction();

  const setStatus = (c: WithId<Course>, status: CourseStatus) =>
    run(
      () => updateDoc(doc(db(), paths.course(c.id)), { status, updatedAt: serverTimestamp() }),
      `Statut : ${COURSE_STATUS_LABELS[status].label.toLowerCase()}.`,
      `status-${c.id}`,
    );

  /** Échange avec la voisine puis renumérote 0..n (corrige d'éventuels doublons d'ordre). */
  const move = (index: number, dir: -1 | 1) =>
    run(async () => {
      const list = [...courses.data];
      const j = index + dir;
      if (j < 0 || j >= list.length) return;
      [list[index], list[j]] = [list[j], list[index]];
      const batch = writeBatch(db());
      list.forEach((c, i) => {
        if (c.order !== i) batch.update(doc(db(), paths.course(c.id)), { order: i });
      });
      await batch.commit();
    }, undefined, "move");

  return (
    <>
      <PageHeader
        title="Formations"
        description="Catalogue, publication et ordre d'affichage. Cliquez sur une formation pour éditer son programme, ses contenus et ses quiz."
        actions={
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden /> Nouvelle formation
          </Button>
        }
      />

      <Section title={`${courses.data.length} formation${courses.data.length > 1 ? "s" : ""}`}>
        {courses.loading ? (
          <Spinner />
        ) : courses.error ? (
          <Alert tone="error">{errorMessage(courses.error)}</Alert>
        ) : courses.data.length === 0 ? (
          <EmptyState title="Aucune formation" description="Créez votre première formation pour commencer." />
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>Ordre</th>
                  <th className={table.th}>Formation</th>
                  <th className={table.th}>Métier · niveau</th>
                  <th className={`${table.th} text-right`}>Leçons</th>
                  <th className={`${table.th} text-right`}>Durée</th>
                  <th className={table.th}>Publication</th>
                  <th className={table.th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {courses.data.map((c, i) => (
                  <tr key={c.id}>
                    <td className={table.td}>
                      <div className="flex">
                        <IconButton label="Monter" onClick={() => move(i, -1)} disabled={i === 0 || isPending("move")}>
                          <ArrowUp className="size-4" />
                        </IconButton>
                        <IconButton label="Descendre" onClick={() => move(i, 1)} disabled={i === courses.data.length - 1 || isPending("move")}>
                          <ArrowDown className="size-4" />
                        </IconButton>
                      </div>
                    </td>
                    <td className={table.td}>
                      <Link to={`/admin/formations/${c.id}`} className="font-medium text-ink-900 hover:text-brand-700">
                        {c.title}
                      </Link>
                      <p className="font-mono text-xs text-ink-500">/{c.slug}</p>
                    </td>
                    <td className={`${table.td} text-ink-600`}>
                      {metierName(c.metier)} · {LEVEL_LABELS[c.level] ?? c.level}
                    </td>
                    <td className={`${table.td} text-right tabular-nums`}>{c.lessonCount ?? 0}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{formatDuration(c.totalDurationSec ?? 0)}</td>
                    <td className={table.td}>
                      <Select
                        aria-label={`Statut de « ${c.title} »`}
                        value={c.status}
                        onChange={(e) => setStatus(c, e.target.value as CourseStatus)}
                        disabled={isPending(`status-${c.id}`)}
                        className="w-40"
                      >
                        {COURSE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {COURSE_STATUS_LABELS[st].label}
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className={`${table.td} text-right`}>
                      <Link to={`/admin/formations/${c.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
                        <Pencil className="size-3.5" aria-hidden /> Éditer
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <CreateCourseModal open={creating} onClose={() => setCreating(false)} nextOrder={courses.data.length} />
    </>
  );
}

function CreateCourseModal({ open, onClose, nextOrder }: { open: boolean; onClose: () => void; nextOrder: number }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const effectiveSlug = slugTouched ? slug : slugify(title);
  const slugError = effectiveSlug && !SLUG_RE.test(effectiveSlug) ? "Lettres minuscules, chiffres et tirets uniquement." : undefined;

  const reset = () => {
    setTitle("");
    setSlug("");
    setSlugTouched(false);
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const t = title.trim();
    if (t.length < 3 || t.length > 140) return setError("Le titre doit contenir entre 3 et 140 caractères.");
    if (!effectiveSlug || slugError) return setError("L'identifiant d'URL est invalide.");
    setPending(true);
    try {
      const ref = doc(db(), paths.course(effectiveSlug));
      if ((await getDoc(ref)).exists()) {
        setError("Une formation utilise déjà cet identifiant d'URL.");
        return;
      }
      await setDoc(ref, {
        slug: effectiveSlug,
        title: t,
        subtitle: "",
        description: "",
        metier: METIERS[0]?.slug ?? "",
        level: "debutant",
        status: "draft",
        order: nextOrder,
        lessonCount: 0,
        totalDurationSec: 0,
        updatedAt: serverTimestamp(),
      });
      reset();
      onClose();
      navigate(`/admin/formations/${effectiveSlug}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title="Nouvelle formation"
      description="Elle sera créée en brouillon : vous pourrez compléter ses informations et son programme avant de la publier."
    >
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Titre" htmlFor="new-course-title">
          <Input id="new-course-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required autoFocus />
        </Field>
        <Field label="Identifiant d'URL" htmlFor="new-course-slug" hint={`/formations/${effectiveSlug || "…"} — non modifiable ensuite.`} error={slugError}>
          <Input
            id="new-course-slug"
            value={effectiveSlug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
            maxLength={80}
            className="font-mono"
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="submit" loading={pending}>
            Créer la formation
          </Button>
        </div>
      </form>
    </Modal>
  );
}
