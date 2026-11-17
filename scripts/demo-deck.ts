/**
 * Support de démonstration (émulateur) : leçon « Crédit, marché, liquidité, opérationnel : la carte des risques ».
 * Chaque slide est validée par le schéma partagé (shared/src/deck.ts) : si le schéma évolue, le seed échoue tôt.
 */
import { slideSchema, type Slide } from "../shared/src/deck";
import type { SlideCue } from "../shared/src/models";

const title = (id: string, md: string, y = 120) => ({
  id,
  kind: "text" as const,
  x: 120,
  y,
  w: 1680,
  h: 140,
  md,
  style: { font: "display" as const, size: 72, weight: "bold" as const, align: "left" as const, valign: "top" as const },
});

const raw: unknown[] = [
  {
    order: 0,
    background: { color: "#0b1f3a" },
    notes:
      "Bonjour à tous. Dans cette première leçon, on pose la carte des risques bancaires : crédit, marché, liquidité et opérationnel. C'est le socle de tout le reste de la formation.",
    elements: [
      {
        ...title("t1", "La carte des risques bancaires", 380),
        style: { font: "display", size: 96, weight: "bold", color: "#ffffff", align: "center", valign: "middle" },
      },
      {
        id: "st",
        kind: "text",
        x: 360,
        y: 560,
        w: 1200,
        h: 80,
        md: "Crédit · Marché · Liquidité · Opérationnel",
        style: { font: "body", size: 40, weight: "medium", color: "#7fd8b9", align: "center", valign: "top" },
      },
    ],
  },
  {
    order: 1,
    notes:
      "Premier risque, et de loin le plus important en montant : le risque de crédit. C'est le risque qu'un emprunteur ne rembourse pas. Puis le risque de marché, lié aux variations de prix. Le risque de liquidité, c'est ne pas pouvoir faire face à ses sorties de trésorerie. Enfin le risque opérationnel : fraude, panne, erreur humaine.",
    elements: [
      title("t2", "Quatre grandes familles"),
      {
        id: "c1",
        kind: "callout",
        x: 120,
        y: 320,
        w: 800,
        h: 280,
        step: 1,
        anim: "slide-up",
        tone: "key",
        title: "Crédit",
        md: "Défaut d'un emprunteur ou d'une contrepartie. **≈ 80 %** des exigences de fonds propres d'une banque de détail.",
      },
      {
        id: "c2",
        kind: "callout",
        x: 1000,
        y: 320,
        w: 800,
        h: 280,
        step: 2,
        anim: "slide-up",
        tone: "info",
        title: "Marché",
        md: "Variation défavorable des prix : taux, actions, change, matières premières.",
      },
      {
        id: "c3",
        kind: "callout",
        x: 120,
        y: 660,
        w: 800,
        h: 280,
        step: 3,
        anim: "slide-up",
        tone: "warning",
        title: "Liquidité",
        md: "Ne pas pouvoir honorer ses sorties de trésorerie à temps, ou seulement à un coût excessif.",
      },
      {
        id: "c4",
        kind: "callout",
        x: 1000,
        y: 660,
        w: 800,
        h: 280,
        step: 4,
        anim: "slide-up",
        tone: "info",
        title: "Opérationnel",
        md: "Fraude, panne informatique, erreur humaine, cyberattaque — DORA en fait un sujet prioritaire.",
      },
    ],
  },
  {
    order: 2,
    notes:
      "Pour fixer les ordres de grandeur, voici la répartition typique des actifs pondérés d'une grande banque européenne. Le crédit écrase tout le reste.",
    elements: [
      title("t3", "Où se concentrent les fonds propres ?"),
      {
        id: "ch",
        kind: "chart",
        x: 120,
        y: 300,
        w: 1100,
        h: 680,
        chartType: "bar",
        title: "Répartition des actifs pondérés (RWA)",
        labels: ["Crédit", "Marché", "Opérationnel", "CVA"],
        series: [{ name: "Part des RWA", values: [82, 6, 10, 2] }],
        unit: "%",
      },
      {
        id: "acc",
        kind: "accordion",
        x: 1280,
        y: 300,
        w: 520,
        h: 680,
        step: 1,
        anim: "fade",
        items: [
          { title: "Qu'est-ce qu'un RWA ?", md: "Un actif pondéré par son risque : la base de calcul des exigences de fonds propres." },
          { title: "Pourquoi la CVA ?", md: "Le risque de dégradation de la qualité de crédit d'une contrepartie sur dérivés." },
          { title: "Et la liquidité ?", md: "Elle n'est pas couverte par des fonds propres mais par des ratios dédiés : **LCR** et **NSFR**." },
        ],
      },
    ],
  },
  {
    order: 3,
    notes:
      "Pour finir, une petite vérification avant de passer aux trois lignes de maîtrise. Prenez quelques secondes pour répondre.",
    elements: [
      title("t4", "Vérifiez votre compréhension"),
      {
        id: "q",
        kind: "check",
        x: 120,
        y: 320,
        w: 1100,
        h: 560,
        prompt: "Une banque ne parvient pas à refinancer ses dépôts qui sortent massivement. De quel risque s'agit-il ?",
        options: [
          { id: "a", text: "Risque de crédit", correct: false },
          { id: "b", text: "Risque de liquidité", correct: true },
          { id: "c", text: "Risque opérationnel", correct: false },
        ],
        explanation: "Il s'agit d'un **risque de liquidité** : la banque est peut-être solvable, mais ne peut pas faire face à ses sorties à temps.",
      },
      {
        id: "tb",
        kind: "table",
        x: 1280,
        y: 320,
        w: 520,
        h: 360,
        header: true,
        rows: [
          { cells: ["Risque", "Ratio clé"] },
          { cells: ["Crédit", "CET1"] },
          { cells: ["Liquidité", "LCR / NSFR"] },
          { cells: ["Levier", "Ratio de levier"] },
        ],
      },
    ],
  },
];

export const DEMO_DECK_SLIDES: Slide[] = raw.map((s, i) => {
  const parsed = slideSchema.safeParse(s);
  if (!parsed.success) throw new Error(`Slide de démonstration ${i} invalide : ${parsed.error.message}`);
  return parsed.data;
});

/** Synchro de démonstration pour une vidéo d'environ 11 minutes. */
export const DEMO_CUES: SlideCue[] = [
  { t: 0, slide: 0, step: 0 },
  { t: 40, slide: 1, step: 0 },
  { t: 70, slide: 1, step: 1 },
  { t: 150, slide: 1, step: 2 },
  { t: 230, slide: 1, step: 3 },
  { t: 310, slide: 1, step: 4 },
  { t: 400, slide: 2, step: 0 },
  { t: 480, slide: 2, step: 1 },
  { t: 600, slide: 3, step: 0 },
];
