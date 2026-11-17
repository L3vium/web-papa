import { collection, orderBy, query } from "firebase/firestore";
import { ExternalLink, PencilLine } from "lucide-react";
import { useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { setEditMode } from "~/components/edit/mode";
import { paths, type Course, type CourseModule, type Lesson } from "@shared/models";
import { errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useDocument, useQuery, type WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, Badge, ButtonLink, EmptyState, formatDuration, Select, Spinner } from "~/components/ui";
import { PageHeader, Tabs } from "~/components/admin/ui";
import { CourseInfoForm } from "~/components/admin/course/CourseInfoForm";
import { CurriculumEditor } from "~/components/admin/course/CurriculumEditor";
import { LessonContentEditor } from "~/components/admin/course/LessonContentEditor";
import { QuizEditor } from "~/components/admin/course/QuizEditor";
import { COURSE_STATUS_LABELS, LESSON_TYPE_LABELS } from "~/components/admin/course/labels";

export const meta = () => privateMeta("Administration");

type Tab = "infos" | "programme" | "contenu" | "quiz";
const TABS: Tab[] = ["infos", "programme", "contenu", "quiz"];

export default function AdminCourseEditor() {
  const { courseId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.includes(params.get("onglet") as Tab) ? params.get("onglet") : "infos") as Tab;
  const lessonParam = params.get("lecon");

  const course = useDocument<Course>(paths.course(courseId));
  const modules = useQuery<CourseModule>(() => query(collection(db(), paths.modules(courseId)), orderBy("order")), [courseId]);
  const lessons = useQuery<Lesson>(() => query(collection(db(), paths.lessons(courseId)), orderBy("order")), [courseId]);

  /** Leçons triées selon le plan (module puis ordre). */
  const ordered = useMemo(() => {
    const rank = new Map(modules.data.map((m, i) => [m.id, i]));
    return [...lessons.data].sort((a, b) => (rank.get(a.moduleId) ?? 999) - (rank.get(b.moduleId) ?? 999) || a.order - b.order);
  }, [modules.data, lessons.data]);
  // Phase 3 — exercices : les exercices de fin de vidéo (hasExercise) s'éditent comme des quiz.
  const quizLessons = ordered.filter((l) => l.type === "quiz" || l.hasExercise === true);

  const go = (next: Tab, lessonId?: string | null) => {
    const p = new URLSearchParams();
    p.set("onglet", next);
    if (lessonId) p.set("lecon", lessonId);
    setParams(p, { replace: false });
  };

  if (course.loading) return <Spinner />;
  if (course.error) return <Alert tone="error">{errorMessage(course.error)}</Alert>;
  if (!course.data)
    return <EmptyState title="Formation introuvable" action={<ButtonLink to="/admin/formations" variant="secondary">Retour aux formations</ButtonLink>} />;

  const c = course.data;
  const contentLesson = ordered.find((l) => l.id === lessonParam) ?? ordered[0];
  const quizLesson = quizLessons.find((l) => l.id === lessonParam) ?? quizLessons[0];

  return (
    <>
      <PageHeader
        back={{ to: "/admin/formations", label: "Formations" }}
        title={c.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={COURSE_STATUS_LABELS[c.status]?.tone ?? "neutral"}>{COURSE_STATUS_LABELS[c.status]?.label ?? c.status}</Badge>
            <span>
              {c.lessonCount ?? 0} leçon{(c.lessonCount ?? 0) > 1 ? "s" : ""} publiée{(c.lessonCount ?? 0) > 1 ? "s" : ""} · {formatDuration(c.totalDurationSec ?? 0)}
            </span>
          </span>
        }
        actions={
          <span className="flex flex-wrap items-center gap-4">
            {/* Phase 2 — éditeur : édition sur la page réelle (ce formulaire reste le point d'entrée de secours). */}
            <Link to={`/app/formations/${c.id}`} onClick={() => setEditMode({ editing: true })} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gold-600 hover:underline">
              <PencilLine className="size-3.5" aria-hidden /> Modifier sur la page
            </Link>
            <a href={`/formations/${c.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline">
              Voir la fiche <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </span>
        }
      />

      <Tabs<Tab>
        label="Sections de la formation"
        value={tab}
        onChange={(t) => go(t, t === "contenu" ? contentLesson?.id : t === "quiz" ? quizLesson?.id : null)}
        tabs={[
          { id: "infos", label: "Informations" },
          { id: "programme", label: "Programme", badge: <Badge>{lessons.data.length}</Badge> },
          { id: "contenu", label: "Contenus" },
          { id: "quiz", label: "Quiz", badge: <Badge>{quizLessons.length}</Badge> },
        ]}
      />

      {tab === "infos" && <CourseInfoForm key={c.id} course={c} />}

      {tab === "programme" &&
        (modules.loading || lessons.loading ? (
          <Spinner />
        ) : (
          <CurriculumEditor
            courseId={courseId}
            modules={modules.data}
            lessons={lessons.data}
            onOpenContent={(id) => go("contenu", id)}
            onOpenQuiz={(id) => go("quiz", id)}
          />
        ))}

      {tab === "contenu" &&
        (ordered.length === 0 ? (
          <EmptyState title="Aucune leçon" description="Ajoutez des leçons dans l'onglet Programme." />
        ) : (
          <>
            <LessonPicker lessons={ordered} modules={modules.data} value={contentLesson!.id} onChange={(id) => go("contenu", id)} />
            <LessonContentEditor key={contentLesson!.id} courseId={courseId} lessonId={contentLesson!.id} lessonTitle={contentLesson!.title} />
          </>
        ))}

      {tab === "quiz" &&
        (quizLessons.length === 0 ? (
          <EmptyState title="Aucune leçon de type quiz" description="Créez une leçon de type « Quiz » dans l'onglet Programme pour éditer ses questions." />
        ) : (
          <>
            <LessonPicker lessons={quizLessons} modules={modules.data} value={quizLesson!.id} onChange={(id) => go("quiz", id)} />
            <QuizEditor key={quizLesson!.id} courseId={courseId} lessonId={quizLesson!.id} lessonTitle={quizLesson!.title} />
          </>
        ))}
    </>
  );
}

function LessonPicker({
  lessons,
  modules,
  value,
  onChange,
}: {
  lessons: WithId<Lesson>[];
  modules: WithId<CourseModule>[];
  value: string;
  onChange: (id: string) => void;
}) {
  const groups = [
    ...modules.map((m) => ({ id: m.id, title: m.title, items: lessons.filter((l) => l.moduleId === m.id) })),
    { id: "_", title: "Sans module", items: lessons.filter((l) => !modules.some((m) => m.id === l.moduleId)) },
  ].filter((g) => g.items.length);
  return (
    <div className="mb-4 max-w-xl">
      <label htmlFor="lesson-picker" className="mb-1.5 block text-sm font-medium text-ink-800">
        Leçon
      </label>
      <Select id="lesson-picker" value={value} onChange={(e) => onChange(e.target.value)}>
        {groups.map((g) => (
          <optgroup key={g.id} label={g.title}>
            {g.items.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title} ({LESSON_TYPE_LABELS[l.type]}
                {l.published ? "" : ", brouillon"})
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
    </div>
  );
}
