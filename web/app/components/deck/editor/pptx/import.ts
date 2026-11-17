/**
 * Phase 2 — éditeur : import PowerPoint (.pptx) dans le navigateur (JSZip + lecture du XML).
 *
 * Chaque diapositive devient une slide éditable, élément par élément :
 *  - zones de texte (y compris les espaces réservés du masque : position et taille héritées) → texte Markdown ;
 *  - images → déposées dans Storage (deck-assets/…) ; formes simples, connecteurs → formes ;
 *  - tableaux → tableau ; graphiques natifs (barres, courbes, aires, secteurs) → graphique ;
 *  - notes du présentateur → script oral ; fond uni / image ; diapositive masquée → slide masquée.
 * Ce qui ne peut pas être reproduit fidèlement est signalé dans un rapport d'import (SmartArt, médias, animations,
 * dégradés, décor du masque, cellules fusionnées…). Positions converties depuis les EMU vers le canevas 1920×1080.
 */
import JSZip from "jszip";
import { DECK_HEIGHT, DECK_WIDTH, type DeckElement, type Slide } from "@shared/deck";
import { newId } from "../factory";
import {
  all,
  at,
  attr,
  colorOf,
  emuToPx,
  fontPx,
  frameFor,
  kid,
  kids,
  numAttr,
  ooxmlAngle,
  parseXml,
  readColor,
  readScheme,
  readXfrm,
  textBodyToMarkdown,
  type EmuBox,
  type Frame,
  type SchemeColors,
} from "./ooxml";

export interface ImportWarning {
  /** Numéro de diapositive (1-based) ou null pour le fichier. */
  slide: number | null;
  message: string;
}

export interface ImportReport {
  slides: number;
  elements: number;
  images: number;
  notes: number;
  warnings: ImportWarning[];
}

export interface ImportOptions {
  /** Dépose une image et renvoie la valeur de `src` (chemin Storage). Absent : images ignorées (signalées). */
  upload?: (data: Blob, type: string) => Promise<string>;
  /** Progression (diapositive traitée, total). */
  onProgress?: (done: number, total: number) => void;
}

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif" };
const MAX_ELEMENTS = 80;

/** Résout un chemin relatif d'une relation (« ../media/image1.png » depuis « ppt/slides/slide1.xml »). */
export function resolvePath(from: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = from.split("/").slice(0, -1);
  for (const seg of target.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}

const relsPath = (part: string) => {
  const i = part.lastIndexOf("/");
  return `${part.slice(0, i)}/_rels/${part.slice(i + 1)}.rels`;
};

interface Rel {
  id: string;
  type: string;
  target: string;
  external: boolean;
}

class Package {
  private cache = new Map<string, Document | null>();
  constructor(private zip: JSZip) {}
  async xml(path: string): Promise<Document | null> {
    if (this.cache.has(path)) return this.cache.get(path)!;
    const f = this.zip.file(path);
    const doc = f ? parseXml(await f.async("text")) : null;
    this.cache.set(path, doc);
    return doc;
  }
  async rels(part: string): Promise<Map<string, Rel>> {
    const doc = await this.xml(relsPath(part));
    const m = new Map<string, Rel>();
    for (const r of all(doc, "Relationship")) {
      const external = attr(r, "TargetMode") === "External";
      const target = attr(r, "Target") ?? "";
      m.set(attr(r, "Id") ?? "", { id: attr(r, "Id") ?? "", type: attr(r, "Type") ?? "", target: external ? target : resolvePath(part, target), external });
    }
    return m;
  }
  async relOfType(part: string, suffix: string): Promise<string | null> {
    for (const r of (await this.rels(part)).values()) if (r.type.endsWith(suffix) && !r.external) return r.target;
    return null;
  }
  async bytes(path: string): Promise<Blob | null> {
    const f = this.zip.file(path);
    return f ? await f.async("blob") : null;
  }
}

interface Placeholder {
  type: string;
  idx: string | null;
}

const phOf = (sp: Element): Placeholder | null => {
  const ph = at(sp, "nvSpPr", "nvPr", "ph") ?? at(sp, "nvPicPr", "nvPr", "ph") ?? at(sp, "nvGraphicFramePr", "nvPr", "ph");
  return ph ? { type: attr(ph, "type") ?? "obj", idx: attr(ph, "idx") } : null;
};

const isTitle = (ph: Placeholder | null) => !!ph && (ph.type === "title" || ph.type === "ctrTitle");
const isBody = (ph: Placeholder | null) => !!ph && (ph.type === "body" || ph.type === "obj");

/** Espace réservé correspondant dans une disposition / un masque (même idx, sinon même type). */
function findPlaceholder(doc: Document | null, ph: Placeholder): Element | null {
  if (!doc) return null;
  const shapes = all(doc, "sp");
  const withPh = shapes.map((s) => ({ s, p: phOf(s) })).filter((x) => x.p);
  const norm = (t: string) => (t === "ctrTitle" ? "title" : t === "subTitle" ? "body" : t);
  return (
    (ph.idx ? withPh.find((x) => x.p!.idx === ph.idx)?.s : undefined) ??
    withPh.find((x) => norm(x.p!.type) === norm(ph.type))?.s ??
    null
  );
}

interface Ctx {
  pkg: Package;
  part: string;
  rels: Map<string, Rel>;
  frame: Frame;
  scheme: SchemeColors;
  layout: Document | null;
  master: Document | null;
  slideNo: number;
  warn: (message: string) => void;
  opts: ImportOptions;
  stats: { images: number };
}

type Transform = (b: EmuBox) => EmuBox;
const identity: Transform = (b) => b;

/** Position d'une forme, héritée de la disposition puis du masque pour un espace réservé sans position propre. */
function boxOf(sp: Element, ctx: Ctx, propsName = "spPr"): ReturnType<typeof readXfrm> {
  const own = readXfrm(at(sp, propsName, "xfrm") ?? at(sp, "xfrm"));
  if (own) return own;
  const ph = phOf(sp);
  if (!ph) return null;
  for (const doc of [ctx.layout, ctx.master]) {
    const inherited = findPlaceholder(doc, ph);
    const b = inherited && readXfrm(at(inherited, "spPr", "xfrm"));
    if (b) return b;
  }
  return null;
}

/** Taille par défaut d'un espace réservé (masque : titleStyle / bodyStyle / otherStyle, niveau 1). */
function defaultSize(ph: Placeholder | null, ctx: Ctx): number {
  const style = isTitle(ph) ? "titleStyle" : ph ? "bodyStyle" : "otherStyle";
  for (const doc of [ctx.layout, ctx.master]) {
    const inherited = ph && findPlaceholder(doc, ph);
    const fromPh = numAttr(at(inherited, "txBody", "lstStyle", "lvl1pPr", "defRPr"), "sz");
    if (fromPh) return fromPh;
  }
  return numAttr(at(all(ctx.master, "txStyles")[0] ?? null, style, "lvl1pPr", "defRPr"), "sz") ?? (isTitle(ph) ? 4400 : 1800);
}

/** Le masque met-il des puces aux zones de contenu ? */
function bodyBullets(ctx: Ctx): boolean {
  const lvl1 = at(all(ctx.master, "txStyles")[0] ?? null, "bodyStyle", "lvl1pPr");
  return !!lvl1 && !kid(lvl1, "buNone") && (!!kid(lvl1, "buChar") || !!kid(lvl1, "buAutoNum"));
}

const SHAPES: Record<string, "rect" | "rounded" | "ellipse" | "line" | "arrow"> = {
  rect: "rect",
  roundRect: "rounded",
  snipRoundRect: "rounded",
  round2SameRect: "rounded",
  ellipse: "ellipse",
  line: "line",
  straightConnector1: "line",
  rightArrow: "arrow",
  leftArrow: "arrow",
};

const clampSize = (n: number) => Math.max(8, Math.min(240, Math.round(n)));

async function shapeToElements(sp: Element, ctx: Ctx, tf: Transform): Promise<DeckElement[]> {
  const ph = phOf(sp);
  const xf = boxOf(sp, ctx);
  if (!xf) {
    ctx.warn("Une forme sans position a été ignorée.");
    return [];
  }
  const px = emuToPx(ctx.frame, tf(xf));
  const rotate = xf.rot ? ooxmlAngle(xf.rot) : undefined;
  const spPr = kid(sp, "spPr");
  const geom = attr(kid(spPr, "prstGeom"), "prst");
  const out: DeckElement[] = [];

  if (kid(spPr, "gradFill")) ctx.warn("Dégradé remplacé par une couleur unie.");
  const fill = kid(spPr, "noFill") ? null : readColor(spPr, ctx.scheme);
  const ln = kid(spPr, "ln");
  const stroke = ln && !kid(ln, "noFill") ? readColor(ln, ctx.scheme) : null;
  const strokeWidth = ln ? Math.min(40, Math.round(((numAttr(ln, "w") ?? 12_700) * ctx.frame.scale) / 1)) : 0;
  const custGeom = !!kid(spPr, "custGeom");
  if (custGeom) ctx.warn("Forme libre remplacée par un rectangle.");
  if (geom && !SHAPES[geom] && (fill || stroke)) ctx.warn(`Forme « ${geom} » approximée par un rectangle.`);

  if ((fill || stroke) && !ph) {
    const shape = (geom && SHAPES[geom]) || (geom === "ellipse" ? "ellipse" : "rect");
    out.push({ id: newId(), kind: "shape", ...px, rotate, step: 0, anim: "none", shape, fill: fill ?? undefined, stroke: stroke ?? undefined, strokeWidth: stroke ? Math.max(1, strokeWidth) : 0 });
  }

  const body = kid(sp, "txBody");
  const text = textBodyToMarkdown(body, { bulletsByDefault: isBody(ph) && bodyBullets(ctx), scheme: ctx.scheme });
  if (text.md.trim()) {
    const scaleAttr = numAttr(at(body, "bodyPr", "normAutofit"), "fontScale");
    const sz = (text.size ?? defaultSize(ph, ctx)) * (scaleAttr ? scaleAttr / 100_000 : 1);
    const anchor = attr(kid(body, "bodyPr"), "anchor");
    let md = text.md;
    if (md.length > 8000) {
      md = md.slice(0, 8000);
      ctx.warn("Texte très long tronqué à 8 000 caractères.");
    }
    out.push({
      id: newId(),
      kind: "text",
      ...px,
      rotate,
      step: 0,
      anim: "none",
      md,
      style: {
        font: text.mono ? "mono" : isTitle(ph) ? "display" : "body",
        size: clampSize(fontPx(ctx.frame, sz)),
        weight: text.allBold ? "bold" : "regular",
        color: text.color ?? undefined,
        align: text.align ?? (ph?.type === "ctrTitle" || ph?.type === "subTitle" ? "center" : "left"),
        valign: anchor === "ctr" ? "middle" : anchor === "b" ? "bottom" : isTitle(ph) && anchor !== "t" ? "middle" : "top",
      },
    });
  }
  return out;
}

function connectorToElement(cxn: Element, ctx: Ctx, tf: Transform): DeckElement | null {
  const xf = readXfrm(at(cxn, "spPr", "xfrm"));
  if (!xf) return null;
  const b = emuToPx(ctx.frame, tf(xf));
  const ln = at(cxn, "spPr", "ln");
  const stroke = readColor(ln, ctx.scheme) ?? undefined;
  const sw = Math.max(2, Math.min(40, Math.round((numAttr(ln, "w") ?? 19_050) * ctx.frame.scale)));
  const arrow = !!(kid(ln, "tailEnd") && attr(kid(ln, "tailEnd"), "type") !== "none") || !!(kid(ln, "headEnd") && attr(kid(ln, "headEnd"), "type") !== "none");
  // Segment de (x, y) à (x + w, y + h) selon les retournements → ligne horizontale pivotée autour de son centre.
  const dx = (xf.flipH ? -1 : 1) * b.w;
  const dy = (xf.flipV ? -1 : 1) * (b.h <= 1 ? 0 : b.h);
  const len = Math.max(4, Math.round(Math.hypot(dx, dy)));
  const cx = b.x + b.w / 2;
  const cy = b.y + (b.h <= 1 ? 0 : b.h / 2);
  const h = Math.max(sw * 4, 16);
  const angle = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + ooxmlAngle(xf.rot)) * 10) / 10;
  return { id: newId(), kind: "shape", shape: arrow ? "arrow" : "line", x: Math.round(cx - len / 2), y: Math.round(cy - h / 2), w: len, h, rotate: angle || undefined, stroke, strokeWidth: sw, step: 0, anim: "none" };
}

async function pictureToElement(pic: Element, ctx: Ctx, tf: Transform): Promise<DeckElement | null> {
  if (at(pic, "nvPicPr", "nvPr", "videoFile") || at(pic, "nvPicPr", "nvPr", "audioFile") || all(pic, "media").length) {
    ctx.warn("Vidéo ou son intégré non importé (utilisez un élément YouTube).");
    return null;
  }
  const xf = boxOf(pic, ctx);
  const embed = attr(at(pic, "blipFill", "blip"), "r:embed");
  const rel = embed ? ctx.rels.get(embed) : undefined;
  if (!xf || !rel) return null;
  const src = await uploadPart(rel, ctx);
  if (!src) return null;
  const alt = attr(at(pic, "nvPicPr", "cNvPr"), "descr") ?? attr(at(pic, "nvPicPr", "cNvPr"), "name") ?? "";
  if (kid(kid(pic, "blipFill"), "srcRect")) ctx.warn("Image recadrée : le recadrage n'est pas conservé.");
  const box = emuToPx(ctx.frame, tf(xf));
  return { id: newId(), kind: "image", ...box, rotate: xf.rot ? ooxmlAngle(xf.rot) : undefined, step: 0, anim: "none", src, alt: alt.slice(0, 300), fit: "cover" };
}

async function uploadPart(rel: Rel, ctx: Ctx): Promise<string | null> {
  if (rel.external) {
    if (/^https:\/\//i.test(rel.target)) return rel.target;
    ctx.warn("Image liée (non incorporée) ignorée.");
    return null;
  }
  const ext = rel.target.split(".").pop()?.toLowerCase() ?? "";
  const type = MIME[ext];
  if (!type) {
    ctx.warn(`Image au format ${ext.toUpperCase() || "inconnu"} non prise en charge (EMF, WMF, TIFF, SVG…) : exportez-la en PNG.`);
    return null;
  }
  if (!ctx.opts.upload) return null;
  const blob = await ctx.pkg.bytes(rel.target);
  if (!blob) return null;
  try {
    const src = await ctx.opts.upload(blob, type);
    ctx.stats.images++;
    return src;
  } catch (err) {
    ctx.warn(`Image non importée : ${err instanceof Error ? err.message : "erreur d'envoi"}`);
    return null;
  }
}

function tableToElement(frameEl: Element, tbl: Element, ctx: Ctx, tf: Transform): DeckElement | null {
  const xf = readXfrm(kid(frameEl, "xfrm"));
  if (!xf) return null;
  let rows = kids(tbl, "tr").map((tr) =>
    kids(tr, "tc").map((tc) => {
      if (attr(tc, "gridSpan") || attr(tc, "rowSpan") || attr(tc, "hMerge") || attr(tc, "vMerge")) ctx.warn("Cellules fusionnées : le tableau est importé sans fusion.");
      return textBodyToMarkdown(kid(tc, "txBody")).plain.replace(/\s*\n\s*/g, " ").slice(0, 500);
    }),
  );
  if (rows.length > 60 || rows.some((r) => r.length > 20)) {
    ctx.warn("Tableau tronqué à 60 lignes × 20 colonnes.");
    rows = rows.slice(0, 60).map((r) => r.slice(0, 20));
  }
  if (!rows.length) return null;
  return {
    id: newId(),
    kind: "table",
    ...emuToPx(ctx.frame, tf(xf)),
    step: 0,
    anim: "none",
    header: attr(kid(tbl, "tblPr"), "firstRow") === "1",
    rows: rows.map((cells) => ({ cells })),
  };
}

const num = (s: string | null | undefined) => {
  const v = Number(s);
  return Number.isFinite(v) ? v : 0;
};

/** Valeurs mises en cache d'une référence de graphique (c:strCache / c:numCache), indexées par c:pt@idx. */
function cacheValues(ref: Element | null): string[] {
  const cache = ref && (all(ref, "strCache")[0] ?? all(ref, "numCache")[0] ?? all(ref, "strLit")[0] ?? all(ref, "numLit")[0]);
  if (!cache) return [];
  const count = numAttr(kid(cache, "ptCount"), "val") ?? 0;
  const out: string[] = Array(count).fill("");
  for (const pt of kids(cache, "pt")) out[numAttr(pt, "idx") ?? out.length] = kid(pt, "v")?.textContent ?? "";
  return out;
}

async function chartToElement(frameEl: Element, chartRef: Element, ctx: Ctx, tf: Transform): Promise<DeckElement | null> {
  const xf = readXfrm(kid(frameEl, "xfrm"));
  const rel = ctx.rels.get(attr(chartRef, "r:id") ?? "");
  if (!xf || !rel) return null;
  const doc = await ctx.pkg.xml(rel.target);
  const plot = all(doc, "plotArea")[0];
  const typed = kids(plot).find((e) => e.localName.endsWith("Chart"));
  if (!typed) return null;
  const map: Record<string, "bar" | "line" | "area" | "pie"> = { barChart: "bar", bar3DChart: "bar", lineChart: "line", line3DChart: "line", areaChart: "area", area3DChart: "area", pieChart: "pie", pie3DChart: "pie", doughnutChart: "pie" };
  let chartType: "bar" | "line" | "area" | "pie" | "stacked-bar" = map[typed.localName] ?? "bar";
  if (!map[typed.localName]) ctx.warn(`Graphique « ${typed.localName.replace("Chart", "")} » converti en barres.`);
  if (chartType === "bar" && /stacked/i.test(attr(kid(typed, "grouping"), "val") ?? "")) chartType = "stacked-bar";
  if (kids(plot).filter((e) => e.localName.endsWith("Chart")).length > 1) ctx.warn("Graphique combiné : seule la première série de graphiques est importée.");
  const sers = kids(typed, "ser").slice(0, 12);
  if (!sers.length) return null;
  const labels = cacheValues(kid(sers[0]!, "cat")).map((l) => l.slice(0, 80));
  const series = sers.map((s, i) => ({
    name: (all(kid(s, "tx"), "v")[0]?.textContent ?? `Série ${i + 1}`).slice(0, 80),
    values: cacheValues(kid(s, "val")).slice(0, 100).map(num),
  }));
  const n = Math.max(1, Math.min(100, Math.max(labels.length, ...series.map((s) => s.values.length))));
  const title = all(at(doc?.documentElement ?? null, "chart", "title"), "t").map((t) => t.textContent ?? "").join("").trim();
  return {
    id: newId(),
    kind: "chart",
    ...emuToPx(ctx.frame, tf(xf)),
    step: 0,
    anim: "none",
    chartType,
    title: title ? title.slice(0, 200) : undefined,
    labels: Array.from({ length: n }, (_, i) => labels[i] || String(i + 1)),
    series: series.map((s) => ({ ...s, values: Array.from({ length: n }, (_, i) => s.values[i] ?? 0) })),
  };
}

async function treeToElements(tree: Element, ctx: Ctx, tf: Transform): Promise<DeckElement[]> {
  const out: DeckElement[] = [];
  for (const node of kids(tree)) {
    switch (node.localName) {
      case "sp":
        out.push(...(await shapeToElements(node, ctx, tf)));
        break;
      case "pic": {
        const el = await pictureToElement(node, ctx, tf);
        if (el) out.push(el);
        break;
      }
      case "cxnSp": {
        const el = connectorToElement(node, ctx, tf);
        if (el) out.push(el);
        break;
      }
      case "graphicFrame": {
        const data = at(node, "graphic", "graphicData");
        const uri = attr(data, "uri") ?? "";
        const tbl = kid(data, "tbl");
        const chart = kid(data, "chart");
        if (tbl) {
          const el = tableToElement(node, tbl, ctx, tf);
          if (el) out.push(el);
        } else if (chart) {
          const el = await chartToElement(node, chart, ctx, tf);
          if (el) out.push(el);
        } else if (uri.includes("diagram")) ctx.warn("SmartArt non importé : recréez-le avec des formes ou un menu déroulant.");
        else if (uri.includes("ole")) ctx.warn("Objet incorporé (OLE) non importé.");
        else ctx.warn("Objet graphique non pris en charge ignoré.");
        break;
      }
      case "grpSp": {
        const gx = at(node, "grpSpPr", "xfrm");
        const off = readXfrm(gx);
        const chOff = kid(gx, "chOff");
        const chExt = kid(gx, "chExt");
        if (off?.rot) ctx.warn("Groupe pivoté : la rotation du groupe n'est pas conservée.");
        let child: Transform = identity;
        if (off && chOff && chExt) {
          const sx = off.cx / (numAttr(chExt, "cx") || off.cx || 1);
          const sy = off.cy / (numAttr(chExt, "cy") || off.cy || 1);
          const ox = numAttr(chOff, "x") ?? 0;
          const oy = numAttr(chOff, "y") ?? 0;
          child = (b) => tf({ x: off.x + (b.x - ox) * sx, y: off.y + (b.y - oy) * sy, cx: b.cx * sx, cy: b.cy * sy });
        }
        out.push(...(await treeToElements(node, ctx, child)));
        break;
      }
      case "AlternateContent": {
        const fallback = kid(node, "Fallback") ?? kid(node, "Choice");
        if (fallback) out.push(...(await treeToElements(fallback, ctx, tf)));
        break;
      }
      default:
        break;
    }
  }
  return out;
}

async function background(ctx: Ctx, docs: (Document | null)[]): Promise<Slide["background"]> {
  for (const doc of docs) {
    const bg = all(doc, "bg")[0];
    if (!bg) continue;
    const bgPr = kid(bg, "bgPr");
    if (bgPr) {
      const color = readColor(bgPr, ctx.scheme);
      if (color) return { color };
      const blip = at(bgPr, "blipFill", "blip");
      if (blip && doc === docs[0]) {
        const rel = ctx.rels.get(attr(blip, "r:embed") ?? "");
        const image = rel ? await uploadPart(rel, ctx) : null;
        if (image) return { image };
      }
      const grad = kid(bgPr, "gradFill");
      if (grad) {
        ctx.warn("Fond en dégradé remplacé par sa première couleur.");
        const color = colorOf(all(grad, "gs")[0] ?? null, ctx.scheme);
        return color ? { color } : {};
      }
    }
    const color = colorOf(kid(bg, "bgRef"), ctx.scheme);
    if (color) return { color };
  }
  return {};
}

/** Texte des notes du présentateur (zone « body » de la page de notes). */
async function notesOf(pkg: Package, part: string): Promise<string> {
  const target = await pkg.relOfType(part, "/notesSlide");
  if (!target) return "";
  const doc = await pkg.xml(target);
  const body = all(doc, "sp").find((sp) => phOf(sp)?.type === "body");
  return textBodyToMarkdown(body ? kid(body, "txBody") : null).plain.slice(0, 8000);
}

/** Décor du masque / de la disposition (logos, bandeaux) : non importé, signalé une fois. */
function hasDecor(doc: Document | null): boolean {
  const tree = all(doc, "spTree")[0];
  return kids(tree).some((n) => (n.localName === "pic" || n.localName === "sp" || n.localName === "grpSp") && !phOf(n));
}

export async function importPptx(file: Blob | ArrayBuffer, opts: ImportOptions = {}): Promise<{ title: string; slides: Slide[]; report: ImportReport }> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error("Fichier illisible : choisissez une présentation PowerPoint (.pptx).");
  }
  const pkg = new Package(zip);
  const pres = await pkg.xml("ppt/presentation.xml");
  if (!pres) throw new Error("Ce fichier n'est pas une présentation PowerPoint (.pptx). Les anciens fichiers .ppt doivent d'abord être enregistrés au format .pptx.");
  const report: ImportReport = { slides: 0, elements: 0, images: 0, notes: 0, warnings: [] };
  const seen = new Set<string>();
  const warnFor = (slide: number | null) => (message: string) => {
    const k = `${slide}|${message}`;
    if (!seen.has(k)) {
      seen.add(k);
      report.warnings.push({ slide, message });
    }
  };

  const sz = all(pres, "sldSz")[0];
  const frame = frameFor(numAttr(sz, "cx") ?? 0, numAttr(sz, "cy") ?? 0);
  const cx = numAttr(sz, "cx") ?? 0;
  const cy = numAttr(sz, "cy") ?? 0;
  if (cx && cy && Math.abs(cx / cy - 16 / 9) > 0.02) warnFor(null)(`Format ${Math.round((cx / cy) * 100) / 100}:1 : les diapositives sont centrées dans le format 16:9.`);

  const presRels = await pkg.rels("ppt/presentation.xml");
  const order = all(pres, "sldId")
    .map((s) => presRels.get(attr(s, "r:id") ?? ""))
    .filter((r): r is Rel => !!r && r.type.endsWith("/slide"));
  const core = await pkg.xml("docProps/core.xml");
  const title = (all(core, "title")[0]?.textContent ?? "").trim();
  const slides: Slide[] = [];
  let decorWarned = false;

  for (let i = 0; i < order.length; i++) {
    const part = order[i]!.target;
    const doc = await pkg.xml(part);
    if (!doc) continue;
    const warn = warnFor(i + 1);
    const layoutPart = await pkg.relOfType(part, "/slideLayout");
    const layout = layoutPart ? await pkg.xml(layoutPart) : null;
    const masterPart = layoutPart ? await pkg.relOfType(layoutPart, "/slideMaster") : null;
    const master = masterPart ? await pkg.xml(masterPart) : null;
    const themePart = masterPart ? await pkg.relOfType(masterPart, "/theme") : null;
    const scheme = readScheme(themePart ? await pkg.xml(themePart) : null);
    const ctx: Ctx = { pkg, part, rels: await pkg.rels(part), frame, scheme, layout, master, slideNo: i + 1, warn, opts, stats: report };

    const tree = all(doc, "spTree")[0];
    let elements = tree ? await treeToElements(tree, ctx, identity) : [];
    if (elements.length > MAX_ELEMENTS) {
      warn(`${elements.length} éléments : seuls les ${MAX_ELEMENTS} premiers sont importés.`);
      elements = elements.slice(0, MAX_ELEMENTS);
    }
    if (all(doc, "timing")[0] && all(all(doc, "timing")[0]!, "par").length) warn("Animations PowerPoint non importées : définissez les étapes dans l'éditeur.");
    if (all(doc, "transition")[0]) warn("Transition de diapositive ignorée.");
    if (!decorWarned && (hasDecor(layout) || hasDecor(master))) {
      decorWarned = true;
      warnFor(null)("Décor du masque (logos, bandeaux) non importé : ajoutez-le aux slides si besoin.");
    }
    // Éléments hors du canevas : signalés (souvent des notes de travail posées à côté de la diapositive).
    if (elements.some((e) => e.x + e.w < 0 || e.y + e.h < 0 || e.x > DECK_WIDTH || e.y > DECK_HEIGHT)) warn("Des éléments sont placés hors de la diapositive.");

    const notes = await notesOf(pkg, part);
    if (notes) report.notes++;
    slides.push({
      order: slides.length,
      background: await background(ctx, [doc, layout, master]),
      elements,
      notes,
      hidden: attr(all(doc, "sld")[0] ?? null, "show") === "0",
    });
    report.elements += elements.length;
    opts.onProgress?.(i + 1, order.length);
  }
  report.slides = slides.length;
  if (!slides.length) throw new Error("Aucune diapositive trouvée dans ce fichier.");
  return { title, slides, report };
}
