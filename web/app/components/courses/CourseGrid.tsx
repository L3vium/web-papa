/**
 * Grille des formations (accueil, /formations).
 * Admin en mode édition : statut visible sur chaque carte, flèches pour réordonner, carte « Nouvelle formation ».
 * Toutes les écritures vont directement dans Firestore (règles : admin uniquement).
 */
import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { Archive, ArrowLeft, ArrowRight, Check, Clock, Eye, EyeOff, PencilLine, PlayCircle, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { paths } from "@shared/models";
import { deleteCourse } from "~/components/edit/deleteCourse";
import { setEditMode } from "~/components/edit/mode";
import { cx } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { formatTotal, type CourseSummary } from "~/lib/courses";
import { CourseScreen, courseLook } from "./CourseArt";
import { db } from "~/lib/firebase";

/** Statut d'une formation pour l'admin : icône + infobulle (aucun texte affiché). */
const STATUS_ICON: Record<string, { icon: typeof EyeOff; label: string }> = {
  draft: { icon: PencilLine, label: "Brouillon (invisible des visiteurs)" },
  hidden: { icon: EyeOff, label: "Masquée du catalogue (lien direct seulement)" },
  archived: { icon: Archive, label: "Archivée" },
};

/** « Titre : précision » → titre en capitales, précision en petit (le titre complet reste dans le h3). */
export function splitTitle(title: string): [string, string] {
  const i = title.indexOf(" : ");
  return i > 0 ? [title.slice(0, i), title.slice(i + 3)] : [title, ""];
}

/** Nombre de leçons et durée totale, en icônes. */
export function CourseStats({ lessons, seconds, className }: { lessons: number; seconds: number; className?: string }) {
  return (
    <p className={cx("flex items-center gap-4 text-xs font-semibold", className)}>
      <span className="inline-flex items-center gap-1.5" title={`${lessons} leçons`}>
        <PlayCircle aria-hidden className="size-4" />
        {lessons}
        <span className="sr-only"> leçons</span>
      </span>
      {seconds > 0 && (
        <span className="inline-flex items-center gap-1.5" title="Durée totale">
          <Clock aria-hidden className="size-4" />
          {formatTotal(seconds)}
        </span>
      )}
    </p>
  );
}

const toolBtn = "flex size-8 items-center justify-center rounded-full bg-canvas/85 text-fg backdrop-blur transition hover:bg-canvas disabled:opacity-50";

/** Barre d'outils admin d'une carte (mode édition) : déplacer, masquer / afficher, supprimer (2 clics). */
function CardTools({ course, onMove }: { course: CourseSummary; onMove?: (dir: -1 | 1) => void }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 6000);
    return () => window.clearTimeout(t);
  }, [armed]);
  const visible = course.status === "published";
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const toggle = () => run(() => setDoc(doc(db(), paths.course(course.slug)), { status: visible ? "hidden" : "published", updatedAt: serverTimestamp() }, { merge: true }));
  const remove = () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    void run(() => deleteCourse(course.slug));
  };
  return (
    <div className="absolute top-5 right-5 flex flex-col items-end gap-1">
      <div className="flex gap-1">
        {onMove && (
          <>
            <button type="button" onClick={() => onMove(-1)} className={toolBtn} title="Avancer">
              <ArrowLeft className="size-4" aria-hidden />
              <span className="sr-only">Déplacer avant</span>
            </button>
            <button type="button" onClick={() => onMove(1)} className={toolBtn} title="Reculer">
              <ArrowRight className="size-4" aria-hidden />
              <span className="sr-only">Déplacer après</span>
            </button>
          </>
        )}
        <button type="button" onClick={() => void toggle()} disabled={busy} className={toolBtn} title={visible ? "Masquer du catalogue" : "Afficher au catalogue"} aria-pressed={!visible}>
          {visible ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
          <span className="sr-only">{visible ? "Masquer" : "Afficher"}</span>
        </button>
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          className={cx(toolBtn, armed && "bg-red-500 text-white hover:bg-red-600")}
          title={armed ? "Cliquer encore pour supprimer définitivement" : "Supprimer la formation"}
        >
          {armed ? <Check className="size-4" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
          <span className="sr-only">{armed ? "Confirmer la suppression" : "Supprimer"}</span>
        </button>
      </div>
      {error && <p className="max-w-48 rounded-lg bg-red-500 px-2 py-1 text-xs text-white">{error}</p>}
    </div>
  );
}

export function CourseCard({ course, admin, onMove }: { course: CourseSummary; admin?: boolean; onMove?: (dir: -1 | 1) => void }) {
  const look = courseLook(course.slug, course.domain);
  const [main, rest] = splitTitle(course.title);
  const status = admin ? STATUS_ICON[course.status] : undefined;
  return (
    <div className="group relative h-full">
      <Link
        to={`/formations/${course.slug}`}
        style={{ backgroundColor: look.bg, color: look.fg }}
        className={cx(
          "flex h-full flex-col rounded-2xl p-3 pb-5 transition duration-200 group-hover:-translate-y-1 group-hover:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)]",
          status && "opacity-55",
        )}
      >
        <CourseScreen slug={course.slug} domain={course.domain} />
        <h3 className="mt-4 px-2 text-xl leading-tight font-black tracking-tight uppercase">
          {main}
          {rest && <span className="mt-1 block text-sm font-semibold tracking-normal normal-case opacity-75">{rest}</span>}
        </h3>
        <CourseStats lessons={course.lessonCount} seconds={course.totalDurationSec} className="mt-auto px-2 pt-3 opacity-70" />
      </Link>
      {status && (
        <span className="pointer-events-none absolute top-5 left-5 flex size-8 items-center justify-center rounded-full bg-accent text-canvas" title={status.label}>
          <status.icon aria-hidden className="size-4" />
          <span className="sr-only">{status.label}</span>
        </span>
      )}
      {admin && onMove && <CardTools course={course} onMove={onMove} />}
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
        title="Nouvelle formation"
        className="flex h-full min-h-64 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-mute/40 text-mute transition hover:border-accent hover:text-accent"
      >
        <Plus className="size-8" aria-hidden />
        <span className="sr-only">Nouvelle formation</span>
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
      <label className="sr-only" htmlFor="new-course-title">
        Titre de la nouvelle formation
      </label>
      <input
        id="new-course-title"
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={140}
        className="rounded-lg bg-panel-2 px-3 py-2 text-fg ring-1 ring-line outline-none focus:ring-accent"
        placeholder="Titre de la formation"
      />
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} title="Créer (brouillon)" className="flex size-9 items-center justify-center rounded-full bg-accent text-canvas hover:bg-accent-strong disabled:opacity-60">
          <Check aria-hidden className="size-4" />
          <span className="sr-only">Créer (brouillon)</span>
        </button>
        <button type="button" onClick={() => setOpen(false)} title="Annuler" className="flex size-9 items-center justify-center rounded-full text-mute hover:bg-white/5 hover:text-fg">
          <X aria-hidden className="size-4" />
          <span className="sr-only">Annuler</span>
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
