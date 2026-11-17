/**
 * Pages piliers (architecture SEO en silos) : /risques-bancaires, /conformite-bancaire, /rse-finance-durable.
 * Textes par défaut ; les accroches (h1, chapeau) sont surchargeables via pages/{pageId}.fields
 * (clés : h1, lead, eyebrow, metaTitle, metaDescription).
 * Faits vérifiés en novembre 2026 ; formulations intemporelles quand une date n'est pas certaine.
 */
import type { FaqItem } from "@shared/catalog";
import type { CourseDomain } from "@shared/models";

export interface PillarSection {
  id: string;
  /** H2 */
  title: string;
  /** Markdown (paragraphes, listes, liens internes). */
  body: string;
}

export interface PillarPage {
  domain: CourseDomain;
  /** Chemin (= DOMAINS[].path) et identifiant de la page éditable (pages/{pageId}). */
  path: string;
  pageId: string;
  /** Nom court (fil d'Ariane). */
  name: string;
  eyebrow: string;
  h1: string;
  metaTitle: string;
  metaDescription: string;
  lead: string;
  /** Carte d'accueil du pôle (accueil, catalogue). */
  cardText: string;
  /** « Ce que vous saurez faire » : 4 points. */
  skills: { title: string; text: string }[];
  sections: PillarSection[];
  faq: FaqItem[];
  articleSlugs: string[];
}

export const PILLARS: PillarPage[] = [
  {
    domain: "risques",
    path: "/risques-bancaires",
    pageId: "risques-bancaires",
    name: "Risques bancaires",
    eyebrow: "Pôle Risques bancaires",
    h1: "Formations aux risques bancaires : crédit, marché, liquidité, opérationnel et solvabilité",
    metaTitle: "Formation risques bancaires : crédit, liquidité, Bâle III",
    metaDescription:
      "Formations en ligne aux risques bancaires : risque de crédit et IFRS 9, marché et liquidité (LCR, NSFR), risque opérationnel et DORA, Bâle III et CRR3.",
    lead:
      "Mesurer, encadrer et expliquer les risques d'une banque, comme l'exigent la direction générale et le superviseur. Des formations construites sur les textes en vigueur, avec des cas chiffrés et des quiz corrigés.",
    cardText: "Crédit et IFRS 9, marché et liquidité, risque opérationnel et DORA, solvabilité sous Bâle III et CRR3.",
    skills: [
      { title: "Mesurer", text: "Calculer une perte attendue, une VaR, un LCR ou un NSFR, et savoir ce que chaque indicateur ne dit pas." },
      { title: "Encadrer", text: "Traduire l'appétit pour le risque en limites, en contrôles et en indicateurs d'alerte." },
      { title: "Provisionner et capitaliser", text: "Relier le risque de crédit au provisionnement IFRS 9 et aux exigences de fonds propres." },
      { title: "Rendre compte", text: "Préparer un comité des risques, un ICAAP ou un échange avec l'équipe de supervision." },
    ],
    sections: [
      {
        id: "pourquoi",
        title: "Pourquoi la gestion des risques est devenue le cœur du métier bancaire",
        body: `Une banque transforme des dépôts à court terme en crédits à long terme et prend des positions sur les marchés. Chaque décision expose son bilan à quatre grandes familles de risques : **crédit**, **marché**, **liquidité** et **opérationnel**, auxquelles s'ajoutent le risque de taux du portefeuille bancaire et, désormais, les risques climatiques et environnementaux.

Depuis la crise de 2007-2008, le cadre de Bâle III a profondément relevé les exigences de fonds propres et créé des ratios de liquidité. Sa finalisation s'applique dans l'Union européenne depuis le 1er janvier 2025 avec le règlement CRR3, tandis que DORA encadre depuis le 17 janvier 2025 la résilience opérationnelle numérique. Les fonctions risques ne se contentent plus de mesurer : elles doivent démontrer au superviseur que la banque comprend et maîtrise ses expositions.`,
      },
      {
        id: "quatre-risques",
        title: "Les grands risques bancaires, en bref",
        body: `- **Risque de crédit** : perte liée au défaut d'un emprunteur ou d'une contrepartie. Il se mesure par la probabilité de défaut (PD), la perte en cas de défaut (LGD) et l'exposition (EAD), et se provisionne selon [IFRS 9](/ressources/ifrs-9-provisionnement-pertes-attendues).
- **Risque de marché** : perte liée aux variations des taux, des cours, des changes ou des spreads sur le portefeuille de négociation, suivie par la VaR, l'expected shortfall et les stress tests.
- **Risque de liquidité** : incapacité à faire face à ses sorties de trésorerie. Il est encadré par le [ratio LCR](/ressources/ratio-lcr-liquidite-court-terme) à 30 jours et le [ratio NSFR](/ressources/ratio-nsfr-financement-stable) à un an.
- **Risque opérationnel** : pertes résultant de processus, de personnes ou de systèmes défaillants, ou d'événements externes, dont les incidents informatiques désormais encadrés par [DORA](/ressources/dora-resilience-operationnelle-numerique).

La solvabilité fait la synthèse : les actifs pondérés par les risques (RWA) déterminent le capital minimal à détenir, sous le contrôle du [cadre CRR3](/ressources/crr3-finalisation-bale-3).`,
      },
      {
        id: "parcours",
        title: "Par quelle formation commencer ?",
        body: `Si vous découvrez les fonctions de contrôle, commencez par [Risques bancaires & conformité : les fondamentaux](/formations/risk-management-conformite) : la carte complète des risques, sans prérequis.

Ensuite, choisissez selon votre poste :

- analyste crédit, contrôle financier, audit : [Risque de crédit & IFRS 9](/formations/risque-de-credit-ifrs-9) ;
- risques de marché, ALM, trésorerie : [Risques de marché, de taux et de liquidité](/formations/risques-de-marche-liquidite) ;
- risques opérationnels, contrôle permanent, IT : [Risque opérationnel & DORA](/formations/risque-operationnel-dora) ;
- direction financière, gestion du capital, analyse du secteur bancaire : [Bâle III, CRR3 & solvabilité](/formations/bale-3-crr3-solvabilite).`,
      },
    ],
    faq: [
      {
        q: "Quelle est la différence entre risk management et conformité ?",
        a: "Le risk management mesure et encadre les risques financiers et opérationnels que la banque choisit de prendre (crédit, marché, liquidité). La conformité veille au respect des lois et règlements et prévient le risque de sanction, notamment en matière de LCB-FT, de sanctions internationales et de protection de la clientèle. Les deux fonctions relèvent de la deuxième ligne de maîtrise.",
      },
      {
        q: "Ces formations conviennent-elles à un profil non quantitatif ?",
        a: "Oui. Les notions chiffrées sont expliquées pas à pas avec des exemples simples. Seule la formation Bâle III, CRR3 & solvabilité est de niveau avancé et suppose une bonne culture bancaire.",
      },
      {
        q: "Les formations sont-elles à jour de CRR3 et de DORA ?",
        a: "Oui. Elles reposent sur les textes applicables depuis janvier 2025 et sont mises à jour lorsque le calendrier évolue, comme pour les exigences de fonds propres au titre du risque de marché.",
      },
    ],
    articleSlugs: [
      "ratio-lcr-liquidite-court-terme",
      "ratio-nsfr-financement-stable",
      "crr3-finalisation-bale-3",
      "dora-resilience-operationnelle-numerique",
      "ifrs-9-provisionnement-pertes-attendues",
    ],
  },
  {
    domain: "conformite",
    path: "/conformite-bancaire",
    pageId: "conformite-bancaire",
    name: "Conformité bancaire",
    eyebrow: "Pôle Conformité",
    h1: "Formations à la conformité bancaire : LCB-FT, sanctions et protection de la clientèle",
    metaTitle: "Formation conformité bancaire : LCB-FT, sanctions, MIF 2",
    metaDescription:
      "Formations en ligne à la conformité bancaire : LCB-FT et KYC, déclaration à Tracfin, AMLR et AMLA, sanctions et gel des avoirs, MIF 2 et abus de marché.",
    lead:
      "Appliquer les obligations de conformité avec méthode et en laisser une trace qui tient au contrôle : connaissance client, vigilance, déclaration de soupçon, sanctions internationales et règles de conduite.",
    cardText: "LCB-FT et KYC, déclaration à Tracfin, AMLR et AMLA, sanctions et gel des avoirs, MIF 2 et abus de marché.",
    skills: [
      { title: "Connaître le client", text: "Identifier, vérifier, rechercher le bénéficiaire effectif et classer le risque d'une relation." },
      { title: "Surveiller", text: "Paramétrer des scénarios, qualifier une alerte et documenter un examen renforcé." },
      { title: "Déclarer et geler", text: "Rédiger une déclaration de soupçon exploitable, appliquer une mesure de gel sans délai." },
      { title: "Protéger le client", text: "Conduire une évaluation d'adéquation et prévenir les conflits d'intérêts et les abus de marché." },
    ],
    sections: [
      {
        id: "enjeux",
        title: "La conformité, une exigence de preuve",
        body: `En matière de conformité, il ne suffit pas de bien faire : il faut pouvoir le démontrer. Lors d'un contrôle, l'ACPR ou l'AMF examinent les procédures, les dossiers clients et la traçabilité des décisions. Les manquements peuvent entraîner des sanctions financières significatives et un risque de réputation durable.

Le cadre évolue fortement. Le règlement européen [AMLR](/ressources/amlr-amla-reforme-lcb-ft) s'applique à partir du 10 juillet 2027 et harmonise les obligations de vigilance dans toute l'Union ; à partir du 1er janvier 2028, la nouvelle autorité européenne AMLA supervisera directement une quarantaine de groupes financiers transfrontières. Les régimes de sanctions internationales, eux, évoluent en continu et imposent des réflexes de filtrage et de gel sans délai.`,
      },
      {
        id: "domaines",
        title: "Les trois domaines de la conformité bancaire",
        body: `- **Sécurité financière** : lutte contre le blanchiment de capitaux et le financement du terrorisme (LCB-FT), connaissance client (KYC), bénéficiaires effectifs, personnes politiquement exposées, déclaration de soupçon à Tracfin.
- **Sanctions internationales** : mesures de gel des avoirs, embargos, filtrage des clients et des paiements, prévention du contournement.
- **Conformité des services d'investissement** : protection de la clientèle (MIF 2), gouvernance produits, conflits d'intérêts, prévention des abus de marché.

Ces domaines partagent une même logique : l'approche par les risques, qui proportionne les diligences au niveau de risque de chaque client, produit ou opération.`,
      },
      {
        id: "parcours",
        title: "Par quelle formation commencer ?",
        body: `- Équipes KYC, conformité, conseillers en contact avec la clientèle : [LCB-FT : connaissance client, vigilance et déclaration à Tracfin](/formations/lcb-ft-kyc-tracfin).
- Analystes sanctions, équipes de filtrage, financement du commerce international : [Sanctions internationales & embargos](/formations/sanctions-embargos-gel-avoirs).
- Conseillers en banque privée, RCSI, salles de marchés : [Protection de la clientèle, MIF 2 & abus de marché](/formations/protection-clientele-mif2-abus-de-marche).

Pour une vue d'ensemble des risques et de la conformité, la formation [Risques bancaires & conformité : les fondamentaux](/formations/risk-management-conformite) constitue un bon point de départ.`,
      },
    ],
    faq: [
      {
        q: "Qu'est-ce que la LCB-FT ?",
        a: "La lutte contre le blanchiment de capitaux et le financement du terrorisme regroupe les obligations imposées aux établissements financiers : connaître leurs clients, exercer une vigilance proportionnée au risque, surveiller les opérations et déclarer leurs soupçons à Tracfin, la cellule de renseignement financier française.",
      },
      {
        q: "AMLR remplace-t-il le Code monétaire et financier ?",
        a: "Le règlement (UE) 2024/1624 sera directement applicable à partir du 10 juillet 2027 et se substituera à une large part des règles nationales de vigilance. Certaines dispositions, notamment l'organisation de la supervision et des sanctions, relèvent toujours du droit national transposant la sixième directive.",
      },
      {
        q: "Les formations préparent-elles à la certification AMF ?",
        a: "Elles couvrent plusieurs thèmes du référentiel (LCB-FT, protection de la clientèle, abus de marché) mais ne constituent pas une préparation officielle à l'examen certifié AMF.",
      },
    ],
    articleSlugs: ["amlr-amla-reforme-lcb-ft"],
  },
  {
    domain: "rse",
    path: "/rse-finance-durable",
    pageId: "rse-finance-durable",
    name: "RSE & finance durable",
    eyebrow: "Pôle RSE & finance durable",
    h1: "Formations RSE et finance durable pour la banque : CSRD, SFDR, taxonomie et risques climatiques",
    metaTitle: "Formation finance durable : CSRD, SFDR, risque climatique",
    metaDescription:
      "Formations en ligne à la finance durable en banque : CSRD après l'Omnibus, SFDR et sa révision, taxonomie verte, GAR, risques climatiques et ESG.",
    lead:
      "Comprendre ce que la réglementation européenne exige réellement après les simplifications de 2025-2026, et intégrer les risques climatiques et environnementaux dans la gestion des risques de la banque.",
    cardText: "CSRD après l'Omnibus, SFDR et sa révision, taxonomie verte et GAR, risques climatiques, stress tests et plans de transition.",
    skills: [
      { title: "Qualifier", text: "Déterminer qui est soumis à la CSRD, comment classer un produit sous SFDR, ce qui est aligné à la taxonomie." },
      { title: "Analyser", text: "Conduire une double matérialité et une évaluation de matérialité des risques climatiques." },
      { title: "Intégrer", text: "Faire entrer les risques ESG dans le crédit, l'ICAAP, les scénarios et les stress tests." },
      { title: "Sécuriser", text: "Rédiger des informations crédibles et éviter les allégations assimilables à du greenwashing." },
    ],
    sections: [
      {
        id: "deux-approches",
        title: "Deux approches complémentaires : transparence et gestion des risques",
        body: `La finance durable recouvre deux familles d'exigences qu'il faut bien distinguer.

La première est une **exigence de transparence** : la [CSRD](/ressources/csrd-omnibus-reporting-durabilite) impose aux grandes entreprises de publier des informations de durabilité, [SFDR](/ressources/sfdr-article-8-article-9) encadre l'information sur les produits financiers et la [taxonomie européenne](/ressources/taxonomie-verte-europeenne) définit ce qu'est une activité économique durable sur le plan environnemental.

La seconde est une **exigence prudentielle** : la BCE et l'EBA attendent des banques qu'elles traitent les [risques climatiques et environnementaux](/ressources/risque-climatique-banque) comme des facteurs des risques de crédit, de marché, de liquidité et opérationnel, et qu'elles les intègrent à leur gouvernance, à leur appétit pour le risque et à leurs stress tests.`,
      },
      {
        id: "evolutions",
        title: "Un cadre profondément remanié en 2025-2026",
        body: `Le cadre européen a connu des ajustements majeurs. La directive Omnibus I, publiée au Journal officiel le 26 février 2026, réserve à partir de l'exercice 2027 le reporting CSRD aux entreprises dépassant à la fois 1 000 salariés et 450 millions d'euros de chiffre d'affaires net. La révision de SFDR, proposée par la Commission fin 2025, prévoit de remplacer la logique des articles 8 et 9 par des catégories de produits ; elle était encore en négociation à la dernière mise à jour de cette page.

À l'inverse, les attentes prudentielles se renforcent : les orientations de l'EBA sur la gestion des risques ESG s'appliquent depuis le 11 janvier 2026 aux établissements de grande taille, et la directive CRD6 prévoit des plans de transition prudentiels.`,
      },
      {
        id: "parcours",
        title: "Par quelle formation commencer ?",
        body: `- Équipes RSE, reporting extra-financier, conformité produits, chargés d'affaires : [Finance durable : CSRD, SFDR et taxonomie européenne](/formations/finance-durable-csrd-sfdr-taxonomie).
- Directions des risques, ESG risk, audit interne : [Risques climatiques & ESG en banque](/formations/risques-climatiques-esg-banque).

Les deux formations sont complémentaires : la première traite de ce que la banque et ses clients doivent publier, la seconde de la manière dont la banque gère les risques correspondants.`,
      },
    ],
    faq: [
      {
        q: "Les banques sont-elles encore soumises à la CSRD après l'Omnibus ?",
        a: "Les établissements qui dépassent les nouveaux seuils (plus de 1 000 salariés et plus de 450 millions d'euros de chiffre d'affaires net) restent soumis au reporting de durabilité. Surtout, les banques ont besoin des données ESG de leurs clients pour leurs propres obligations prudentielles et de transparence, même lorsque ces clients ne sont plus soumis à la CSRD.",
      },
      {
        q: "Qu'est-ce que le green asset ratio ?",
        a: "C'est l'indicateur, issu de la taxonomie européenne, qui rapporte les encours finançant des activités alignées sur la taxonomie au total des actifs couverts d'une banque. Ses modalités de calcul ont été ajustées dans le cadre des mesures de simplification européennes.",
      },
      {
        q: "Faut-il un bagage scientifique sur le climat ?",
        a: "Non. Les formations expliquent les notions nécessaires (risques physiques et de transition, scénarios) sous l'angle financier et réglementaire, sans modélisation climatique.",
      },
    ],
    articleSlugs: ["csrd-omnibus-reporting-durabilite", "sfdr-article-8-article-9", "taxonomie-verte-europeenne", "risque-climatique-banque"],
  },
];

export const getPillarByPath = (path: string) => PILLARS.find((p) => p.path === path);
export const getPillar = (domain: CourseDomain) => PILLARS.find((p) => p.domain === domain)!;
