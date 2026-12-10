/**
 * Grille des formations (accueil, /formations).
 * Admin en mode édition : statut visible sur chaque carte, flèches pour réordonner, carte « Nouvelle formation ».
 * Toutes les écritures vont directement dans Firestore (règles : admin uniquement).
 */
import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { paths } from "@shared/models";
import { setEditMode } from "~/components/edit/mode";
import { cx } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { formatTotal, type CourseSummary } from "~/lib/courses";
import { CourseScreen, courseLook } from "./CourseArt";
import { db } from "~/lib/firebase";

const STATUS_LABEL: Record<string, string> = { draft: "Brouillon", hidden: "Masquée", archived: "Archivée" };

/** « Titre : précision » → titre en capitales, précision en petit (le titre complet reste dans le h3). */
export function splitTitle(title: string): [string, string] {
  const i = title.indexOf(" : ");
  return i > 0 ? [title.slice(0, i), title.slice(i + 3)] : [title, ""];
}

export function CourseCard({ course, admin, onMove }: { course: CourseSummary; admin?: boolean; onMove?: (dir: -1 | 1) => void }) {
  const look = courseLook(course.slug, course.domain);
  const [main, rest] = splitTitle(course.title);
  return (
    <div className="group relative h-full">
      <Link
        to={`/formations/${course.slug}`}
        style={{ backgroundColor: look.bg, color: look.fg }}
        className="flex h-full flex-col rounded-2xl p-3 pb-5 shadow-[0_8px_0_0_rgba(0,0,0,0.55)] transition group-hover:-translate-y-1 group-hover:shadow-[0_12px_0_0_rgba(0,0,0,0.55)]"
      >
        <CourseScreen slug={course.slug} domain={course.domain} />
        <h3 className="mt-4 px-2 text-xl leading-tight font-black tracking-tight uppercase">
          {main}
          {rest && <span className="mt-1 block text-sm font-semibold tracking-normal normal-case opacity-75">{rest}</span>}
        </h3>
        <p className="mt-auto px-2 pt-3 text-xs font-semibold opacity-70">
          {course.lessonCount} leçons{course.totalDurationSec > 0 && ` · ${formatTotal(course.totalDurationSec)}`}
        </p>
      </Link>
      {admin && STATUS_LABEL[course.status] && (
        <span className="pointer-events-none absolute top-5 left-5 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-canvas">
          {STATUS_LABEL[course.status]}
        </span>
      )}
      {admin && onMove && (
        <div className="absolute top-5 right-5 flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          <button type="button" onClick={() => onMove(-1)} className="rounded-md bg-panel-2 p-1.5 text-mute ring-1 ring-line hover:text-fg" title="Avancer">
            <ArrowLeft className="size-4" aria-hidden />
            <span className="sr-only">Déplacer avant</span>
          </button>
          <button type="button" onClick={() => onMove(1)} className="rounded-md bg-panel-2 p-1.5 text-mute ring-1 ring-line hover:text-fg" title="Reculer">
            <ArrowRight className="size-4" aria-hidden />
            <span className="sr-only">Déplacer après</span>
          </button>
        </div>
      )}
    </div>
  );
}

const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

function NewCourseCard({ nextOrder }: { nextOrder: number }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const create = async () => {
    const t = title.trim();
    const base = slugify(t);
    if (!t || !base) return setError("Donnez un titre à la formation.");
    setBusy(true);
    setError(null);
    try {
      let slug = base;
      for (let i = 2; (await getDoc(doc(db(), paths.course(slug)))).exists(); i++) slug = `${base}-${i}`;
      await setDoc(doc(db(), paths.course(slug)), {
        slug,
        title: t.slice(0, 140),
        subtitle: "",
        description: "",
        metier: "",
        domain: "risques",
        competencies: [],
        level: "debutant",
        status: "draft",
        order: nextOrder,
        lessonCount: 0,
        totalDurationSec: 0,
        updatedAt: serverTimestamp(),
      });
      setEditMode({ editing: true });
      navigate(`/formations/${slug}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-full min-h-64 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-mute/40 text-mute transition hover:border-accent hover:text-accent"
      >
        <Plus className="size-6" aria-hidden />
        <span className="font-semibold">Nouvelle formation</span>
      </button>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
      className="flex min-h-64 flex-col justify-center gap-3 rounded-2xl border border-dashed border-accent p-5"
    >
      <label className="text-sm font-semibold text-fg" htmlFor="new-course-title">
        Titre de la nouvelle formation
      </label>
      <input
        id="new-course-title"
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={140}
        className="rounded-lg bg-panel-2 px-3 py-2 text-fg ring-1 ring-line outline-none focus:ring-accent"
        placeholder="ex. Risque de taux"
      />
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-canvas hover:bg-accent-strong disabled:opacity-60">
          {busy ? "Création…" : "Créer (brouillon)"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-3 py-1.5 text-sm text-mute hover:text-fg">
          Annuler
        </button>
      </div>
    </form>
  );
}

export function CourseGrid({ courses, adminView, editing }: { courses: CourseSummary[]; adminView: boolean; editing: boolean }) {
  const [moveError, setMoveError] = useState<string | null>(null);
  // Réordonner : on renumérote toute la liste (les ordres du catalogue peuvent avoir des trous ou des doublons).
  const move = async (from: number, dir: -1 | 1) => {
    const to = from + dir;
    if (to < 0 || to >= courses.length) return;
    const next = [...courses];
    [next[from], next[to]] = [next[to]!, next[from]!];
    const batch = writeBatch(db());
    next.forEach((c, i) => c.order !== i && batch.set(doc(db(), paths.course(c.slug)), { order: i }, { merge: true }));
    try {
      await batch.commit();
      setMoveError(null);
    } catch (err) {
      setMoveError(errorMessage(err));
    }
  };
  return (
    <>
      {moveError && <p className="mb-4 text-sm text-red-400">{moveError}</p>}
      <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {courses.map((c, i) => (
          <li key={c.slug}>
            <CourseCard course={c} admin={adminView} onMove={editing ? (dir) => void move(i, dir) : undefined} />
          </li>
        ))}
        {editing && (
          <li>
            <NewCourseCard nextOrder={courses.length} />
          </li>
        )}
      </ul>
    </>
  );
}
