/**
 * Phase 2 — éditeur de slides (chargé à la demande, admin uniquement), ouvert par « Modifier le support »
 * par-dessus la page de la leçon. Réutilise le moteur de rendu du lecteur.
 *
 *  ┌ barre : fermer · titre · annuler/rétablir · insérer (/) · thème · importer/exporter · aperçu · état ┐
 *  │ slides (vignettes, glisser) │ canevas (sélection, poignées, repères) │ propriétés contextuelles   │
 *  │                             │ script oral · étapes et animations      │                            │
 *
 * Sauvegarde automatique (≈ 1 s après la dernière modification) via la session d'édition : brouillon pour une
 * formation publiée, écriture directe pour une formation en brouillon. Les slides invalides ne sont pas
 * enregistrées et l'erreur est affichée.
 */
import {
  ArrowLeft,
  CircleAlert,
  CloudCheck,
  CloudOff,
  Download,
  FileText,
  FileUp,
  LoaderCircle,
  Palette,
  Play,
  Plus,
  Redo2,
  Undo2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { DECK_HEIGHT, DECK_WIDTH, type DeckElement } from "@shared/deck";
import type { Lesson } from "@shared/models";
import { useConfirm, useToast } from "~/components/admin/ui";
import { useRequiredEditSession } from "~/components/edit/session";
import { Popover } from "~/components/edit/ui";
import { Button, cx, Spinner } from "~/components/ui";
import type { WithId } from "~/lib/firestore-hooks";
import { DeckStage } from "../DeckStage";
import { useDeck } from "../hooks";
import { nextPosition, prevPosition, type DeckPosition } from "../model";
import { SlideView } from "../SlideView";
import { BottomPanel } from "./BottomPanel";
import { Canvas } from "./Canvas";
import { createElement } from "./factory";
import { FloatingToolbar } from "./FloatingToolbar";
import { ImportDialog } from "./ImportDialog";
import { Inspector, useUploadImage } from "./Inspector";
import { buildSaveOps, validateDoc, type EditorDoc } from "./persist";
import { PrintView } from "./PrintView";
import { QuickInsert, type InsertItem } from "./QuickInsert";
import { SlideList } from "./SlideList";
import { EditorStore, useEditor } from "./store";
import { ThemePanel } from "./ThemePanel";
import { newId } from "./factory";

interface Props {
  courseId: string;
  lessonId: string;
  lesson: WithId<Lesson>;
  onClose: () => void;
}

export default function DeckEditor(props: Props) {
  const session = useRequiredEditSession();
  const deck = useDeck(props.courseId, props.lessonId, true, { includeHidden: true, drafts: session.drafts });
  const [boot, setBoot] = useState<{ store: EditorStore; saved: EditorDoc | null } | null>(null);

  useEffect(() => {
    if (boot || deck.loading) return;
    const doc: EditorDoc = { title: deck.title || props.lesson.title, theme: deck.theme, slides: deck.slides };
    setBoot({ store: new EditorStore(structuredClone(doc)), saved: deck.exists || deck.slides.length ? structuredClone(doc) : null });
  }, [deck.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!boot)
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/60" role="dialog" aria-modal aria-label="Chargement de l'éditeur">
        <Spinner className="size-8 text-white" />
      </div>
    );
  return <EditorShell {...props} store={boot.store} initialSaved={boot.saved} />;
}

type SaveState = { state: "idle" | "pending" | "saving" | "saved" | "error"; message?: string };

/** Exporté pour les tests de rendu (web/test/render.test.tsx). */
export function EditorShell({ courseId, lessonId, lesson, onClose, store, initialSaved }: Props & { store: EditorStore; initialSaved: EditorDoc | null }) {
  const session = useRequiredEditSession();
  const toast = useToast();
  const confirm = useConfirm();
  const doc = useEditor(store, (s) => s.doc);
  const revision = useEditor(store, (s) => s.revision);
  const canUndo = useEditor(store, (s) => s.canUndo);
  const canRedo = useEditor(store, (s) => s.canRedo);
  const slideId = useEditor(store, (s) => s.ui.slideId);
  const [save, setSave] = useState<SaveState>({ state: "idle" });
  const [panel, setPanel] = useState<"props" | "theme">("props");
  const [insertOpen, setInsertOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [preview, setPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const savedRef = useRef<EditorDoc | null>(initialSaved);
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;
  const busy = useRef(0);
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));
  const dirty = useRef(false);
  const inspectorRef = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const uploadImage = useUploadImage(courseId, lessonId);
  const commit = session.commit; // stable (ne change pas quand les brouillons changent)

  const validation = useMemo(() => validateDoc(doc), [doc]);

  /* ── Sauvegarde automatique (une à la fois, dans l'ordre) ── */
  const saveNow = useCallback(async (): Promise<boolean> => {
    if (!dirty.current) return true;
    dirty.current = false;
    const current = store.snap.doc;
    const v = validateDoc(current);
    const firstError = [...v.slides.values()][0];
    const { ops, nextSaved } = buildSaveOps(lessonId, savedRef.current, current, lessonRef.current, new Set(v.slides.keys()));
    if (!ops.length) {
      setSave(firstError ? { state: "error", message: firstError } : { state: "saved" });
      return !firstError;
    }
    setSave({ state: "saving" });
    busy.current++;
    try {
      await commit(ops);
      savedRef.current = nextSaved;
      setSave(firstError ? { state: "error", message: `${firstError} (non enregistrée)` } : { state: "saved" });
      return !firstError && !dirty.current;
    } catch (err) {
      dirty.current = true;
      setSave({ state: "error", message: err instanceof Error ? err.message : "Enregistrement impossible." });
      return false;
    } finally {
      busy.current--;
    }
  }, [lessonId, commit, store]);

  const flush = useCallback(() => {
    chain.current = chain.current.then(saveNow, saveNow);
    return chain.current;
  }, [saveNow]);
  const flushRef = useRef(flush);
  flushRef.current = flush;

  useEffect(() => {
    if (revision === 0) return;
    dirty.current = true;
    setSave({ state: "pending" });
    const t = setTimeout(() => void flushRef.current(), 1000);
    return () => clearTimeout(t);
  }, [revision]);

  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current || busy.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, []);

  const close = async () => {
    const ok = await flush();
    if (!ok && !(await confirm({ title: "Fermer l'éditeur ?", message: "Certaines modifications n'ont pas pu être enregistrées.", confirmLabel: "Fermer quand même" }))) return;
    onClose();
  };

  /* ── Insertion ── */
  const center = () => {
    const sel = store.selected()[0];
    return sel ? { x: sel.x + sel.w / 2 + 40, y: sel.y + sel.h / 2 + 40 } : { x: DECK_WIDTH / 2, y: DECK_HEIGHT / 2 };
  };
  const insertImages = async (files: File[], at = center()) => {
    for (const [i, f] of files.entries()) {
      const src = await uploadImage(f);
      if (!src) continue;
      let w = 900;
      let h = 506;
      try {
        const bmp = await createImageBitmap(f);
        const k = Math.min(1200 / bmp.width, 700 / bmp.height, 1.5);
        w = Math.round(bmp.width * k);
        h = Math.round(bmp.height * k);
        bmp.close();
      } catch {
        /* dimensions par défaut */
      }
      const el: DeckElement = { id: newId(), kind: "image", src, alt: f.name.replace(/\.[^.]+$/, "").slice(0, 300), fit: "contain", x: Math.round(at.x - w / 2 + i * 40), y: Math.round(at.y - h / 2 + i * 40), w, h, step: 0, anim: "none" };
      store.addElements([el]);
    }
  };
  const pick = (item: InsertItem) => {
    setInsertOpen(false);
    if (!store.slide) store.addSlide("blank");
    if (item.kind === "image") return imageInput.current?.click();
    const el = createElement(item.kind, store.snap.doc.theme, center(), item.preset);
    store.addElements([el]);
    if (el.kind === "text") store.setUi({ editingText: el.id });
  };

  const removeSlide = async (id: string) => {
    const s = store.snap.doc.slides.find((x) => x.id === id);
    if (s?.elements.length && !(await confirm({ title: "Supprimer cette slide ?", message: "Ctrl+Z permet de l'annuler tant que l'éditeur est ouvert.", confirmLabel: "Supprimer" }))) return;
    store.removeSlide(id);
  };

  /* ── Clavier ── (sur la racine de l'éditeur : les raccourcis du lecteur de la page ne voient rien passer) */
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => rootRef.current?.focus({ preventScroll: true }), []);
  const onKey = (e: ReactKeyboardEvent) => {
      e.stopPropagation();
      if (insertOpen || importOpen || preview) return;
      const t = e.target as HTMLElement;
      const typing = t.closest("input, textarea, select, [contenteditable=true], [contenteditable=plaintext-only]") || t.closest("dialog");
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void flush();
        return;
      }
      if (typing) return;
      const k = e.key;
      // Sans modificateur, les touches d'édition ne s'appliquent que si le focus est sur le canevas (racine) :
      // Tab, Entrée et flèches gardent leur rôle sur les boutons et champs de l'interface.
      const onCanvas = e.target === rootRef.current;
      if (!mod && !onCanvas && k !== "/" && k !== "Escape") return;
      const sel = store.snap.ui.selection;
      const done = () => e.preventDefault();
      if (mod && k.toLowerCase() === "z") return done(), e.shiftKey ? store.redo() : store.undo();
      if (mod && k.toLowerCase() === "y") return done(), store.redo();
      if (mod && k.toLowerCase() === "c") return void (sel.length && (done(), store.copy()));
      if (mod && k.toLowerCase() === "x") return void (sel.length && (done(), store.cut()));
      if (mod && k.toLowerCase() === "v") return void (store.hasClipboard() && (done(), store.paste()));
      if (mod && k.toLowerCase() === "d") return done(), store.duplicateSelection();
      if (mod && k.toLowerCase() === "a") return done(), store.selectAll();
      if (k === "Delete" || k === "Backspace") return void (sel.length && (done(), store.removeSelection()));
      if (k.startsWith("Arrow") && sel.length) {
        done();
        const n = e.shiftKey ? 10 : 1;
        return store.nudge(k === "ArrowLeft" ? -n : k === "ArrowRight" ? n : 0, k === "ArrowUp" ? -n : k === "ArrowDown" ? n : 0);
      }
      if (k === "/") return done(), setInsertOpen(true);
      if (k === "Escape") return store.setUi({ selection: [], editingText: null });
      if (k === "]" || k === "[") return done(), store.zOrder(k === "]" ? (mod ? "front" : "forward") : mod ? "back" : "backward");
      if (k === "Enter" && sel.length === 1) {
        const el = store.selected()[0];
        if (el?.kind === "text" || el?.kind === "callout") return done(), store.setUi({ editingText: el.id });
      }
      if (k === "Tab" && store.slide?.elements.length) {
        done();
        const els = store.slide.elements;
        const i = els.findIndex((x) => x.id === sel[0]);
        const next = els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length]!;
        return store.setUi({ selection: [next.id] });
      }
      if (k === "PageDown" || k === "PageUp") {
        done();
        const slides = store.snap.doc.slides;
        const i = slides.findIndex((s) => s.id === store.snap.ui.slideId);
        const next = slides[Math.max(0, Math.min(slides.length - 1, i + (k === "PageDown" ? 1 : -1)))];
        if (next) store.setUi({ slideId: next.id, selection: [], previewStep: null });
      }
  };
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [contenteditable]")) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (files.length) {
        e.preventDefault();
        void insertImages(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }); // ré-enregistré à chaque rendu : lit l'état courant sans dépendances.

  const exportPptx = async () => {
    setExporting(true);
    try {
      const [{ exportPptx: run }, { imageAsDataUrl }] = await Promise.all([import("./pptx/export"), import("./assets")]);
      await run({ title: doc.title, theme: doc.theme, slides: doc.slides }, { fileName: `${(doc.title || "support").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80)}.pptx`, imageData: imageAsDataUrl });
    } catch (err) {
      toast.error(err instanceof Error ? `Export impossible : ${err.message}` : err);
    } finally {
      setExporting(false);
    }
  };

  const slideErrors = validation.slides;
  const iconBtn = "inline-flex size-9 items-center justify-center rounded-lg text-ink-600 hover:bg-ink-100 hover:text-ink-900 disabled:opacity-35";

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={onKey}
      onPointerDownCapture={(e) => {
        if (!(e.target as HTMLElement).closest("input, textarea, select, button, a, [contenteditable]")) rootRef.current?.focus({ preventScroll: true });
      }}
      className="fixed inset-0 z-50 flex flex-col bg-ink-100 outline-none"
      role="dialog"
      aria-modal
      aria-label={`Éditeur de support — ${lesson.title}`}
    >
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-ink-200 bg-white px-2 sm:px-3">
        <button type="button" onClick={() => void close()} className={iconBtn} aria-label="Fermer l'éditeur" title="Fermer (enregistre)">
          <ArrowLeft className="size-5" aria-hidden />
        </button>
        <input
          value={doc.title}
          onChange={(e) => store.setTitle(e.target.value.slice(0, 200))}
          aria-label="Titre du support"
          className="min-w-0 flex-1 rounded-md border-0 bg-transparent px-2 py-1 font-display text-lg font-semibold text-ink-900 hover:bg-ink-50 focus:ring-2 focus:ring-brand-500 sm:max-w-md"
        />
        <span className="mx-1 h-6 w-px bg-ink-200" aria-hidden />
        <button type="button" className={iconBtn} disabled={!canUndo} onClick={() => store.undo()} aria-label="Annuler" title="Annuler (Ctrl+Z)">
          <Undo2 className="size-4" aria-hidden />
        </button>
        <button type="button" className={iconBtn} disabled={!canRedo} onClick={() => store.redo()} aria-label="Rétablir" title="Rétablir (Ctrl+Maj+Z)">
          <Redo2 className="size-4" aria-hidden />
        </button>
        <span className="relative">
          <Button size="sm" variant="dark" onClick={() => setInsertOpen((o) => !o)} aria-expanded={insertOpen} title="Insérer (/)">
            <Plus className="size-4" aria-hidden /> <span className="hidden sm:inline">Insérer</span>
          </Button>
          {insertOpen && (
            <div className="absolute top-full left-0 z-30 mt-2">
              <QuickInsert onPick={pick} onClose={() => setInsertOpen(false)} />
            </div>
          )}
        </span>
        <button type="button" className={cx(iconBtn, panel === "theme" && "bg-ink-100 text-ink-900")} onClick={() => setPanel((p) => (p === "theme" ? "props" : "theme"))} aria-pressed={panel === "theme"} aria-label="Thème du support" title="Thème">
          <Palette className="size-4" aria-hidden />
        </button>
        <div className="ml-auto flex items-center gap-1">
          <SaveIndicator save={save} direct={session.direct} onRetry={() => void flush()} />
          <button type="button" className={iconBtn} onClick={() => setImportOpen(true)} aria-label="Importer un PowerPoint" title="Importer un PowerPoint (.pptx)">
            <FileUp className="size-4" aria-hidden />
          </button>
          <Popover
            label="Exporter"
            align="right"
            className="w-64"
            trigger={(p) => (
              <button type="button" {...p} className={iconBtn} aria-label="Exporter" title="Exporter (PowerPoint, PDF)">
                {exporting ? <Spinner className="size-4" /> : <Download className="size-4" aria-hidden />}
              </button>
            )}
          >
            {(closeMenu) => (
              <div className="grid gap-1 text-sm">
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-ink-50"
                  onClick={() => {
                    closeMenu();
                    void exportPptx();
                  }}
                >
                  <Download className="size-4 text-ink-500" aria-hidden />
                  <span>
                    <span className="block font-medium">PowerPoint (.pptx)</span>
                    <span className="block text-xs text-ink-500">Graphiques natifs, notes, slides masquées</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-ink-50"
                  onClick={() => {
                    closeMenu();
                    setPrinting(true);
                  }}
                >
                  <FileText className="size-4 text-ink-500" aria-hidden />
                  <span>
                    <span className="block font-medium">PDF (impression)</span>
                    <span className="block text-xs text-ink-500">Slides visibles, une page par slide</span>
                  </span>
                </button>
              </div>
            )}
          </Popover>
          <Button size="sm" variant="secondary" onClick={() => setPreview(true)} disabled={!doc.slides.some((s) => !s.hidden)}>
            <Play className="size-4" aria-hidden /> <span className="hidden sm:inline">Aperçu</span>
          </Button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[10.5rem_minmax(0,1fr)] lg:grid-cols-[12.5rem_minmax(0,1fr)_19rem]">
        <aside className="min-h-0 border-r border-ink-200 bg-white" aria-label="Slides">
          <SlideList store={store} errors={slideErrors} onDelete={(id) => void removeSlide(id)} />
        </aside>
        <main className="flex min-h-0 flex-col">
          <div className="relative min-h-0 flex-1 p-4 sm:p-6">
            <Canvas
              store={store}
              elementErrors={validation.elements}
              toolbar={<FloatingToolbar store={store} onInspect={() => inspectorRef.current?.querySelector<HTMLElement>("input, textarea, select")?.focus()} />}
              onDropFiles={(files, at) => void insertImages(files, at)}
              onInspect={() => {
                setPanel("props");
                requestAnimationFrame(() => inspectorRef.current?.querySelector<HTMLElement>("input, textarea, select")?.focus());
              }}
            />
          </div>
          <div className="h-44 shrink-0 border-t border-ink-200 bg-white">
            <BottomPanel store={store} />
          </div>
        </main>
        <aside ref={inspectorRef} className="hidden min-h-0 overflow-y-auto border-l border-ink-200 bg-white lg:block" aria-label="Propriétés">
          {slideErrors.size > 0 && (
            <div className="border-b border-red-100 bg-red-50 px-4 py-3 text-xs text-red-800" role="alert">
              <p className="mb-1 flex items-center gap-1 font-semibold">
                <CircleAlert className="size-4" aria-hidden /> Non enregistré : à corriger
              </p>
              <ul className="space-y-0.5">
                {[...slideErrors.entries()].slice(0, 5).map(([id, msg]) => (
                  <li key={id}>
                    <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => store.setUi({ slideId: id, selection: [] })}>
                      {msg}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {panel === "theme" ? (
            <div className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink-900">Thème du support</h2>
                <button type="button" onClick={() => setPanel("props")} className="rounded p-1 text-ink-400 hover:text-ink-800" aria-label="Fermer le thème">
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <ThemePanel theme={doc.theme} onChange={(t) => store.setTheme(t)} />
            </div>
          ) : (
            <Inspector store={store} onUpload={uploadImage} />
          )}
        </aside>
      </div>

      <input
        ref={imageInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) void insertImages(files);
        }}
      />
      <ImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        hasSlides={doc.slides.length > 0}
        upload={async (data, type) => {
          const { uploadDeckImage } = await import("./assets");
          return uploadDeckImage(courseId, lessonId, data, type);
        }}
        onImported={(slides, mode, title) => {
          store.insertSlides(
            slides.map((s) => ({ ...s, id: newId("s", 10) })),
            mode,
          );
          if (mode === "replace" && (!doc.title || doc.title === lesson.title)) store.setTitle(title.slice(0, 200));
        }}
      />
      {printing && <PrintView slides={doc.slides.filter((s) => !s.hidden)} theme={doc.theme} title={doc.title} onDone={() => setPrinting(false)} />}
      {preview && <Preview doc={doc} startId={slideId} onClose={() => setPreview(false)} />}
    </div>
  );
}

function SaveIndicator({ save, direct, onRetry }: { save: SaveState; direct: boolean; onRetry: () => void }) {
  const where = direct ? "" : " en brouillon";
  if (save.state === "error")
    return (
      <button type="button" onClick={onRetry} className="inline-flex max-w-64 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50" title={save.message} role="alert">
        <CloudOff className="size-4 shrink-0" aria-hidden /> <span className="truncate">{save.message ?? "Erreur"} — réessayer</span>
      </button>
    );
  return (
    <span className="hidden items-center gap-1.5 px-2 text-xs text-ink-500 md:inline-flex" role="status" aria-live="polite">
      {save.state === "saving" || save.state === "pending" ? (
        <>
          <LoaderCircle className="size-4 animate-spin" aria-hidden /> Enregistrement…
        </>
      ) : save.state === "saved" ? (
        <>
          <CloudCheck className="size-4 text-brand-600" aria-hidden /> Enregistré{where}
        </>
      ) : (
        <>
          <CloudCheck className="size-4" aria-hidden /> À jour
        </>
      )}
    </span>
  );
}

/** Aperçu apprenant : slides visibles, étapes et animations, flèches / Espace pour avancer, Échap pour fermer. */
function Preview({ doc, startId, onClose }: { doc: EditorDoc; startId: string | null; onClose: () => void }) {
  const slides = doc.slides.filter((s) => !s.hidden);
  const [pos, setPos] = useState<DeckPosition>({ slide: Math.max(0, slides.findIndex((s) => s.id === startId)), step: 0 });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") return onClose();
      if (["ArrowRight", " ", "PageDown", "Enter"].includes(e.key)) {
        e.preventDefault();
        setPos((p) => nextPosition(slides, p) ?? p);
      } else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) {
        e.preventDefault();
        setPos((p) => prevPosition(slides, p) ?? p);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  const slide = slides[pos.slide];
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-ink-950" role="dialog" aria-modal aria-label="Aperçu du support">
      <div className="flex items-center justify-between px-4 py-2 text-sm text-ink-300">
        <span>
          Aperçu · slide {pos.slide + 1}/{slides.length}
          {pos.step ? ` · étape ${pos.step}` : ""} — ← → pour naviguer
        </span>
        <button type="button" onClick={onClose} className="rounded-md p-1.5 hover:bg-white/10 hover:text-white" aria-label="Fermer l'aperçu">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div
        className="relative min-h-0 flex-1"
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest("button, input, textarea, select, a, iframe, label")) setPos((p) => nextPosition(slides, p) ?? p);
        }}
      >
        {slide && (
          <DeckStage fill letterbox="#0d1e31">
            <SlideView key={slide.id} slide={slide} theme={doc.theme} step={pos.step} mode="present" label={`Slide ${pos.slide + 1}`} />
          </DeckStage>
        )}
      </div>
    </div>
  );
}
