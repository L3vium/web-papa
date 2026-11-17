/**
 * Phase 2 — éditeur : briques pures de lecture OOXML (PowerPoint) — conversions d'unités EMU ↔ canevas,
 * accès DOM sans espace de noms, texte (paragraphes et runs) → Markdown restreint.
 * Testées dans web/test/pptx.test.ts (DOMParser fourni par @xmldom/xmldom côté Node).
 */
import { DECK_HEIGHT, DECK_WIDTH } from "@shared/deck";

/* ───────────── Unités ───────────── */

export const EMU_PER_INCH = 914_400;
export const EMU_PER_PT = 12_700;
/** Diapositive 16:9 « grand écran » (13,333 × 7,5 pouces). */
export const WIDE_CX = 12_192_000;
export const WIDE_CY = 6_858_000;

/** Mise à l'échelle d'une diapositive (cx × cy EMU) dans le canevas 1920×1080 (ajustée et centrée). */
export interface Frame {
  scale: number;
  offX: number;
  offY: number;
}

export function frameFor(cx: number, cy: number): Frame {
  const w = cx > 0 ? cx : WIDE_CX;
  const h = cy > 0 ? cy : WIDE_CY;
  const scale = Math.min(DECK_WIDTH / w, DECK_HEIGHT / h);
  return { scale, offX: (DECK_WIDTH - w * scale) / 2, offY: (DECK_HEIGHT - h * scale) / 2 };
}

export interface EmuBox {
  x: number;
  y: number;
  cx: number;
  cy: number;
}

export function emuToPx(frame: Frame, b: EmuBox): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.round(frame.offX + b.x * frame.scale),
    y: Math.round(frame.offY + b.y * frame.scale),
    w: Math.max(1, Math.round(b.cx * frame.scale)),
    h: Math.max(1, Math.round(b.cy * frame.scale)),
  };
}

/** Taille de police OOXML (centièmes de point) → px du canevas. */
export const fontPx = (frame: Frame, hundredthsPt: number) => Math.round((hundredthsPt / 100) * EMU_PER_PT * frame.scale);

/** Angle OOXML (60 000es de degré) → degrés dans [-180, 180]. */
export function ooxmlAngle(rot: number): number {
  let d = (rot / 60_000) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return Math.round(d * 10) / 10;
}

/** Pixels du canevas → pouces d'une diapositive 13,333 × 7,5 (export PptxGenJS « LAYOUT_WIDE »). */
export const pxToIn = (px: number) => Math.round((px / DECK_WIDTH) * (WIDE_CX / EMU_PER_INCH) * 1000) / 1000;

/* ───────────── DOM ───────────── */

export function parseXml(text: string): Document {
  const P = (globalThis as { DOMParser?: typeof DOMParser }).DOMParser;
  if (!P) throw new Error("DOMParser indisponible");
  return new P().parseFromString(text, "application/xml");
}

/** Enfants éléments (filtre facultatif sur le nom local, sans préfixe). */
export function kids(el: Element | Document | null | undefined, name?: string): Element[] {
  if (!el) return [];
  const out: Element[] = [];
  const nodes = el.childNodes;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i] as Element;
    if (n.nodeType === 1 && (!name || n.localName === name)) out.push(n);
  }
  return out;
}

export const kid = (el: Element | Document | null | undefined, name: string): Element | null => kids(el, name)[0] ?? null;

/** Chemin d'enfants successifs : at(sp, "spPr", "xfrm", "off"). */
export function at(el: Element | Document | null | undefined, ...names: string[]): Element | null {
  let cur: Element | Document | null | undefined = el;
  for (const n of names) {
    cur = kid(cur, n);
    if (!cur) return null;
  }
  return cur as Element;
}

/** Descendants par nom local (tous espaces de noms). */
export function all(el: Element | Document | null | undefined, name: string): Element[] {
  if (!el) return [];
  return Array.from((el as Element).getElementsByTagNameNS("*", name));
}

export const attr = (el: Element | null | undefined, name: string): string | null => (el && el.hasAttribute(name) ? el.getAttribute(name) : null);
export const numAttr = (el: Element | null | undefined, name: string): number | null => {
  const v = attr(el, name);
  return v === null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
};

/** Position d'une forme (a:xfrm / p:xfrm). */
export function readXfrm(xfrm: Element | null): (EmuBox & { rot: number; flipH: boolean; flipV: boolean }) | null {
  const off = kid(xfrm, "off");
  const ext = kid(xfrm, "ext");
  if (!off || !ext) return null;
  return {
    x: numAttr(off, "x") ?? 0,
    y: numAttr(off, "y") ?? 0,
    cx: numAttr(ext, "cx") ?? 0,
    cy: numAttr(ext, "cy") ?? 0,
    rot: numAttr(xfrm, "rot") ?? 0,
    flipH: attr(xfrm, "flipH") === "1",
    flipV: attr(xfrm, "flipV") === "1",
  };
}

/* ───────────── Couleurs ───────────── */

export type SchemeColors = Record<string, string>;

/** Couleur d'un remplissage (a:solidFill) : RVB direct ou couleur du thème ; null si absente. */
export function readColor(fillParent: Element | null, scheme: SchemeColors = {}): string | null {
  const fill = fillParent?.localName === "solidFill" ? fillParent : kid(fillParent, "solidFill");
  return fill ? colorOf(fill, scheme) : null;
}

/** Couleur portée directement par un élément (a:srgbClr, a:sysClr ou a:schemeClr enfant). */
export function colorOf(fill: Element | null, scheme: SchemeColors = {}): string | null {
  if (!fill) return null;
  const srgb = kid(fill, "srgbClr");
  if (srgb) return normHex(attr(srgb, "val"));
  const sys = kid(fill, "sysClr");
  if (sys) return normHex(attr(sys, "lastClr"));
  const sc = kid(fill, "schemeClr");
  if (sc) {
    const name = attr(sc, "val") ?? "";
    const alias: Record<string, string> = { tx1: "dk1", bg1: "lt1", tx2: "dk2", bg2: "lt2" };
    return scheme[alias[name] ?? name] ?? null;
  }
  return null;
}

const normHex = (v: string | null) => (v && /^[0-9a-fA-F]{6}$/.test(v) ? `#${v.toLowerCase()}` : null);

/** Palette du thème (ppt/theme/themeN.xml → a:clrScheme). */
export function readScheme(themeDoc: Document | null): SchemeColors {
  const out: SchemeColors = {};
  const cs = all(themeDoc, "clrScheme")[0];
  for (const c of kids(cs)) {
    const v = attr(kid(c, "srgbClr"), "val") ?? attr(kid(c, "sysClr"), "lastClr");
    const hex = normHex(v);
    if (hex) out[c.localName] = hex;
  }
  return out;
}

/* ───────────── Texte → Markdown ───────────── */

export interface TextInfo {
  md: string;
  /** Taille (centièmes de point) du premier run qui en précise une. */
  size: number | null;
  color: string | null;
  align: "left" | "center" | "right" | null;
  /** Tout le texte est en gras (style de l'élément plutôt que des marqueurs **). */
  allBold: boolean;
  mono: boolean;
  plain: string;
}

/** Échappe les caractères qui changeraient le sens du Markdown. */
export function escapeMd(s: string): string {
  return s.replace(/([\\`*_[\]<>])/g, "\\$1");
}

/** Neutralise un début de ligne qui serait lu comme titre, citation ou liste (« 1. Intro » → « 1\. Intro »). */
const escapeLineStart = (s: string) => s.replace(/^(\s*)([#>+-])(\s)/, "$1\\$2$3").replace(/^(\s*\d+)([.)])(\s)/, "$1\\$2$3");

interface Run {
  text: string;
  b: boolean;
  i: boolean;
}

function wrapRun(r: Run, allBold: boolean): string {
  const b = r.b && !allBold;
  const mark = b && r.i ? "***" : b ? "**" : r.i ? "*" : "";
  if (!mark || !r.text.trim()) return escapeMd(r.text);
  // Les espaces restent hors des marqueurs (« ** a** » ne serait pas reconnu).
  const m = r.text.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
  return `${m[1]}${mark}${escapeMd(m[2]!)}${mark}${m[3]}`;
}

const MONO = /consolas|courier|mono|menlo|code/i;

/**
 * Corps de texte (p:txBody / a:txBody) → Markdown restreint : gras / italique, listes à puces et numérotées
 * (niveaux indentés), sauts de ligne. `bulletsByDefault` : zone de contenu dont le masque met des puces.
 */
export function textBodyToMarkdown(body: Element | null, { bulletsByDefault = false, scheme = {} }: { bulletsByDefault?: boolean; scheme?: SchemeColors } = {}): TextInfo {
  const info: TextInfo = { md: "", size: null, color: null, align: null, allBold: false, mono: false, plain: "" };
  if (!body) return info;
  const paragraphs = kids(body, "p");
  const parsed = paragraphs.map((p) => {
    const pPr = kid(p, "pPr");
    const runs: Run[] = [];
    for (const n of kids(p)) {
      if (n.localName === "r" || n.localName === "fld") {
        const rPr = kid(n, "rPr");
        const text = kid(n, "t")?.textContent ?? "";
        if (!text) continue;
        if (info.size === null) info.size = numAttr(rPr, "sz");
        if (info.color === null) info.color = readColor(rPr, scheme);
        if (MONO.test(attr(kid(rPr, "latin"), "typeface") ?? "")) info.mono = true;
        runs.push({ text, b: attr(rPr, "b") === "1" || attr(rPr, "b") === "true", i: attr(rPr, "i") === "1" || attr(rPr, "i") === "true" });
      } else if (n.localName === "br") runs.push({ text: "\n", b: false, i: false });
    }
    if (info.size === null) info.size = numAttr(kid(pPr, "defRPr"), "sz") ?? numAttr(kid(p, "endParaRPr"), "sz");
    const algn = attr(pPr, "algn");
    if (info.align === null && runs.some((r) => r.text.trim())) info.align = algn === "ctr" ? "center" : algn === "r" ? "right" : algn === "l" || algn === "just" ? "left" : null;
    const lvl = Math.min(4, numAttr(pPr, "lvl") ?? 0);
    const buNone = !!kid(pPr, "buNone");
    const numbered = !!kid(pPr, "buAutoNum");
    const bullet = !buNone && (numbered || !!kid(pPr, "buChar") || bulletsByDefault);
    return { runs, lvl, bullet, numbered };
  });

  const textRuns = parsed.flatMap((p) => p.runs).filter((r) => r.text.trim());
  info.allBold = textRuns.length > 0 && textRuns.every((r) => r.b);
  info.plain = parsed.map((p) => p.runs.map((r) => r.text).join("")).join("\n").trim();

  // Fusion des runs voisins de même mise en forme (« **a****b** » → « **ab** »).
  const lines = parsed.map((p) => {
    const merged: Run[] = [];
    for (const r of p.runs) {
      const last = merged[merged.length - 1];
      if (last && last.b === r.b && last.i === r.i && r.text !== "\n" && last.text !== "\n") last.text += r.text;
      else merged.push({ ...r });
    }
    const text = merged.map((r) => (r.text === "\n" ? "  \n" : wrapRun(r, info.allBold))).join("");
    return { ...p, text };
  });

  const out: string[] = [];
  let prevList = false;
  lines.forEach((l) => {
    if (!l.text.trim()) {
      prevList = false;
      return;
    }
    const indent = "  ".repeat(l.lvl);
    if (l.bullet) {
      if (!prevList && out.length) out.push("");
      out.push(`${indent}${l.numbered ? "1." : "-"} ${l.text.trim()}`);
      prevList = true;
    } else {
      if (out.length) out.push("");
      out.push(escapeLineStart(l.text.trim()));
      prevList = false;
    }
  });
  info.md = out.join("\n");
  return info;
}
