/**
 * Actions de la formation dans la barre d'édition flottante (page /formations/:slug, mode édition) :
 * statut (brouillon / au catalogue / masquée), pôle, niveau, suppression complète.
 * Écriture directe dans Firestore via la session d'édition ; la suppression efface aussi les sous-collections.
 */
import { collection, deleteDoc, doc, getDocs, writeBatch } from "firebase/firestore";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { COURSE_DOMAINS, paths, type Course, type CourseDomain, type CourseLevel, type CourseStatus } from "@shared/models";
import { COURSE_DOMAIN_LABELS, COURSE_STATUS_LABELS } from "~/components/admin/course/labels";
import { useConfirm, useToast } from "~/components/admin/ui";
import { LEVEL_LABEL } from "~/components/app/CourseVisuals";
import { db } from "~/lib/firebase";
import type { WithId } from "~/lib/firestore-hooks";
import { useRequiredEditSession } from "./session";

const STATUSES: CourseStatus[] = ["draft", "published", "hidden"];
const LEVELS: CourseLevel[] = ["debutant", "intermediaire", "avance"];
const SUBCOLLECTIONS = ["modules", "lessons", "content", "quizzes", "quizAnswers", "drafts"] as const;

const selectClass = "rounded-full bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white outline-none hover:bg-white/15 [&>option]:text-ink-900";

async function deleteCourse(courseId: string) {
  const fs = db();
  const refs = [];
  for (const sub of SUBCOLLECTIONS) refs.push(...(await getDocs(collection(fs, `${paths.course(courseId)}/${sub}`))).docs.map((d) => d.ref));
  for (const deck of (await getDocs(collection(fs, `${paths.course(courseId)}/decks`))).docs) {
    refs.push(...(await getDocs(collection(fs, paths.slides(courseId, deck.id)))).docs.map((d) => d.ref));
    refs.push(...(await getDocs(collection(fs, paths.deckAssets(courseId, deck.id)))).docs.map((d) => d.ref));
    refs.push(deck.ref);
  }
  for (let i = 0; i < refs.length; i += 400) {
    const b = writeBatch(fs);
    refs.slice(i, i + 400).forEach((r) => b.delete(r));
    await b.commit();
  }
  await deleteDoc(doc(fs, paths.course(courseId)));
}

export default function CourseAdminActions({ course }: { course: WithId<Course> }) {
  const session = useRequiredEditSession();
  const confirm = useConfirm();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const save = async (data: Partial<Course>, done: string) => {
    try {
      await session.commit([{ target: "course", op: "merge", data }]);
      toast.success(done);
    } catch (err) {
      toast.error(err);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Supprimer « ${course.title} » ?`,
      message: "La formation, ses leçons, ses supports et ses textes sont effacés définitivement. Les vidéos YouTube ne sont pas touchées.",
      confirmLabel: "Supprimer définitivement",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteCourse(course.id);
      toast.success("Formation supprimée.");
      navigate("/formations");
    } catch (err) {
      toast.error(err);
      setBusy(false);
    }
  };

  return (
    <div className="flex shrink-0 items-center gap-1">
      <label className="sr-only" htmlFor="course-status">
        Statut
      </label>
      <select
        id="course-status"
        className={selectClass}
        value={course.status}
        onChange={(e) => void save({ status: e.target.value as CourseStatus }, "Statut enregistré.")}
        title={COURSE_STATUS_LABELS[course.status]?.hint}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {COURSE_STATUS_LABELS[s].label}
          </option>
        ))}
      </select>
      <label className="sr-only" htmlFor="course-domain">
        Pôle
      </label>
      <select id="course-domain" className={selectClass} value={course.domain ?? "risques"} onChange={(e) => void save({ domain: e.target.value as CourseDomain }, "Pôle enregistré.")}>
        {COURSE_DOMAINS.map((d) => (
          <option key={d} value={d}>
            {COURSE_DOMAIN_LABELS[d]}
          </option>
        ))}
      </select>
      <label className="sr-only" htmlFor="course-level">
        Niveau
      </label>
      <select id="course-level" className={selectClass} value={course.level} onChange={(e) => void save({ level: e.target.value as CourseLevel }, "Niveau enregistré.")}>
        {LEVELS.map((l) => (
          <option key={l} value={l}>
            {LEVEL_LABEL[l]}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => void remove()}
        disabled={busy}
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-500/15 disabled:opacity-50"
        title="Supprimer la formation"
      >
        <Trash2 className="size-3.5" aria-hidden />
        <span className="hidden lg:inline">Supprimer</span>
      </button>
    </div>
  );
}
