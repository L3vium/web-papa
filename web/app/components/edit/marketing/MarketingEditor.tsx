/**
 * Édition marketing : éditeur des pages publiques (chargé à la demande, admin + MFA uniquement).
 *
 *  - barre flottante partagée avec l'éditeur de formation (<EditToolbar>) : Mode édition, SEO, Abandonner,
 *    Publier (n), « Voir comme visiteur » ;
 *  - en mode édition : version publiée lue en direct (plus fraîche que la page en cache) + brouillon superposé,
 *    poussés vers <MarketingEditable> : la page elle-même est l'aperçu ;
 *  - chaque modification écrit le brouillon pages/{id}/drafts/current ou courseMarketing/{slug}/drafts/current
 *    (une clé par texte ; revenir à la valeur publiée retire la clé du brouillon) ;
 *  - Publier → adminPublishMarketing (validation zod, journal d'audit) ; le CDN sert la nouvelle version
 *    aux visiteurs sous 5 minutes environ.
 */
import { deleteField, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { Pencil, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { getCourse } from "@shared/catalog";
import {
  MARKETING_CDN_TTL_MIN,
  MARKETING_LIMITS,
  PAGE_FIELD_KEY,
  cleanCourseValue,
  courseMarketingSchema,
  draftChangeCount,
  isEmptyMarketingValue,
  marketingPaths,
  overlayPageFields,
  type CourseMarketingField,
} from "@shared/marketing";
import { AdminBridge, AdminProviders, Modal, useConfirm, useToast } from "~/components/admin/ui";
import { Button } from "~/components/ui";
import { callFn } from "~/lib/api";
import { useAuth } from "~/lib/auth";
import { db } from "~/lib/firebase";
import { pageText } from "~/lib/marketing-data";
import { EditToolbar } from "../EditBar";
import { EditableTextImpl } from "../Editable";
import type {
  CourseTextProps,
  EditableBlockProps,
  MarketingEditApi,
  MarketingEditControllerProps,
  MarketingEditTools,
  PageTextProps,
} from "../marketing";
import { useEditMode } from "../mode";
import { EditChip } from "../ui";
import { ListEditorModal } from "./ListEditor";
import { overlayCourse, pageFieldsOf, sameValue, validOverride } from "./overlay";
import { SeoPanel } from "./SeoPanel";

type DraftFields = Record<string, unknown>;

/** Abonnement à un document ; `ready` passe à vrai au premier instantané du chemin courant. */
function useLiveDoc(path: string | null): { ready: boolean; data: Record<string, unknown> | null } {
  const [state, setState] = useState<{ path: string | null; data: Record<string, unknown> | null }>({ path: null, data: null });
  useEffect(() => {
    if (!path) return;
    return onSnapshot(
      doc(db(), path),
      (snap) => setState({ path, data: snap.exists() ? snap.data() : null }),
      (err) => {
        console.error(`[édition] lecture de ${path} impossible`, err);
        setState({ path, data: null });
      },
    );
  }, [path]);
  const ready = !!path && state.path === path;
  return { ready, data: ready ? state.data : null };
}

const draftFieldsOf = (d: Record<string, unknown> | null): DraftFields | undefined => {
  const f = d?.fields;
  return f && typeof f === "object" ? (f as DraftFields) : undefined;
};

/* ───────────────────────────── Outils posés dans la page ───────────────────────────── */

const KEY_LABELS: Record<string, string> = {
  h1: "Titre principal",
  eyebrow: "Surtitre",
  lead: "Introduction",
  heroEyebrow: "Surtitre de l'accroche",
  heroTitle: "Titre de l'accroche",
  heroLead: "Texte de l'accroche",
  heroCta: "Bouton principal",
  ctaTitle: "Titre de l'appel à l'action",
  ctaText: "Texte de l'appel à l'action",
};
const labelFor = (k: string) => KEY_LABELS[k] ?? (/Lead$|Text$/.test(k) ? "Introduction de section" : /Title$/.test(k) ? "Titre de section" : "Texte de la page");

/** Un texte modifiable peut se trouver dans un lien (bouton d'appel à l'action) : pas de navigation en mode édition. */
const stayOnPage = (e: MouseEvent) => e.preventDefault();
const DRAFT_MARK = "underline decoration-gold-400 decoration-dotted decoration-2 underline-offset-[0.2em]";

function PageTextTool({ api, k, fallback, long, label }: PageTextProps & { api: MarketingEditApi }) {
  const drafted = api.isDraft("page", k);
  return api.bridge(
    <span onClick={stayOnPage} className={drafted ? DRAFT_MARK : undefined} title={drafted ? "Modifié (brouillon non publié)" : undefined}>
      <EditableTextImpl
        value={pageText(api.fields, k, fallback)}
        onSave={(v) => api.savePage(k, v)}
        label={label ?? labelFor(k)}
        placeholder={fallback}
        maxLength={long ? 2000 : 300}
      />
    </span>,
  );
}

function CourseTextTool({ api, field, label }: CourseTextProps & { api: MarketingEditApi }) {
  const drafted = api.isDraft("course", field);
  return api.bridge(
    <span className={drafted ? DRAFT_MARK : undefined}>
      <EditableTextImpl
        value={String(api.course?.[field] ?? "")}
        onSave={(v) => api.saveCourse(field, v)}
        label={label ?? "Description de la formation"}
        placeholder="Texte du catalogue"
        maxLength={MARKETING_LIMITS.promise}
      />
    </span>,
  );
}

function BlockTool({ api, field, label, children }: EditableBlockProps & { api: MarketingEditApi }) {
  const [open, setOpen] = useState(false);
  const value = (api.course?.[field] ?? []) as (string | { q: string; a: string })[];
  const drafted = api.isDraft("course", field);
  return api.bridge(
    <div className="relative rounded-2xl outline-2 outline-offset-4 outline-transparent transition-[outline-color] hover:outline-dashed hover:outline-gold-400 focus-within:outline-dashed focus-within:outline-gold-400">
      {children}
      {value.length === 0 && <p className="rounded-xl bg-ink-50 p-4 text-sm italic text-ink-500">Bloc vide : il n'est pas affiché aux visiteurs.</p>}
      <span className="absolute -top-3 right-3 z-10 flex items-center gap-2">
        {drafted && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-gold-800 shadow-sm ring-1 ring-gold-300">Brouillon</span>}
        <EditChip onClick={() => setOpen(true)} label={`Modifier : ${label}`} icon={<Pencil className="size-3" aria-hidden />} />
      </span>
      {open && <ListEditorModal field={field} label={label} initial={value} onSave={(v) => api.saveCourse(field, v)} onClose={() => setOpen(false)} />}
    </div>,
  );
}

const TOOLS: MarketingEditTools = { PageText: PageTextTool, CourseText: CourseTextTool, Block: BlockTool };

/* ───────────────────────────── Contrôleur ───────────────────────────── */

export function MarketingEditController(props: MarketingEditControllerProps) {
  return (
    <AdminProviders>
      <Controller {...props} />
    </AdminProviders>
  );
}

function Controller({ pageId, fields, course, seo, onChange }: MarketingEditControllerProps) {
  const mode = useEditMode();
  const editing = mode.editing && !mode.learnerView;
  const { user } = useAuth();
  const uid = user?.uid ?? "";
  const toast = useToast();
  const confirm = useConfirm();
  const slug = course?.slug;

  const livePage = useLiveDoc(editing && pageId ? marketingPaths.page(pageId) : null);
  const pageDraft = useLiveDoc(editing && pageId ? marketingPaths.pageDraft(pageId) : null);
  const liveCourse = useLiveDoc(editing && slug ? marketingPaths.course(slug) : null);
  const courseDraft = useLiveDoc(editing && slug ? marketingPaths.courseDraft(slug) : null);

  const pageDraftFields = draftFieldsOf(pageDraft.data);
  const courseDraftFields = draftFieldsOf(courseDraft.data);
  const count = draftChangeCount(pageDraftFields) + draftChangeCount(courseDraftFields);

  // Version publiée la plus fraîche : lecture directe une fois chargée, sinon celle du rendu serveur.
  const publishedFields = useMemo(() => (livePage.ready ? pageFieldsOf(livePage.data?.fields) : fields), [livePage.ready, livePage.data, fields]);
  const shownFields = useMemo(() => overlayPageFields(publishedFields, pageDraftFields as Record<string, string | null> | undefined), [publishedFields, pageDraftFields]);
  const shownCourse = useMemo(
    () => course && overlayCourse(course, getCourse(course.slug), liveCourse.ready ? liveCourse.data : undefined, courseDraftFields),
    [course, liveCourse.ready, liveCourse.data, courseDraftFields],
  );

  // Dernières valeurs pour les écritures (les callbacks restent stables).
  const latest = useRef({ publishedFields, pageDraftFields, liveCourse: liveCourse.data, courseDraftFields, uid });
  latest.current = { publishedFields, pageDraftFields, liveCourse: liveCourse.data, courseDraftFields, uid };

  /**
   * Écrit des clés du brouillon en une seule fois (fusion). Une valeur redevenue identique à la version publiée
   * est retirée du brouillon : le compteur ne garde que les vraies modifications.
   */
  const writeDraft = useCallback(async (path: string, entries: [key: string, value: unknown, same: boolean][], draft: DraftFields | undefined) => {
    const fields: Record<string, unknown> = {};
    for (const [key, value, same] of entries) {
      if (!same) fields[key] = value;
      else if (draft && key in draft) fields[key] = deleteField();
    }
    if (!Object.keys(fields).length) return;
    await setDoc(doc(db(), path), { fields, updatedAt: serverTimestamp(), updatedBy: latest.current.uid }, { merge: true });
  }, []);

  const savePageFields = useCallback(
    async (values: Record<string, string>) => {
      if (!pageId) throw new Error("Page non modifiable.");
      const { publishedFields: live, pageDraftFields: draft } = latest.current;
      const entries = Object.entries(values).map(([key, value]): [string, unknown, boolean] => {
        if (!PAGE_FIELD_KEY.test(key)) throw new Error("Texte non modifiable.");
        const v = value.trim() ? value.slice(0, MARKETING_LIMITS.pageField) : null;
        return [key, v, v === null ? live[key] === undefined : live[key] === v];
      });
      await writeDraft(marketingPaths.pageDraft(pageId), entries, draft);
    },
    [pageId, writeDraft],
  );

  const saveCourseFields = useCallback(
    async (values: Partial<Record<CourseMarketingField, unknown>>) => {
      if (!slug) throw new Error("Fiche non modifiable.");
      const { liveCourse: live, courseDraftFields: draft } = latest.current;
      const entries = (Object.entries(values) as [CourseMarketingField, unknown][]).map(([field, value]): [string, unknown, boolean] => {
        const cleaned = cleanCourseValue(field, value);
        const v = isEmptyMarketingValue(cleaned) ? null : cleaned;
        if (v !== null && !courseMarketingSchema.shape[field].safeParse(v).success) throw new Error("Valeur invalide.");
        return [field, v, sameValue(validOverride(field, live?.[field]), v)];
      });
      await writeDraft(marketingPaths.courseDraft(slug), entries, draft);
    },
    [slug, writeDraft],
  );

  const savePage = useCallback((key: string, value: string) => savePageFields({ [key]: value }), [savePageFields]);
  const saveCourse = useCallback((field: CourseMarketingField, value: unknown) => saveCourseFields({ [field]: value }), [saveCourseFields]);

  const bridge = useCallback(
    (node: ReactNode) => (
      <AdminBridge toast={toast} confirm={confirm}>
        {node}
      </AdminBridge>
    ),
    [toast, confirm],
  );

  const api = useMemo<MarketingEditApi>(
    () => ({
      pageId,
      fields: shownFields,
      course: shownCourse,
      savePage,
      saveCourse,
      bridge,
      isDraft: (kind, key) => {
        const draft = kind === "page" ? pageDraftFields : courseDraftFields;
        return !!draft && key in draft;
      },
    }),
    [pageId, shownFields, shownCourse, savePage, saveCourse, bridge, pageDraftFields, courseDraftFields],
  );

  useEffect(() => {
    onChange(editing ? { fields: shownFields, course: shownCourse, edit: { tools: TOOLS, api } } : null);
  }, [editing, shownFields, shownCourse, api, onChange]);
  useEffect(() => () => onChange(null), [onChange]);

  /* ── Publication ── */

  const targets = useMemo(() => ({ pageIds: pageId ? [pageId] : undefined, courseSlugs: slug ? [slug] : undefined }), [pageId, slug]);
  const [busy, setBusy] = useState<"publish" | "discard" | null>(null);
  const [errors, setErrors] = useState<{ target: string; message: string }[] | null>(null);
  const [seoOpen, setSeoOpen] = useState(false);
  const plural = (n: number) => `${n} modification${n > 1 ? "s" : ""}`;

  const publish = async () => {
    const ok = await confirm({
      title: `Publier ${plural(count)} ?`,
      message: `Les visiteurs verront la nouvelle version d'ici ${MARKETING_CDN_TTL_MIN} minutes environ (cache du site).`,
      confirmLabel: "Publier",
      tone: "primary",
    });
    if (!ok) return;
    setBusy("publish");
    try {
      const res = await callFn("adminPublishMarketing", targets);
      if (!res.published) setErrors(res.errors);
      else
        toast.success(
          res.pages + res.courses
            ? `Modifications publiées. Les visiteurs les verront d'ici ${MARKETING_CDN_TTL_MIN} minutes environ.`
            : "Rien à publier : le brouillon reprend la version en ligne.",
        );
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const discard = async () => {
    const ok = await confirm({ title: `Abandonner ${plural(count)} ?`, message: "La version publiée reste inchangée. Cette action est définitive.", confirmLabel: "Abandonner" });
    if (!ok) return;
    setBusy("discard");
    try {
      await callFn("adminDiscardMarketing", targets);
      setErrors(null);
      toast.success("Modifications abandonnées.");
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  /* ── SEO : textes de page (metaTitle / metaDescription) ou champs de la fiche ── */

  const seoTitle = shownCourse ? shownCourse.metaTitle : pageText(shownFields, "metaTitle", seo.title);
  const seoDescription = shownCourse ? shownCourse.metaDescription : pageText(shownFields, "metaDescription", seo.description);
  const saveSeo = (title: string, description: string) =>
    slug ? saveCourseFields({ metaTitle: title, metaDescription: description }) : savePageFields({ metaTitle: title, metaDescription: description });
  const seoDrafted = slug ? api.isDraft("course", "metaTitle") || api.isDraft("course", "metaDescription") : api.isDraft("page", "metaTitle") || api.isDraft("page", "metaDescription");

  return (
    <>
      <EditToolbar
        label="Édition de la page"
        audience="visiteur"
        status="Page publique : modifications en brouillon"
        statusHint={`Les visiteurs voient la version publiée ; une publication est visible sous ${MARKETING_CDN_TTL_MIN} minutes environ.`}
        count={count}
        showPublish
        busy={busy}
        onPublish={() => void publish()}
        onDiscard={() => void discard()}
      >
        <button
          type="button"
          onClick={() => setSeoOpen(true)}
          aria-haspopup="dialog"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-ink-100 hover:bg-white/10 hover:text-white"
          title="Titre et description pour Google"
        >
          <Search className="size-4" aria-hidden />
          SEO
          {seoDrafted && <span aria-label="(brouillon)" className="size-1.5 rounded-full bg-gold-400" />}
        </button>
      </EditToolbar>

      {seoOpen && (
        <SeoPanel
          path={seo.path}
          title={seoTitle}
          description={seoDescription}
          onSave={saveSeo}
          onClose={() => setSeoOpen(false)}
        />
      )}

      <Modal
        open={!!errors?.length}
        onClose={() => setErrors(null)}
        title="Publication impossible"
        description="Rien n'a été publié. Corrigez ces textes (ou abandonnez les modifications) puis réessayez."
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => void discard()}>
              Abandonner les modifications
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setErrors(null)}>
              Fermer
            </Button>
          </>
        }
      >
        <ul className="divide-y divide-ink-100 text-sm">
          {errors?.map((e, i) => (
            <li key={`${e.target}-${i}`} className="py-2.5">
              <p className="font-mono text-xs text-ink-500">{e.target}</p>
              <p className="text-ink-900">{e.message}</p>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
