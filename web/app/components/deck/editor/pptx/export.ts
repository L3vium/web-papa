/**
 * Phase 2 — éditeur : export PowerPoint (.pptx) avec PptxGenJS (MIT), chargé à la demande.
 *  - texte (gras, italique, listes, liens), formes, images, tableaux, graphiques NATIFS (modifiables dans
 *    PowerPoint), notes du présentateur, fond, slides masquées ;
 *  - YouTube → miniature (ou vignette) cliquable ; menu déroulant → sections dépliées ; encadré → zone colorée ;
 *  - tableur → tableau des valeurs calculées ; question d'entraînement → question + réponses (corrigé en notes) ;
 *  - champ de saisie → consigne + cadre vide.
 * Les animations ne sont pas exportées (PptxGenJS ne les gère pas) : les étapes figurent dans les notes.
 */
import type PptxGenJS from "pptxgenjs";
import { DECK_HEIGHT, DECK_WIDTH, type DeckElement, type DeckTheme, type Slide } from "@shared/deck";
import { evaluateSheet, formatCellValue } from "@shared/sheet";
import { markdownParagraphs, markdownPlain, type MdParagraph } from "./markdown";
import { pxToIn } from "./ooxml";

const hex = (c: string | undefined, fallback: string) => (c ?? fallback).replace("#", "").toUpperCase();
/** px du canevas → points (diapositive de 13,333 po = 960 pt pour 1920 px). */
const pt = (px: number) => Math.round(((px * 960) / DECK_WIDTH) * 10) / 10;
const FONTS = { display: "Georgia", body: "Calibri", mono: "Consolas" } as const;

const TONES = {
  info: { bg: "EEF4FB", border: "4B6A88", fg: "172C42", label: "Information" },
  key: { bg: "ECFDF6", border: "07916D", fg: "0B4B3D", label: "À retenir" },
  warning: { bg: "FFF8E6", border: "D6A23F", fg: "5B3D09", label: "Attention" },
  success: { bg: "EFFAF3", border: "16A34A", fg: "14532D", label: "Bonne pratique" },
} as const;

export interface ExportOptions {
  fileName: string;
  /** Image en data URL (chemin Storage ou https) ; null si indisponible. */
  imageData: (src: string) => Promise<string | null>;
  includeHidden?: boolean;
}

type TextRun = PptxGenJS.TextProps;

function runs(paragraphs: MdParagraph[], base: { size: number; color?: string; bold?: boolean }): TextRun[] {
  const out: TextRun[] = [];
  paragraphs.forEach((p, pi) => {
    const size = p.heading ? Math.round(base.size * (p.heading === 1 ? 1.5 : p.heading === 2 ? 1.3 : 1.15)) : base.size;
    p.runs.forEach((r, ri) => {
      const last = ri === p.runs.length - 1;
      out.push({
        text: r.text,
        options: {
          bold: r.bold || base.bold,
          italic: r.italic,
          fontSize: size,
          color: base.color,
          hyperlink: r.link ? { url: r.link } : undefined,
          bullet: ri === 0 && p.bullet ? (p.bullet === "number" ? { type: "number" } : true) : undefined,
          indentLevel: ri === 0 && p.bullet ? p.level : undefined,
          breakLine: last && pi < paragraphs.length - 1,
        },
      });
    });
    if (!p.runs.length && pi < paragraphs.length - 1) out.push({ text: "", options: { breakLine: true } });
  });
  return out;
}

const box = (el: Pick<DeckElement, "x" | "y" | "w" | "h" | "rotate">) => ({ x: pxToIn(el.x), y: pxToIn(el.y), w: pxToIn(el.w), h: pxToIn(el.h), rotate: el.rotate || undefined });

async function addElement(pptx: PptxGenJS, s: PptxGenJS.Slide, el: DeckElement, theme: DeckTheme, opts: ExportOptions, notes: string[]) {
  const b = box(el);
  const text = hex(theme.text, "14213D");
  switch (el.kind) {
    case "text": {
      const st = el.style;
      s.addText(runs(markdownParagraphs(el.md), { size: pt(st.size ?? 36), color: hex(st.color, text), bold: st.weight === "bold" }), {
        ...b,
        fontFace: FONTS[st.font ?? "body"],
        align: st.align ?? "left",
        valign: st.valign === "middle" ? "middle" : st.valign === "bottom" ? "bottom" : "top",
        margin: 0,
      });
      return;
    }
    case "image": {
      const data = await opts.imageData(el.src);
      if (data) s.addImage({ data, ...b, altText: el.alt, sizing: { type: el.fit === "cover" ? "cover" : "contain", w: b.w, h: b.h } });
      else s.addText("Image indisponible", { ...b, fill: { color: "EEF2F6" }, color: "4B6A88", align: "center", valign: "middle", fontSize: 12 });
      return;
    }
    case "shape": {
      const line = el.stroke || el.shape === "line" || el.shape === "arrow" ? { color: hex(el.stroke, text), width: pt(Math.max(el.strokeWidth ?? 0, el.shape === "line" || el.shape === "arrow" ? 4 : 1)) } : undefined;
      if (el.shape === "line" || el.shape === "arrow") {
        s.addShape(pptx.ShapeType.line, { x: b.x, y: pxToIn(el.y + el.h / 2), w: b.w, h: 0, rotate: b.rotate, line: { ...line!, endArrowType: el.shape === "arrow" ? "triangle" : undefined } });
        return;
      }
      const type = el.shape === "ellipse" ? pptx.ShapeType.ellipse : el.shape === "rounded" ? pptx.ShapeType.roundRect : pptx.ShapeType.rect;
      s.addShape(type, { ...b, fill: { color: hex(el.fill, theme.primary) }, line: el.strokeWidth ? line : undefined, rectRadius: el.shape === "rounded" ? 0.12 : undefined });
      return;
    }
    case "table": {
      const rows = el.rows.map((r, ri) =>
        r.cells.map((c) => ({
          text: c,
          options: el.header && ri === 0 ? { bold: true, color: "FFFFFF", fill: { color: hex(theme.primary, "0B1F3A") } } : { color: text },
        })),
      );
      s.addTable(rows, { x: b.x, y: b.y, w: b.w, fontSize: 13, border: { type: "solid", pt: 0.5, color: "D0D7DE" }, fontFace: FONTS.body, margin: 0.06 });
      return;
    }
    case "chart": {
      const pie = el.chartType === "pie";
      const type = pie ? pptx.ChartType.pie : el.chartType === "line" ? pptx.ChartType.line : el.chartType === "area" ? pptx.ChartType.area : pptx.ChartType.bar;
      const data = (pie ? el.series.slice(0, 1) : el.series).map((sr) => ({ name: sr.name, labels: el.labels, values: el.labels.map((_, i) => sr.values[i] ?? 0) }));
      s.addChart(type, data, {
        ...b,
        barDir: "col",
        barGrouping: el.chartType === "stacked-bar" ? "stacked" : "clustered",
        showTitle: !!el.title,
        title: el.title,
        showLegend: pie || el.series.length > 1,
        legendPos: "b",
        chartColors: [theme.primary, theme.accent, "D6A23F", "4B6A88", "16A34A", "DC2626", "7C3AED", "0EA5E9"].map((c) => hex(c, "0B1F3A")),
        showValue: pie,
        valAxisTitle: el.unit,
        showValAxisTitle: !!el.unit,
      });
      return;
    }
    case "youtube": {
      const url = `https://www.youtube.com/watch?v=${el.videoId}${el.start ? `&t=${el.start}s` : ""}`;
      const thumb = await opts.imageData(`https://i.ytimg.com/vi/${el.videoId}/hqdefault.jpg`);
      if (thumb) s.addImage({ data: thumb, ...b, hyperlink: { url, tooltip: "Ouvrir la vidéo YouTube" }, sizing: { type: "cover", w: b.w, h: b.h } });
      else s.addText([{ text: "▶  Vidéo YouTube", options: { hyperlink: { url }, bold: true } }], { ...b, fill: { color: "0D1E31" }, color: "FFFFFF", align: "center", valign: "middle", fontSize: 20 });
      notes.push(`Vidéo : ${url}`);
      return;
    }
    case "accordion": {
      const paragraphs: MdParagraph[] = el.items.flatMap((it) => [{ runs: [{ text: it.title, bold: true }], bullet: null, level: 0, heading: 3 }, ...markdownParagraphs(it.md)]);
      s.addText(runs(paragraphs, { size: 14, color: text }), { ...b, fontFace: FONTS.body, valign: "top", margin: 0.05, fit: "shrink" });
      return;
    }
    case "callout": {
      const t = TONES[el.tone ?? "info"];
      const paragraphs: MdParagraph[] = [{ runs: [{ text: el.title || t.label, bold: true }], bullet: null, level: 0, heading: 0 }, ...markdownParagraphs(el.md)];
      s.addText(runs(paragraphs, { size: 15, color: t.fg }), { ...b, fill: { color: t.bg }, line: { color: t.border, width: 1 }, fontFace: FONTS.body, valign: "top", margin: 0.15 });
      return;
    }
    case "sheet": {
      const grid = (el.rows ?? []).map((r) => r.cells);
      if (!grid.length) return;
      const ev = evaluateSheet(grid);
      const rows = ev.values.map((r, ri) => r.map((v) => ({ text: formatCellValue(v), options: ri === 0 ? { bold: true, fill: { color: "F4F7FA" } } : {} })));
      s.addTable(rows, { x: b.x, y: b.y, w: b.w, fontSize: 12, border: { type: "solid", pt: 0.5, color: "D0D7DE" }, fontFace: FONTS.body });
      if (grid.some((r) => r.some((c) => c.startsWith("=")))) notes.push("Tableur : formules converties en valeurs.");
      return;
    }
    case "input": {
      s.addText(el.label, { x: b.x, y: b.y, w: b.w, h: Math.min(b.h, 0.45), bold: true, fontSize: 15, color: text, fontFace: FONTS.body, margin: 0 });
      s.addShape(pptx.ShapeType.rect, { x: b.x, y: b.y + 0.5, w: b.w, h: Math.max(0.3, b.h - 0.5), fill: { color: "FFFFFF" }, line: { color: "B7C4D3", width: 1 } });
      return;
    }
    case "check": {
      const paragraphs: MdParagraph[] = [
        { runs: [{ text: el.prompt, bold: true }], bullet: null, level: 0, heading: 0 },
        ...el.options.map((o) => ({ runs: [{ text: `☐  ${o.text}` }], bullet: null, level: 0, heading: 0 })),
      ];
      s.addText(runs(paragraphs, { size: 16, color: text }), { ...b, fontFace: FONTS.body, valign: "top", margin: 0.05 });
      notes.push(`Corrigé : ${el.options.filter((o) => o.correct).map((o) => o.text).join(" ; ") || "—"}${el.explanation ? ` — ${markdownPlain(el.explanation)}` : ""}`);
      return;
    }
  }
}

export async function exportPptx(doc: { title: string; theme: DeckTheme; slides: Slide[] }, opts: ExportOptions): Promise<void> {
  const { default: Pptx } = await import("pptxgenjs");
  const pptx = new Pptx();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = doc.title;
  pptx.theme = { headFontFace: FONTS.display, bodyFontFace: FONTS.body };
  for (const slide of doc.slides) {
    if (slide.hidden && opts.includeHidden === false) continue;
    const s = pptx.addSlide();
    if (slide.hidden) s.hidden = true;
    const bgImage = slide.background?.image ? await opts.imageData(slide.background.image) : null;
    s.background = bgImage ? { data: bgImage } : { color: hex(slide.background?.color ?? doc.theme.background, "FFFFFF") };
    const notes: string[] = [];
    for (const el of slide.elements) {
      // Éléments hors du canevas ignorés (PowerPoint les afficherait hors diapositive).
      if (el.x >= DECK_WIDTH || el.y >= DECK_HEIGHT || el.x + el.w <= 0 || el.y + el.h <= 0) continue;
      await addElement(pptx, s, el, doc.theme, opts, notes);
    }
    const steps = Math.max(0, ...slide.elements.map((e) => e.step ?? 0));
    if (steps) notes.push(`Construction en ${steps} étape${steps > 1 ? "s" : ""} (animations non exportées).`);
    const script = [markdownPlain(slide.notes ?? ""), ...notes].filter(Boolean).join("\n\n");
    if (script) s.addNotes(script);
  }
  await pptx.writeFile({ fileName: opts.fileName.endsWith(".pptx") ? opts.fileName : `${opts.fileName}.pptx`, compression: true });
}
