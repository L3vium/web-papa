/**
 * Édition marketing : points d'entrée légers de l'édition sur la page du site public (rendu serveur).
 *
 * Seul ce module fait partie du bundle visiteur. Pour un visiteur (et pendant le rendu serveur puis l'hydratation,
 * où l'authentification n'est pas encore connue), les composants ci-dessous rendent exactement le texte publié :
 * le HTML servi et mis en cache par le CDN est identique, sans décalage de mise en page.
 * Pour un admin + MFA, <MarketingEditorHost> (posé dans le gabarit) charge l'éditeur (./marketing/MarketingEditor)
 * à la demande après l'hydratation : barre « Mode édition », textes modifiables en place, listes et FAQ en panneau,
 * SEO, brouillons et publication.
 *
 *   <MarketingEditable pageId="home" fields={page} seo={{ title, description, path: "/" }}>
 *     <h1><PageText k="heroTitle" fallback="Titre par défaut" /></h1>
 *   </MarketingEditable>
 */
import type { CourseMarketingField } from "@shared/marketing";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { useAuth } from "~/lib/auth";
import { pageText, type PageFields, type PublicCourse } from "~/lib/marketing-data";

/** Titre et description par défaut de la page (balises meta), pour le panneau SEO. */
export interface MarketingSeo {
  title: string;
  description: string;
  path: string;
}

export interface PageTextProps {
  /** Clé du texte dans pages/{pageId}.fields. */
  k: string;
  /** Texte par défaut (affiché tant qu'aucune version n'est publiée). */
  fallback: string;
  /** Paragraphe (texte long) plutôt que titre. */
  long?: boolean;
  /** Nom accessible du champ en mode édition. */
  label?: string;
}

export interface CourseTextProps {
  field: Extract<CourseMarketingField, "promise">;
  label?: string;
}

export interface EditableBlockProps {
  /** Liste ou FAQ de la fiche formation modifiée par ce bloc. */
  field: Extract<CourseMarketingField, "outcomes" | "audience" | "prerequisites" | "faq">;
  label: string;
  children: ReactNode;
}

/** API de l'éditeur (implémentée par le chunk chargé à la demande). */
export interface MarketingEditApi {
  pageId?: string;
  fields: PageFields;
  course?: PublicCourse;
  savePage: (key: string, value: string) => Promise<void>;
  saveCourse: (field: CourseMarketingField, value: unknown) => Promise<void>;
  /** Le texte (clé de page) ou le champ de fiche a une modification en brouillon. */
  isDraft: (kind: "page" | "course", key: string) => boolean;
  /** Relaie toasts et confirmations de l'éditeur vers un composant posé dans la page. */
  bridge: (node: ReactNode) => ReactNode;
}

export interface MarketingEditTools {
  PageText: ComponentType<PageTextProps & { api: MarketingEditApi }>;
  CourseText: ComponentType<CourseTextProps & { api: MarketingEditApi }>;
  Block: ComponentType<EditableBlockProps & { api: MarketingEditApi }>;
}

/** État poussé par l'éditeur : contenu affiché (brouillons superposés) et outils, ou null (version publiée). */
export interface MarketingEditState {
  fields: PageFields;
  course?: PublicCourse;
  edit: { tools: MarketingEditTools; api: MarketingEditApi } | null;
}

export interface MarketingEditControllerProps {
  pageId?: string;
  fields: PageFields;
  course?: PublicCourse;
  seo: MarketingSeo;
  onChange: (state: MarketingEditState | null) => void;
}

type EditorModule = { MarketingEditController: ComponentType<MarketingEditControllerProps> };

/* ── Petit store (client uniquement) entre la page éditable et l'hôte de l'éditeur posé dans le gabarit ── */

interface Source {
  pageId?: string;
  fields: PageFields;
  course?: PublicCourse;
  seo: MarketingSeo;
}
interface Pushed {
  pageId?: string;
  slug?: string;
  state: MarketingEditState;
}

let source: Source | null = null;
let pushed: Pushed | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const useSource = () => useSyncExternalStore(subscribe, () => source, () => null);
const usePushed = () => useSyncExternalStore(subscribe, () => pushed, () => null);

const Ctx = createContext<MarketingEditState | null>(null);
const NO_FIELDS: PageFields = {};

/** Admin + MFA connecté (toujours faux côté serveur et pendant l'hydratation). */
function useIsStaff(): boolean {
  const { claims } = useAuth();
  return claims.admin && claims.mfa;
}

/**
 * Source éditable d'une page publique : textes de pages/{pageId} et/ou surcharges courseMarketing/{slug}.
 * Rend un seul enfant (le contenu) : même arbre, même HTML et mêmes identifiants useId qu'une page sans édition.
 * L'éditeur vit dans <MarketingEditorHost> (gabarit) : son chargement ne remonte jamais la page.
 */
export function MarketingEditable({
  pageId,
  fields = NO_FIELDS,
  course,
  seo,
  children,
}: {
  pageId?: string;
  fields?: PageFields;
  course?: PublicCourse;
  seo: MarketingSeo;
  children: ReactNode;
}) {
  const staff = useIsStaff();
  const { title, description, path } = seo;

  useEffect(() => {
    if (!staff) return;
    const mine: Source = { pageId, fields, course, seo: { title, description, path } };
    source = mine;
    emit();
    return () => {
      if (source !== mine) return;
      source = null;
      pushed = null;
      emit();
    };
  }, [staff, pageId, fields, course, title, description, path]);

  const edit = usePushed();
  const published = useMemo<MarketingEditState>(() => ({ fields, course, edit: null }), [fields, course]);
  const mine = staff && edit && edit.pageId === pageId && edit.slug === course?.slug;
  return <Ctx.Provider value={mine ? edit.state : published}>{children}</Ctx.Provider>;
}

/**
 * Hôte de l'éditeur, posé une fois dans le gabarit du site public (ne rend rien pour un visiteur).
 * Pour un admin + MFA, charge l'éditeur à la demande après l'hydratation et le branche sur la page éditable.
 */
export function MarketingEditorHost() {
  const staff = useIsStaff();
  const src = useSource();
  const [editor, setEditor] = useState<EditorModule | null>(null);

  useEffect(() => {
    if (!staff || !src || editor) return;
    let alive = true;
    import("./marketing/MarketingEditor")
      .then((m) => alive && setEditor(m))
      .catch((err: unknown) => console.error("[édition] éditeur indisponible", err));
    return () => {
      alive = false;
    };
  }, [staff, src, editor]);

  const pageId = src?.pageId;
  const slug = src?.course?.slug;
  const onChange = useCallback(
    (state: MarketingEditState | null) => {
      pushed = state ? { pageId, slug, state } : null;
      emit();
    },
    [pageId, slug],
  );

  if (!staff || !src || !editor) return null;
  return <editor.MarketingEditController key={`${pageId}|${slug}`} pageId={pageId} fields={src.fields} course={src.course} seo={src.seo} onChange={onChange} />;
}

/** Texte d'une page (pageText) : texte publié pour les visiteurs, modifiable en place en mode édition. */
export function PageText(props: PageTextProps): ReactNode {
  const s = useContext(Ctx);
  if (s?.edit) return <s.edit.tools.PageText {...props} api={s.edit.api} />;
  return pageText(s?.fields, props.k, props.fallback);
}

/** Texte de la fiche formation (promesse) : modifiable en place en mode édition. */
export function CourseText(props: CourseTextProps): ReactNode {
  const s = useContext(Ctx);
  if (s?.edit) return <s.edit.tools.CourseText {...props} api={s.edit.api} />;
  return s?.course?.[props.field] ?? null;
}

/** Bloc structuré (liste, FAQ) : rendu tel quel, avec un bouton « Modifier » en mode édition. */
export function EditableBlock(props: EditableBlockProps): ReactNode {
  const s = useContext(Ctx);
  if (s?.edit) return <s.edit.tools.Block {...props} api={s.edit.api} />;
  return props.children;
}

/** Fiche formation telle qu'affichée (brouillons superposés en mode édition). */
export function useMarketingCourse(course: PublicCourse): PublicCourse {
  return useContext(Ctx)?.course ?? course;
}

/** Mode édition actif (blocs vides affichés pour pouvoir les remplir). Toujours faux pour un visiteur. */
export function useMarketingEditing(): boolean {
  return Boolean(useContext(Ctx)?.edit);
}
