/**
 * Phase 2 — éditeur : points d'entrée légers de l'édition sur la page.
 * Seuls ce fichier, mode.ts, session.tsx et view.ts font partie du bundle apprenant ; les composants d'édition
 * (barre, textes modifiables, programme, éditeur de slides, PPTX…) sont chargés à la demande, pour les admins.
 */
import { lazy, Suspense, type ElementType, type ReactNode } from "react";
import { Markdown } from "~/components/Markdown";
import type { EditableMarkdownProps, EditableTextProps } from "./Editable";
import { useEditSession } from "./session";

export { setEditMode, useEditMode, useStaffView, type EditModeState } from "./mode";
export { EditSessionProvider, useEditSession, useRequiredEditSession, useCourseDrafts, type EditOp, type EditSession } from "./session";
export { editGroups, useCourseView } from "./view";
export type { LessonTool } from "./lesson/LessonEditTools";

const EditableTextImpl = lazy(() => import("./Editable").then((m) => ({ default: m.EditableTextImpl })));
const EditableMarkdownImpl = lazy(() => import("./Editable").then((m) => ({ default: m.EditableMarkdownImpl })));
export const LazyEditBar = lazy(() => import("./EditBar"));
export const LazyCurriculumBoard = lazy(() => import("./CurriculumBoard"));
export const LazyCourseAdminActions = lazy(() => import("./CourseAdminActions"));
const tools = () => import("./lesson/LessonEditTools");
export const LazyLessonToolbar = lazy(() => tools().then((m) => ({ default: m.LessonToolbar })));
export const LazyLessonOverlays = lazy(() => tools().then((m) => ({ default: m.LessonOverlays })));
export const LazyLessonSync = lazy(() => tools().then((m) => ({ default: m.LessonSync })));

/** Texte brut modifiable en place en mode édition ; texte simple sinon. */
export function EditableText({ as: As = "span", className, value, ...rest }: EditableTextProps & { as?: ElementType }) {
  const session = useEditSession();
  const plain = <As className={className}>{value}</As>;
  if (!session) return plain;
  return (
    <Suspense fallback={plain}>
      <EditableTextImpl as={As} className={className} value={value} {...rest} />
    </Suspense>
  );
}

/** Markdown modifiable en place en mode édition ; rendu Markdown (ou `children`) sinon. */
export function EditableMarkdown(props: EditableMarkdownProps & { fallback?: ReactNode }) {
  const session = useEditSession();
  const view = props.children ?? (props.value.trim() ? <Markdown>{props.value}</Markdown> : null);
  if (!session) return <>{props.fallback ?? view}</>;
  return (
    <Suspense fallback={view}>
      <EditableMarkdownImpl {...props} />
    </Suspense>
  );
}
