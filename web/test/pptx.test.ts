import { DOMParser } from "@xmldom/xmldom";
import JSZip from "jszip";
import { beforeAll, describe, expect, it } from "vitest";
import { slideSchema } from "@shared/deck";
import { importPptx, resolvePath } from "~/components/deck/editor/pptx/import";
import { inlineRuns, markdownParagraphs, markdownPlain } from "~/components/deck/editor/pptx/markdown";
import { emuToPx, fontPx, frameFor, ooxmlAngle, parseXml, pxToIn, readScheme, textBodyToMarkdown, WIDE_CX, WIDE_CY } from "~/components/deck/editor/pptx/ooxml";

beforeAll(() => {
  (globalThis as { DOMParser?: unknown }).DOMParser = DOMParser;
});

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const body = (inner: string) => parseXml(`<p:txBody ${NS}><a:bodyPr/>${inner}</p:txBody>`).documentElement;

describe("unités EMU → canevas", () => {
  it("16:9 grand écran : 1 px = 6350 EMU", () => {
    const f = frameFor(WIDE_CX, WIDE_CY);
    expect(f.scale).toBeCloseTo(1920 / 12_192_000);
    expect(f.offX).toBe(0);
    expect(emuToPx(f, { x: 6_096_000, y: 3_429_000, cx: 635_000, cy: 6350 })).toEqual({ x: 960, y: 540, w: 100, h: 1 });
  });
  it("4:3 : centré horizontalement (bandes latérales)", () => {
    const f = frameFor(9_144_000, 6_858_000);
    expect(f.scale).toBeCloseTo(1080 / 6_858_000);
    expect(Math.round(f.offX)).toBe(240);
    expect(emuToPx(f, { x: 0, y: 0, cx: 9_144_000, cy: 6_858_000 })).toEqual({ x: 240, y: 0, w: 1440, h: 1080 });
  });
  it("taille de police : 24 pt sur 13,333 po = 48 px", () => {
    expect(fontPx(frameFor(WIDE_CX, WIDE_CY), 2400)).toBe(48);
  });
  it("angles et pouces", () => {
    expect(ooxmlAngle(5_400_000)).toBe(90);
    expect(ooxmlAngle(18_000_000)).toBe(-60);
    expect(pxToIn(1920)).toBeCloseTo(13.333, 2);
    expect(pxToIn(960)).toBeCloseTo(6.667, 2);
  });
});

describe("texte PowerPoint → Markdown", () => {
  it("runs gras / italique fusionnés, espaces hors des marqueurs", () => {
    const t = textBodyToMarkdown(
      body(`<a:p><a:r><a:rPr lang="fr-FR" b="1"/><a:t>Bâle </a:t></a:r><a:r><a:rPr b="1"/><a:t>III</a:t></a:r><a:r><a:rPr/><a:t> et le </a:t></a:r><a:r><a:rPr i="1"/><a:t>ratio LCR </a:t></a:r><a:r><a:t>*</a:t></a:r></a:p>`),
    );
    expect(t.md).toBe("**Bâle III** et le *ratio LCR* \\*");
    expect(t.allBold).toBe(false);
  });

  it("listes à puces, numérotées et niveaux", () => {
    const t = textBodyToMarkdown(
      body(
        `<a:p><a:r><a:t>Titre</a:t></a:r></a:p>` +
          `<a:p><a:pPr><a:buChar char="•"/></a:pPr><a:r><a:t>Point A</a:t></a:r></a:p>` +
          `<a:p><a:pPr lvl="1"><a:buChar char="–"/></a:pPr><a:r><a:t>Sous-point</a:t></a:r></a:p>` +
          `<a:p><a:pPr><a:buAutoNum type="arabicPeriod"/></a:pPr><a:r><a:t>Étape</a:t></a:r></a:p>`,
      ),
    );
    expect(t.md).toBe("Titre\n\n- Point A\n  - Sous-point\n1. Étape");
  });

  it("puces héritées du masque, sauf buNone ; taille, couleur, alignement", () => {
    const t = textBodyToMarkdown(
      body(`<a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="2800"><a:solidFill><a:srgbClr val="0B1F3A"/></a:solidFill></a:rPr><a:t>Un</a:t></a:r></a:p><a:p><a:pPr><a:buNone/></a:pPr><a:r><a:t>Deux</a:t></a:r></a:p>`),
      { bulletsByDefault: true },
    );
    expect(t.md).toBe("- Un\n\nDeux");
    expect(t.size).toBe(2800);
    expect(t.color).toBe("#0b1f3a");
    expect(t.align).toBe("center");
  });

  it("tout en gras : style d'élément, pas de marqueurs ; début de ligne échappé", () => {
    const t = textBodyToMarkdown(body(`<a:p><a:r><a:rPr b="1"/><a:t>1. Introduction</a:t></a:r></a:p>`));
    expect(t.allBold).toBe(true);
    expect(t.md).toBe("1\\. Introduction");
  });

  it("couleurs du thème", () => {
    const theme = parseXml(`<a:theme ${NS}><a:themeElements><a:clrScheme name="x"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:accent1><a:srgbClr val="0F9D75"/></a:accent1></a:clrScheme></a:themeElements></a:theme>`);
    const scheme = readScheme(theme);
    expect(scheme).toMatchObject({ dk1: "#000000", accent1: "#0f9d75" });
    const t = textBodyToMarkdown(body(`<a:p><a:r><a:rPr><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></a:rPr><a:t>x</a:t></a:r></a:p>`), { scheme });
    expect(t.color).toBe("#0f9d75");
  });
});

describe("Markdown → paragraphes (export)", () => {
  it("runs en ligne", () => {
    expect(inlineRuns("Le **ratio** ***CET1*** *et* [l'EBA](https://eba.europa.eu) \\*")).toEqual([
      { text: "Le " },
      { text: "ratio", bold: true },
      { text: " " },
      { text: "CET1", bold: true, italic: true },
      { text: " " },
      { text: "et", italic: true },
      { text: " " },
      { text: "l'EBA", link: "https://eba.europa.eu" },
      { text: " *" },
    ]);
  });
  it("listes, titres, citations", () => {
    const p = markdownParagraphs("## Titre\n- a\n  - b\n1. c\n> note");
    expect(p.map((x) => [x.bullet, x.level, x.heading])).toEqual([
      [null, 0, 2],
      ["bullet", 0, 0],
      ["bullet", 1, 0],
      ["number", 0, 0],
      [null, 0, 0],
    ]);
    expect(markdownPlain("- **a**\n  - b")).toBe("• a\n  • b");
  });
});

/* ───────────── Présentation minimale complète ───────────── */

async function miniPptx(): Promise<Blob> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`);
  zip.file(
    "ppt/presentation.xml",
    `<p:presentation ${NS}><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`,
  );
  zip.file(
    "ppt/_rels/presentation.xml.rels",
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/></Relationships>`,
  );
  zip.file(
    "ppt/slides/_rels/slide1.xml.rels",
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide1.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image2.emf"/></Relationships>`,
  );
  zip.file(
    "ppt/slideLayouts/slideLayout1.xml",
    `<p:sldLayout ${NS}><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="2" name="Titre"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="838200" y="365125"/><a:ext cx="10515600" cy="1325563"/></a:xfrm></p:spPr></p:sp></p:spTree></p:cSld></p:sldLayout>`,
  );
  zip.file(
    "ppt/slides/slide1.xml",
    `<p:sld ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="F4F7FA"/></a:solidFill></p:bgPr></p:bg><p:spTree>` +
      `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Titre 1"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:rPr sz="4000"/><a:t>Risque de liquidité</a:t></a:r></a:p></p:txBody></p:sp>` +
      `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Rect"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm rot="5400000"><a:off x="635000" y="1905000"/><a:ext cx="1270000" cy="635000"/></a:xfrm><a:prstGeom prst="roundRect"/><a:solidFill><a:srgbClr val="0F9D75"/></a:solidFill></p:spPr></p:sp>` +
      `<p:pic><p:nvPicPr><p:cNvPr id="4" name="Logo" descr="Logo de la banque"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/></p:blipFill><p:spPr><a:xfrm><a:off x="6096000" y="3429000"/><a:ext cx="1270000" cy="635000"/></a:xfrm></p:spPr></p:pic>` +
      `<p:pic><p:nvPicPr><p:cNvPr id="5" name="Vieux"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId4"/></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="100" cy="100"/></a:xfrm></p:spPr></p:pic>` +
      `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="6" name="Tableau"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="635000" y="4445000"/><a:ext cx="6350000" cy="1270000"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tr h="370840"><a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>Ratio</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>Seuil</a:t></a:r></a:p></a:txBody></a:tc></a:tr><a:tr h="370840"><a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>LCR</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>100 %</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>` +
      `</p:spTree></p:cSld><p:timing><p:tnLst><p:par/></p:tnLst></p:timing></p:sld>`,
  );
  zip.file(
    "ppt/notesSlides/notesSlide1.xml",
    `<p:notes ${NS}><p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:t>Commencer par la définition du LCR.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:notes>`,
  );
  zip.file("ppt/slides/slide2.xml", `<p:sld ${NS} show="0"><p:cSld><p:spTree/></p:cSld></p:sld>`);
  zip.file("ppt/media/image1.png", new Uint8Array([137, 80, 78, 71]));
  zip.file("ppt/media/image2.emf", new Uint8Array([1, 2, 3]));
  return zip.generateAsync({ type: "blob" });
}

describe("import PPTX", () => {
  it("résout les chemins relatifs des relations", () => {
    expect(resolvePath("ppt/slides/slide1.xml", "../media/image1.png")).toBe("ppt/media/image1.png");
    expect(resolvePath("ppt/presentation.xml", "slides/slide2.xml")).toBe("ppt/slides/slide2.xml");
  });

  it("convertit une présentation élément par élément et rapporte les pertes", async () => {
    const uploads: string[] = [];
    const res = await importPptx(await miniPptx(), {
      upload: async (_b, type) => {
        uploads.push(type);
        return `deck-assets/c/l/img${uploads.length}.png`;
      },
    });
    expect(res.slides).toHaveLength(2);
    const [s1, s2] = res.slides;
    // Toutes les slides passent le schéma partagé.
    for (const s of res.slides) expect(slideSchema.safeParse(s).success).toBe(true);
    expect(s1!.background).toEqual({ color: "#f4f7fa" });
    expect(s1!.notes).toBe("Commencer par la définition du LCR.");
    expect(s2!.hidden).toBe(true);

    const title = s1!.elements.find((e) => e.kind === "text")!;
    // Position héritée de la disposition : x = 838200 EMU = 132 px.
    expect(title).toMatchObject({ x: 132, y: 58, w: 1656, md: "Risque de liquidité", style: { font: "display", size: 80 } });
    expect(s1!.elements.find((e) => e.kind === "shape")).toMatchObject({ shape: "rounded", fill: "#0f9d75", rotate: 90, x: 100, y: 300, w: 200, h: 100 });
    expect(s1!.elements.find((e) => e.kind === "image")).toMatchObject({ src: "deck-assets/c/l/img1.png", alt: "Logo de la banque", x: 960, y: 540 });
    expect(s1!.elements.find((e) => e.kind === "table")).toMatchObject({ header: true, rows: [{ cells: ["Ratio", "Seuil"] }, { cells: ["LCR", "100 %"] }] });
    expect(uploads).toEqual(["image/png"]);

    const messages = res.report.warnings.map((w) => w.message).join("\n");
    expect(messages).toMatch(/EMF/);
    expect(messages).toMatch(/Animations PowerPoint/);
    expect(res.report).toMatchObject({ slides: 2, images: 1, notes: 1 });
  });

  it("refuse un fichier qui n'est pas un .pptx", async () => {
    await expect(importPptx(new Blob(["pas un zip"]))).rejects.toThrow(/illisible/);
  });
});
