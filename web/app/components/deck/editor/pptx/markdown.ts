/**
 * Phase 2 — éditeur : Markdown restreint → paragraphes et runs (export PowerPoint / PDF texte).
 * Fonction pure, testée dans web/test/pptx.test.ts.
 */
export interface MdRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  link?: string;
}

export interface MdParagraph {
  runs: MdRun[];
  bullet: "bullet" | "number" | null;
  level: number;
  heading: number;
}

const unescape = (s: string) => s.replace(/\\([\\`*_[\]<>#+\-.!()])/g, "$1");

/** Runs d'une ligne : **gras**, *italique* / _italique_, ***les deux***, [lien](https://…). */
export function inlineRuns(line: string): MdRun[] {
  const out: MdRun[] = [];
  const re = /(\\.)|(\*\*\*|___)(.+?)\2|(\*\*|__)(.+?)\4|(\*|_)(.+?)\6|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let plain = "";
  const flush = () => {
    if (plain) out.push({ text: plain });
    plain = "";
  };
  for (const m of line.matchAll(re)) {
    plain += line.slice(last, m.index);
    last = m.index! + m[0].length;
    if (m[1]) {
      plain += m[1].slice(1);
      continue;
    }
    flush();
    if (m[3] !== undefined) out.push({ text: unescape(m[3]), bold: true, italic: true });
    else if (m[5] !== undefined) out.push(...inlineRuns(m[5]).map((r) => ({ ...r, bold: true })));
    else if (m[7] !== undefined) out.push(...inlineRuns(m[7]).map((r) => ({ ...r, italic: true })));
    else if (m[8] !== undefined) out.push({ text: unescape(m[8]), link: /^https?:\/\//i.test(m[9]!) ? m[9] : undefined });
  }
  plain += line.slice(last);
  flush();
  return out.filter((r) => r.text.length > 0);
}

export function markdownParagraphs(md: string): MdParagraph[] {
  const out: MdParagraph[] = [];
  for (const raw of md.replace(/\r\n?/g, "\n").split("\n")) {
    if (!raw.trim()) continue;
    const indent = raw.match(/^\s*/)![0].replace(/\t/g, "  ").length;
    const line = raw.trim().replace(/ {2}$/, "");
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^([-*+])\s+(.*)$/))) out.push({ runs: inlineRuns(m[2]!), bullet: "bullet", level: Math.min(4, Math.floor(indent / 2)), heading: 0 });
    else if ((m = line.match(/^\d+[.)]\s+(.*)$/))) out.push({ runs: inlineRuns(m[1]!), bullet: "number", level: Math.min(4, Math.floor(indent / 2)), heading: 0 });
    else if ((m = line.match(/^(#{1,3})\s+(.*)$/))) out.push({ runs: inlineRuns(m[2]!).map((r) => ({ ...r, bold: true })), bullet: null, level: 0, heading: m[1]!.length });
    else if ((m = line.match(/^>\s?(.*)$/))) out.push({ runs: inlineRuns(m[1]!).map((r) => ({ ...r, italic: true })), bullet: null, level: 0, heading: 0 });
    else out.push({ runs: inlineRuns(line), bullet: null, level: 0, heading: 0 });
  }
  return out;
}

/** Texte brut (sans marqueurs), une ligne par paragraphe. */
export const markdownPlain = (md: string) =>
  markdownParagraphs(md)
    .map((p) => (p.bullet ? `${"  ".repeat(p.level)}• ` : "") + p.runs.map((r) => r.text).join(""))
    .join("\n");
