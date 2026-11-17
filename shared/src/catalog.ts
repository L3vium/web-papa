/**
 * Catalogue éditorial (copywriting + SEO) — source des pages pré-rendues /formations et /metiers,
 * et des données de démonstration (scripts/seed.mjs).
 * Le contenu opérationnel (leçons publiées, vidéos, prix réels) vit dans Firestore et se gère dans /admin.
 *
 * Budget vidéo : la somme des leçons « video » de tout le catalogue ≈ 30 h (hébergement R2).
 * Vérifier avec `catalogVideoMinutes()` après toute modification.
 */
import type { CourseLevel, LessonType } from "./models";

export interface FaqItem {
  q: string;
  a: string;
}

export interface MetierPage {
  slug: string;
  name: string; // ex. "Analyste financier"
  /** Accroche courte (cartes, listes). */
  tagline: string;
  metaTitle: string; // ≤ 60 caractères
  metaDescription: string; // ≤ 155 caractères
  h1: string;
  keywords: string[];
  intro: string;
  missions: string[];
  skills: string[];
  /** Fourchettes indicatives, à vérifier/sourcer avant mise en ligne. */
  salary: { junior: string; confirmed: string; note: string };
  careerPath: string[];
  employers: string[];
  courseSlugs: string[];
  faq: FaqItem[];
}

export interface CatalogLesson {
  title: string;
  type: LessonType;
  durationMin: number;
  freePreview?: boolean;
}

export interface CourseMarketing {
  slug: string;
  title: string;
  subtitle: string;
  metier: string;
  /** Formation socle utile à plusieurs métiers. */
  transversal?: boolean;
  level: CourseLevel;
  metaTitle: string;
  metaDescription: string;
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
}

export const LEVEL_LABELS: Record<CourseLevel, string> = {
  debutant: "Débutant",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
};

/* ── Raccourcis d'écriture des programmes ── */
const v = (title: string, durationMin: number): CatalogLesson => ({ title, type: "video", durationMin });
const free = (title: string, durationMin: number): CatalogLesson => ({ title, type: "video", durationMin, freePreview: true });
const doc = (title: string, durationMin = 8): CatalogLesson => ({ title, type: "text", durationMin });
const quiz = (title = "Quiz de validation du module", durationMin = 10): CatalogLesson => ({ title, type: "quiz", durationMin });

const SALARY_NOTE =
  "Fourchettes indicatives constatées en France (salaire brut annuel), à vérifier avant publication. Elles varient selon la ville, la taille de l'employeur, le diplôme et la part variable.";

/* ═══════════════════════════════ MÉTIERS ═══════════════════════════════ */

export const METIERS: MetierPage[] = [
  {
    slug: "analyste-financier",
    name: "Analyste financier",
    tagline: "Décortiquer les comptes, valoriser les entreprises, éclairer les décisions d'investissement.",
    metaTitle: "Devenir analyste financier : métier, salaire",
    metaDescription:
      "Missions, compétences, salaire et évolution de l'analyste financier en France. Le guide complet et la formation en ligne pour décrocher le poste.",
    h1: "Devenir analyste financier",
    keywords: [
      "devenir analyste financier",
      "formation analyste financier en ligne",
      "analyste financier salaire",
      "métier analyste financier",
      "analyse financière formation",
    ],
    intro:
      "L'analyste financier transforme des comptes, des rapports annuels et des données de marché en une conviction : cette entreprise crée-t-elle de la valeur, et combien vaut-elle ? Selon l'employeur, il recommande d'acheter ou de vendre un titre (sell-side), aide un gérant à construire son portefeuille (buy-side), évalue la solidité d'un emprunteur (analyse crédit) ou pilote la performance d'un groupe (analyste FP&A).\n\nC'est un métier exigeant, très recherché, où la différence entre deux candidats ne se fait pas sur le diplôme mais sur la maîtrise concrète des outils : retraiter des comptes, construire un modèle sur Excel, défendre une valorisation devant un manager qui cherche la faille.\n\nCe guide vous explique la réalité du poste, les compétences attendues en entretien, les salaires constatés et le chemin le plus direct pour y arriver.",
    missions: [
      "Analyser les états financiers (bilan, compte de résultat, flux de trésorerie) et les retraiter pour comparer des sociétés entre elles.",
      "Construire et maintenir des modèles financiers prévisionnels sur Excel (modèle 3 états, scénarios, sensibilités).",
      "Valoriser des entreprises par la méthode des multiples et par l'actualisation des flux (DCF).",
      "Suivre l'actualité d'un secteur : publications de résultats, conférences, réglementation, concurrence.",
      "Rédiger des notes de recherche ou d'investissement et formuler une recommandation argumentée.",
      "Présenter ses conclusions à des gérants, des comités d'investissement ou à la direction financière.",
    ],
    skills: [
      "Lecture fine des comptes en normes françaises et IFRS",
      "Modélisation financière sur Excel (rigueur, structure, contrôles)",
      "Méthodes de valorisation : multiples, DCF, somme des parties",
      "Esprit critique et capacité à défendre une thèse",
      "Rédaction claire et synthétique",
      "Anglais professionnel (documentation et échanges souvent en anglais)",
    ],
    salary: { junior: "40 000 – 50 000 €", confirmed: "55 000 – 85 000 €", note: SALARY_NOTE },
    careerPath: [
      "Analyste junior (0–3 ans)",
      "Analyste senior / chargé d'affaires (3–6 ans)",
      "Gérant de portefeuille, responsable de la recherche ou directeur d'investissement",
      "Passerelles : M&A, private equity, direction financière (FP&A, CFO)",
    ],
    employers: [
      "Banques d'investissement et brokers (recherche actions et crédit)",
      "Sociétés de gestion d'actifs et assureurs",
      "Fonds de private equity et family offices",
      "Agences de notation",
      "Directions financières de grands groupes (FP&A, relations investisseurs)",
    ],
    courseSlugs: ["analyse-financiere-valorisation", "excel-modelisation-financiere", "fondamentaux-finance-entreprise"],
    faq: [
      {
        q: "Quel diplôme faut-il pour devenir analyste financier ?",
        a: "La plupart des recrutements se font à bac+5 (école de commerce, master de finance, école d'ingénieurs). Mais le diplôme ne suffit pas : en entretien, on vous demandera de lire des comptes, de commenter des multiples ou de dérouler un DCF. C'est précisément ce que nos formations font travailler.",
      },
      {
        q: "Quelle est la différence entre analyste sell-side et buy-side ?",
        a: "L'analyste sell-side travaille pour une banque ou un broker : il publie des recherches et des recommandations destinées aux investisseurs. L'analyste buy-side travaille pour un investisseur (société de gestion, assureur, fonds) : ses analyses servent directement les décisions d'achat et de vente du portefeuille.",
      },
      {
        q: "Combien gagne un analyste financier débutant ?",
        a: "En France, un analyste junior se situe généralement entre 40 000 et 50 000 € bruts annuels, davantage à Paris et dans les banques d'investissement, avec une part variable. Ces fourchettes sont indicatives et évoluent rapidement avec l'expérience.",
      },
      {
        q: "Faut-il le CFA pour être analyste financier ?",
        a: "Le CFA n'est pas obligatoire, mais il est très reconnu, surtout en gestion d'actifs. Il demande plusieurs centaines d'heures de travail par niveau. Maîtriser d'abord l'analyse et la valorisation sur des cas concrets vous rendra opérationnel plus vite et facilitera ensuite la préparation du CFA.",
      },
      {
        q: "Peut-on devenir analyste financier en reconversion ?",
        a: "Oui, notamment depuis le contrôle de gestion, l'audit ou le conseil, où l'on acquiert déjà la lecture des comptes. La clé est de démontrer des compétences techniques solides (modélisation, valorisation) et de savoir parler marchés et secteurs.",
      },
    ],
  },
  {
    slug: "controleur-de-gestion",
    name: "Contrôleur de gestion",
    tagline: "Piloter la performance, construire les budgets et éclairer chaque décision par les chiffres.",
    metaTitle: "Contrôleur de gestion : métier et salaire",
    metaDescription:
      "Missions, compétences, salaire et évolution du contrôleur de gestion. Tout savoir sur le métier et se former en ligne au contrôle de gestion.",
    h1: "Devenir contrôleur de gestion",
    keywords: [
      "devenir contrôleur de gestion",
      "formation contrôleur de gestion en ligne",
      "contrôleur de gestion salaire",
      "métier contrôle de gestion",
      "business partner finance",
    ],
    intro:
      "Le contrôleur de gestion est le copilote financier des opérationnels. Il construit le budget, suit les réalisations mois après mois, explique les écarts et propose des actions correctives. Dans les entreprises modernes, on parle de plus en plus de « business partner » : quelqu'un qui comprend le terrain autant que les chiffres.\n\nPrésent dans toutes les entreprises de taille moyenne et grande, c'est l'un des métiers de la finance qui recrute le plus. Il offre une vision transversale rare de l'entreprise — et une excellente rampe de lancement vers la direction financière.\n\nLes recruteurs attendent pourtant bien plus qu'une connaissance théorique de la comptabilité analytique : il faut savoir construire un reporting fiable, maîtriser Excel et les outils de BI, et surtout commenter des écarts de manière utile pour la direction.",
    missions: [
      "Élaborer le budget annuel et les prévisions (reforecasts, rolling forecasts) avec les opérationnels.",
      "Calculer les coûts de revient et la rentabilité par produit, client, site ou activité.",
      "Produire le reporting mensuel et analyser les écarts entre réalisé, budget et année précédente.",
      "Concevoir et faire vivre des tableaux de bord et indicateurs de performance (KPI).",
      "Participer à la clôture mensuelle avec la comptabilité et fiabiliser les données.",
      "Accompagner les décisions : investissements, prix, plans d'économies, business cases.",
    ],
    skills: [
      "Comptabilité générale et analytique",
      "Méthodes de calcul de coûts : complets, partiels, ABC, standards",
      "Processus budgétaire et analyse des écarts",
      "Excel avancé et outils de BI (Power BI, Tableau)",
      "Connaissance des ERP (SAP, Oracle, Sage…)",
      "Communication et pédagogie face aux opérationnels",
    ],
    salary: { junior: "36 000 – 44 000 €", confirmed: "50 000 – 70 000 €", note: SALARY_NOTE },
    careerPath: [
      "Contrôleur de gestion junior / opérationnel (site, usine, BU)",
      "Contrôleur de gestion confirmé ou contrôleur de gestion groupe",
      "Responsable du contrôle de gestion / FP&A manager",
      "Directeur administratif et financier (DAF)",
    ],
    employers: [
      "Groupes industriels et de services",
      "Grande distribution et retail",
      "ETI et PME en croissance",
      "Établissements de santé, collectivités et associations",
      "Cabinets de conseil en performance financière",
    ],
    courseSlugs: ["controle-de-gestion", "excel-modelisation-financiere", "fondamentaux-finance-entreprise"],
    faq: [
      {
        q: "Quelles études pour devenir contrôleur de gestion ?",
        a: "Le recrutement se fait généralement à bac+5 (master CCA, contrôle de gestion, école de commerce), parfois à bac+3 en alternance ou avec le DCG. Ce qui fait la différence en entretien : la maîtrise d'Excel, la compréhension des coûts et la capacité à expliquer un écart simplement.",
      },
      {
        q: "Quel est le salaire d'un contrôleur de gestion ?",
        a: "À titre indicatif, un contrôleur de gestion junior gagne entre 36 000 et 44 000 € bruts annuels en France, et un profil confirmé entre 50 000 et 70 000 €. Un responsable du contrôle de gestion peut dépasser ces niveaux selon la taille du groupe.",
      },
      {
        q: "Quelle différence entre contrôle de gestion et FP&A ?",
        a: "Les deux métiers se recoupent largement. Le terme FP&A (Financial Planning & Analysis), d'origine anglo-saxonne, met l'accent sur la planification et l'analyse prospective, tandis que le contrôle de gestion « à la française » englobe aussi le calcul des coûts et le suivi opérationnel.",
      },
      {
        q: "Le métier de contrôleur de gestion est-il menacé par l'automatisation ?",
        a: "L'automatisation fait disparaître les tâches répétitives (consolidation de fichiers, mises en forme), pas le métier. Elle déplace la valeur vers l'analyse, la prévision et le conseil aux opérationnels — à condition de maîtriser les outils de données.",
      },
      {
        q: "Peut-on devenir contrôleur de gestion sans expérience ?",
        a: "Oui, beaucoup de postes juniors sont ouverts aux jeunes diplômés et aux alternants. Pour se démarquer, il faut arriver avec des réflexes opérationnels : savoir monter un budget, analyser un écart prix/volume et présenter un tableau de bord lisible.",
      },
    ],
  },
  {
    slug: "auditeur-financier",
    name: "Auditeur financier",
    tagline: "Garantir la fiabilité des comptes et découvrir des dizaines d'entreprises en quelques années.",
    metaTitle: "Devenir auditeur financier : métier, salaire",
    metaDescription:
      "Missions, compétences, salaire et carrière de l'auditeur financier (Big Four, cabinets). Comprendre le métier et réussir sa première saison d'audit.",
    h1: "Devenir auditeur financier",
    keywords: [
      "devenir auditeur financier",
      "auditeur financier salaire",
      "formation audit financier en ligne",
      "métier audit Big Four",
      "commissaire aux comptes",
    ],
    intro:
      "L'auditeur financier vérifie que les comptes d'une entreprise donnent une image fidèle de sa situation. En cabinet — des Big Four aux structures indépendantes — il intervient chez des clients très variés et participe à la certification des comptes par le commissaire aux comptes. En entreprise, l'auditeur interne évalue les processus et le contrôle interne.\n\nC'est la meilleure école de la finance : en trois ans, un auditeur voit plus de bilans, de secteurs et de modèles économiques que la plupart des financiers en dix. C'est aussi un tremplin reconnu vers le M&A (transaction services), le contrôle de gestion, la consolidation ou la direction financière.\n\nLa première saison est pourtant intense : rythme soutenu, méthodologie exigeante, attentes élevées dès le premier jour. Arriver en maîtrisant la démarche par les risques et les contrôles par cycle change tout.",
    missions: [
      "Prendre connaissance de l'entreprise, de son secteur et identifier les risques d'anomalies significatives.",
      "Évaluer le contrôle interne et tester l'efficacité des procédures clés.",
      "Contrôler les comptes par cycle : ventes, achats, stocks, trésorerie, immobilisations, provisions.",
      "Réaliser des revues analytiques et des tests de détail, y compris par l'analyse de données.",
      "Documenter les travaux dans les feuilles de travail et remonter les ajustements proposés.",
      "Contribuer au rapport d'audit et aux recommandations remises à la direction.",
    ],
    skills: [
      "Comptabilité générale approfondie (PCG, notions d'IFRS)",
      "Normes d'exercice professionnel (NEP) et démarche par les risques",
      "Rigueur, esprit critique et scepticisme professionnel",
      "Excel et outils d'analyse de données (FEC, data analytics)",
      "Aisance relationnelle avec les équipes comptables des clients",
      "Organisation et gestion des priorités en période de forte charge",
    ],
    salary: { junior: "38 000 – 45 000 €", confirmed: "55 000 – 75 000 € (senior / manager)", note: SALARY_NOTE },
    careerPath: [
      "Assistant / auditeur junior (0–3 ans)",
      "Auditeur senior, chef de mission (3–6 ans)",
      "Manager puis associé, éventuellement commissaire aux comptes inscrit (DEC)",
      "Passerelles : transaction services, consolidation, audit interne, contrôle de gestion, DAF",
    ],
    employers: [
      "Cabinets Big Four (Deloitte, EY, KPMG, PwC)",
      "Cabinets d'audit et d'expertise comptable de taille intermédiaire",
      "Directions de l'audit interne des grands groupes et des banques",
      "Secteur public (Cour des comptes, inspections)",
    ],
    courseSlugs: ["audit-financier", "fondamentaux-finance-entreprise", "analyse-financiere-valorisation"],
    faq: [
      {
        q: "Quelle est la différence entre audit externe et audit interne ?",
        a: "L'audit externe (ou légal) est réalisé par un cabinet indépendant qui certifie les comptes annuels. L'audit interne est une fonction de l'entreprise qui évalue ses processus, ses risques et son contrôle interne pour le compte de la direction et du comité d'audit.",
      },
      {
        q: "Faut-il le DSCG ou le DEC pour être auditeur ?",
        a: "Non pour débuter : les cabinets recrutent à bac+5 (écoles de commerce, masters CCA, universités). Le diplôme d'expertise comptable (DEC) est en revanche nécessaire pour devenir commissaire aux comptes inscrit et signer des rapports de certification.",
      },
      {
        q: "Combien gagne un auditeur junior en Big Four ?",
        a: "À titre indicatif, un auditeur junior en Big Four à Paris débute autour de 38 000 à 45 000 € bruts annuels. La progression est rapide et structurée par grades durant les premières années.",
      },
      {
        q: "Les horaires en audit sont-ils vraiment difficiles ?",
        a: "La charge est saisonnière : la période de clôture (souvent de janvier à avril) est très intense, le reste de l'année plus régulier. Bien maîtriser la méthodologie et les outils permet de gagner un temps précieux pendant la saison.",
      },
      {
        q: "Peut-on quitter l'audit pour le M&A ?",
        a: "Oui, c'est une passerelle classique : beaucoup d'auditeurs rejoignent les équipes de transaction services (due diligence financière), puis le M&A ou le private equity. La lecture critique des comptes acquise en audit y est très valorisée.",
      },
    ],
  },
  {
    slug: "gestionnaire-de-patrimoine",
    name: "Gestionnaire de patrimoine / CGP",
    tagline: "Conseiller des particuliers et des dirigeants sur leurs placements, leur fiscalité et leur transmission.",
    metaTitle: "Gestionnaire de patrimoine : métier, salaire",
    metaDescription:
      "CGP, banquier privé : missions, statuts (CIF, ORIAS), compétences et salaire du gestionnaire de patrimoine. Se former en ligne à la gestion de patrimoine.",
    h1: "Devenir gestionnaire de patrimoine (CGP)",
    keywords: [
      "métier gestionnaire de patrimoine salaire",
      "devenir conseiller en gestion de patrimoine",
      "formation gestion de patrimoine en ligne",
      "devenir CGP",
      "banquier privé",
    ],
    intro:
      "Le gestionnaire de patrimoine accompagne ses clients — particuliers aisés, professions libérales, chefs d'entreprise — dans la constitution, l'optimisation et la transmission de leur patrimoine. Il réalise un bilan patrimonial complet, propose une stratégie (placements, immobilier, retraite, prévoyance, transmission) et la met en œuvre dans la durée.\n\nIl peut exercer en banque privée, en cabinet ou à son compte comme conseiller en gestion de patrimoine indépendant (CGP). C'est un métier de confiance et de relation, mais aussi très technique : fiscalité, droit civil, enveloppes d'investissement et réglementation évoluent chaque année.\n\nPour exercer, il faut souvent cumuler plusieurs statuts réglementés (CIF, IAS, IOBSP, carte T) et justifier de compétences. Ce guide fait le point sur le métier, les revenus et le chemin pour y accéder.",
    missions: [
      "Prospecter et développer un portefeuille de clients, entretenir la relation dans la durée.",
      "Réaliser un bilan patrimonial complet : actifs, passifs, revenus, fiscalité, objectifs et profil de risque.",
      "Élaborer une stratégie patrimoniale et la présenter dans un rapport écrit argumenté.",
      "Sélectionner les solutions : assurance-vie, PER, PEA, SCPI, immobilier, produits structurés.",
      "Optimiser la fiscalité dans le respect de la loi et préparer la transmission (donation, démembrement).",
      "Respecter les obligations réglementaires : devoir de conseil, connaissance client, LCB-FT, MIF 2, DDA.",
    ],
    skills: [
      "Fiscalité des particuliers et du patrimoine (IR, IFI, plus-values, succession)",
      "Droit civil : régimes matrimoniaux, successions, libéralités",
      "Connaissance des marchés et des enveloppes d'investissement",
      "Écoute, pédagogie et sens commercial",
      "Rigueur réglementaire et éthique",
      "Rédaction de recommandations claires",
    ],
    salary: {
      junior: "35 000 – 45 000 € (fixe, hors variable)",
      confirmed: "55 000 – 90 000 € (fixe + variable), très variable en indépendant",
      note: SALARY_NOTE,
    },
    careerPath: [
      "Conseiller patrimonial en banque de réseau ou assistant en cabinet",
      "Gestionnaire de patrimoine confirmé / banquier privé",
      "Directeur de clientèle privée, associé de cabinet",
      "Installation comme CGP indépendant ou family officer",
    ],
    employers: [
      "Banques privées et banques de réseau (clientèle patrimoniale)",
      "Cabinets de conseil en gestion de patrimoine",
      "Compagnies d'assurance et plateformes patrimoniales",
      "Family offices",
      "Exercice indépendant (CGP)",
    ],
    courseSlugs: ["gestion-de-patrimoine", "marches-financiers-trading", "fondamentaux-finance-entreprise"],
    faq: [
      {
        q: "Quel statut faut-il pour devenir CGP ?",
        a: "Le conseil en investissements financiers nécessite le statut de CIF (adhésion à une association agréée par l'AMF). La distribution d'assurance requiert une immatriculation à l'ORIAS en tant qu'intermédiaire (IAS), le crédit le statut d'IOBSP, et l'immobilier une carte de transaction (carte T). Chaque statut impose des conditions de diplôme ou d'expérience.",
      },
      {
        q: "Combien gagne un gestionnaire de patrimoine ?",
        a: "En salarié, un profil junior perçoit à titre indicatif 35 000 à 45 000 € bruts fixes, plus une part variable. Un profil confirmé ou un banquier privé dépasse souvent 55 000 à 90 000 € avec le variable. En indépendant, les revenus dépendent entièrement de la clientèle et des encours.",
      },
      {
        q: "Quelle différence entre CGP et banquier privé ?",
        a: "Le banquier privé est salarié d'une banque et conseille principalement des solutions de son établissement. Le CGP indépendant exerce souvent en architecture ouverte : il sélectionne des produits de multiples fournisseurs et peut être rémunéré par des honoraires et/ou des commissions.",
      },
      {
        q: "Peut-on devenir gestionnaire de patrimoine en reconversion ?",
        a: "Oui, c'est fréquent, notamment depuis la banque de réseau, l'assurance, le notariat ou l'immobilier. Il faut solidifier les bases techniques (fiscalité, droit, placements) et remplir les conditions d'accès aux statuts réglementés.",
      },
      {
        q: "La formation suffit-elle pour obtenir le statut CIF ?",
        a: "Non. Nos formations vous apportent les compétences métier, mais l'accès aux statuts réglementés dépend de conditions de diplôme, d'expérience ou de formations professionnelles spécifiquement agréées. Renseignez-vous auprès de l'ORIAS et des associations de CIF.",
      },
    ],
  },
  {
    slug: "analyste-fusions-acquisitions",
    name: "Analyste M&A / corporate finance",
    tagline: "Accompagner les plus grandes décisions d'une entreprise : acquisitions, cessions, levées de fonds.",
    metaTitle: "Devenir analyste M&A : métier et salaire",
    metaDescription:
      "Le métier d'analyste M&A en banque d'affaires ou boutique : missions, compétences, salaire, entretiens techniques. Se former au M&A et au LBO en ligne.",
    h1: "Devenir analyste M&A (fusions-acquisitions)",
    keywords: [
      "devenir analyste M&A",
      "analyste fusions acquisitions salaire",
      "formation M&A en ligne",
      "corporate finance métier",
      "entretien banque d'affaires",
    ],
    intro:
      "L'analyste M&A (mergers and acquisitions) travaille sur les opérations qui transforment les entreprises : rachats, cessions, fusions, levées de fonds, LBO. En banque d'affaires, en boutique, en Big Four ou au sein d'un fonds, il construit les modèles financiers, valorise les cibles, prépare les documents de présentation et coordonne la data room.\n\nC'est l'un des métiers les plus sélectifs et les mieux rémunérés de la finance. Les journées sont longues, les exigences de précision extrêmes — mais on y apprend en deux ans ce que d'autres apprennent en dix, et les portes de sortie (private equity, corporate development, direction financière) sont remarquables.\n\nLa sélection passe par des entretiens techniques redoutés : bridge EV/equity, logique d'un LBO, accrétion/dilution, questions pièges sur les flux. Ils se préparent, méthodiquement.",
    missions: [
      "Construire des modèles financiers : plan d'affaires, DCF, LBO, accrétion/dilution.",
      "Valoriser des sociétés par les comparables boursiers et les transactions comparables.",
      "Rédiger les supports de l'opération : teaser, mémorandum d'information, pitch books.",
      "Gérer la data room et coordonner les échanges avec les acheteurs, avocats et conseils.",
      "Analyser les rapports de due diligence et intégrer leurs conclusions dans la valorisation.",
      "Assister l'équipe lors des négociations et du closing.",
    ],
    skills: [
      "Modélisation financière avancée sur Excel",
      "Valorisation (DCF, multiples, LBO) et bridge EV → equity",
      "Maîtrise de PowerPoint et des standards de présentation",
      "Compréhension de la documentation juridique (SPA, garanties, earn-out)",
      "Résistance à la pression et sens du détail",
      "Anglais courant",
    ],
    salary: {
      junior: "55 000 – 80 000 € (fixe, hors bonus)",
      confirmed: "85 000 – 130 000 € (associate, fixe hors bonus)",
      note: SALARY_NOTE,
    },
    careerPath: [
      "Stagiaire puis analyste (2–3 ans)",
      "Associate, puis vice-president",
      "Director / managing director",
      "Passerelles : private equity, corporate development, direction financière",
    ],
    employers: [
      "Banques d'affaires internationales et françaises",
      "Boutiques M&A spécialisées (small et mid-cap)",
      "Départements transaction services et corporate finance des Big Four",
      "Fonds de private equity et de capital-développement",
      "Directions corporate development des grands groupes",
    ],
    courseSlugs: ["fusions-acquisitions-lbo", "analyse-financiere-valorisation", "excel-modelisation-financiere"],
    faq: [
      {
        q: "Comment se préparer aux entretiens techniques en M&A ?",
        a: "Les questions portent sur la comptabilité (liens entre les trois états financiers), la valorisation (DCF, multiples), le bridge EV → equity, le LBO et l'accrétion/dilution. Il faut savoir répondre vite, sans calculatrice, et raisonner à voix haute. Notre formation M&A se termine par un module dédié aux entretiens.",
      },
      {
        q: "Quel est le salaire d'un analyste M&A débutant ?",
        a: "À titre indicatif, un analyste M&A débute entre 55 000 et 80 000 € bruts fixes selon le type de banque, auxquels s'ajoute un bonus qui peut être significatif. Les écarts entre grandes banques, boutiques et Big Four sont importants.",
      },
      {
        q: "Faut-il sortir d'une grande école pour faire du M&A ?",
        a: "Les grandes écoles restent très représentées, notamment dans les banques internationales. Les boutiques et les équipes mid-cap sont plus ouvertes, à condition d'avoir des stages pertinents et un niveau technique irréprochable en entretien.",
      },
      {
        q: "Quelle différence entre M&A et transaction services ?",
        a: "Les équipes M&A conseillent l'acheteur ou le vendeur et pilotent l'opération. Les équipes de transaction services réalisent les due diligences financières (qualité des résultats, dette nette, BFR normatif) qui sécurisent la valorisation.",
      },
      {
        q: "Combien d'heures travaille un analyste M&A ?",
        a: "Les horaires sont réputés lourds, surtout en banque d'affaires et en période de closing. Ils varient fortement selon les établissements et les cycles d'activité : renseignez-vous précisément lors de vos entretiens.",
      },
    ],
  },
  {
    slug: "risk-manager-conformite",
    name: "Risk manager & conformité",
    tagline: "Identifier, mesurer et maîtriser les risques — et protéger l'établissement face aux régulateurs.",
    metaTitle: "Risk manager, compliance : métier, salaire",
    metaDescription:
      "Risk manager, compliance officer, chargé LCB-FT : missions, compétences, salaires et évolutions. Se former en ligne aux risques et à la conformité.",
    h1: "Devenir risk manager ou compliance officer",
    keywords: [
      "devenir risk manager",
      "compliance officer salaire",
      "formation conformité bancaire en ligne",
      "métier LCB-FT",
      "gestion des risques banque",
    ],
    intro:
      "Depuis la crise financière de 2008, les fonctions risques et conformité sont devenues stratégiques. Le risk manager identifie, mesure et encadre les risques — crédit, marché, liquidité, opérationnel. Le compliance officer veille au respect des règles : lutte contre le blanchiment (LCB-FT), sanctions internationales, anticorruption, protection de la clientèle.\n\nCes métiers recrutent fortement dans les banques, les assurances, les sociétés de gestion et de plus en plus dans les fintechs, portés par une réglementation qui ne cesse de s'étoffer (Bâle III, Solvabilité II, DORA, règlements européens LCB-FT).\n\nIls demandent une double compétence : comprendre la technique financière et savoir traduire des textes réglementaires en contrôles concrets. C'est une voie stable, bien rémunérée et souvent sous-estimée par les étudiants.",
    missions: [
      "Cartographier les risques et définir les limites et indicateurs d'alerte.",
      "Mesurer les risques : modèles de crédit (PD, LGD), VaR, stress tests, indicateurs de liquidité.",
      "Analyser les dossiers clients sous l'angle KYC et LCB-FT, traiter les alertes.",
      "Rédiger les procédures et veiller à leur application par les équipes.",
      "Produire les reportings internes et réglementaires (ACPR, BCE, AMF).",
      "Mener des contrôles permanents et accompagner les audits et inspections.",
    ],
    skills: [
      "Connaissance des produits et des métiers bancaires",
      "Réglementation : Bâle III / CRR, LCB-FT, MIF 2, DORA, Sapin II",
      "Méthodes quantitatives (statistiques, VaR) pour les profils risques",
      "Rigueur, intégrité et sens de l'analyse",
      "Rédaction de procédures et de rapports",
      "Capacité à dire non avec diplomatie",
    ],
    salary: { junior: "40 000 – 50 000 €", confirmed: "60 000 – 90 000 €", note: SALARY_NOTE },
    careerPath: [
      "Analyste risques / chargé de conformité ou de LCB-FT",
      "Risk manager / compliance officer confirmé",
      "Responsable des risques (CRO) ou de la conformité (RCCI, RCSI)",
      "Passerelles : audit interne, inspection, régulateur (ACPR, AMF)",
    ],
    employers: [
      "Banques de détail, de financement et d'investissement",
      "Compagnies d'assurance et mutuelles",
      "Sociétés de gestion d'actifs",
      "Fintechs, établissements de paiement et de monnaie électronique",
      "Autorités de supervision et cabinets de conseil réglementaire",
    ],
    courseSlugs: ["risk-management-conformite", "marches-financiers-trading", "fondamentaux-finance-entreprise"],
    faq: [
      {
        q: "Quelle différence entre risk manager et compliance officer ?",
        a: "Le risk manager mesure et encadre les risques financiers et opérationnels de l'établissement. Le compliance officer veille au respect des lois et règlements (LCB-FT, sanctions, déontologie, protection de la clientèle). Les deux font partie de la « deuxième ligne de maîtrise ».",
      },
      {
        q: "Quel salaire pour un compliance officer ?",
        a: "À titre indicatif, un profil junior en conformité débute entre 40 000 et 50 000 € bruts annuels, un profil confirmé entre 60 000 et 90 000 €. Les responsables conformité d'établissements importants perçoivent davantage.",
      },
      {
        q: "Faut-il un profil quantitatif pour travailler dans les risques ?",
        a: "Pour les risques de marché et la modélisation, un profil quantitatif est un vrai plus. En revanche, la conformité, le risque opérationnel et la LCB-FT recrutent aussi des profils juridiques, de gestion ou d'école de commerce.",
      },
      {
        q: "La certification AMF est-elle utile ?",
        a: "La certification AMF est exigée pour certaines fonctions en contact avec la clientèle ou les instruments financiers (vendeurs, gérants, RCCI…). Elle est appréciée en conformité de marché et en gestion d'actifs.",
      },
      {
        q: "Ces métiers recrutent-ils vraiment ?",
        a: "Oui : le volume réglementaire (DORA, nouveaux règlements LCB-FT, ESG) et l'arrivée de nouveaux acteurs (fintechs, crypto-actifs avec MiCA) entretiennent une demande soutenue de profils risques et conformité.",
      },
    ],
  },
  {
    slug: "trader-sales",
    name: "Trader / sales sur les marchés",
    tagline: "Pricer, négocier et conseiller au cœur des salles de marchés.",
    metaTitle: "Devenir trader ou sales : métier, salaire",
    metaDescription:
      "Trader, sales, structureur : le fonctionnement d'une salle de marchés, les missions, compétences et salaires. Se former aux marchés financiers en ligne.",
    h1: "Devenir trader ou sales en salle de marchés",
    keywords: [
      "devenir trader",
      "trader salaire",
      "métier sales finance de marché",
      "formation marchés financiers en ligne",
      "salle de marchés métiers",
    ],
    intro:
      "En salle de marchés, le trader prend et gère des positions sur des actions, des taux, des devises, des matières premières ou des dérivés, dans le cadre de limites de risque strictes. Le sales est l'interlocuteur des clients institutionnels et des entreprises : il leur apporte des idées, des prix et des solutions de couverture. Le structureur conçoit des produits sur mesure.\n\nCes métiers exigent une compréhension intime des produits financiers, de la réactivité, du sang-froid et un vrai « market sense ». La sélection est forte et les entretiens mêlent questions techniques, calcul mental et culture des marchés.\n\nBonne nouvelle : les fondamentaux — obligations, courbe des taux, options, grecques, swaps — s'apprennent de façon structurée. C'est ce socle qui vous permettra de tenir une conversation crédible face à un desk.",
    missions: [
      "Pricer des produits et proposer des prix aux clients (market making) ou exécuter leurs ordres.",
      "Gérer un book de positions et sa couverture, dans le respect des limites de risque.",
      "Suivre en continu les marchés, l'actualité macroéconomique et les banques centrales.",
      "Pour le sales : animer un portefeuille de clients, pitcher des idées d'investissement ou de couverture.",
      "Analyser le P&L quotidien et expliquer ses sources (P&L explain).",
      "Collaborer avec le middle office, les risques et la conformité.",
    ],
    skills: [
      "Produits de taux, change, actions et dérivés (options, swaps)",
      "Mathématiques financières et calcul mental rapide",
      "Gestion du risque et sang-froid",
      "Aisance relationnelle et commerciale (sales)",
      "Programmation appréciée (Python, VBA) pour les traders",
      "Anglais courant",
    ],
    salary: {
      junior: "55 000 – 75 000 € (fixe, hors bonus)",
      confirmed: "90 000 – 150 000 € et plus (fixe + bonus très variable)",
      note: SALARY_NOTE,
    },
    careerPath: [
      "Stagiaire / VIE puis analyste trader ou sales junior",
      "Trader ou sales confirmé, responsable d'un book ou de clients clés",
      "Head of desk",
      "Passerelles : gestion d'actifs, hedge funds, structuration, risques de marché",
    ],
    employers: [
      "Banques de financement et d'investissement (BFI)",
      "Brokers et teneurs de marché",
      "Sociétés de gestion et hedge funds",
      "Trésoreries de grands groupes et assureurs",
      "Sociétés de trading pour compte propre",
    ],
    courseSlugs: ["marches-financiers-trading", "excel-modelisation-financiere", "risk-management-conformite"],
    faq: [
      {
        q: "Quelles études pour devenir trader ?",
        a: "Les desks recrutent principalement des profils d'écoles d'ingénieurs, de masters en finance de marché et de grandes écoles de commerce. Pour le trading quantitatif, un profil mathématiques/informatique est quasiment indispensable.",
      },
      {
        q: "Quelle différence entre trader et sales ?",
        a: "Le trader gère les positions et le risque, et fournit les prix. Le sales est tourné vers le client : il comprend ses besoins, propose des idées et des solutions, et transmet les ordres au trader. Les deux travaillent en binôme.",
      },
      {
        q: "Quel salaire pour un trader débutant ?",
        a: "À titre indicatif, un trader ou un sales junior débute entre 55 000 et 75 000 € bruts fixes, auquel s'ajoute un bonus très variable selon les performances, le desk et l'année.",
      },
      {
        q: "Cette formation me permet-elle de trader mon propre argent ?",
        a: "Non, ce n'est pas son objet. La formation prépare aux métiers des marchés (compréhension des produits, des risques et du fonctionnement d'une salle). Elle ne constitue pas un conseil en investissement et ne promet aucun gain.",
      },
      {
        q: "Faut-il savoir coder pour travailler en salle de marchés ?",
        a: "Ce n'est pas obligatoire pour tous les postes, notamment côté sales, mais Python et Excel/VBA sont de plus en plus attendus côté trading et structuration pour automatiser les analyses et les pricings.",
      },
    ],
  },
];

/* ═══════════════════════════════ FORMATIONS ═══════════════════════════════ */

export const COURSES: CourseMarketing[] = [
  {
    slug: "fondamentaux-finance-entreprise",
    title: "Fondamentaux de la finance d'entreprise",
    subtitle: "Lire des comptes, comprendre la rentabilité et la trésorerie, raisonner en valeur : le socle de tous les métiers de la finance.",
    metier: "analyste-financier",
    transversal: true,
    level: "debutant",
    metaTitle: "Formation finance d'entreprise en ligne",
    metaDescription:
      "Bilan, compte de résultat, BFR, rentabilité, WACC, VAN : maîtrisez les fondamentaux de la finance d'entreprise en vidéos courtes, cas pratiques et quiz.",
    promise:
      "En quelques semaines, passez de « je ne suis pas sûr de bien lire un bilan » à « je sais expliquer la santé financière d'une entreprise et défendre une décision d'investissement ».",
    outcomes: [
      "Lire un bilan, un compte de résultat et un tableau de flux, et comprendre comment ils s'articulent.",
      "Calculer et interpréter les soldes intermédiaires de gestion, l'EBITDA et l'EBIT.",
      "Diagnostiquer la rentabilité avec les bons ratios : marges, ROE, ROCE.",
      "Expliquer le BFR, le cycle de conversion du cash et le free cash flow.",
      "Comprendre l'arbitrage dette / fonds propres et l'effet de levier.",
      "Calculer une VAN et un TRI, et décider si un projet crée de la valeur.",
      "Utiliser le vocabulaire financier avec aisance en entretien.",
    ],
    audience: [
      "Étudiants en école de commerce, université ou école d'ingénieurs qui veulent consolider leurs bases",
      "Personnes en reconversion vers un métier de la finance",
      "Managers et entrepreneurs qui veulent comprendre leurs chiffres",
      "Futurs candidats en audit, contrôle de gestion, analyse financière ou M&A",
    ],
    prerequisites: ["Aucun prérequis en finance", "Être à l'aise avec les quatre opérations et les pourcentages"],
    priceEur: 149,
    curriculum: [
      {
        module: "Lire les états financiers",
        lessons: [
          free("Le bilan : ce que l'entreprise possède et ce qu'elle doit", 12),
          v("Le compte de résultat : du chiffre d'affaires au résultat net", 12),
          v("Le tableau des flux de trésorerie", 11),
          v("Annexes et retraitements : lire entre les lignes", 9),
          doc("Fiche : les 30 termes comptables à maîtriser"),
          quiz(),
        ],
      },
      {
        module: "Rentabilité et soldes intermédiaires de gestion",
        lessons: [
          v("Les SIG : marge commerciale, valeur ajoutée, EBE", 12),
          v("EBITDA, EBIT : ce que regardent vraiment les investisseurs", 10),
          v("Ratios de rentabilité : marges, ROE, ROCE", 11),
          quiz(),
        ],
      },
      {
        module: "Trésorerie et besoin en fonds de roulement",
        lessons: [
          free("Le BFR expliqué par l'exemple", 11),
          v("Cycle de conversion du cash : DSO, DPO, rotation des stocks", 10),
          v("Du résultat au cash : le free cash flow", 12),
          quiz(),
        ],
      },
      {
        module: "Financement et coût du capital",
        lessons: [
          v("Dette ou fonds propres : avantages et limites", 10),
          v("L'effet de levier financier", 10),
          v("Lire un tableau d'endettement et des covenants", 11),
          v("Le coût du capital (WACC) : l'intuition avant la formule", 12),
          quiz(),
        ],
      },
      {
        module: "Valeur et décision d'investissement",
        lessons: [
          v("Valeur temps de l'argent et actualisation", 11),
          v("VAN, TRI, délai de récupération", 12),
          v("Cas pratique : faut-il lancer ce projet ?", 13),
          doc("Synthèse imprimable du parcours", 6),
          quiz("Quiz final de la formation", 15),
        ],
      },
    ],
    faq: [
      {
        q: "Je n'ai jamais fait de comptabilité, est-ce adapté ?",
        a: "Oui, c'est exactement le public visé. Chaque notion part d'un exemple concret avant d'arriver à la formule, et les quiz de fin de module vous permettent de vérifier que vous avez compris avant d'avancer.",
      },
      {
        q: "En combien de temps peut-on suivre la formation ?",
        a: "Comptez environ trois heures de vidéo, plus les quiz et la fiche de synthèse. À raison de 30 minutes par jour, la formation se termine en deux à trois semaines, à votre rythme.",
      },
      {
        q: "Quelle formation suivre ensuite ?",
        a: "Selon votre objectif : « Excel & modélisation financière » pour les métiers d'analyse, « Contrôle de gestion » pour le pilotage de la performance, ou « Audit financier » pour les cabinets.",
      },
    ],
  },
  {
    slug: "excel-modelisation-financiere",
    title: "Excel & modélisation financière",
    subtitle: "Construisez un modèle financier 3 états et un DCF propres, robustes et présentables — comme en banque et en fonds.",
    metier: "analyste-financier",
    transversal: true,
    level: "intermediaire",
    metaTitle: "Formation modélisation financière Excel",
    metaDescription:
      "Apprenez à construire un modèle financier 3 états, un DCF et des scénarios sur Excel, selon les standards des banques et des fonds. Formation en ligne.",
    promise:
      "Arrivez en stage ou en poste en sachant construire un modèle que votre manager n'aura pas besoin de refaire — et gagnez des heures chaque semaine sur Excel.",
    outcomes: [
      "Travailler vite et proprement sur Excel grâce aux raccourcis et aux fonctions clés (RECHERCHEX, INDEX/EQUIV, SOMME.SI.ENS).",
      "Structurer un modèle selon les standards professionnels : hypothèses, calculs, restitutions.",
      "Construire un modèle 3 états intégré, du chiffre d'affaires jusqu'au bouclage de la trésorerie.",
      "Modéliser un échéancier de dette et gérer les références circulaires.",
      "Réaliser une valorisation DCF complète avec tables de sensibilité.",
      "Mettre en place des scénarios et des contrôles d'erreurs automatiques.",
      "Présenter les résultats avec des graphiques clairs et convaincants.",
    ],
    audience: [
      "Étudiants qui visent un stage en banque, M&A, private equity, audit ou analyse financière",
      "Contrôleurs de gestion et analystes FP&A qui veulent fiabiliser leurs fichiers",
      "Toute personne qui doit construire un business plan chiffré",
    ],
    prerequisites: [
      "Connaître les bases d'Excel (formules simples, mise en forme)",
      "Comprendre les états financiers (sinon, commencez par « Fondamentaux de la finance d'entreprise »)",
    ],
    priceEur: 199,
    curriculum: [
      {
        module: "Excel comme un analyste",
        lessons: [
          free("Les raccourcis et réglages qui font gagner des heures", 10),
          v("Références, noms et formules robustes", 12),
          v("RECHERCHEX, INDEX/EQUIV, SOMME.SI.ENS", 13),
          v("Tableaux croisés dynamiques pour analyser vite", 11),
          v("Fonctions financières : VAN.PAIEMENTS, TRI.PAIEMENTS", 7),
          quiz(),
        ],
      },
      {
        module: "Les standards de la modélisation",
        lessons: [
          free("Structure d'un modèle : hypothèses, calculs, restitutions", 12),
          v("Conventions de couleurs et de mise en forme", 8),
          v("Contrôles et alertes d'erreurs", 10),
          doc("Checklist du modèle financier", 6),
          quiz(),
        ],
      },
      {
        module: "Le modèle 3 états pas à pas",
        lessons: [
          v("Hypothèses de chiffre d'affaires et de coûts", 14),
          v("Compte de résultat prévisionnel", 13),
          v("Bilan et BFR prévisionnels", 14),
          v("Tableau de flux et bouclage de la trésorerie", 15),
          v("Échéancier de dette et références circulaires", 13),
          quiz(),
        ],
      },
      {
        module: "Valorisation DCF dans Excel",
        lessons: [
          v("Des free cash flows au WACC", 13),
          v("Valeur terminale : Gordon-Shapiro ou multiple de sortie", 10),
          v("Tables de sensibilité", 11),
          quiz(),
        ],
      },
      {
        module: "Scénarios et restitution",
        lessons: [
          v("Scénarios avec sélecteurs et gestionnaire de scénarios", 11),
          v("Des graphiques qui convainquent", 10),
          v("Cas final : construire et présenter le modèle complet", 14),
          quiz("Quiz final de la formation", 15),
        ],
      },
    ],
    faq: [
      {
        q: "Quelle version d'Excel faut-il ?",
        a: "Une version récente d'Excel (Microsoft 365 ou Excel 2021 et plus) est recommandée pour RECHERCHEX. Des alternatives compatibles avec les versions plus anciennes sont montrées pour chaque fonction.",
      },
      {
        q: "Les fichiers Excel sont-ils fournis ?",
        a: "Oui : chaque module comprend un fichier de départ et un fichier corrigé, téléchargeables depuis votre espace, pour refaire chaque étape vous-même.",
      },
      {
        q: "Est-ce utile pour les entretiens en banque ou en fonds ?",
        a: "Oui. Les tests de modélisation sont fréquents en M&A, private equity et analyse financière : vous apprenez à construire un modèle propre, rapidement et sans erreur, ce qui est exactement ce qui est évalué.",
      },
    ],
  },
  {
    slug: "analyse-financiere-valorisation",
    title: "Analyse financière & valorisation d'entreprise",
    subtitle: "Diagnostiquer une entreprise, la valoriser par les multiples et le DCF, et défendre une recommandation comme un analyste.",
    metier: "analyste-financier",
    level: "intermediaire",
    metaTitle: "Formation analyste financier en ligne",
    metaDescription:
      "Formation analyste financier : diagnostic, retraitements IFRS, analyse crédit, multiples, DCF et note d'analyse. Vidéos courtes, cas réels, quiz et forum.",
    promise:
      "Devenez capable d'analyser n'importe quelle entreprise cotée ou non cotée, de la valoriser avec deux méthodes croisées et de présenter une recommandation qui tient face à un comité.",
    outcomes: [
      "Mener un diagnostic financier complet à partir d'un rapport annuel.",
      "Retraiter les comptes : IFRS 16, éléments non récurrents, dette nette ajustée.",
      "Analyser la croissance (effets prix, volume, mix) et la création de valeur (ROCE vs WACC).",
      "Évaluer la solidité financière et le risque de crédit d'une société.",
      "Valoriser par les comparables boursiers et les transactions comparables.",
      "Construire un DCF complet, du WACC jusqu'à la valeur par action.",
      "Rédiger une note d'analyse claire avec une recommandation argumentée.",
    ],
    audience: [
      "Candidats aux postes d'analyste financier, d'analyste crédit, de chargé d'affaires ou de FP&A",
      "Étudiants en master de finance préparant stages et entretiens",
      "Contrôleurs de gestion et auditeurs souhaitant évoluer vers l'analyse et l'investissement",
    ],
    prerequisites: [
      "Maîtriser les bases des états financiers (formation « Fondamentaux » recommandée)",
      "Utiliser Excel au quotidien",
    ],
    priceEur: 249,
    curriculum: [
      {
        module: "La méthode de l'analyste",
        lessons: [
          free("Le métier en une leçon : sell-side, buy-side, crédit, FP&A", 10),
          v("Lire un rapport annuel et un document d'enregistrement universel", 12),
          v("Retraitements : IFRS 16, éléments non récurrents, dette nette", 13),
          quiz(),
        ],
      },
      {
        module: "Diagnostic de la performance",
        lessons: [
          v("Décomposer la croissance : effets prix, volume et mix", 11),
          v("Marges, structure de coûts et levier opérationnel", 12),
          free("Rentabilité : ROCE contre WACC, la vraie création de valeur", 12),
          quiz(),
        ],
      },
      {
        module: "Solidité financière et risque de crédit",
        lessons: [
          v("Endettement net, gearing et levier", 11),
          v("Couverture des intérêts, liquidité et covenants", 11),
          v("L'analyse crédit : notation et spreads", 12),
          quiz(),
        ],
      },
      {
        module: "Valoriser par les multiples",
        lessons: [
          v("Constituer un échantillon de comparables pertinent", 12),
          v("EV/EBITDA, P/E, EV/CA : le bon usage de chaque multiple", 12),
          v("Les transactions comparables", 10),
          quiz(),
        ],
      },
      {
        module: "Valoriser par le DCF",
        lessons: [
          v("Construire les flux de trésorerie disponibles", 13),
          v("Le WACC : bêta, prime de risque et structure cible", 14),
          v("Valeur terminale et sensibilités", 11),
          v("Le bridge : de la valeur d'entreprise à la valeur par action", 10),
          quiz(),
        ],
      },
      {
        module: "Cas pratique et note d'analyse",
        lessons: [
          v("Cas : valoriser une ETI cotée de bout en bout", 14),
          v("Rédiger une note de recommandation percutante", 11),
          doc("Modèle de note d'analyse"),
          quiz("Quiz final de la formation", 15),
        ],
      },
    ],
    faq: [
      {
        q: "Cette formation prépare-t-elle au CFA ?",
        a: "Elle couvre une partie importante des compétences d'analyse et de valorisation évaluées au CFA, avec une approche très appliquée. Elle ne remplace pas le programme officiel, mais rend sa préparation bien plus concrète.",
      },
      {
        q: "Les cas portent-ils sur de vraies entreprises ?",
        a: "Les cas pratiques s'appuient sur des données publiques d'entreprises réelles ou sur des cas construits pour illustrer une situation précise. Les fichiers Excel sont fournis.",
      },
      {
        q: "Est-ce un conseil en investissement ?",
        a: "Non. La formation enseigne des méthodes professionnelles d'analyse ; les exemples sont pédagogiques et ne constituent en aucun cas une recommandation d'achat ou de vente de titres.",
      },
    ],
  },
  {
    slug: "controle-de-gestion",
    title: "Contrôle de gestion : du budget au pilotage de la performance",
    subtitle: "Calcul des coûts, budget, analyse des écarts, tableaux de bord : la boîte à outils complète du contrôleur de gestion.",
    metier: "controleur-de-gestion",
    level: "intermediaire",
    metaTitle: "Formation contrôleur de gestion en ligne",
    metaDescription:
      "Formation contrôle de gestion en ligne : coûts, budget, prévisions, analyse des écarts, tableaux de bord et KPI. Cas pratiques, quiz et forum d'entraide.",
    promise:
      "Devenez le contrôleur de gestion que les opérationnels viennent consulter : des budgets fiables, des écarts expliqués en une phrase, des tableaux de bord qui servent vraiment à décider.",
    outcomes: [
      "Calculer des coûts complets, partiels, standards et par activités (ABC).",
      "Déterminer un seuil de rentabilité et une marge sur coût variable.",
      "Construire un budget complet et piloter les reforecasts.",
      "Établir une prévision de trésorerie fiable.",
      "Analyser et commenter les écarts prix, volume, mix et rendement.",
      "Concevoir un tableau de bord avec des KPI réellement utiles.",
      "Présenter des résultats et des recommandations à un comité de direction.",
    ],
    audience: [
      "Étudiants et alternants visant un poste de contrôleur de gestion ou d'analyste FP&A",
      "Comptables souhaitant évoluer vers le contrôle de gestion",
      "Managers opérationnels qui pilotent un budget",
    ],
    prerequisites: ["Notions de comptabilité générale", "Pratique de base d'Excel"],
    priceEur: 229,
    curriculum: [
      {
        module: "Le rôle du contrôleur de gestion",
        lessons: [
          free("Business partner : le rôle et la posture attendus", 9),
          v("Comptabilité générale et comptabilité analytique", 11),
          quiz(),
        ],
      },
      {
        module: "Calculer les coûts",
        lessons: [
          v("Coûts complets et sections homogènes", 12),
          free("Coûts partiels, marge sur coût variable et seuil de rentabilité", 13),
          v("La méthode ABC (coûts par activités)", 11),
          v("Coût cible et coût standard", 10),
          quiz(),
        ],
      },
      {
        module: "Budget et prévisions",
        lessons: [
          v("Le processus budgétaire de A à Z", 12),
          v("Budgets des ventes, de production et des frais", 13),
          v("Rolling forecast et reforecast", 10),
          v("Construire une prévision de trésorerie", 12),
          quiz(),
        ],
      },
      {
        module: "Analyser les écarts",
        lessons: [
          v("Écarts sur chiffre d'affaires : prix, volume, mix", 12),
          v("Écarts sur charges : prix, quantité, rendement", 12),
          v("Commenter les écarts pour la direction", 9),
          quiz(),
        ],
      },
      {
        module: "Reporting et pilotage",
        lessons: [
          v("Tableau de bord : choisir les KPI qui comptent", 12),
          v("Clôture mensuelle et calendrier de reporting", 10),
          v("Dataviz et Power BI : les bonnes pratiques", 12),
          doc("Modèle de tableau de bord mensuel"),
          quiz(),
        ],
      },
      {
        module: "Cas pratique de synthèse",
        lessons: [
          v("Cas : plan d'économies sur un site industriel", 14),
          v("Présenter ses recommandations au CODIR", 9),
          quiz("Quiz final de la formation", 15),
        ],
      },
    ],
    faq: [
      {
        q: "La formation aborde-t-elle les ERP comme SAP ?",
        a: "Les principes enseignés s'appliquent à tous les ERP. Nous expliquons la logique des flux de données (centres de coûts, axes analytiques) sans dépendre d'un éditeur particulier.",
      },
      {
        q: "Faut-il maîtriser Power BI ?",
        a: "Non. Une leçon présente les bonnes pratiques de visualisation et la logique de Power BI ; l'essentiel des exercices se fait sur Excel.",
      },
      {
        q: "Est-ce utile pour préparer le DCG ou le DSCG ?",
        a: "La formation couvre des notions présentes dans les épreuves de contrôle de gestion, avec une approche très opérationnelle. Elle complète une préparation aux examens mais ne la remplace pas.",
      },
    ],
  },
  {
    slug: "audit-financier",
    title: "Audit financier : réussir sa première saison",
    subtitle: "Démarche par les risques, contrôles par cycle, data analytics et documentation : tout ce qu'on attend d'un auditeur dès le premier jour.",
    metier: "auditeur-financier",
    level: "debutant",
    metaTitle: "Formation audit financier en ligne",
    metaDescription:
      "Préparez votre première saison d'audit : démarche par les risques, seuil de signification, contrôles par cycle, FEC, opinion. Formation en ligne avec quiz.",
    promise:
      "Abordez votre première mission d'audit avec la méthode, les réflexes et le vocabulaire d'un auditeur qui a déjà une saison derrière lui.",
    outcomes: [
      "Distinguer audit légal, contractuel et interne, et comprendre le cadre normatif (NEP, ISA).",
      "Mettre en œuvre une démarche d'audit par les risques et fixer un seuil de signification.",
      "Tester le contrôle interne et documenter ses travaux.",
      "Contrôler chaque cycle : ventes, achats, stocks, trésorerie, immobilisations, provisions.",
      "Utiliser l'échantillonnage, la revue analytique et l'analyse du FEC.",
      "Identifier les signaux de fraude et les anomalies significatives.",
      "Comprendre la formation de l'opinion d'audit et le contenu du rapport.",
    ],
    audience: [
      "Étudiants et jeunes diplômés qui rejoignent un cabinet d'audit (Big Four ou indépendant)",
      "Stagiaires et alternants en audit",
      "Comptables et contrôleurs souhaitant rejoindre l'audit interne",
    ],
    prerequisites: ["Bases de comptabilité générale (écritures, bilan, compte de résultat)"],
    priceEur: 199,
    curriculum: [
      {
        module: "Le métier d'auditeur",
        lessons: [
          free("Audit légal, contractuel, interne : les différences", 10),
          v("Une saison d'audit : intérim, final, rapport", 10),
          v("Le cadre : NEP, normes ISA et Haute autorité de l'audit", 10),
          quiz(),
        ],
      },
      {
        module: "La démarche par les risques",
        lessons: [
          v("Prise de connaissance et évaluation des risques", 12),
          v("Le seuil de signification", 10),
          v("Contrôle interne : comprendre et tester les procédures", 12),
          v("Fraude et anomalies significatives : les signaux d'alerte", 9),
          quiz(),
        ],
      },
      {
        module: "Contrôler les comptes cycle par cycle",
        lessons: [
          free("Ventes et clients : séparation des exercices et circularisation", 13),
          v("Achats et fournisseurs", 11),
          v("Stocks : inventaire physique et valorisation", 12),
          v("Trésorerie et rapprochements bancaires", 10),
          v("Immobilisations, provisions et capitaux propres", 12),
          quiz(),
        ],
      },
      {
        module: "Outils et données",
        lessons: [
          v("Échantillonnage et revue analytique", 11),
          v("Data analytics : tester 100 % des écritures grâce au FEC", 12),
          doc("Modèle de feuille de travail documentée"),
          quiz(),
        ],
      },
      {
        module: "Conclure la mission",
        lessons: [
          v("Ajustements, points en suspens et lettre d'affirmation", 10),
          v("L'opinion d'audit : certification, réserves, refus", 10),
          v("Cas : réussir sa première saison", 12),
          quiz("Quiz final de la formation", 15),
        ],
      },
    ],
    faq: [
      {
        q: "Je commence en cabinet dans quelques semaines, est-ce le bon moment ?",
        a: "C'est le moment idéal. La formation se suit en deux à trois semaines et vous arriverez en connaissant déjà la logique des contrôles et le vocabulaire utilisé par les seniors et managers.",
      },
      {
        q: "La formation suit-elle une méthodologie de cabinet précise ?",
        a: "Non : chaque cabinet a ses outils et sa méthodologie propriétaire. Nous enseignons la démarche commune issue des normes (NEP et ISA), que vous retrouverez partout.",
      },
      {
        q: "Est-ce utile pour l'audit interne ?",
        a: "Oui pour la démarche par les risques, le contrôle interne et l'analyse de données. Les modules sur la certification des comptes sont plus spécifiques à l'audit externe.",
      },
    ],
  },
  {
    slug: "gestion-de-patrimoine",
    title: "Gestion de patrimoine : le conseil patrimonial de A à Z",
    subtitle: "Bilan patrimonial, enveloppes, fiscalité, transmission : les compétences techniques du conseiller en gestion de patrimoine.",
    metier: "gestionnaire-de-patrimoine",
    level: "intermediaire",
    metaTitle: "Formation gestion de patrimoine en ligne",
    metaDescription:
      "Formation gestion de patrimoine en ligne : bilan patrimonial, assurance-vie, PER, fiscalité, IFI, transmission. Pour devenir CGP ou banquier privé.",
    promise:
      "Maîtrisez la technique patrimoniale qui fait la différence face à un client exigeant : poser le bon diagnostic, chiffrer les options et recommander une stratégie claire.",
    outcomes: [
      "Comprendre les statuts du conseil patrimonial (CIF, IAS, IOBSP, carte T) et leurs obligations.",
      "Mener un entretien découverte et réaliser un bilan patrimonial complet.",
      "Maîtriser l'assurance-vie, le PER, le PEA et le compte-titres, et leur fiscalité.",
      "Construire une allocation d'actifs adaptée au profil de risque du client.",
      "Expliquer l'IR, le PFU, l'IFI et la fiscalité immobilière (LMNP, déficit foncier).",
      "Préparer une transmission : donation, démembrement, pacte Dutreil, assurance-vie.",
      "Rédiger une recommandation patrimoniale argumentée.",
    ],
    audience: [
      "Futurs conseillers en gestion de patrimoine et banquiers privés",
      "Conseillers bancaires souhaitant évoluer vers la clientèle patrimoniale",
      "Professionnels de l'assurance, de l'immobilier ou du notariat en reconversion",
    ],
    prerequisites: ["Aucun prérequis en fiscalité", "Une culture financière de base est un plus"],
    priceEur: 249,
    curriculum: [
      {
        module: "Le métier de conseiller patrimonial",
        lessons: [
          free("CGP, banquier privé, family officer : panorama des métiers", 10),
          v("Les statuts réglementés : CIF, IAS, IOBSP, carte T, ORIAS", 12),
          v("Devoir de conseil, MIF 2, DDA et profil investisseur", 11),
          quiz(),
        ],
      },
      {
        module: "Le bilan patrimonial",
        lessons: [
          v("L'entretien découverte : poser les bonnes questions", 12),
          free("Analyser le bilan et hiérarchiser les objectifs du client", 11),
          doc("Trame de bilan patrimonial"),
          quiz(),
        ],
      },
      {
        module: "Enveloppes et placements",
        lessons: [
          v("L'assurance-vie : fonctionnement et fiscalité", 13),
          v("PEA, compte-titres et PER", 13),
          v("Allocation d'actifs, SCPI et produits structurés", 12),
          quiz(),
        ],
      },
      {
        module: "Fiscalité du patrimoine",
        lessons: [
          v("Impôt sur le revenu et prélèvement forfaitaire unique", 12),
          v("IFI et fiscalité de l'immobilier", 11),
          v("Revenus fonciers, LMNP et déficit foncier", 12),
          v("Optimiser sans tomber dans l'abus de droit", 10),
          quiz(),
        ],
      },
      {
        module: "Transmettre son patrimoine",
        lessons: [
          v("Régimes matrimoniaux et succession", 12),
          v("Donation, démembrement de propriété et pacte Dutreil", 13),
          v("Assurance-vie et transmission : articles 990 I et 757 B", 10),
          quiz(),
        ],
      },
      {
        module: "Cas pratiques",
        lessons: [
          v("Cas : un jeune cadre qui veut investir", 11),
          v("Cas : un chef d'entreprise qui prépare la cession", 13),
          quiz("Quiz final de la formation", 15),
        ],
      },
    ],
    faq: [
      {
        q: "Les règles fiscales sont-elles à jour ?",
        a: "Les contenus sont mis à jour lorsque les lois de finances modifient les règles présentées. Les leçons indiquent l'année de référence des barèmes utilisés.",
      },
      {
        q: "Cette formation donne-t-elle accès au statut CIF ou à l'ORIAS ?",
        a: "Non. Elle développe vos compétences métier, mais l'accès aux statuts réglementés dépend de conditions de diplôme, d'expérience ou de formations professionnelles agréées spécifiques.",
      },
      {
        q: "Est-ce un conseil patrimonial personnalisé ?",
        a: "Non. Les cas pratiques sont pédagogiques ; pour votre situation personnelle, consultez un professionnel habilité.",
      },
    ],
  },
  {
    slug: "fusions-acquisitions-lbo",
    title: "Corporate finance & M&A : valorisation, LBO et deal process",
    subtitle: "Le programme technique pour décrocher un poste en M&A, transaction services ou private equity — et y performer.",
    metier: "analyste-fusions-acquisitions",
    level: "avance",
    metaTitle: "Formation M&A et LBO en ligne",
    metaDescription:
      "Formation M&A en ligne : deal process, bridge EV/equity, modèle LBO, due diligence, accrétion/dilution et préparation aux entretiens techniques.",
    promise:
      "Maîtrisez la technique que les banques d'affaires et les fonds testent en entretien — et que vous utiliserez dès votre premier deal.",
    outcomes: [
      "Comprendre le déroulé complet d'une opération de cession ou d'acquisition.",
      "Passer de la valeur d'entreprise à la valeur des titres (dette nette, ajustements, BFR normatif).",
      "Construire un modèle LBO et calculer TRI et multiple de sortie.",
      "Lire les conclusions d'une due diligence financière (qualité des résultats).",
      "Comprendre les mécanismes de prix du SPA : locked box, completion accounts, earn-out.",
      "Construire une analyse d'accrétion/dilution.",
      "Répondre avec aisance aux questions techniques des entretiens en M&A.",
    ],
    audience: [
      "Étudiants visant un stage ou un premier poste en M&A, transaction services ou private equity",
      "Auditeurs et analystes qui préparent une passerelle vers le M&A",
      "Juniors en poste qui veulent consolider leur technique",
    ],
    prerequisites: [
      "Maîtrise des états financiers et des bases de valorisation",
      "Aisance sur Excel (formation « Excel & modélisation financière » recommandée)",
    ],
    priceEur: 299,
    curriculum: [
      {
        module: "Le monde du M&A",
        lessons: [
          free("Banques, boutiques, transaction services, fonds : qui fait quoi", 10),
          v("Le deal process de bout en bout", 13),
          v("Teaser, mémorandum d'information, data room et process letter", 11),
          quiz(),
        ],
      },
      {
        module: "Valoriser dans un contexte de deal",
        lessons: [
          v("Prime de contrôle et synergies", 11),
          free("Le bridge : de la valeur d'entreprise au prix des titres", 13),
          v("Le football field : synthétiser une valorisation", 10),
          quiz(),
        ],
      },
      {
        module: "Modéliser un LBO",
        lessons: [
          v("La logique d'un LBO et ses acteurs", 11),
          v("Structure de financement : senior, unitranche, mezzanine", 12),
          v("Construire le modèle LBO pas à pas", 15),
          v("TRI, multiple et leviers de création de valeur", 12),
          quiz(),
        ],
      },
      {
        module: "Due diligence et documentation",
        lessons: [
          v("La due diligence financière et la qualité des résultats", 13),
          v("SPA : garanties, earn-out, locked box ou completion accounts", 13),
          quiz(),
        ],
      },
      {
        module: "Fusions et accrétion/dilution",
        lessons: [
          v("Construire une analyse d'accrétion/dilution", 13),
          v("Financer une acquisition : cash, dette ou titres", 11),
          quiz(),
        ],
      },
      {
        module: "Réussir les entretiens",
        lessons: [
          v("Les questions techniques incontournables", 14),
          v("Construire les slides d'un pitch book", 12),
          v("Cas : un modèle sous contrainte de temps", 14),
          quiz("Quiz final de la formation", 15),
        ],
      },
    ],
    faq: [
      {
        q: "Le niveau est-il adapté si je n'ai jamais fait de stage en M&A ?",
        a: "Oui, si vous maîtrisez déjà les états financiers et Excel. Le premier module pose le cadre du métier ; la suite monte progressivement en technicité jusqu'au niveau attendu en entretien.",
      },
      {
        q: "Les modèles LBO et d'accrétion/dilution sont-ils fournis ?",
        a: "Oui, chaque modèle est fourni en version vierge et en version corrigée, pour que vous puissiez le reconstruire vous-même.",
      },
      {
        q: "Cela couvre-t-il les entretiens en private equity ?",
        a: "Le LBO, la création de valeur et la due diligence sont au cœur des entretiens en private equity. Les études de cas d'investissement spécifiques aux fonds sont abordées dans le module entretiens.",
      },
    ],
  },
  {
    slug: "risk-management-conformite",
    title: "Risk management & conformité bancaire",
    subtitle: "Risques de crédit, de marché, de liquidité et opérationnels, LCB-FT, sanctions, anticorruption : les fondamentaux des fonctions de contrôle.",
    metier: "risk-manager-conformite",
    level: "intermediaire",
    metaTitle: "Formation risk management et conformité",
    metaDescription:
      "Formation risk management et compliance en ligne : Bâle III, IFRS 9, VaR, DORA, LCB-FT, KYC, sanctions, Sapin II. Cas pratiques et quiz.",
    promise:
      "Comprenez comment une banque mesure et maîtrise ses risques, et comment la conformité se traduit en contrôles concrets — de quoi être crédible en entretien comme en poste.",
    outcomes: [
      "Cartographier les grandes familles de risques et l'organisation en trois lignes de maîtrise.",
      "Comprendre le cadre prudentiel : Bâle III / CRR3, Solvabilité II, rôle de l'ACPR et de la BCE.",
      "Calculer une perte attendue (PD, LGD, EAD) et expliquer le provisionnement IFRS 9.",
      "Interpréter une VaR, une expected shortfall, un stress test, le LCR et le NSFR.",
      "Appliquer les obligations LCB-FT : KYC, vigilance, déclaration de soupçon à Tracfin.",
      "Maîtriser les sanctions internationales, le dispositif Sapin II et DORA.",
      "Analyser un dossier client à risque et un incident opérationnel.",
    ],
    audience: [
      "Étudiants et jeunes diplômés visant les risques, la conformité ou l'audit bancaire",
      "Conseillers et collaborateurs bancaires en évolution vers les fonctions de contrôle",
      "Juristes souhaitant rejoindre la conformité financière",
    ],
    prerequisites: ["Culture financière de base", "Aucun prérequis mathématique avancé"],
    priceEur: 229,
    curriculum: [
      {
        module: "Panorama des risques",
        lessons: [
          free("Crédit, marché, liquidité, opérationnel : la carte des risques", 11),
          v("Les trois lignes de maîtrise", 10),
          v("Le cadre réglementaire : Bâle III / CRR3, Solvabilité II, ACPR et BCE", 12),
          quiz(),
        ],
      },
      {
        module: "Le risque de crédit",
        lessons: [
          v("PD, LGD, EAD et perte attendue", 12),
          v("Scoring et notation interne", 11),
          v("IFRS 9 : le provisionnement en trois stages", 11),
          quiz(),
        ],
      },
      {
        module: "Risques de marché, de contrepartie et de liquidité",
        lessons: [
          v("VaR, expected shortfall et stress tests", 13),
          v("Risque de contrepartie et CVA", 10),
          v("Liquidité : LCR, NSFR et gestion actif-passif", 12),
          quiz(),
        ],
      },
      {
        module: "Risque opérationnel et résilience numérique",
        lessons: [
          v("Construire une cartographie des risques", 11),
          v("DORA : la résilience opérationnelle numérique", 10),
          doc("Modèle de cartographie des risques"),
          quiz(),
        ],
      },
      {
        module: "Conformité",
        lessons: [
          free("LCB-FT : KYC, vigilance et déclaration de soupçon", 13),
          v("Sanctions internationales et gel des avoirs", 10),
          v("Sapin II : le dispositif anticorruption", 10),
          v("MIF 2 et protection de la clientèle", 10),
          quiz(),
        ],
      },
      {
        module: "Cas pratiques",
        lessons: [
          v("Cas : un client à risque à l'entrée en relation", 12),
          v("Cas : un incident opérationnel, de la détection au reporting", 11),
          quiz("Quiz final de la formation", 15),
        ],
      },
    ],
    faq: [
      {
        q: "Faut-il un bon niveau en mathématiques ?",
        a: "Non. Les notions quantitatives (VaR, perte attendue) sont expliquées de manière intuitive avec des exemples chiffrés simples. La formation vise la compréhension métier, pas la modélisation quantitative avancée.",
      },
      {
        q: "La formation prépare-t-elle à la certification AMF ?",
        a: "Elle aborde plusieurs thèmes du référentiel (déontologie, LCB-FT, MIF 2) mais n'est pas une préparation officielle à l'examen certifié AMF.",
      },
      {
        q: "La réglementation évolue vite : le contenu est-il mis à jour ?",
        a: "Oui. Les leçons concernées sont mises à jour lors des évolutions réglementaires majeures, et les nouveautés sont discutées sur le forum.",
      },
    ],
  },
  {
    slug: "marches-financiers-trading",
    title: "Marchés financiers : trading & sales",
    subtitle: "Taux, change, actions, dérivés, salle de marchés : les fondamentaux pour comprendre les marchés et réussir les entretiens.",
    metier: "trader-sales",
    level: "intermediaire",
    metaTitle: "Formation marchés financiers en ligne",
    metaDescription:
      "Formation marchés financiers : obligations, courbe des taux, change, options, grecques, swaps, produits structurés et métiers de la salle de marchés.",
    promise:
      "Comprenez réellement les produits qui s'échangent en salle de marchés et tenez une conversation crédible avec un trader ou un sales — en entretien comme en poste.",
    outcomes: [
      "Comprendre l'organisation d'une salle de marchés et le rôle de chaque métier.",
      "Pricer une obligation et interpréter la duration et la courbe des taux.",
      "Maîtriser le change au comptant, à terme et les swaps de change.",
      "Comprendre futures, options, parité call-put et grecques.",
      "Expliquer un swap de taux et décortiquer un produit structuré autocall.",
      "Analyser un P&L et comprendre la gestion des limites de risque.",
      "Préparer les questions de marché et les brainteasers des entretiens.",
    ],
    audience: [
      "Étudiants visant un stage ou un VIE en salle de marchés",
      "Futurs risk managers, middle officers et gérants",
      "Gestionnaires de patrimoine qui veulent comprendre les produits qu'ils conseillent",
    ],
    prerequisites: ["Bases de mathématiques financières (taux, actualisation)", "Intérêt pour l'actualité économique"],
    priceEur: 249,
    curriculum: [
      {
        module: "La salle de marchés",
        lessons: [
          free("Front, middle et back office : qui fait quoi", 10),
          v("Trader, sales, structureur, quant : les rôles", 11),
          v("Une journée type sur un desk", 9),
          quiz(),
        ],
      },
      {
        module: "Taux et change",
        lessons: [
          v("Obligations : prix, taux et duration", 13),
          free("Courbe des taux et politique monétaire", 12),
          v("Change : spot, terme et swap de change", 11),
          quiz(),
        ],
      },
      {
        module: "Actions et dérivés",
        lessons: [
          v("Marchés actions et microstructure", 10),
          v("Futures et forwards", 11),
          v("Options : profils de gain et parité call-put", 12),
          v("Grecques et couverture en delta", 13),
          quiz(),
        ],
      },
      {
        module: "Swaps et produits structurés",
        lessons: [
          v("Les swaps de taux", 12),
          v("Anatomie d'un produit structuré autocall", 11),
          quiz(),
        ],
      },
      {
        module: "Le métier au quotidien",
        lessons: [
          v("Pricing, spread et gestion du book", 11),
          v("Pitcher une idée à un client", 10),
          v("Limites de risque et P&L explain", 11),
          quiz(),
        ],
      },
      {
        module: "Entretiens et market sense",
        lessons: [
          v("Suivre les marchés : sources et routine quotidienne", 9),
          v("Brainteasers et questions de marché", 12),
          quiz("Quiz final de la formation", 15),
        ],
      },
    ],
    faq: [
      {
        q: "Cette formation apprend-elle à spéculer en bourse ?",
        a: "Non. Elle prépare aux métiers des marchés financiers. Elle ne constitue pas un conseil en investissement et ne promet aucun gain ; investir comporte un risque de perte en capital.",
      },
      {
        q: "Faut-il savoir programmer ?",
        a: "Non. Les exemples sont réalisés sur Excel. La programmation (Python) est mentionnée comme un atout pour certains postes mais n'est pas requise.",
      },
      {
        q: "Le niveau mathématique est-il élevé ?",
        a: "Le niveau requis est celui d'un premier cycle d'études supérieures : actualisation, pourcentages, notions de probabilités. Les modèles avancés (Black-Scholes) sont expliqués de façon intuitive.",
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
    a: "Chaque formation indique son niveau (débutant, intermédiaire, avancé) et ses prérequis. Si vous partez de zéro, commencez par « Fondamentaux de la finance d'entreprise » : aucune connaissance préalable en finance n'est nécessaire.",
  },
  {
    q: "Combien de temps ai-je accès aux formations ?",
    a: "Une formation achetée à l'unité reste accessible depuis votre espace, y compris ses mises à jour, aussi longtemps que la formation est proposée sur la plateforme. Avec l'abonnement Accès total, vous accédez à toutes les formations tant que votre abonnement est actif.",
  },
  {
    q: "Achat à l'unité ou abonnement : que choisir ?",
    a: "L'achat à l'unité convient si vous visez un métier précis et une formation en particulier. L'abonnement Accès total est plus avantageux dès que vous souhaitez suivre deux formations ou plus, explorer plusieurs métiers ou bénéficier des nouvelles formations dès leur sortie.",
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
    a: "Oui. Créez un compte gratuit : chaque formation propose une ou plusieurs leçons en aperçu gratuit, et vous pouvez consulter le programme détaillé de chaque formation avant de vous décider.",
  },
  {
    // TODO propriétaire : si une attestation de réussite (PDF) est mise en place, mettre à jour cette réponse.
    q: "Obtient-on un certificat à la fin ?",
    a: "Votre progression et vos scores aux quiz sont enregistrés dans votre espace membre, ce qui vous permet de mesurer objectivement vos acquis. Nos formations ne délivrent pas de diplôme d'État ni de certification inscrite au RNCP : leur objectif est de vous rendre compétent et prêt pour vos entretiens.",
  },
  {
    q: "Comment fonctionne le forum ?",
    a: "Le forum est réservé aux membres. Vous pouvez y poser vos questions sur les leçons, partager vos préparations d'entretien, échanger sur les métiers et entraider les autres apprenants. Il est modéré pour rester bienveillant, utile et sans spam.",
  },
  {
    q: "Que faire si je bloque sur une notion ?",
    a: "Posez votre question sur le forum, dans la catégorie de la formation concernée : la communauté et l'équipe pédagogique y répondent. Pour toute question sur votre compte ou un paiement, notre support répond par email.",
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
    q: "Je suis une entreprise : puis-je obtenir une facture ?",
    a: "Oui. Une facture est disponible pour chaque paiement depuis votre espace. Pour équiper plusieurs collaborateurs ou obtenir un devis, contactez-nous par email.",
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

/* ═══════════════════════════════ Helpers ═══════════════════════════════ */

export const getCourse = (slug: string) => COURSES.find((c) => c.slug === slug);
export const getMetier = (slug: string) => METIERS.find((m) => m.slug === slug);
export const totalLessons = (c: CourseMarketing) => c.curriculum.reduce((n, m) => n + m.lessons.length, 0);
export const totalMinutes = (c: CourseMarketing) =>
  c.curriculum.reduce((n, m) => n + m.lessons.reduce((k, l) => k + l.durationMin, 0), 0);
/** Minutes de vidéo uniquement (base du budget d'hébergement). */
export const videoMinutes = (c: CourseMarketing) =>
  c.curriculum.reduce((n, m) => n + m.lessons.reduce((k, l) => k + (l.type === "video" ? l.durationMin : 0), 0), 0);
export const countLessons = (c: CourseMarketing, type: LessonType) =>
  c.curriculum.reduce((n, m) => n + m.lessons.filter((l) => l.type === type).length, 0);
export const freePreviewLessons = (c: CourseMarketing) => c.curriculum.flatMap((m) => m.lessons.filter((l) => l.freePreview));
export const catalogVideoMinutes = () => COURSES.reduce((n, c) => n + videoMinutes(c), 0);
/** Formations associées à un métier (ordre défini par le métier). */
export const coursesForMetier = (slug: string) =>
  (getMetier(slug)?.courseSlugs ?? []).map(getCourse).filter((c): c is CourseMarketing => Boolean(c));
/** Métiers auxquels une formation prépare. */
export const metiersForCourse = (slug: string) => METIERS.filter((m) => m.courseSlugs.includes(slug));
/** « 3 h 10 », « 45 min ». */
export const formatMinutes = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${m.toString().padStart(2, "0")}` : ""}` : `${m} min`;
};
