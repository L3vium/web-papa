/**
 * Phase 2 — éditeur : panneau de propriétés contextuel.
 *  - aucun élément sélectionné : la slide (fond, visibilité) ;
 *  - plusieurs : alignement / répartition et étape commune ;
 *  - un élément : position, construction (étape + animation) et éditeur propre à son type
 *    (texte, image, forme, tableau, graphique, YouTube, menu déroulant, encadré, tableur, saisie, question).
 */
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowUp,
  ImageUp,
  Plus,
  Trash2,
} from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { DECK_ANIMATIONS, DECK_HEIGHT, DECK_WIDTH, type DeckAnimation, type DeckElement, type DeckTheme } from "@shared/deck";
import { evaluateSheet, formatCellValue } from "@shared/sheet";
import { Toggle, useToast } from "~/components/admin/ui";
import { cx } from "~/components/ui";
import { ColorField, fromGrid, GridField, inputCls, NumberField, Row, Section, Segmented, TextField, toGrid } from "./fields";
import { KIND_LABELS, newId, parseYoutube, type El } from "./factory";
import { useEditor, type EditorStore } from "./store";

export const ANIM_LABELS: Record<DeckAnimation, string> = {
  none: "Aucune",
  fade: "Fondu",
  "slide-up": "Glisser vers le haut",
  "slide-down": "Glisser vers le bas",
  "slide-left": "Glisser depuis la droite",
  "slide-right": "Glisser depuis la gauche",
  zoom: "Zoom",
  pop: "Rebond",
  blur: "Net progressif",
  wipe: "Balayage",
};

interface Ctx {
  store: EditorStore;
  theme: DeckTheme;
  onUpload: (file: File) => Promise<string | null>;
}

export function Inspector({ store, onUpload }: { store: EditorStore; onUpload: (file: File) => Promise<string | null> }) {
  const selection = useEditor(store, (s) => s.ui.selection);
  const slide = useEditor(store, (s) => s.doc.slides.find((x) => x.id === s.ui.slideId));
  const theme = useEditor(store, (s) => s.doc.theme);
  const els = slide?.elements.filter((e) => selection.includes(e.id)) ?? [];
  const ctx: Ctx = { store, theme, onUpload };

  if (!slide) return <p className="p-4 text-sm text-ink-500">Aucune slide.</p>;
  if (els.length === 0) return <SlidePanel ctx={ctx} />;
  if (els.length > 1) return <MultiPanel ctx={ctx} els={els} />;
  return <ElementPanel key={els[0]!.id} ctx={ctx} el={els[0]!} />;
}

/* ───────────── Slide ───────────── */

function SlidePanel({ ctx }: { ctx: Ctx }) {
  const { store, theme } = ctx;
  const slide = store.slide!;
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const setBg = (bg: typeof slide.background) => store.updateSlide(slide.id, (s) => ({ ...s, background: bg }), "bg");
  return (
    <>
      <Section title="Slide">
        <Toggle checked={!!slide.hidden} onChange={() => store.toggleHidden(slide.id)} label="Masquée" description="Conservée en travail, invisible pour les apprenants." />
      </Section>
      <Section title="Arrière-plan">
        <ColorField label="Couleur de fond" theme={theme} value={slide.background?.color} onChange={(color) => setBg({ ...slide.background, color })} />
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium ring-1 ring-ink-200 hover:bg-ink-50" disabled={busy}>
            <ImageUp className="size-3.5" aria-hidden /> {slide.background?.image ? "Remplacer l'image" : "Image de fond"}
          </button>
          {slide.background?.image && (
            <button type="button" onClick={() => setBg({ ...slide.background, image: undefined })} className="text-xs text-red-600 hover:underline">
              Retirer
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              setBusy(true);
              const src = await ctx.onUpload(f);
              setBusy(false);
              if (src) setBg({ ...slide.background, image: src });
            }}
          />
        </div>
      </Section>
      <p className="px-4 py-3 text-xs leading-relaxed text-ink-500">
        Astuce : <kbd className="rounded bg-ink-100 px-1">/</kbd> insère un élément, double-clic modifie un texte, <kbd className="rounded bg-ink-100 px-1">Alt</kbd> désactive le magnétisme.
      </p>
    </>
  );
}

/* ───────────── Sélection multiple ───────────── */

function MultiPanel({ ctx, els }: { ctx: Ctx; els: DeckElement[] }) {
  const { store } = ctx;
  const ids = els.map((e) => e.id);
  const align = (fn: (e: DeckElement, b: { x: number; y: number; r: number; b: number }) => Partial<DeckElement>) => {
    const b = { x: Math.min(...els.map((e) => e.x)), y: Math.min(...els.map((e) => e.y)), r: Math.max(...els.map((e) => e.x + e.w)), b: Math.max(...els.map((e) => e.y + e.h)) };
    store.updateElements(ids, (e) => ({ ...e, ...fn(e, b) }) as DeckElement);
  };
  const distribute = (axis: "x" | "y") => {
    const sorted = [...els].sort((a, b) => a[axis] - b[axis]);
    const size = axis === "x" ? "w" : "h";
    const start = sorted[0]![axis];
    const end = sorted[sorted.length - 1]![axis] + sorted[sorted.length - 1]![size];
    const total = sorted.reduce((s, e) => s + e[size], 0);
    const gap = (end - start - total) / Math.max(1, sorted.length - 1);
    let cur = start;
    const pos = new Map<string, number>();
    for (const e of sorted) {
      pos.set(e.id, Math.round(cur));
      cur += e[size] + gap;
    }
    store.updateElements(ids, (e) => ({ ...e, [axis]: pos.get(e.id)! }));
  };
  const btn = (label: string, icon: ReactNode, onClick: () => void) => (
    <button type="button" title={label} aria-label={label} onClick={onClick} className="rounded-md p-1.5 text-ink-600 hover:bg-ink-100 hover:text-ink-900">
      {icon}
    </button>
  );
  const steps = new Set(els.map((e) => e.step ?? 0));
  return (
    <>
      <Section title={`${els.length} éléments`}>
        <div className="flex flex-wrap gap-0.5">
          {btn("Aligner à gauche", <AlignStartVertical className="size-4" />, () => align((_e, b) => ({ x: b.x })))}
          {btn("Centrer horizontalement", <AlignCenterVertical className="size-4" />, () => align((e, b) => ({ x: Math.round((b.x + b.r) / 2 - e.w / 2) })))}
          {btn("Aligner à droite", <AlignEndVertical className="size-4" />, () => align((e, b) => ({ x: b.r - e.w })))}
          {btn("Aligner en haut", <AlignStartHorizontal className="size-4" />, () => align((_e, b) => ({ y: b.y })))}
          {btn("Centrer verticalement", <AlignCenterHorizontal className="size-4" />, () => align((e, b) => ({ y: Math.round((b.y + b.b) / 2 - e.h / 2) })))}
          {btn("Aligner en bas", <AlignEndHorizontal className="size-4" />, () => align((e, b) => ({ y: b.b - e.h })))}
        </div>
        <div className="flex gap-2 text-xs">
          <button type="button" className="rounded-md px-2 py-1 ring-1 ring-ink-200 hover:bg-ink-50" onClick={() => distribute("x")} disabled={els.length < 3}>
            Répartir horizontalement
          </button>
          <button type="button" className="rounded-md px-2 py-1 ring-1 ring-ink-200 hover:bg-ink-50" onClick={() => distribute("y")} disabled={els.length < 3}>
            Répartir verticalement
          </button>
        </div>
      </Section>
      <Section title="Construction">
        <Row label="Étape">
          <NumberField label="Étape d'apparition" min={0} max={50} value={steps.size === 1 ? [...steps][0] : undefined} onChange={(v) => store.updateElements(ids, (e) => ({ ...e, step: Math.round(v) }), "multi-step")} />
        </Row>
      </Section>
    </>
  );
}

/* ───────────── Élément ───────────── */

function ElementPanel({ ctx, el }: { ctx: Ctx; el: DeckElement }) {
  const { store } = ctx;
  const patch = (p: Partial<DeckElement>, field = Object.keys(p).join(",")) => store.updateElements([el.id], (e) => ({ ...e, ...p }) as DeckElement, `f:${el.id}:${field}`);
  return (
    <>
      <div className="flex items-center justify-between border-b border-ink-100 px-4 py-2.5">
        <h2 className="text-sm font-semibold text-ink-900">{KIND_LABELS[el.kind]}</h2>
        <button type="button" onClick={() => store.removeSelection()} className="rounded-md p-1 text-ink-400 hover:bg-red-50 hover:text-red-600" aria-label="Supprimer l'élément" title="Supprimer (Suppr)">
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>
      <KindEditor ctx={ctx} el={el} patch={patch} />
      <Section title="Construction et animation">
        <Row label="Étape">
          <div className="flex items-center gap-1">
            <NumberField label="Étape d'apparition" min={0} max={50} value={el.step ?? 0} onChange={(v) => patch({ step: Math.round(v) })} />
          </div>
        </Row>
        <Row label="Animation">
          <select value={el.anim ?? "none"} onChange={(e) => patch({ anim: e.target.value as DeckAnimation })} className={inputCls} aria-label="Animation d'entrée">
            {DECK_ANIMATIONS.map((a) => (
              <option key={a} value={a}>
                {ANIM_LABELS[a]}
              </option>
            ))}
          </select>
        </Row>
        <p className="text-xs text-ink-500">{(el.step ?? 0) === 0 ? "Visible dès l'affichage de la slide." : `Apparaît à l'étape ${el.step} (clic ou repère vidéo).`}</p>
      </Section>
      <Section title="Position">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="X" suffix="x" value={el.x} min={-DECK_WIDTH} max={DECK_WIDTH * 2} onChange={(x) => patch({ x: Math.round(x) })} />
          <NumberField label="Y" suffix="y" value={el.y} min={-DECK_HEIGHT} max={DECK_HEIGHT * 2} onChange={(y) => patch({ y: Math.round(y) })} />
          <NumberField label="Largeur" suffix="l" value={el.w} min={1} max={DECK_WIDTH * 2} onChange={(w) => patch({ w: Math.round(w) })} />
          <NumberField label="Hauteur" suffix="h" value={el.h} min={1} max={DECK_HEIGHT * 2} onChange={(h) => patch({ h: Math.round(h) })} />
          <NumberField label="Rotation" suffix="°" value={el.rotate ?? 0} min={-360} max={360} onChange={(r) => patch({ rotate: r || undefined })} />
        </div>
      </Section>
    </>
  );
}

type Patch = (p: Partial<DeckElement>, field?: string) => void;

function KindEditor({ ctx, el, patch }: { ctx: Ctx; el: DeckElement; patch: Patch }) {
  const p = patch as unknown as <K extends DeckElement>(x: Partial<K>, field?: string) => void;
  switch (el.kind) {
    case "text":
      return <TextPanel ctx={ctx} el={el} patch={p} />;
    case "image":
      return <ImagePanel ctx={ctx} el={el} patch={p} />;
    case "shape":
      return (
        <Section title="Forme">
          <Row label="Type">
            <select className={inputCls} value={el.shape} onChange={(e) => p<El<"shape">>({ shape: e.target.value as El<"shape">["shape"] })}>
              <option value="rect">Rectangle</option>
              <option value="rounded">Rectangle arrondi</option>
              <option value="ellipse">Ellipse</option>
              <option value="line">Ligne</option>
              <option value="arrow">Flèche</option>
            </select>
          </Row>
          {el.shape !== "line" && el.shape !== "arrow" && (
            <Row label="Remplissage">
              <ColorField label="Remplissage" theme={ctx.theme} value={el.fill} onChange={(fill) => p<El<"shape">>({ fill })} />
            </Row>
          )}
          <Row label="Contour">
            <ColorField label="Couleur du contour" theme={ctx.theme} value={el.stroke} onChange={(stroke) => p<El<"shape">>({ stroke })} />
          </Row>
          <Row label="Épaisseur">
            <NumberField label="Épaisseur du contour" min={0} max={40} value={el.strokeWidth ?? 0} onChange={(strokeWidth) => p<El<"shape">>({ strokeWidth })} />
          </Row>
        </Section>
      );
    case "table":
      return (
        <Section title="Tableau">
          <Toggle checked={el.header} onChange={(header) => p<El<"table">>({ header })} label="Première ligne en en-tête" />
          <GridField label="Cellules du tableau" rows={toGrid(el.rows)} headerRow={el.header} maxCols={20} maxRows={60} onChange={(g) => p<El<"table">>({ rows: fromGrid(g) }, "rows")} />
        </Section>
      );
    case "chart":
      return <ChartPanel el={el} patch={p} />;
    case "youtube":
      return <YoutubePanel el={el} patch={p} />;
    case "accordion":
      return <AccordionPanel el={el} patch={p} />;
    case "callout":
      return (
        <Section title="Encadré">
          <Row label="Ton">
            <select className={inputCls} value={el.tone} onChange={(e) => p<El<"callout">>({ tone: e.target.value as El<"callout">["tone"] })}>
              <option value="info">Information</option>
              <option value="key">À retenir</option>
              <option value="warning">Attention</option>
              <option value="success">Bonne pratique</option>
            </select>
          </Row>
          <TextField label="Titre" value={el.title ?? ""} maxLength={200} onChange={(title) => p<El<"callout">>({ title: title || undefined })} />
          <TextField label="Texte (Markdown)" multiline rows={4} value={el.md} maxLength={8000} onChange={(md) => p<El<"callout">>({ md })} />
        </Section>
      );
    case "sheet":
      return <SheetPanel el={el} patch={p} />;
    case "input":
      return (
        <Section title="Champ de saisie">
          <TextField label="Consigne" value={el.label} maxLength={200} onChange={(label) => p<El<"input">>({ label })} />
          <TextField label="Texte d'exemple" value={el.placeholder ?? ""} maxLength={200} onChange={(placeholder) => p<El<"input">>({ placeholder: placeholder || undefined })} />
          <Toggle checked={el.multiline} onChange={(multiline) => p<El<"input">>({ multiline })} label="Plusieurs lignes" />
          <p className="text-xs text-ink-500">La réponse est enregistrée dans l'espace de l'apprenant.</p>
        </Section>
      );
    case "check":
      return <CheckPanel el={el} patch={p} />;
  }
}

type P<K extends DeckElement["kind"]> = { el: El<K>; patch: <T extends DeckElement>(x: Partial<T>, field?: string) => void };

function TextPanel({ ctx, el, patch }: P<"text"> & { ctx: Ctx }) {
  const s = el.style;
  const style = (x: Partial<typeof s>) => patch<El<"text">>({ style: { ...s, ...x } }, `style.${Object.keys(x).join(",")}`);
  return (
    <Section title="Texte">
      <TextField label="Contenu (Markdown : **gras**, *italique*, - liste)" multiline rows={4} mono value={el.md} maxLength={8000} onChange={(md) => patch<El<"text">>({ md })} />
      <Row label="Police">
        <Segmented
          label="Police"
          value={s.font}
          onChange={(font) => style({ font })}
          options={[
            { value: "display", label: "Titre" },
            { value: "body", label: "Texte" },
            { value: "mono", label: "Mono" },
          ]}
        />
      </Row>
      <Row label="Taille">
        <NumberField label="Taille de police" min={8} max={240} value={s.size} onChange={(size) => style({ size })} suffix="px" />
      </Row>
      <Row label="Graisse">
        <Segmented
          label="Graisse"
          value={s.weight}
          onChange={(weight) => style({ weight })}
          options={[
            { value: "regular", label: "Normal" },
            { value: "medium", label: "Moyen" },
            { value: "bold", label: "Gras" },
          ]}
        />
      </Row>
      <Row label="Alignement">
        <Segmented
          label="Alignement horizontal"
          value={s.align}
          onChange={(align) => style({ align })}
          options={[
            { value: "left", label: "Gauche" },
            { value: "center", label: "Centre" },
            { value: "right", label: "Droite" },
          ]}
        />
      </Row>
      <Row label="Vertical">
        <Segmented
          label="Alignement vertical"
          value={s.valign}
          onChange={(valign) => style({ valign })}
          options={[
            { value: "top", label: "Haut" },
            { value: "middle", label: "Milieu" },
            { value: "bottom", label: "Bas" },
          ]}
        />
      </Row>
      <Row label="Couleur">
        <ColorField label="Couleur du texte" theme={ctx.theme} value={s.color} onChange={(color) => style({ color })} />
      </Row>
    </Section>
  );
}

function ImagePanel({ ctx, el, patch }: P<"image"> & { ctx: Ctx }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Section title="Image">
      <button type="button" onClick={() => ref.current?.click()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium ring-1 ring-ink-200 hover:bg-ink-50">
        <ImageUp className="size-3.5" aria-hidden /> {busy ? "Envoi…" : "Remplacer l'image"}
      </button>
      <input
        ref={ref}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy(true);
          const src = await ctx.onUpload(f);
          setBusy(false);
          if (src) patch<El<"image">>({ src });
        }}
      />
      <TextField label="Ou adresse https://" value={el.src.startsWith("deck-assets/") ? "" : el.src} placeholder={el.src.startsWith("deck-assets/") ? "Image déposée" : "https://…"} onChange={(src) => src && patch<El<"image">>({ src })} />
      <TextField label="Texte alternatif (accessibilité)" value={el.alt} maxLength={300} onChange={(alt) => patch<El<"image">>({ alt })} />
      <Row label="Cadrage">
        <Segmented
          label="Cadrage"
          value={el.fit}
          onChange={(fit) => patch<El<"image">>({ fit })}
          options={[
            { value: "contain", label: "Ajuster" },
            { value: "cover", label: "Remplir" },
          ]}
        />
      </Row>
    </Section>
  );
}

function ChartPanel({ el, patch }: P<"chart">) {
  // Grille : ligne 0 = ["", noms des séries…], lignes suivantes = [libellé, valeurs…].
  const grid = useMemo(() => [["", ...el.series.map((s) => s.name)], ...el.labels.map((l, i) => [l, ...el.series.map((s) => (s.values[i] === undefined ? "" : String(s.values[i]).replace(".", ",")))])], [el.labels, el.series]);
  const [errors, setErrors] = useState<string | null>(null);
  const apply = (g: string[][]) => {
    const [head = [], ...body] = g;
    const names = head.slice(1);
    const labels = body.map((r) => (r[0] ?? "").slice(0, 80));
    let bad = 0;
    const series = names.map((name, si) => ({
      name: (name || `Série ${si + 1}`).slice(0, 80),
      values: body.map((r) => {
        const v = Number(String(r[si + 1] ?? "").replace(/\s/g, "").replace(",", "."));
        if (!Number.isFinite(v)) bad++;
        return Number.isFinite(v) ? v : 0;
      }),
    }));
    setErrors(bad ? `${bad} valeur${bad > 1 ? "s" : ""} non numérique${bad > 1 ? "s" : ""} (comptée${bad > 1 ? "s" : ""} 0).` : null);
    if (labels.length && series.length) patch<El<"chart">>({ labels, series }, "data");
  };
  return (
    <Section title="Graphique">
      <Row label="Type">
        <select className={inputCls} value={el.chartType} onChange={(e) => patch<El<"chart">>({ chartType: e.target.value as El<"chart">["chartType"] })}>
          <option value="bar">Barres</option>
          <option value="stacked-bar">Barres empilées</option>
          <option value="line">Courbes</option>
          <option value="area">Aires</option>
          <option value="pie">Secteurs</option>
        </select>
      </Row>
      <TextField label="Titre" value={el.title ?? ""} maxLength={200} onChange={(title) => patch<El<"chart">>({ title: title || undefined })} />
      <TextField label="Unité (ex. %, M€)" value={el.unit ?? ""} maxLength={12} onChange={(unit) => patch<El<"chart">>({ unit: unit || undefined })} />
      <div>
        <p className="mb-1 text-xs font-medium text-ink-600">Données — 1re ligne : séries, 1re colonne : libellés</p>
        <GridField label="Données du graphique" rows={grid} headerRow minRows={2} minCols={2} maxRows={101} maxCols={13} onChange={apply} />
        {errors && <p className="mt-1 text-xs text-amber-700">{errors}</p>}
      </div>
    </Section>
  );
}

function YoutubePanel({ el, patch }: P<"youtube">) {
  const [url, setUrl] = useState(`https://youtu.be/${el.videoId}${el.start ? `?t=${el.start}` : ""}`);
  const parsed = parseYoutube(url);
  return (
    <Section title="Vidéo YouTube">
      <TextField
        label="Lien YouTube"
        value={url}
        onChange={(v) => {
          setUrl(v);
          const p = parseYoutube(v);
          if (p) patch<El<"youtube">>({ videoId: p.videoId, start: p.start });
        }}
      />
      {!parsed && <p className="text-xs text-red-600">Lien non reconnu (youtube.com/watch?v=…, youtu.be/…, /shorts/…).</p>}
      <Row label="Début">
        <NumberField label="Début (secondes)" min={0} value={el.start ?? 0} suffix="s" onChange={(s) => patch<El<"youtube">>({ start: Math.round(s) || undefined })} />
      </Row>
      <p className="text-xs text-ink-500">Lue en mode « youtube-nocookie » (sans cookie publicitaire).</p>
    </Section>
  );
}

function AccordionPanel({ el, patch }: P<"accordion">) {
  const set = (items: El<"accordion">["items"]) => patch<El<"accordion">>({ items }, "items");
  return (
    <Section
      title="Menu déroulant"
      actions={
        <button type="button" disabled={el.items.length >= 20} onClick={() => set([...el.items, { title: `Section ${el.items.length + 1}`, md: "" }])} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 disabled:opacity-40">
          <Plus className="size-3" aria-hidden /> Section
        </button>
      }
    >
      {el.items.map((it, i) => (
        <div key={i} className="space-y-1.5 rounded-lg bg-ink-50 p-2">
          <div className="flex items-center gap-1">
            <input value={it.title} maxLength={200} aria-label={`Titre de la section ${i + 1}`} onChange={(e) => set(el.items.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} className={cx(inputCls, "font-medium")} />
            <MoveButtons i={i} n={el.items.length} onMove={(j) => set(swap(el.items, i, j))} onDelete={el.items.length > 1 ? () => set(el.items.filter((_, j) => j !== i)) : undefined} />
          </div>
          <textarea value={it.md} rows={3} maxLength={8000} aria-label={`Contenu de la section ${i + 1}`} onChange={(e) => set(el.items.map((x, j) => (j === i ? { ...x, md: e.target.value } : x)))} className={cx(inputCls, "resize-y text-xs")} />
        </div>
      ))}
    </Section>
  );
}

function SheetPanel({ el, patch }: P<"sheet">) {
  const grid = toGrid(el.rows);
  const evaluation = useMemo(() => {
    try {
      return evaluateSheet(grid);
    } catch {
      return null;
    }
  }, [el.rows]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Section title="Tableur">
      {el.ref && !el.rows ? (
        <p className="text-xs text-ink-500">Feuille volumineuse stockée à part ({el.ref}) : modifiable par import uniquement.</p>
      ) : (
        <GridField
          label="Cellules du tableur"
          rows={grid.length ? grid : [[""]]}
          colLabels
          maxRows={40}
          maxCols={26}
          onChange={(g) => patch<El<"sheet">>({ rows: fromGrid(g) }, "rows")}
          below={(r, c) => {
            const raw = grid[r]?.[c] ?? "";
            if (!raw.startsWith("=") || !evaluation) return null;
            return <span className="block bg-brand-50 px-1.5 pb-0.5 font-mono text-[10px] text-brand-800">= {formatCellValue(evaluation.values[r]?.[c] ?? null)}</span>;
          }}
        />
      )}
      <p className="text-xs text-ink-500">Formules : commencez par « = » (ex. =SOMME(B2:B4), =B2/B3).</p>
      <Toggle checked={el.learnerEditable} onChange={(learnerEditable) => patch<El<"sheet">>({ learnerEditable })} label="Modifiable par l'apprenant" description="Ses valeurs sont enregistrées pour lui seul." />
    </Section>
  );
}

function CheckPanel({ el, patch }: P<"check">) {
  const set = (options: El<"check">["options"]) => patch<El<"check">>({ options }, "options");
  return (
    <Section
      title="Question d'entraînement"
      actions={
        <button type="button" disabled={el.options.length >= 8} onClick={() => set([...el.options, { id: newId("o", 6), text: `Réponse ${String.fromCharCode(65 + el.options.length)}`, correct: false }])} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 disabled:opacity-40">
          <Plus className="size-3" aria-hidden /> Réponse
        </button>
      }
    >
      <TextField label="Question" multiline rows={2} value={el.prompt} maxLength={1000} onChange={(prompt) => patch<El<"check">>({ prompt })} />
      <fieldset className="space-y-1">
        <legend className="mb-1 text-xs font-medium text-ink-600">Réponses (cochez les bonnes)</legend>
        {el.options.map((o, i) => (
          <div key={o.id} className="flex items-center gap-1.5">
            <input type="checkbox" checked={o.correct} aria-label={`Réponse ${i + 1} correcte`} onChange={(e) => set(el.options.map((x) => (x.id === o.id ? { ...x, correct: e.target.checked } : x)))} className="size-4 rounded border-ink-300 text-brand-600" />
            <input value={o.text} maxLength={300} aria-label={`Texte de la réponse ${i + 1}`} onChange={(e) => set(el.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)))} className={inputCls} />
            <MoveButtons i={i} n={el.options.length} onMove={(j) => set(swap(el.options, i, j))} onDelete={el.options.length > 2 ? () => set(el.options.filter((x) => x.id !== o.id)) : undefined} />
          </div>
        ))}
      </fieldset>
      {!el.options.some((o) => o.correct) && <p className="text-xs text-amber-700">Aucune bonne réponse cochée.</p>}
      <TextField label="Explication (affichée après réponse)" multiline rows={2} value={el.explanation ?? ""} maxLength={8000} onChange={(explanation) => patch<El<"check">>({ explanation: explanation || undefined })} />
    </Section>
  );
}

function MoveButtons({ i, n, onMove, onDelete }: { i: number; n: number; onMove: (j: number) => void; onDelete?: () => void }) {
  return (
    <span className="flex shrink-0">
      <button type="button" disabled={i === 0} onClick={() => onMove(i - 1)} className="rounded p-1 text-ink-400 hover:text-ink-800 disabled:opacity-30" aria-label="Monter">
        <ArrowUp className="size-3.5" aria-hidden />
      </button>
      <button type="button" disabled={i === n - 1} onClick={() => onMove(i + 1)} className="rounded p-1 text-ink-400 hover:text-ink-800 disabled:opacity-30" aria-label="Descendre">
        <ArrowDown className="size-3.5" aria-hidden />
      </button>
      {onDelete && (
        <button type="button" onClick={onDelete} className="rounded p-1 text-ink-400 hover:text-red-600" aria-label="Supprimer">
          <Trash2 className="size-3.5" aria-hidden />
        </button>
      )}
    </span>
  );
}

function swap<T>(list: T[], i: number, j: number): T[] {
  const out = [...list];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}

export function useUploadImage(courseId: string, lessonId: string) {
  const toast = useToast();
  return async (file: File): Promise<string | null> => {
    try {
      const { uploadDeckImage } = await import("./assets");
      return await uploadDeckImage(courseId, lessonId, file);
    } catch (err) {
      toast.error(err instanceof Error && err.name !== "FirebaseError" ? err.message : err);
      return null;
    }
  };
}
