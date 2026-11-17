/**
 * Phase 2 — éditeur : fabrique d'éléments et de slides (valeurs par défaut sobres, conformes au schéma),
 * identifiants, duplication, URL YouTube. Fonctions pures (testées dans web/test/factory.test.ts).
 */
import { DECK_HEIGHT, DECK_WIDTH, type DeckElement, type DeckElementKind, type DeckTheme, type Slide } from "@shared/deck";
import type { SlideWithId } from "../model";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
export function newId(prefix = "e", len = 8): string {
  const bytes = new Uint8Array(len);
  globalThis.crypto.getRandomValues(bytes);
  return prefix + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export const KIND_LABELS: Record<DeckElementKind, string> = {
  text: "Texte",
  image: "Image",
  shape: "Forme",
  table: "Tableau",
  chart: "Graphique",
  youtube: "Vidéo YouTube",
  accordion: "Menu déroulant",
  callout: "Encadré",
  sheet: "Tableur",
  input: "Champ de saisie",
  check: "Question d'entraînement",
};

export type El<K extends DeckElementKind> = Extract<DeckElement, { kind: K }>;

/** Élément par défaut, centré sur `at` (ou au centre du canevas). */
export function createElement(kind: DeckElementKind, theme: DeckTheme, at?: { x: number; y: number }, preset?: "title" | "subtitle" | "bullets"): DeckElement {
  const id = newId();
  const place = (w: number, h: number) => ({
    id,
    x: Math.round((at?.x ?? DECK_WIDTH / 2) - w / 2),
    y: Math.round((at?.y ?? DECK_HEIGHT / 2) - h / 2),
    w,
    h,
    step: 0,
    anim: "none" as const,
  });
  switch (kind) {
    case "text":
      if (preset === "title")
        return { ...place(1600, 160), kind, md: "Titre de la slide", style: { font: "display", size: 80, weight: "bold", align: "left", valign: "middle", color: theme.primary } };
      if (preset === "subtitle") return { ...place(1600, 90), kind, md: "Sous-titre", style: { font: "body", size: 44, weight: "medium", align: "left", valign: "top" } };
      if (preset === "bullets")
        return { ...place(1600, 520), kind, md: "- Premier point\n- Deuxième point\n- Troisième point", style: { font: "body", size: 40, weight: "regular", align: "left", valign: "top" } };
      return { ...place(900, 120), kind, md: "Nouveau texte", style: { font: "body", size: 40, weight: "regular", align: "left", valign: "top" } };
    case "image":
      return { ...place(800, 450), kind, src: "https://", alt: "", fit: "contain" };
    case "shape":
      return { ...place(480, 280), kind, shape: "rounded", fill: theme.accent, strokeWidth: 0 };
    case "table":
      return {
        ...place(1200, 360),
        kind,
        header: true,
        rows: [{ cells: ["Indicateur", "2024", "2025"] }, { cells: ["CET1", "14,2 %", "14,8 %"] }, { cells: ["LCR", "152 %", "149 %"] }],
      };
    case "chart":
      return {
        ...place(1200, 640),
        kind,
        chartType: "bar",
        title: "",
        labels: ["T1", "T2", "T3", "T4"],
        series: [{ name: "Série 1", values: [12, 18, 15, 22] }],
      };
    case "youtube":
      return { ...place(1280, 720), kind, videoId: "dQw4w9WgXcQ" };
    case "accordion":
      return {
        ...place(1200, 480),
        kind,
        items: [
          { title: "Première section", md: "Contenu de la section." },
          { title: "Deuxième section", md: "Contenu de la section." },
        ],
      };
    case "callout":
      return { ...place(1100, 260), kind, tone: "key", title: "À retenir", md: "Le point essentiel en une phrase." };
    case "sheet":
      return {
        ...place(1100, 420),
        kind,
        learnerEditable: false,
        rows: [{ cells: ["Poste", "Montant"] }, { cells: ["Fonds propres", "1200"] }, { cells: ["Actifs pondérés", "8500"] }, { cells: ["Ratio", "=B2/B3"] }],
      };
    case "input":
      return { ...place(1100, 300), kind, label: "Votre réponse", placeholder: "Écrivez ici…", multiline: true };
    case "check":
      return {
        ...place(1200, 520),
        kind,
        prompt: "Quelle est la bonne réponse ?",
        options: [
          { id: newId("o", 6), text: "Réponse A", correct: true },
          { id: newId("o", 6), text: "Réponse B", correct: false },
        ],
        explanation: "",
      };
  }
}

/** Copie d'un élément avec de nouveaux identifiants, décalée de `offset` px. */
export function cloneElement(el: DeckElement, offset = 32): DeckElement {
  const copy = structuredClone(el) as DeckElement;
  copy.id = newId();
  copy.x += offset;
  copy.y += offset;
  if (copy.kind === "check") copy.options = copy.options.map((o) => ({ ...o, id: newId("o", 6) }));
  return copy;
}

export function blankSlide(order = 0): Slide {
  return { order, background: {}, elements: [], notes: "", hidden: false };
}

/** Modèles de slide proposés à l'ajout. */
export const SLIDE_TEMPLATES = {
  blank: { label: "Vide", build: (_t: DeckTheme): DeckElement[] => [] },
  title: {
    label: "Titre",
    build: (t: DeckTheme): DeckElement[] => [
      { ...(createElement("text", t, { x: 960, y: 470 }, "title") as El<"text">), style: { font: "display", size: 96, weight: "bold", align: "center", valign: "middle", color: t.primary } },
      { ...(createElement("text", t, { x: 960, y: 610 }, "subtitle") as El<"text">), style: { font: "body", size: 44, weight: "medium", align: "center", valign: "top" } },
    ],
  },
  content: {
    label: "Titre + texte",
    build: (t: DeckTheme): DeckElement[] => [createElement("text", t, { x: 960, y: 160 }, "title"), createElement("text", t, { x: 960, y: 560 }, "bullets")],
  },
  split: {
    label: "Deux colonnes",
    build: (t: DeckTheme): DeckElement[] => {
      const title = createElement("text", t, { x: 960, y: 160 }, "title");
      const left = { ...(createElement("text", t, { x: 520, y: 600 }, "bullets") as El<"text">), w: 780 };
      left.x = 120;
      const right = createElement("callout", t, { x: 1380, y: 600 });
      return [title, left, right];
    },
  },
} as const;
export type SlideTemplate = keyof typeof SLIDE_TEMPLATES;

export function newSlide(theme: DeckTheme, template: SlideTemplate = "content"): SlideWithId {
  return { ...blankSlide(), id: newId("s", 10), elements: SLIDE_TEMPLATES[template].build(theme) };
}

export function duplicateSlide(s: SlideWithId): SlideWithId {
  return { ...structuredClone(s), id: newId("s", 10), elements: s.elements.map((e) => cloneElement(e, 0)) };
}

/** Identifiant d'une vidéo YouTube depuis une URL (watch, youtu.be, embed, shorts, live) ou un identifiant brut. */
export function parseYoutube(input: string): { videoId: string; start?: number } | null {
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return { videoId: s };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
      id = m?.[1] ?? null;
    }
  }
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  const t = url.searchParams.get("t") ?? url.searchParams.get("start");
  const start = t ? parseTime(t) : undefined;
  return start ? { videoId: id, start } : { videoId: id };
}

function parseTime(t: string): number | undefined {
  if (/^\d+$/.test(t)) return Number(t);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m || !m[0]) return undefined;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** Garde un élément dans les bornes du schéma (positions et tailles). */
export function clampBox<T extends { x: number; y: number; w: number; h: number }>(el: T): T {
  const c = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)));
  return {
    ...el,
    x: c(el.x, -DECK_WIDTH, DECK_WIDTH * 2),
    y: c(el.y, -DECK_HEIGHT, DECK_HEIGHT * 2),
    w: c(el.w, 1, DECK_WIDTH * 2),
    h: c(el.h, 1, DECK_HEIGHT * 2),
  };
}
