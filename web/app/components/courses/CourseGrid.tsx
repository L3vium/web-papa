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
import { LEVEL_LABEL } from "~/components/app/CourseVisuals";
import { setEditMode } from "~/components/edit/mode";
import { cx } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { DOMAIN_TONE, domainName, formatTotal, type CourseSummary } from "~/lib/courses";
import { db } from "~/lib/firebase";

const STATUS_LABEL: Record<string, string> = { draft: "Brouillon", hidden: "Masquée", archived: "Archivée" };

export function CourseCard({ course, index, admin, onMove }: { course: CourseSummary; index: number; admin?: boolean; onMove?: (dir: -1 | 1) => void }) {
  const tone = course.domain ? DOMAIN_TONE[course.domain] : DOMAIN_TONE.risques;
  return (
    <div className="group relative">
      <Link
        to={`/formations/${course.slug}`}
        className="flex h-full flex-col overflow-hidden rounded-2xl bg-panel ring-1 ring-line transition hover:-translate-y-0.5 hover:ring-white/20"
      >
        <div className={cx("relative h-32 bg-gradient-to-br to-transparent p-5", tone.glow)}>
          <span className={cx("rounded-full px-2.5 py-1 text-xs font-semibold", tone.bg, tone.text)}>{domainName(course.domain) || "Formation"}</span>
          <span aria-hidden className="absolute right-5 bottom-2 text-6xl font-black tracking-tighter text-white/[0.06]">
            {String(index + 1).padStart(2, "0")}
          </span>
        </div>
        <div className="flex flex-1 flex-col p-5 pt-4">
          <h3 className="text-lg leading-snug font-bold tracking-tight text-fg">{course.title}</h3>
          {course.subtitle && <p className="mt-2 line-clamp-2 text-sm text-mute">{course.subtitle}</p>}
          <p className="mt-auto pt-5 text-xs text-mute">
            {course.lessonCount} leçons
            {course.totalDurationSec > 0 && ` · ${formatTotal(course.totalDurationSec)}`} · {LEVEL_LABEL[course.level] ?? course.level}
          </p>
        </div>
      </Link>
      {admin && STATUS_LABEL[course.status] && (
        <span className="pointer-events-none absolute top-4 right-4 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent">
          {STATUS_LABEL[course.status]}
        </span>
      )}
      {admin && onMove && (
        <div className="absolute right-3 bottom-3 flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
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
        className="flex min-h-64 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-mute transition hover:border-accent hover:text-accent"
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
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {courses.map((c, i) => (
          <li key={c.slug}>
            <CourseCard course={c} index={i} admin={adminView} onMove={editing ? (dir) => void move(i, dir) : undefined} />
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
