/**
 * Textes du connecteur MCP : instructions du serveur, charte des slides (get_deck_schema)
 * et prompt `cours_depuis_document`. Le schéma JSON est GÉNÉRÉ depuis shared/src/deck.ts (source unique).
 */
import { z } from "zod";
import { DECK_HEIGHT, DECK_WIDTH, deckThemeSchema, slideSchema } from "@shared/deck";
import { BRAND } from "@shared/brand";

export const SERVER_INSTRUCTIONS = `Connecteur de ${BRAND.name} : plateforme de formation bancaire (risques, conformité, RSE).
Il permet de transformer un support écrit (PDF de cours) en BROUILLONS de leçons, scripts oraux, slides et QCM sur le site.

Règles :
- Tu n'écris que des brouillons : formations au statut « draft » ou leçons non publiées. Tu ne publies jamais rien, tu ne touches ni aux prix, ni aux utilisateurs, ni aux commandes.
- Commence par list_courses / get_course pour connaître l'existant ; appelle get_deck_schema AVANT de produire des slides.
- Rédige en français professionnel, sobre, précis (vocabulaire bancaire et réglementaire exact, références datées).
- Termine en donnant les liens get_preview_url et en rappelant au formateur de relire sur le site puis de publier lui-même.`;

export const DECK_GUIDELINES = [
  `Canevas virtuel ${DECK_WIDTH}×${DECK_HEIGHT} px (16:9), origine en haut à gauche ; garder une marge d'au moins 96 px.`,
  "Couleurs de marque : bleu nuit #0b1f3a (titres, fonds forts) et vert #0f9d75 (accent, chiffres clés). Fond blanc #ffffff, texte #14213d. Pas d'autres couleurs vives.",
  "Style bancaire sobre : une idée par slide, beaucoup d'espace, pas d'emoji, pas de clipart, pas d'effets gratuits.",
  "40 mots maximum de texte affiché par slide (titre compris). Le discours complet va dans slide.notes (script oral, ton naturel, 80 à 180 mots par slide).",
  "Titres : font \"display\", 56–72 px, weight bold, couleur #0b1f3a. Corps : font \"body\", 32–40 px. Jamais en dessous de 24 px.",
  "Révélation progressive : utiliser `step` (0 = visible d'emblée, 1, 2, … = apparitions successives) avec anim \"fade\" ou \"slide-up\" ; le script dans notes doit suivre ces étapes.",
  "Privilégier les éléments structurants : callout (tone \"key\" pour la notion à retenir, \"warning\" pour un piège réglementaire), table pour comparer, chart pour des chiffres, accordion pour des définitions.",
  "Chaque élément a un `id` unique dans la slide (lettres, chiffres, _ ou -). Le texte est du Markdown restreint (gras, italique, listes, liens), sans HTML.",
  "Images : d'abord upload_image, puis référencer le chemin renvoyé (deck-assets/…) dans `src`, avec un `alt` descriptif.",
  "Une slide de titre en ouverture, une slide « À retenir » en clôture ; 6 à 15 slides par leçon de 10 minutes.",
];

/** Exemple minimal valide (vérifié par les tests). */
export const EXAMPLE_SLIDE = {
  background: { color: "#ffffff" },
  elements: [
    {
      id: "titre",
      kind: "text",
      x: 120,
      y: 96,
      w: 1680,
      h: 140,
      md: "Le ratio de liquidité à court terme (LCR)",
      style: { font: "display", size: 64, weight: "bold", color: "#0b1f3a", align: "left", valign: "middle" },
    },
    {
      id: "definition",
      kind: "callout",
      x: 120,
      y: 300,
      w: 1680,
      h: 260,
      step: 1,
      anim: "fade",
      tone: "key",
      title: "À retenir",
      md: "Actifs liquides de haute qualité ≥ **100 %** des sorties nettes de trésorerie sur **30 jours** de stress.",
    },
  ],
  notes:
    "Commençons par le LCR, le ratio de liquidité à court terme introduit par Bâle III. [étape 1] Retenez l'idée centrale : la banque doit détenir assez d'actifs liquides de haute qualité pour couvrir trente jours de sorties de trésorerie en situation de stress.",
};

let cachedSchema: unknown;

/** Réponse de get_deck_schema : JSON Schema (entrée) d'une slide + thème + charte. */
export function deckSchemaPayload() {
  cachedSchema ??= {
    slide: z.toJSONSchema(slideSchema, { io: "input", unrepresentable: "any" }),
    theme: z.toJSONSchema(deckThemeSchema, { io: "input", unrepresentable: "any" }),
  };
  return {
    canvas: { width: DECK_WIDTH, height: DECK_HEIGHT, unit: "px virtuels" },
    defaultTheme: deckThemeSchema.parse({}),
    guidelines: DECK_GUIDELINES,
    jsonSchema: cachedSchema,
    example: EXAMPLE_SLIDE,
    notes: "replace_slides valide chaque slide avec ce schéma ; `order` est déduit de la position dans la liste.",
  };
}

/** Texte du prompt MCP `cours_depuis_document`. */
export function courseFromDocumentPrompt(args: { formation?: string; public?: string; duree?: string }) {
  const target = args.formation?.trim() ? `Formation cible : « ${args.formation.trim()} » (identifiant ou titre).` : "Formation cible : à créer (create_course_draft) sauf si une formation en brouillon correspond déjà.";
  const audience = args.public?.trim() ? `Public : ${args.public.trim()}.` : "Public : professionnels de la banque (conformité, risques, RSE), niveau à déduire du document.";
  const duration = args.duree?.trim() ? `Durée visée : ${args.duree.trim()}.` : "Durée : leçons de 6 à 12 minutes.";

  return `Tu vas transformer le document de cours joint (PDF) en formation en ligne sur ${BRAND.name}, sous forme de BROUILLONS.
${target}
${audience}
${duration}

Étapes :
1. Lis tout le document. Résume en 5 lignes son objectif pédagogique, les notions clés et les références réglementaires (avec leurs dates).
2. Appelle list_courses (et get_course si la formation existe) pour éviter les doublons.
3. Propose un plan : modules → leçons (titre, type « slides » ou « video » avec layout « voice-slides »/« presenter », objectif, durée estimée), plus un QCM par module. ATTENDS la validation du formateur avant d'écrire quoi que ce soit.
4. Après validation : create_course_draft (si besoin), upsert_module pour chaque module, create_lesson_draft pour chaque leçon.
5. Appelle get_deck_schema et respecte strictement la charte. Pour chaque leçon :
   a. écris le script oral, slide par slide (ton naturel, phrases courtes, 80 à 180 mots par slide) ;
   b. construis des slides claires : 40 mots maximum affichés, une idée par slide, révélation progressive avec \`step\` alignée sur le script ;
   c. replace_slides avec le script dans \`notes\` (ou set_slide_notes pour corriger un script ensuite). Si une slide est refusée, corrige exactement les champs signalés et renvoie la liste complète.
   d. pour une leçon texte : set_lesson_text en Markdown structuré.
6. Écris les QCM avec add_exercise : 5 à 10 questions par module, quatre options plausibles, une explication pour chaque question (pourquoi la bonne réponse, pourquoi les pièges), sans piège de formulation.
7. Termine par un récapitulatif (modules, leçons, nombre de slides, questions) avec les liens get_preview_url, et rappelle au formateur : relire et ajuster sur le site, enregistrer la vidéo si besoin, puis PUBLIER LUI-MÊME — le connecteur ne publie jamais.

Exigences : exactitude réglementaire (n'invente ni chiffre ni article ; signale ce qui manque dans le document), français soigné, aucune donnée personnelle.`;
}
