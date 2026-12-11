/**
 * Catalogue éditorial (copywriting + SEO) — Phase 8 : recentrage sur la banque.
 * Trois pôles : Risques bancaires · Conformité · RSE & finance durable.
 *
 * Rôles :
 *  - source de départ du seed (scripts/seed.ts) ;
 *  - repli des pages marketing rendues côté serveur quand Firestore est indisponible
 *    (le contenu « vivant » vient de courses/{slug}, products/ et courseMarketing/{slug}).
 *
 * Exactitude réglementaire : dates et références vérifiées en novembre 2026. En cas de doute, formulation
 * intemporelle. Aucun chiffre inventé, aucun avis ni note fictifs.
 *
 * Budget vidéo : la somme des leçons « video » du catalogue ≈ 30 h (hébergement R2).
 * Vérifier avec `catalogVideoMinutes()` après toute modification.
 */
import type { CourseDomain, CourseLevel, LessonType, Product } from "./models";

export interface FaqItem {
  q: string;
  a: string;
}

export interface CatalogLesson {
  title: string;
  type: LessonType;
  durationMin: number;
  freePreview?: boolean;
}

/** Bande-annonce publique (seule une vidéo publique peut être déclarée en VideoObject). */
export interface CourseTrailer {
  url: string;
  thumbnailUrl: string;
  uploadDate: string; // ISO 8601
  durationSec: number;
}

export interface CourseMarketing {
  slug: string;
  title: string;
  subtitle: string;
  domain: CourseDomain;
  /** Compétences évaluées (≤ 12, ≤ 40 caractères) — alimentent la maîtrise par compétence. */
  competencies: string[];
  level: CourseLevel;
  metaTitle: string; // ≤ 60 caractères, sans la marque
  metaDescription: string; // ≤ 155 caractères
  promise: string;
  outcomes: string[];
  audience: string[];
  prerequisites: string[];
  /** Prix d'affichage par défaut (le prix réel vient de products/ dans Firestore). */
  priceEur: number;
  curriculum: {
    module: string;
    lessons: CatalogLesson[];
  }[];
  faq: FaqItem[];
  trailer?: CourseTrailer;
}

export const LEVEL_LABELS: Record<CourseLevel, string> = {
  debutant: "Débutant",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
};

/** Pôles du catalogue et URL de leur page pilier. */
export interface DomainInfo {
  domain: CourseDomain;
  /** Chemin de la page pilier. */
  path: string;
  name: string;
  shortName: string;
}

export const DOMAINS: DomainInfo[] = [
  { domain: "risques", path: "/risques-bancaires", name: "Risques bancaires", shortName: "Risques" },
  { domain: "conformite", path: "/conformite-bancaire", name: "Conformité bancaire", shortName: "Conformité" },
  { domain: "rse", path: "/rse-finance-durable", name: "RSE & finance durable", shortName: "Finance durable" },
];

export const getDomain = (d: CourseDomain): DomainInfo => DOMAINS.find((x) => x.domain === d) ?? DOMAINS[0]!;

/* ── Raccourcis d'écriture des programmes ── */
const v = (title: string, durationMin: number): CatalogLesson => ({ title, type: "video", durationMin });
const free = (title: string, durationMin: number): CatalogLesson => ({ title, type: "video", durationMin, freePreview: true });
const doc = (title: string, durationMin = 8): CatalogLesson => ({ title, type: "text", durationMin });
const quiz = (title = "Quiz de validation du module", durationMin = 10): CatalogLesson => ({ title, type: "quiz", durationMin });
const finalQuiz = () => quiz("Quiz final de la formation", 15);

/* ═══════════════════════════════ FORMATIONS ═══════════════════════════════ */

export const COURSES: CourseMarketing[] = [
  /* ───────────── Pôle Risques bancaires ───────────── */
  {
    // Slug conservé : le support de démonstration du seed est attaché à risk-management-conformite/m1-l1.
    slug: "risk-management-conformite",
    title: "Risques bancaires & conformité : les fondamentaux",
    subtitle:
      "La carte complète des risques d'une banque, le cadre prudentiel et les obligations de conformité : la base commune de toutes les fonctions de contrôle.",
    domain: "risques",
    competencies: ["Cartographie des risques", "Trois lignes de maîtrise", "Bâle III", "Risque de crédit", "Liquidité", "LCB-FT"],
    level: "debutant",
    metaTitle: "Formation risques bancaires et conformité en ligne",
    metaDescription:
      "Formation en ligne aux risques bancaires et à la conformité : crédit, marché, liquidité, opérationnel, Bâle III, LCB-FT, sanctions. Cas pratiques et quiz.",
    promise:
      "Comprenez comment une banque identifie, mesure et maîtrise ses risques, et comment la conformité se traduit en contrôles concrets : le socle indispensable pour rejoindre ou mieux exercer une fonction de risques, de conformité ou d'audit.",
    outcomes: [
      "Cartographier les grandes familles de risques bancaires et expliquer leurs interactions.",
      "Situer le rôle de chaque acteur : trois lignes de maîtrise, ACPR, BCE, EBA.",
      "Expliquer la logique du ratio de solvabilité et des ratios de liquidité LCR et NSFR.",
      "Calculer une perte attendue simple à partir de la PD, de la LGD et de l'EAD.",
      "Décrire les obligations LCB-FT d'un établissement et le circuit d'une déclaration de soupçon.",
      "Analyser un incident opérationnel et un dossier client à risque avec méthode.",
    ],
    audience: [
      "Collaborateurs de banque rejoignant une fonction risques, conformité, contrôle permanent ou audit interne",
      "Étudiants et jeunes diplômés visant les métiers du contrôle bancaire",
      "Juristes, auditeurs et consultants intervenant auprès d'établissements de crédit",
    ],
    prerequisites: ["Culture économique générale", "Aucun prérequis mathématique : les notions chiffrées sont expliquées pas à pas"],
    priceEur: 190,
    curriculum: [
      {
        module: "La carte des risques bancaires",
        lessons: [
          free("Crédit, marché, liquidité, opérationnel : la carte des risques", 11),
          v("Les trois lignes de maîtrise et la gouvernance des risques", 10),
          v("Superviseurs et textes : ACPR, BCE, EBA, CRR et CRD", 12),
          quiz(),
        ],
      },
      {
        module: "Solvabilité et risque de crédit",
        lessons: [
          v("Fonds propres, RWA et ratio de solvabilité", 12),
          v("PD, LGD, EAD : la perte attendue en pratique", 12),
          v("IFRS 9 en une leçon : les trois stages de provisionnement", 11),
          quiz(),
        ],
      },
      {
        module: "Marché, taux et liquidité",
        lessons: [
          v("Risque de marché : VaR, expected shortfall et stress tests", 12),
          v("Liquidité : LCR, NSFR et plan de financement", 12),
          v("Risque de taux du portefeuille bancaire (IRRBB)", 10),
          quiz(),
        ],
      },
      {
        module: "Risque opérationnel et résilience",
        lessons: [
          v("Cartographie des risques opérationnels et collecte des incidents", 11),
          v("DORA : ce qui change pour la résilience numérique", 10),
          doc("Modèle de cartographie des risques opérationnels"),
          quiz(),
        ],
      },
      {
        module: "Conformité : les incontournables",
        lessons: [
          free("LCB-FT : connaissance client, vigilance et déclaration de soupçon", 13),
          v("Sanctions internationales et gel des avoirs", 10),
          v("Protection de la clientèle et intégrité des marchés", 10),
          quiz(),
        ],
      },
      {
        module: "Cas pratiques",
        lessons: [
          v("Cas : un client à risque à l'entrée en relation", 12),
          v("Cas : un incident opérationnel, de la détection au reporting", 11),
          finalQuiz(),
        ],
      },
    ],
    faq: [
      {
        q: "Cette formation convient-elle si je débute dans la banque ?",
        a: "Oui. Elle a été conçue comme le socle commun du catalogue : chaque notion est définie avant d'être utilisée, avec des exemples chiffrés simples. Les formations spécialisées (crédit, marché et liquidité, LCB-FT, finance durable…) approfondissent ensuite chaque thème.",
      },
      {
        q: "Faut-il un bon niveau en mathématiques ?",
        a: "Non. Les indicateurs (perte attendue, VaR, ratios de liquidité) sont expliqués de manière intuitive. La formation vise la compréhension métier et la capacité à dialoguer avec les équipes quantitatives, pas la modélisation avancée.",
      },
      {
        q: "La formation prépare-t-elle à la certification AMF ?",
        a: "Elle aborde plusieurs thèmes du référentiel (LCB-FT, protection de la clientèle, abus de marché) mais n'est pas une préparation officielle à l'examen certifié AMF.",
      },
    ],
  },
  {
    slug: "risque-de-credit-ifrs-9",
    title: "Risque de crédit & IFRS 9 : de l'octroi au provisionnement",
    subtitle:
      "Analyse de l'emprunteur, notation interne, paramètres PD/LGD/EAD, pertes attendues IFRS 9 et pilotage du portefeuille : le risque de crédit tel qu'il se gère en banque.",
    domain: "risques",
    competencies: ["Analyse crédit", "Notation interne", "PD / LGD / EAD", "IFRS 9", "Pertes attendues (ECL)", "Créances douteuses"],
    level: "intermediaire",
    metaTitle: "Formation risque de crédit et IFRS 9 en ligne",
    metaDescription:
      "Formation risque de crédit : analyse de l'emprunteur, notation, PD/LGD/EAD, provisionnement IFRS 9 (stages, SICR, ECL) et créances douteuses.",
    promise:
      "Maîtrisez toute la chaîne du risque de crédit, de l'analyse d'un dossier au calcul des pertes attendues IFRS 9, pour défendre un avis de crédit ou challenger un provisionnement avec les bons arguments.",
    outcomes: [
      "Analyser la capacité de remboursement d'une entreprise et d'un particulier.",
      "Comprendre la construction d'une notation interne et l'usage des paramètres PD, LGD et EAD.",
      "Appliquer les trois stages d'IFRS 9 et identifier une dégradation significative du risque (SICR).",
      "Calculer une perte de crédit attendue à 12 mois et à maturité sur un cas chiffré.",
      "Intégrer des scénarios macroéconomiques prospectifs dans le provisionnement.",
      "Suivre un portefeuille : concentrations, créances douteuses, restructurations et recouvrement.",
    ],
    audience: [
      "Analystes crédit, chargés d'affaires entreprises et collaborateurs des directions des risques",
      "Contrôleurs financiers et équipes comptables chargées du provisionnement",
      "Auditeurs internes et externes intervenant sur des établissements de crédit",
    ],
    prerequisites: ["Lecture de base d'un bilan et d'un compte de résultat", "Idéalement : « Risques bancaires & conformité : les fondamentaux »"],
    priceEur: 249,
    curriculum: [
      {
        module: "Le risque de crédit dans la banque",
        lessons: [
          free("Défaut, perte et provision : les notions qui structurent le risque de crédit", 11),
          v("Le processus d'octroi : délégations, comités et avis risque", 10),
          v("Garanties et sûretés : ce qu'elles couvrent vraiment", 11),
          quiz(),
        ],
      },
      {
        module: "Analyser l'emprunteur",
        lessons: [
          v("Analyse financière d'une entreprise emprunteuse", 13),
          v("Capacité de remboursement et covenants", 11),
          v("Crédit aux particuliers : endettement, reste à vivre et scoring", 10),
          doc("Grille d'analyse d'un dossier de crédit entreprise"),
          quiz(),
        ],
      },
      {
        module: "Notation et paramètres de risque",
        lessons: [
          v("Notation interne : échelles, migrations et backtesting", 12),
          v("PD, LGD, EAD : définitions, estimation et limites", 13),
          v("Approches standard et notations internes : impact sur les RWA", 11),
          quiz(),
        ],
      },
      {
        module: "IFRS 9 : le provisionnement",
        lessons: [
          free("Les trois stages d'IFRS 9 expliqués simplement", 12),
          v("Dégradation significative du risque (SICR) : critères et indicateurs", 12),
          v("Calcul de l'ECL à 12 mois et à maturité : cas chiffré", 14),
          v("Scénarios prospectifs et ajustements post-modèle", 11),
          quiz(),
        ],
      },
      {
        module: "Piloter le portefeuille",
        lessons: [
          v("Concentrations, limites et appétit pour le risque", 11),
          v("Créances douteuses, restructurations et recouvrement", 12),
          finalQuiz(),
        ],
      },
    ],
    faq: [
      {
        q: "Faut-il connaître IFRS 9 avant de commencer ?",
        a: "Non. La norme est présentée depuis ses principes : pourquoi elle a remplacé le modèle des pertes avérées, comment fonctionnent les trois stages et ce que l'on calcule à chaque étape.",
      },
      {
        q: "La formation traite-t-elle de la modélisation statistique des PD ?",
        a: "Elle explique comment les paramètres sont estimés, validés et utilisés, de façon à pouvoir les challenger. Elle ne forme pas à la programmation de modèles statistiques.",
      },
      {
        q: "Le contenu est-il applicable hors de France ?",
        a: "Oui pour l'essentiel : IFRS 9 et le cadre prudentiel européen (CRR) s'appliquent dans toute l'Union européenne. Les exemples de procédures sont inspirés des pratiques des banques françaises.",
      },
    ],
  },
  {
    slug: "risques-de-marche-liquidite",
    title: "Risques de marché, de taux et de liquidité : VaR, LCR, NSFR et ALM",
    subtitle:
      "Mesurer et encadrer le risque de marché, piloter la liquidité et le risque de taux du bilan : les outils des directions des risques financiers et de l'ALM.",
    domain: "risques",
    competencies: ["VaR", "Expected shortfall", "Stress tests", "LCR", "NSFR", "ALM", "IRRBB", "FRTB"],
    level: "intermediaire",
    metaTitle: "Formation risque de marché et liquidité : LCR, NSFR",
    metaDescription:
      "Formation risques de marché et de liquidité : VaR, expected shortfall, stress tests, FRTB, LCR, NSFR, ALM et risque de taux IRRBB. Cas chiffrés et quiz.",
    promise:
      "Comprenez comment une banque mesure ses risques de marché, de taux et de liquidité, et comment ces mesures se traduisent en limites, en ratios réglementaires et en décisions de financement.",
    outcomes: [
      "Calculer et interpréter une VaR et une expected shortfall, et en connaître les limites.",
      "Concevoir un stress test et en tirer des conclusions de gestion.",
      "Situer la refonte du risque de marché (FRTB) et son calendrier européen.",
      "Calculer un LCR et un NSFR simplifiés et identifier les leviers qui les améliorent.",
      "Lire une impasse de liquidité et une impasse de taux, et mesurer la sensibilité de la marge d'intérêts.",
      "Comprendre le rôle de l'ALCO et du plan de financement dans le pilotage du bilan.",
    ],
    audience: [
      "Collaborateurs des directions des risques de marché, de l'ALM et de la trésorerie",
      "Contrôleurs financiers et analystes de la direction financière d'une banque",
      "Auditeurs et consultants en risques financiers",
    ],
    prerequisites: ["Notions de base sur les taux d'intérêt et l'actualisation", "Aisance avec les pourcentages et un tableur"],
    priceEur: 249,
    curriculum: [
      {
        module: "Le risque de marché",
        lessons: [
          free("Portefeuille de négociation et portefeuille bancaire : la frontière qui change tout", 10),
          v("Sensibilités et grecques : ce que mesure le front office", 11),
          v("VaR historique, paramétrique et Monte-Carlo", 13),
          v("Expected shortfall et backtesting", 11),
          quiz(),
        ],
      },
      {
        module: "Stress tests et exigences de fonds propres",
        lessons: [
          v("Concevoir un stress test : scénarios historiques et hypothétiques", 11),
          v("FRTB : la refonte du risque de marché et son calendrier européen", 12),
          v("Risque de contrepartie et CVA", 11),
          quiz(),
        ],
      },
      {
        module: "La liquidité",
        lessons: [
          free("Pourquoi une banque solvable peut manquer de liquidité", 10),
          v("Le LCR : actifs liquides HQLA et sorties nettes à 30 jours", 13),
          v("Le NSFR : financement stable disponible et requis", 12),
          v("Impasse de liquidité, plan de financement et ILAAP", 11),
          doc("Fiche de calcul LCR et NSFR simplifiés"),
          quiz(),
        ],
      },
      {
        module: "Taux et gestion actif-passif",
        lessons: [
          v("Impasse de taux et sensibilité de la marge nette d'intérêts", 12),
          v("IRRBB : valeur économique, chocs réglementaires et test des valeurs aberrantes", 12),
          v("ALCO, couverture et prix de transfert interne", 10),
          finalQuiz(),
        ],
      },
    ],
    faq: [
      {
        q: "Le niveau mathématique est-il élevé ?",
        a: "Le niveau requis est celui d'un premier cycle d'études supérieures : pourcentages, actualisation, notions de probabilités. Les méthodes de VaR sont présentées de façon intuitive, avec des exemples sur tableur.",
      },
      {
        q: "La formation est-elle à jour du calendrier FRTB ?",
        a: "Oui. Le calendrier européen de la refonte du risque de marché a été reporté à plusieurs reprises ; la leçon dédiée présente la situation à la date de la dernière mise à jour et elle est actualisée à chaque évolution.",
      },
      {
        q: "Faut-il savoir programmer ?",
        a: "Non. Les calculs sont réalisés sur tableur. La programmation est un atout dans certaines équipes quantitatives mais n'est pas requise ici.",
      },
    ],
  },
  {
    slug: "risque-operationnel-dora",
    title: "Risque opérationnel & DORA : résilience opérationnelle numérique",
    subtitle:
      "Cartographie, incidents, contrôle permanent, continuité d'activité et exigences du règlement DORA : piloter le risque opérationnel d'un établissement financier.",
    domain: "risques",
    competencies: ["Risque opérationnel", "Cartographie des risques", "Contrôle permanent", "DORA", "Risque TIC", "Prestataires critiques"],
    level: "intermediaire",
    metaTitle: "Formation risque opérationnel et DORA en ligne",
    metaDescription:
      "Formation risque opérationnel et DORA : cartographie, incidents, contrôle permanent, incidents TIC, tests de résilience et prestataires.",
    promise:
      "Structurez le dispositif de maîtrise du risque opérationnel de votre établissement et traduisez les exigences du règlement DORA en processus, en contrôles et en preuves présentables au superviseur.",
    outcomes: [
      "Construire et maintenir une cartographie des risques opérationnels.",
      "Organiser la collecte, l'analyse et le reporting des incidents et des pertes.",
      "Concevoir un plan de contrôle permanent proportionné aux risques.",
      "Décrire les cinq piliers de DORA et les obligations qui en découlent.",
      "Mettre en place la gestion et la notification des incidents TIC majeurs.",
      "Encadrer le recours aux prestataires TIC et tenir le registre d'information.",
    ],
    audience: [
      "Responsables et chargés de risques opérationnels, contrôle permanent et continuité d'activité",
      "RSSI, équipes IT et sécurité travaillant avec la fonction risques",
      "Auditeurs internes et consultants en conformité réglementaire",
    ],
    prerequisites: ["Connaissance générale du fonctionnement d'un établissement financier"],
    priceEur: 229,
    curriculum: [
      {
        module: "Le risque opérationnel",
        lessons: [
          free("Le risque opérationnel : définition, catégories et exemples réels", 11),
          v("Cartographier les risques : processus, causes, impacts et cotation", 12),
          v("Incidents et pertes : collecte, analyse et reporting", 11),
          quiz(),
        ],
      },
      {
        module: "Contrôle permanent et continuité",
        lessons: [
          v("Plan de contrôle permanent : concevoir des contrôles qui prouvent quelque chose", 11),
          v("Plan d'urgence et de poursuite d'activité", 10),
          doc("Modèle de fiche de contrôle de niveau 2"),
          quiz(),
        ],
      },
      {
        module: "DORA : le cadre",
        lessons: [
          free("DORA en une leçon : périmètre, calendrier et cinq piliers", 12),
          v("Gouvernance et cadre de gestion du risque lié aux TIC", 11),
          v("Gestion, classification et notification des incidents TIC majeurs", 12),
          quiz(),
        ],
      },
      {
        module: "DORA : tests et prestataires",
        lessons: [
          v("Tests de résilience opérationnelle numérique, jusqu'aux tests TLPT", 11),
          v("Risque lié aux prestataires TIC : contrats, sortie et registre d'information", 12),
          v("Surveillance des prestataires TIC critiques et partage d'information", 9),
          doc("Check-list de mise en conformité DORA"),
          finalQuiz(),
        ],
      },
    ],
    faq: [
      {
        q: "DORA s'applique-t-il déjà ?",
        a: "Oui. Le règlement (UE) 2022/2554 s'applique depuis le 17 janvier 2025 aux entités financières qu'il vise. La formation porte sur sa mise en œuvre et sur les attentes des superviseurs.",
      },
      {
        q: "Faut-il un profil technique pour suivre la formation ?",
        a: "Non. Les notions informatiques nécessaires sont expliquées. La formation s'adresse autant aux fonctions risques et conformité qu'aux équipes IT qui doivent dialoguer avec elles.",
      },
      {
        q: "La formation couvre-t-elle les textes de niveau 2 ?",
        a: "Elle présente leur logique et leurs principales exigences (classification des incidents, registre d'information, politique de recours aux prestataires) sans prétendre remplacer la lecture des textes eux-mêmes.",
      },
    ],
  },
  {
    slug: "bale-3-crr3-solvabilite",
    title: "Bâle III, CRR3 & solvabilité : piloter les fonds propres d'une banque",
    subtitle:
      "Fonds propres, actifs pondérés, output floor, coussins, levier, Pilier 2 et Pilier 3 : le cadre prudentiel européen expliqué pour ceux qui doivent le piloter.",
    domain: "risques",
    competencies: ["Bâle III", "CRR3", "Fonds propres CET1", "RWA", "Output floor", "Pilier 2 (SREP)", "Pilier 3"],
    level: "avance",
    metaTitle: "Formation Bâle III et CRR3 : solvabilité bancaire",
    metaDescription:
      "Formation Bâle III / CRR3 : fonds propres CET1, RWA, output floor, coussins, ratio de levier, Pilier 2 (SREP, ICAAP), Pilier 3 et reporting COREP.",
    promise:
      "Comprenez la mécanique complète de la solvabilité bancaire sous CRR3, du calcul des actifs pondérés aux exigences du superviseur, pour éclairer les décisions de capital et dialoguer d'égal à égal avec la direction financière.",
    outcomes: [
      "Décomposer les fonds propres réglementaires : CET1, AT1, Tier 2 et déductions.",
      "Calculer des actifs pondérés en approche standard et comprendre l'approche notations internes.",
      "Expliquer l'output floor et son introduction progressive jusqu'en 2030.",
      "Empiler correctement les exigences : Pilier 1, P2R, coussins combinés et P2G.",
      "Situer le ratio de levier, les grands risques et l'exigence MREL.",
      "Préparer un ICAAP et lire un rapport Pilier 3.",
    ],
    audience: [
      "Collaborateurs des directions financières, des risques et de la gestion du capital",
      "Analystes crédit et actions couvrant le secteur bancaire",
      "Auditeurs, consultants et juristes en réglementation bancaire",
    ],
    prerequisites: ["Bonne culture bancaire", "Idéalement : « Risques bancaires & conformité : les fondamentaux »"],
    priceEur: 269,
    curriculum: [
      {
        module: "L'architecture de Bâle III",
        lessons: [
          free("De Bâle I à la finalisation de Bâle III : ce que chaque réforme a corrigé", 12),
          v("CRR3 et CRD6 : ce qui s'applique depuis le 1er janvier 2025", 12),
          v("Les fonds propres réglementaires : CET1, AT1, Tier 2", 12),
          quiz(),
        ],
      },
      {
        module: "Les actifs pondérés",
        lessons: [
          v("Risque de crédit en approche standard révisée", 13),
          v("Approche notations internes : paramètres et planchers", 12),
          v("Risque opérationnel : la nouvelle approche standard", 10),
          v("L'output floor : mécanique et calendrier jusqu'en 2030", 12),
          quiz(),
        ],
      },
      {
        module: "Empiler les exigences",
        lessons: [
          v("Pilier 1, P2R, coussins combinés et P2G", 13),
          v("Ratio de levier, grands risques et MREL", 11),
          doc("Fiche de synthèse : l'empilement des exigences de capital"),
          quiz(),
        ],
      },
      {
        module: "Pilier 2 et Pilier 3",
        lessons: [
          free("Le SREP : comment le superviseur évalue une banque", 11),
          v("ICAAP : construire une évaluation interne du capital crédible", 12),
          v("Pilier 3 et reporting COREP : ce que la banque publie et déclare", 11),
          finalQuiz(),
        ],
      },
    ],
    faq: [
      {
        q: "Quelle différence entre Bâle III, CRR3 et CRD6 ?",
        a: "Bâle III désigne les standards internationaux du Comité de Bâle. L'Union européenne les transpose par un règlement directement applicable (CRR, révisé par CRR3, règlement (UE) 2024/1623) et par une directive transposée en droit national (CRD, révisée par CRD6).",
      },
      {
        q: "Pourquoi cette formation est-elle de niveau avancé ?",
        a: "Elle suppose une bonne culture bancaire et entre dans le détail des calculs et de l'empilement des exigences. Les notions sont néanmoins reprises depuis leurs principes.",
      },
      {
        q: "Le report de la FRTB est-il traité ?",
        a: "Oui, la leçon sur CRR3 présente les éléments dont l'application a été décalée, dont les exigences de fonds propres pour risque de marché, avec leur calendrier à la date de la dernière mise à jour.",
      },
    ],
  },

  /* ───────────── Pôle Conformité ───────────── */
  {
    slug: "lcb-ft-kyc-tracfin",
    title: "LCB-FT : connaissance client, vigilance et déclaration à Tracfin",
    subtitle:
      "Approche par les risques, KYC, bénéficiaires effectifs, PPE, surveillance des opérations, déclaration de soupçon et réforme européenne AMLR/AMLA : la LCB-FT de A à Z.",
    domain: "conformite",
    competencies: ["LCB-FT", "Approche par les risques", "KYC", "Bénéficiaire effectif", "PPE", "Déclaration de soupçon", "AMLR / AMLA"],
    level: "intermediaire",
    metaTitle: "Formation LCB-FT en ligne : KYC, Tracfin, AMLR",
    metaDescription:
      "Formation LCB-FT : classification des risques, KYC, bénéficiaires effectifs, PPE, surveillance, déclaration de soupçon à Tracfin, AMLR et AMLA.",
    promise:
      "Appliquez les obligations de lutte contre le blanchiment et le financement du terrorisme avec la rigueur qu'attendent l'ACPR et Tracfin, et préparez votre établissement au règlement européen AMLR applicable à partir du 10 juillet 2027.",
    outcomes: [
      "Construire et mettre à jour une classification des risques de blanchiment.",
      "Conduire une entrée en relation : identification, vérification, bénéficiaire effectif, objet de la relation.",
      "Appliquer les mesures de vigilance simplifiées, standard et renforcées, dont les PPE et les pays tiers à haut risque.",
      "Analyser une alerte de surveillance et documenter un examen renforcé.",
      "Rédiger une déclaration de soupçon exploitable et respecter la confidentialité.",
      "Anticiper les changements du paquet européen : AMLR, sixième directive et supervision directe par l'AMLA.",
    ],
    audience: [
      "Chargés de conformité, analystes LCB-FT et équipes KYC",
      "Conseillers et chargés d'affaires en contact avec la clientèle",
      "Responsables de contrôle interne d'établissements de crédit, de paiement ou de monnaie électronique",
    ],
    prerequisites: ["Aucun prérequis juridique : le cadre est présenté depuis ses principes"],
    priceEur: 229,
    curriculum: [
      {
        module: "Le cadre de la LCB-FT",
        lessons: [
          free("Blanchiment et financement du terrorisme : mécanismes et typologies", 12),
          v("Le cadre : GAFI, droit européen, Code monétaire et financier, ACPR et Tracfin", 11),
          v("L'approche par les risques et la classification des risques", 12),
          quiz(),
        ],
      },
      {
        module: "Connaître son client",
        lessons: [
          v("Identification et vérification de l'identité, y compris à distance", 11),
          v("Bénéficiaire effectif : définition, recherche et registre", 12),
          v("Personnes politiquement exposées et pays tiers à haut risque", 11),
          doc("Check-list d'entrée en relation"),
          quiz(),
        ],
      },
      {
        module: "Vigilance et surveillance",
        lessons: [
          v("Vigilance constante et mise à jour des dossiers clients", 10),
          v("Scénarios de surveillance et traitement des alertes", 12),
          v("Examen renforcé : documenter une analyse qui tient au contrôle", 11),
          quiz(),
        ],
      },
      {
        module: "Déclarer à Tracfin",
        lessons: [
          free("La déclaration de soupçon : quand, comment, et ce qui se passe ensuite", 13),
          v("Confidentialité, droit de communication et gel des opérations", 10),
          doc("Modèle de trame de déclaration de soupçon"),
          quiz(),
        ],
      },
      {
        module: "La réforme européenne",
        lessons: [
          v("AMLR : un règlement unique applicable à partir du 10 juillet 2027", 12),
          v("L'AMLA et la supervision directe des groupes transfrontières", 10),
          v("Cas : un montage avec société écran et flux internationaux", 13),
          finalQuiz(),
        ],
      },
    ],
    faq: [
      {
        q: "Qu'est-ce qui change avec AMLR ?",
        a: "Le règlement (UE) 2024/1624 remplace une large part des règles nationales par un corpus directement applicable dans toute l'Union à partir du 10 juillet 2027 : vigilance, bénéficiaires effectifs, mesures renforcées, plafond européen des paiements en espèces. La formation présente ces évolutions en regard des pratiques actuelles.",
      },
      {
        q: "La formation est-elle adaptée aux établissements de paiement ?",
        a: "Oui. Les obligations présentées s'appliquent à l'ensemble des entités assujetties du secteur financier ; les exemples couvrent la banque de détail, la banque privée et les services de paiement.",
      },
      {
        q: "La formation remplace-t-elle la formation LCB-FT obligatoire de mon établissement ?",
        a: "Elle peut y contribuer, mais chaque établissement reste responsable de former ses collaborateurs à ses propres procédures. Votre progression et vos résultats aux quiz restent consultables dans votre espace.",
      },
    ],
  },
  {
    slug: "sanctions-embargos-gel-avoirs",
    title: "Sanctions internationales & embargos : filtrage et gel des avoirs",
    subtitle:
      "Régimes de sanctions de l'Union européenne, de l'ONU et des États-Unis, gel des avoirs, filtrage des clients et des flux, sanctions sectorielles et contournement.",
    domain: "conformite",
    competencies: ["Sanctions internationales", "Gel des avoirs", "Filtrage", "Embargos", "Contournement des sanctions"],
    level: "intermediaire",
    metaTitle: "Formation sanctions internationales et gel des avoirs",
    metaDescription:
      "Formation sanctions financières : régimes UE, ONU et américains, gel des avoirs, filtrage des clients et des paiements, contournement.",
    promise:
      "Sachez qualifier une alerte de filtrage, appliquer une mesure de gel et détecter un schéma de contournement : les réflexes qui protègent la banque des risques juridiques, financiers et de réputation les plus lourds.",
    outcomes: [
      "Distinguer les régimes de sanctions de l'ONU, de l'Union européenne, de la France et des États-Unis.",
      "Appliquer une mesure de gel des avoirs et l'interdiction de mise à disposition.",
      "Paramétrer et traiter les alertes de filtrage des clients et des paiements.",
      "Analyser une opération de financement du commerce au regard des sanctions sectorielles.",
      "Repérer les indicateurs de contournement : intermédiaires, transbordements, biens à double usage.",
      "Documenter une décision et dialoguer avec l'autorité compétente.",
    ],
    audience: [
      "Analystes conformité sanctions et embargos, équipes de filtrage",
      "Chargés d'affaires en financement du commerce international et en banque de financement",
      "Responsables conformité d'établissements de paiement",
    ],
    prerequisites: ["Notions de base sur les paiements internationaux"],
    priceEur: 199,
    curriculum: [
      {
        module: "Comprendre les sanctions",
        lessons: [
          free("Sanctions, embargos, gel des avoirs : les notions à ne pas confondre", 11),
          v("Qui sanctionne ? ONU, Union européenne, France, États-Unis", 12),
          v("Portée extraterritoriale : quand les sanctions américaines concernent une banque européenne", 11),
          quiz(),
        ],
      },
      {
        module: "Le gel des avoirs",
        lessons: [
          v("Mesures de gel : obligations, interdictions et autorisations", 11),
          v("Propriété et contrôle : quand une entité non listée est concernée", 10),
          doc("Arbre de décision : appliquer une mesure de gel"),
          quiz(),
        ],
      },
      {
        module: "Le filtrage",
        lessons: [
          v("Filtrage des clients : listes, paramétrage et faux positifs", 12),
          v("Filtrage des paiements : messages, champs et délais", 11),
          v("Traiter une alerte : qualification, escalade et documentation", 12),
          quiz(),
        ],
      },
      {
        module: "Sanctions sectorielles et contournement",
        lessons: [
          v("Sanctions sectorielles et biens à double usage", 11),
          v("Financement du commerce : crédits documentaires et vigilance", 11),
          v("Cas : un schéma de contournement par pays tiers", 12),
          finalQuiz(),
        ],
      },
    ],
    faq: [
      {
        q: "Les listes de sanctions évoluent sans cesse : la formation est-elle à jour ?",
        a: "La formation enseigne des méthodes durables (qualification, gel, filtrage, contournement) plutôt que le contenu des listes, qui change en permanence. Les exemples sont actualisés lors des mises à jour.",
      },
      {
        q: "Les sanctions américaines s'appliquent-elles à une banque française ?",
        a: "Elles peuvent la concerner, notamment en cas d'opérations en dollars ou de lien avec les États-Unis. La leçon dédiée explique les situations d'exposition et la manière dont les banques européennes les encadrent.",
      },
      {
        q: "Faut-il avoir suivi la formation LCB-FT avant ?",
        a: "Ce n'est pas indispensable, mais les deux formations sont complémentaires : les dispositifs de filtrage et de vigilance s'appuient sur la même connaissance du client.",
      },
    ],
  },
  {
    slug: "protection-clientele-mif2-abus-de-marche",
    title: "Protection de la clientèle, MIF 2 & abus de marché",
    subtitle:
      "Gouvernance produits, adéquation et préférences de durabilité, conflits d'intérêts, réclamations, abus de marché et listes d'initiés : la conformité des services d'investissement.",
    domain: "conformite",
    competencies: ["MIF 2", "Adéquation et caractère approprié", "Gouvernance produits", "Conflits d'intérêts", "Abus de marché (MAR)", "Réclamations"],
    level: "intermediaire",
    metaTitle: "Formation MIF 2, protection clientèle, abus de marché",
    metaDescription:
      "Formation conformité des services d'investissement : MIF 2, adéquation, gouvernance produits, conflits d'intérêts, réclamations, abus de marché et initiés.",
    promise:
      "Maîtrisez les règles qui encadrent la relation avec les clients investisseurs et l'intégrité des marchés, pour conseiller, contrôler ou auditer en sachant exactement ce qui est exigé et pourquoi.",
    outcomes: [
      "Classer un client et appliquer le niveau de protection correspondant.",
      "Conduire une évaluation d'adéquation intégrant les préférences de durabilité.",
      "Appliquer la gouvernance produits : marché cible, distribution et revue.",
      "Identifier, prévenir et gérer un conflit d'intérêts, y compris en matière de rémunération.",
      "Reconnaître les opérations d'initiés, les manipulations de marché et tenir une liste d'initiés.",
      "Détecter et déclarer une opération suspecte d'abus de marché.",
    ],
    audience: [
      "Conseillers en banque privée et en gestion de patrimoine, chargés de clientèle",
      "Responsables de la conformité pour les services d'investissement (RCSI) et leurs équipes",
      "Collaborateurs de salles de marchés et de sociétés de gestion",
    ],
    prerequisites: ["Connaissance de base des produits d'épargne et d'investissement"],
    priceEur: 199,
    curriculum: [
      {
        module: "Le cadre de la protection des investisseurs",
        lessons: [
          free("MIF 2 en une leçon : objectifs, acteurs et services couverts", 11),
          v("Classification des clients et niveaux de protection", 10),
          v("Information des clients : coûts, frais et caractère clair et non trompeur", 11),
          quiz(),
        ],
      },
      {
        module: "Conseiller dans les règles",
        lessons: [
          v("Adéquation et caractère approprié : questionnaire, profil et rapport", 12),
          v("Préférences de durabilité dans le conseil", 10),
          v("Gouvernance produits : marché cible et suivi de la distribution", 11),
          doc("Grille de contrôle d'un dossier de conseil"),
          quiz(),
        ],
      },
      {
        module: "Loyauté et conflits d'intérêts",
        lessons: [
          v("Conflits d'intérêts : cartographie et mesures de gestion", 11),
          v("Rémunérations, avantages et incitations", 10),
          v("Traitement des réclamations et médiation", 10),
          quiz(),
        ],
      },
      {
        module: "Abus de marché",
        lessons: [
          free("Opérations d'initiés et manipulations de marché : les comportements interdits", 12),
          v("Informations privilégiées, listes d'initiés et murailles de Chine", 11),
          v("Détection et déclaration des opérations suspectes", 11),
          finalQuiz(),
        ],
      },
    ],
    faq: [
      {
        q: "La formation prépare-t-elle à la certification AMF ?",
        a: "Elle couvre plusieurs thèmes du référentiel (cadre réglementaire, protection de la clientèle, abus de marché) mais n'est pas une préparation officielle à l'examen certifié AMF.",
      },
      {
        q: "Les sociétés de gestion sont-elles concernées ?",
        a: "Oui pour l'abus de marché et une partie des règles de conduite. Les exemples couvrent la banque de réseau, la banque privée et la gestion d'actifs.",
      },
      {
        q: "Les évolutions européennes en cours sont-elles abordées ?",
        a: "Oui. Les projets de réforme qui concernent la distribution des produits d'investissement sont présentés au fil de leur avancement, en distinguant clairement le droit applicable des textes en discussion.",
      },
    ],
  },

  /* ───────────── Pôle RSE & finance durable ───────────── */
  {
    slug: "finance-durable-csrd-sfdr-taxonomie",
    title: "Finance durable : CSRD, SFDR et taxonomie européenne",
    subtitle:
      "Reporting de durabilité après l'Omnibus, double matérialité, classification des produits SFDR, taxonomie verte et GAR : le cadre européen de la finance durable pour les banques.",
    domain: "rse",
    competencies: ["CSRD", "ESRS", "Double matérialité", "SFDR", "Taxonomie européenne", "Green asset ratio", "Greenwashing"],
    level: "intermediaire",
    metaTitle: "Formation finance durable : CSRD, SFDR, taxonomie",
    metaDescription:
      "Formation finance durable : CSRD après l'Omnibus, ESRS, double matérialité, SFDR et sa révision, taxonomie verte, GAR et greenwashing.",
    promise:
      "Comprenez précisément ce que la réglementation européenne de la finance durable exige d'une banque, de ses clients et de ses produits, après les simplifications de 2025-2026, et évitez les erreurs qui exposent au greenwashing.",
    outcomes: [
      "Déterminer qui est soumis à la CSRD après la directive Omnibus I et selon quel calendrier.",
      "Conduire une analyse de double matérialité et en tirer les informations à publier.",
      "Expliquer la classification actuelle des produits SFDR et les pistes de la révision en cours.",
      "Tester l'alignement d'une activité sur la taxonomie : contribution substantielle, DNSH, garanties minimales.",
      "Comprendre le calcul et les limites du green asset ratio.",
      "Évaluer une allégation environnementale et réduire le risque de greenwashing.",
    ],
    audience: [
      "Équipes RSE, finance durable et reporting extra-financier des banques",
      "Chargés d'affaires accompagnant des entreprises dans leur transition",
      "Conformité, juristes et auditeurs intervenant sur les informations de durabilité",
    ],
    prerequisites: ["Culture économique générale", "Aucun prérequis en développement durable"],
    priceEur: 229,
    curriculum: [
      {
        module: "Le cadre européen",
        lessons: [
          free("Le plan d'action pour la finance durable : la logique d'ensemble", 11),
          v("Qui fait quoi : CSRD, SFDR, taxonomie et règles prudentielles", 10),
          quiz(),
        ],
      },
      {
        module: "CSRD : le reporting de durabilité",
        lessons: [
          v("Le périmètre de la CSRD après la directive Omnibus I", 12),
          v("La double matérialité, étape par étape", 13),
          v("Les ESRS : structure et principales informations à publier", 12),
          v("Assurance des informations et rôle de l'auditeur", 9),
          quiz(),
        ],
      },
      {
        module: "SFDR : la transparence des produits",
        lessons: [
          free("SFDR : obligations des acteurs et classification actuelle des produits", 12),
          v("Principales incidences négatives et informations précontractuelles", 11),
          v("La révision de SFDR : les catégories proposées et l'état des négociations", 11),
          quiz(),
        ],
      },
      {
        module: "La taxonomie européenne",
        lessons: [
          v("Les six objectifs environnementaux et les critères d'examen technique", 12),
          v("Tester l'alignement d'une activité : un cas complet", 13),
          v("Le green asset ratio des banques : calcul et limites", 11),
          doc("Fiche méthode : analyse d'alignement à la taxonomie"),
          quiz(),
        ],
      },
      {
        module: "Crédibilité et greenwashing",
        lessons: [
          v("Allégations environnementales : ce que les autorités sanctionnent", 11),
          v("Cas : revoir la documentation d'un produit présenté comme durable", 12),
          finalQuiz(),
        ],
      },
    ],
    faq: [
      {
        q: "La CSRD s'applique-t-elle encore après l'Omnibus ?",
        a: "Oui, mais à un périmètre fortement réduit. La directive (UE) 2026/470 réserve, à partir de l'exercice 2027, l'obligation de reporting aux entreprises dépassant à la fois 1 000 salariés et 450 millions d'euros de chiffre d'affaires net, avec un calendrier de transposition fixé au 19 mars 2027. La formation détaille ces critères.",
      },
      {
        q: "La révision de SFDR est-elle adoptée ?",
        a: "Non. La Commission a proposé fin 2025 de remplacer la logique des articles 8 et 9 par des catégories de produits ; le texte était encore en négociation entre le Parlement et le Conseil à la dernière mise à jour. La formation distingue toujours le droit applicable des propositions en discussion.",
      },
      {
        q: "Cette formation suffit-elle pour piloter le risque climatique ?",
        a: "Elle traite du cadre de transparence et de classification. La gestion des risques climatiques et ESG par la banque (scénarios, stress tests, plans de transition) fait l'objet de la formation « Risques climatiques & ESG en banque ».",
      },
    ],
  },
  {
    slug: "risques-climatiques-esg-banque",
    title: "Risques climatiques & ESG en banque : de l'identification au plan de transition",
    subtitle:
      "Risques physiques et de transition, matérialité financière, intégration dans le crédit et l'ICAAP, analyse de scénarios, stress tests climatiques et attentes des superviseurs.",
    domain: "rse",
    competencies: ["Risques climatiques", "Risque physique", "Risque de transition", "Analyse de scénarios", "Stress test climatique", "Plan de transition", "Attentes BCE / EBA"],
    level: "avance",
    metaTitle: "Formation risques climatiques et ESG en banque",
    metaDescription:
      "Formation risques climatiques et ESG : risques physiques et de transition, crédit, ICAAP, scénarios, stress tests, plans de transition, BCE et EBA.",
    promise:
      "Intégrez les risques climatiques et environnementaux dans les processus de risque de votre banque avec la méthode et la traçabilité qu'attendent la BCE et l'EBA.",
    outcomes: [
      "Expliquer comment les risques physiques et de transition se transmettent aux risques de crédit, de marché, de liquidité et opérationnel.",
      "Conduire une évaluation de matérialité des risques climatiques et environnementaux.",
      "Intégrer des critères ESG dans l'octroi, la tarification et le suivi des crédits.",
      "Construire une analyse de scénarios et lire les résultats d'un stress test climatique.",
      "Situer les attentes de la BCE et les orientations de l'EBA sur la gestion des risques ESG.",
      "Structurer un plan de transition prudentiel cohérent avec les engagements publiés.",
    ],
    audience: [
      "Risk managers, équipes ESG risk et modélisateurs des directions des risques",
      "Responsables RSE et finance durable des établissements de crédit",
      "Auditeurs internes et consultants en réglementation prudentielle",
    ],
    prerequisites: ["Bonne connaissance des risques bancaires", "Idéalement : « Risques bancaires & conformité : les fondamentaux »"],
    priceEur: 249,
    curriculum: [
      {
        module: "Comprendre les risques climatiques",
        lessons: [
          free("Risques physiques et de transition : pourquoi ils sont des risques financiers", 12),
          v("Canaux de transmission vers les risques bancaires traditionnels", 12),
          v("Au-delà du climat : biodiversité, pollution et risques sociaux", 10),
          quiz(),
        ],
      },
      {
        module: "Les attentes des superviseurs",
        lessons: [
          v("Le guide de la BCE sur les risques climatiques et environnementaux", 12),
          free("Les orientations de l'EBA sur la gestion des risques ESG", 12),
          v("CRD6 et plans de transition prudentiels", 11),
          quiz(),
        ],
      },
      {
        module: "Intégrer les risques dans les processus",
        lessons: [
          v("Évaluation de la matérialité et appétit pour le risque", 12),
          v("Crédit : collecte de données, notation et tarification", 12),
          v("ICAAP, ILAAP et risques ESG", 10),
          doc("Grille d'évaluation de matérialité climatique"),
          quiz(),
        ],
      },
      {
        module: "Scénarios et stress tests",
        lessons: [
          v("Analyse de scénarios : NGFS, horizons et hypothèses", 12),
          v("Stress test climatique : de l'exposition à la perte", 13),
          v("Cas : un portefeuille immobilier exposé au risque physique", 12),
          finalQuiz(),
        ],
      },
    ],
    faq: [
      {
        q: "Les orientations de l'EBA sur les risques ESG s'appliquent-elles déjà ?",
        a: "Oui. Les orientations EBA/GL/2025/01 s'appliquent depuis le 11 janvier 2026, et au plus tard le 11 janvier 2027 pour les établissements de petite taille et non complexes.",
      },
      {
        q: "Faut-il des compétences en modélisation climatique ?",
        a: "Non. La formation explique la logique des scénarios et des stress tests pour savoir les concevoir, les lire et les challenger, sans entrer dans la modélisation climatique physique.",
      },
      {
        q: "Quelle différence avec la formation « Finance durable : CSRD, SFDR et taxonomie » ?",
        a: "Celle-ci traite de la gestion des risques par la banque (approche prudentielle). La formation finance durable traite de la transparence et de la classification (reporting, produits, taxonomie). Les deux sont complémentaires.",
      },
    ],
  },
];

/* ═══════════════════════════════ FAQ GÉNÉRALE ═══════════════════════════════ */

/*
 * TODO propriétaire — garantie commerciale : si vous décidez d'offrir une garantie « satisfait ou remboursé »
 * (par ex. 14 jours si moins de 20 % d'une formation a été consulté), ajoutez-la dans la réponse « remboursement »
 * ci-dessous, activez GUARANTEE.enabled dans web/app/content/pricing.ts et mettez à jour les CGV.
 */
export const GLOBAL_FAQ: FaqItem[] = [
  {
    q: "Quel niveau faut-il pour suivre les formations ?",
    a: "Chaque formation indique son niveau (débutant, intermédiaire, avancé) et ses prérequis. Si vous découvrez les métiers du contrôle bancaire, commencez par « Risques bancaires & conformité : les fondamentaux » : aucune connaissance préalable n'est nécessaire.",
  },
  {
    q: "Combien de temps ai-je accès aux formations ?",
    a: "Une formation achetée à l'unité reste accessible depuis votre espace, y compris ses mises à jour, aussi longtemps que la formation est proposée sur la plateforme. Avec l'abonnement Accès total, vous accédez à toutes les formations tant que votre abonnement est actif.",
  },
  {
    q: "Achat à l'unité ou abonnement : que choisir ?",
    a: "L'achat à l'unité convient si vous visez un sujet précis (LCB-FT, IFRS 9, DORA…). L'abonnement Accès total devient plus avantageux dès deux formations, et il donne accès aux nouvelles formations et mises à jour réglementaires dès leur parution.",
  },
  {
    q: "Comment résilier mon abonnement ?",
    a: "En un clic, depuis votre espace membre, rubrique « Mon compte ». La résiliation prend effet à la fin de la période déjà payée : vous gardez l'accès jusqu'à cette date et aucun prélèvement supplémentaire n'est effectué. Aucun engagement, aucun appel à passer.",
  },
  {
    q: "Puis-je être remboursé ?",
    a: "Les formations sont des contenus numériques accessibles immédiatement. Au moment du paiement, vous demandez cet accès immédiat et renoncez expressément à votre droit de rétractation de 14 jours, conformément à l'article L221-28 13° du Code de la consommation. C'est pourquoi chaque formation propose des leçons en aperçu gratuit : vous pouvez juger de la qualité avant d'acheter. Et l'abonnement mensuel se résilie à tout moment.",
  },
  {
    q: "Puis-je essayer avant d'acheter ?",
    a: "Oui. Créez un compte gratuit : chaque formation propose une ou plusieurs leçons en aperçu gratuit, et le programme détaillé de chaque formation est public.",
  },
  {
    q: "Les contenus sont-ils à jour de la réglementation ?",
    a: "C'est notre engagement principal. Chaque page indique les textes de référence et les leçons concernées sont mises à jour lors des évolutions réglementaires majeures (CRR3, DORA, AMLR, CSRD, SFDR…). Les mises à jour sont incluses pour les formations achetées comme pour l'abonnement.",
  },
  {
    // TODO propriétaire : si une attestation de réussite (PDF) est mise en place, mettre à jour cette réponse.
    q: "Obtient-on une attestation à la fin ?",
    a: "Votre progression et vos scores aux quiz sont enregistrés dans votre espace membre, ce qui vous permet de mesurer objectivement vos acquis. Nos formations ne délivrent pas de diplôme d'État ni de certification inscrite au RNCP.",
  },
  {
    q: "Comment fonctionne le forum ?",
    a: "Le forum est réservé aux membres. Vous pouvez y poser vos questions sur les leçons et échanger sur l'actualité réglementaire. Il est modéré pour rester utile, courtois et sans démarchage.",
  },
  {
    q: "Puis-je payer en plusieurs fois ?",
    a: "Oui, pour les achats de formation à l'unité, le paiement en 3 ou 4 fois est proposé via Klarna au moment du paiement, sous réserve d'acceptation par Klarna. L'abonnement est quant à lui réglé mensuellement ou annuellement.",
  },
  {
    q: "Le paiement est-il sécurisé ?",
    a: "Oui. Les paiements sont traités par Stripe, un prestataire certifié PCI-DSS de niveau 1. Nous n'avons jamais accès à vos numéros de carte. Carte bancaire, Apple Pay et Google Pay sont acceptés.",
  },
  {
    q: "Je suis une banque ou une entreprise : puis-je obtenir une facture ou un devis ?",
    a: "Oui. Une facture est disponible pour chaque paiement depuis votre espace. Pour équiper une équipe ou obtenir un devis, contactez-nous par email.",
  },
  {
    q: "Les formations sont-elles éligibles au CPF ?",
    a: "Non, nos formations ne sont pas éligibles au CPF à ce jour. Le prix a été pensé pour rester accessible sans financement.",
  },
  {
    q: "Sur quels appareils puis-je suivre les cours ?",
    a: "Sur ordinateur, tablette et smartphone, depuis un navigateur récent, sans rien installer. Pour protéger les contenus, un même compte peut lire des vidéos sur deux appareils simultanément.",
  },
];

/* ═══════════════════════════════ Rétrocompatibilité ═══════════════════════════════ */

/**
 * Phase 8 — les pages « métiers » ont été retirées (redirections 301 dans firebase.json).
 * Liste vide conservée pour l'éditeur d'administration, qui gère le champ historique `metier` des formations.
 */
export const METIERS: { slug: string; name: string }[] = [];

/* ═══════════════════════════════ Helpers ═══════════════════════════════ */

export const getCourse = (slug: string) => COURSES.find((c) => c.slug === slug);
export const coursesForDomain = (d: CourseDomain) => COURSES.filter((c) => c.domain === d);
export const totalLessons = (c: Pick<CourseMarketing, "curriculum">) => c.curriculum.reduce((n, m) => n + m.lessons.length, 0);
export const totalMinutes = (c: Pick<CourseMarketing, "curriculum">) =>
  c.curriculum.reduce((n, m) => n + m.lessons.reduce((k, l) => k + l.durationMin, 0), 0);
/** Minutes de vidéo uniquement (base du budget d'hébergement). */
export const videoMinutes = (c: Pick<CourseMarketing, "curriculum">) =>
  c.curriculum.reduce((n, m) => n + m.lessons.reduce((k, l) => k + (l.type === "video" ? l.durationMin : 0), 0), 0);
export const countLessons = (c: Pick<CourseMarketing, "curriculum">, type: LessonType) =>
  c.curriculum.reduce((n, m) => n + m.lessons.filter((l) => l.type === type).length, 0);
export const freePreviewLessons = (c: Pick<CourseMarketing, "curriculum">) => c.curriculum.flatMap((m) => m.lessons.filter((l) => l.freePreview));
export const catalogVideoMinutes = () => COURSES.reduce((n, c) => n + videoMinutes(c), 0);
/** « 3 h 10 », « 45 min ». */
export const formatMinutes = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${m.toString().padStart(2, "0")}` : ""}` : `${m} min`;
};

/**
 * Offre de vente par défaut d'une formation du catalogue (products/course-{slug} pas encore créé) : prix du
 * catalogue. La première commande crée le produit et le prix Stripe correspondants (createCheckoutSession) ;
 * /admin/tarifs permet ensuite de changer le prix. null si l'offre n'est pas une formation du catalogue.
 */
export function catalogProduct(productId: string): Product | null {
  if (!productId.startsWith("course-")) return null;
  const slug = productId.slice("course-".length);
  const i = COURSES.findIndex((c) => c.slug === slug);
  const c = COURSES[i];
  if (!c || !(c.priceEur > 0)) return null;
  return {
    kind: "course",
    label: c.title,
    courseId: slug,
    amount: Math.round(c.priceEur * 100),
    currency: "eur",
    active: true,
    order: i,
    stripeProductId: "",
    stripePriceId: "",
  };
}
