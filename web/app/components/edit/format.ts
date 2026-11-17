/**
 * Phase 2 — éditeur : mise en forme Markdown d'une sélection (barre de l'éditeur de texte) — fonction pure,
 * testée dans web/test/editor.test.ts.
 */
export type Wrap = { before: string; after?: string; line?: boolean; placeholder?: string };

/**
 * Applique une mise en forme à la sélection [start, end[ :
 *  - en ligne (gras, italique, lien) : entoure la sélection (ou un texte d'exemple) ;
 *  - par ligne (liste, intertitre) : ajoute le préfixe à chaque ligne sélectionnée, ou le retire s'il y est déjà.
 */
export function applyFormat(text: string, start: number, end: number, w: Wrap): { text: string; start: number; end: number } {
  if (w.line) {
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const lineEnd = end === start ? text.indexOf("\n", end) : end;
    const stop = lineEnd < 0 ? text.length : lineEnd;
    const block = text.slice(lineStart, stop);
    let n = 0;
    const next = block
      .split("\n")
      .map((l) => (l.startsWith(w.before) ? l.slice(w.before.length) : `${w.before.replace("1.", `${++n}.`)}${l}`))
      .join("\n");
    return { text: text.slice(0, lineStart) + next + text.slice(stop), start: lineStart, end: lineStart + next.length };
  }
  const after = w.after ?? w.before;
  const selected = text.slice(start, end) || w.placeholder || "";
  const out = text.slice(0, start) + w.before + selected + after + text.slice(end);
  return { text: out, start: start + w.before.length, end: start + w.before.length + selected.length };
}
