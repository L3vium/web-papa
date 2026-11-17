/** Articles de fond (longue traîne SEO) — /ressources/:slug. Faits vérifiés en novembre 2026 ; formulations intemporelles quand une date n'est pas certaine. */
import type { CourseDomain } from "@shared/models";
import type { FaqItem } from "@shared/catalog";

export interface ArticleSection {
  id: string;
  /** H2 */
  title: string;
  /** Markdown GFM : paragraphes, listes, tableaux, sous-titres ###, liens internes relatifs ([texte](/formations/slug), [texte](/ressources/slug), [texte](/ressources/glossaire#id)). Pas de HTML. */
  body: string;
}

export interface ArticleSource {
  label: string;
  url: string;
}

export interface Article {
  slug: string;
  domain: CourseDomain;
  /** H1 */
  title: string;
  /** ≤ 60 caractères, sans la marque. */
  metaTitle: string;
  /** 120–155 caractères. */
  metaDescription: string;
  excerpt: string;
  datePublished: string;
  dateModified: string;
  readingMin: number;
  keyTakeaways: string[];
  sections: ArticleSection[];
  faq: FaqItem[];
  courseSlugs: string[];
  related: string[];
  sources: ArticleSource[];
}

const PUBLISHED = "2026-11-17";

const EURLEX = (eli: string) => `https://eur-lex.europa.eu/eli/${eli}/oj`;

export const ARTICLES: Article[] = [
  /* ═══════════════════════════════ LCR ═══════════════════════════════ */
  {
    slug: "ratio-lcr-liquidite-court-terme",
    domain: "risques",
    title: "Le ratio LCR : comprendre la liquidité bancaire à court terme",
    metaTitle: "Ratio LCR : définition, calcul et enjeux pour les banques",
    metaDescription:
      "Ratio LCR expliqué : actifs liquides HQLA, sorties nettes de trésorerie sur 30 jours, minimum de 100 %, pilotage et limites du ratio de liquidité.",
    excerpt:
      "Le Liquidity Coverage Ratio mesure la capacité d'une banque à traverser 30 jours de crise de liquidité avec ses seules réserves. Définition, mécanique de calcul et pilotage au quotidien.",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    readingMin: 8,
    keyTakeaways: [
      "Le LCR rapporte le stock d'actifs liquides de haute qualité (HQLA) aux sorties nettes de trésorerie attendues sur 30 jours de stress.",
      "Le minimum réglementaire est de 100 % : la banque doit pouvoir couvrir seule un mois de tension sévère.",
      "Les actifs liquides sont classés en niveaux 1, 2A et 2B, avec des décotes et des plafonds croissants.",
      "Le ratio se pilote au quotidien par l'ALM et la trésorerie, en lien avec le plan de financement et l'ILAAP.",
    ],
    sections: [
      {
        id: "definition",
        title: "Définition : un mois de crise à absorber",
        body: `Le [LCR](/ressources/glossaire#lcr) (*Liquidity Coverage Ratio*, ratio de liquidité à court terme) est issu des accords de Bâle III, conçus après la crise de 2007-2008, lorsque des établissements solvables sur le papier se sont retrouvés incapables de se refinancer. Il répond à une question simple : **si les marchés se ferment et que les déposants retirent une partie de leurs fonds, la banque tient-elle 30 jours sans aide extérieure ?**

Dans l'Union européenne, l'exigence est posée par le règlement CRR (article 412) et précisée par un règlement délégué de la Commission. Elle s'applique à 100 % depuis 2018, après une période de montée en charge.

La formule est la suivante :

| Élément | Contenu |
| --- | --- |
| Numérateur | Coussin d'actifs liquides de haute qualité ([HQLA](/ressources/glossaire#hqla)), après décotes |
| Dénominateur | Sorties de trésorerie sur 30 jours calendaires de stress, moins les entrées (plafonnées) |
| Minimum | 100 % |`,
      },
      {
        id: "hqla",
        title: "Le numérateur : des actifs vraiment mobilisables",
        body: `Tous les actifs ne se valent pas en période de tension. Le coussin de liquidité ne retient que des actifs non grevés, librement mobilisables et cessibles rapidement sans perte significative de valeur.

- **Niveau 1** : billets et réserves en banque centrale, titres émis ou garantis par des États et certaines institutions publiques bien notés. Pas de décote, sauf pour les obligations sécurisées de très haute qualité.
- **Niveau 2A** : certaines obligations sécurisées et titres publics de moindre qualité, avec une décote et un plafond.
- **Niveau 2B** : titrisations éligibles, obligations d'entreprises, certaines actions, avec des décotes plus fortes et un plafond plus strict.

Les plafonds garantissent que le coussin reste majoritairement constitué d'actifs de niveau 1. Le coussin doit en outre être placé sous le contrôle de la fonction de gestion de la liquidité et testé par des cessions ou des mises en pension périodiques.`,
      },
      {
        id: "sorties-entrees",
        title: "Le dénominateur : des hypothèses de fuite calibrées",
        body: `Les sorties de trésorerie résultent de l'application de **taux de fuite** réglementaires à chaque catégorie de passif et d'engagement hors bilan. La logique est intuitive : plus une ressource est volatile, plus son taux de fuite est élevé.

- Les dépôts de détail stables, couverts par la garantie des dépôts et liés à une relation établie, ont un taux faible.
- Les dépôts de détail moins stables et les dépôts opérationnels des entreprises ont des taux intermédiaires.
- Les financements de gros non opérationnels, notamment ceux des institutions financières, ont des taux élevés.
- Les lignes de crédit et de liquidité confirmées, les appels de marge et les dégradations de notation génèrent des sorties supplémentaires.

Les entrées contractuelles attendues (remboursements de prêts performants, par exemple) viennent en déduction, mais elles sont **plafonnées à 75 % des sorties** : une banque ne peut pas couvrir son risque uniquement par des entrées futures.`,
      },
      {
        id: "pilotage",
        title: "Piloter le LCR au quotidien",
        body: `Le LCR est déclaré au superviseur selon des modèles normalisés, mais il se pilote bien plus finement en interne. La trésorerie et l'[ALM](/ressources/glossaire#alm) suivent des projections quotidiennes et fixent des seuils d'alerte au-dessus du minimum réglementaire.

Les leviers sont connus : allonger la maturité des financements de gros, développer les dépôts de la clientèle de détail et des entreprises, ajuster la composition du coussin, ou revoir la tarification des lignes de liquidité accordées. Chaque levier a un coût : un coussin plus important pèse sur la rentabilité, un financement plus long renchérit le coût de la ressource.

Le ratio s'inscrit enfin dans un dispositif plus large : stress tests internes, plan de financement d'urgence, indicateurs de concentration et processus ILAAP, évalué par le superviseur dans le cadre du [SREP](/ressources/glossaire#srep).`,
      },
      {
        id: "limites",
        title: "Les limites du ratio et son complément, le NSFR",
        body: `Le LCR reste une photographie fondée sur des hypothèses standardisées. Les épisodes de retraits massifs observés ces dernières années, amplifiés par la banque en ligne et les réseaux sociaux, ont montré que la vitesse de fuite de certains dépôts pouvait dépasser les calibrages historiques. Les superviseurs attendent donc des banques des scénarios internes plus sévères que le ratio réglementaire lorsque leur profil le justifie.

Le LCR ne dit rien non plus de la structure de financement au-delà d'un mois. C'est le rôle du [ratio NSFR](/ressources/ratio-nsfr-financement-stable), qui mesure la stabilité du financement à un an. Les deux ratios se lisent ensemble.

Pour maîtriser la mécanique de calcul, les hypothèses de stress et le pilotage ALM sur des cas chiffrés, consultez la formation [Risques de marché et de liquidité](/formations/risques-de-marche-liquidite), ou commencez par le panorama de la formation [Risk management & conformité bancaire](/formations/risk-management-conformite).`,
      },
    ],
    faq: [
      {
        q: "Que se passe-t-il si le LCR d'une banque passe sous 100 % ?",
        a: "La banque doit en informer sans délai son autorité de supervision et lui présenter un plan de rétablissement. En période de crise, le coussin d'actifs liquides a précisément vocation à être utilisé : passer temporairement sous 100 % n'est pas en soi une infraction, mais cela déclenche un suivi rapproché.",
      },
      {
        q: "Quelle différence entre LCR et NSFR ?",
        a: "Le LCR mesure la résistance à un choc de liquidité sur 30 jours, à partir du stock d'actifs liquides. Le NSFR mesure l'adéquation de la structure de financement sur un an, en comparant les ressources stables aux besoins de financement stable des actifs.",
      },
      {
        q: "Le LCR est-il publié ?",
        a: "Oui. Les banques publient leur LCR dans leurs informations au titre du Pilier 3, généralement sous forme de moyenne sur plusieurs observations, ainsi que la composition de leur coussin de liquidité.",
      },
    ],
    courseSlugs: ["risques-de-marche-liquidite", "risk-management-conformite"],
    related: ["ratio-nsfr-financement-stable", "crr3-finalisation-bale-3"],
    sources: [
      { label: "Règlement (UE) n° 575/2013 (CRR) — EUR-Lex", url: EURLEX("reg/2013/575") },
      { label: "Autorité bancaire européenne (EBA)", url: "https://www.eba.europa.eu" },
      { label: "Autorité de contrôle prudentiel et de résolution (ACPR)", url: "https://acpr.banque-france.fr" },
    ],
  },

  /* ═══════════════════════════════ NSFR ═══════════════════════════════ */
  {
    slug: "ratio-nsfr-financement-stable",
    domain: "risques",
    title: "Le ratio NSFR : la stabilité du financement bancaire à un an",
    metaTitle: "Ratio NSFR : définition, calcul ASF/RSF et pilotage",
    metaDescription:
      "Ratio NSFR expliqué : financement stable disponible et requis, pondérations, minimum de 100 % depuis 2021 et effets sur le modèle d'affaires bancaire.",
    excerpt:
      "Le Net Stable Funding Ratio limite la transformation d'échéances excessive. Comment se construisent l'ASF et le RSF, et ce que le ratio change dans le pilotage du bilan.",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    readingMin: 7,
    keyTakeaways: [
      "Le NSFR rapporte le financement stable disponible (ASF) au financement stable requis (RSF) sur un horizon d'un an.",
      "Le minimum de 100 % s'applique dans l'Union européenne depuis juin 2021, avec l'entrée en application de CRR2.",
      "Chaque passif et chaque actif reçoit un facteur de pondération reflétant sa stabilité ou son besoin de financement.",
      "Le ratio encadre la transformation d'échéances, cœur du métier bancaire et source de fragilité.",
    ],
    sections: [
      {
        id: "pourquoi",
        title: "Pourquoi un second ratio de liquidité ?",
        body: `Une banque transforme par nature des ressources courtes (dépôts à vue, financements de marché) en emplois longs (crédits immobiliers, financements d'entreprises). Cette transformation est utile à l'économie, mais elle devient dangereuse lorsqu'elle repose sur des financements de marché très courts, susceptibles de disparaître en quelques jours.

Le [LCR](/ressources/ratio-lcr-liquidite-court-terme) protège contre un choc aigu d'un mois. Le [NSFR](/ressources/glossaire#nsfr) (*Net Stable Funding Ratio*) traite le problème structurel : il impose que les actifs de long terme soient financés par des ressources dont la stabilité est raisonnablement assurée à un an.

Prévu par Bâle III, il a été introduit dans le droit européen par le règlement (UE) 2019/876, dit CRR2, et s'applique depuis le 28 juin 2021.`,
      },
      {
        id: "calcul",
        title: "La mécanique : ASF contre RSF",
        body: `Le ratio compare deux grandeurs pondérées ([ASF / RSF](/ressources/glossaire#asf-rsf)) :

| Grandeur | Logique de pondération | Exemples |
| --- | --- | --- |
| Financement stable disponible (ASF) | Plus la ressource est stable à un an, plus son facteur est élevé | Fonds propres et dettes à plus d'un an : 100 % ; dépôts de détail stables : 95 % |
| Financement stable requis (RSF) | Plus l'actif est illiquide ou long, plus son facteur est élevé | Réserves en banque centrale : facteur nul ; prêts longs à la clientèle : facteur élevé |

Le ratio doit être au moins égal à 100 %. Les engagements hors bilan, les dérivés et les actifs grevés reçoivent également des facteurs spécifiques. Le règlement prévoit des traitements particuliers pour certaines opérations interdépendantes, comme les crédits réglementés adossés à des ressources dédiées.`,
      },
      {
        id: "effets",
        title: "Ce que le NSFR change dans la gestion du bilan",
        body: `Le NSFR a des effets concrets sur le modèle d'affaires :

- **Coût de la ressource** : il valorise les dépôts de la clientèle et les émissions longues, au détriment des financements interbancaires courts.
- **Tarification** : le coût de financement stable doit être intégré dans les taux de cession interne (*funds transfer pricing*) et donc dans le prix des crédits longs.
- **Activités de marché** : les opérations de financement sur titres et les dérivés consomment du financement stable, ce qui pèse sur certaines activités de marché.
- **Gestion du coussin** : la composition des titres détenus influence à la fois le LCR et le NSFR, d'où des arbitrages fins entre les deux ratios.

En pratique, l'[ALM](/ressources/glossaire#alm) intègre le NSFR dans ses projections pluriannuelles et dans le plan de financement présenté au comité actif-passif.`,
      },
      {
        id: "lecture",
        title: "Lire le NSFR d'une banque",
        body: `Le NSFR fait partie des informations publiées au titre du Pilier 3. Un ratio largement au-dessus de 100 % traduit une structure de financement prudente, mais il peut aussi signaler une capacité de transformation sous-utilisée, donc une rentabilité moindre. À l'inverse, un ratio proche du minimum appelle l'examen de la concentration des financements, de leur échéancier et de la dépendance aux marchés.

Le ratio ne remplace pas l'analyse : un même niveau peut recouvrir des profils très différents selon la part des dépôts de détail, des dépôts d'entreprises ou des émissions obligataires. Les analystes et les superviseurs le croisent donc avec l'échéancier de liquidité, les indicateurs de concentration et les résultats des stress tests internes.

Pour travailler ces arbitrages entre LCR, NSFR et rentabilité sur des bilans simplifiés, suivez la formation [Risques de marché et de liquidité](/formations/risques-de-marche-liquidite). Le cadre d'ensemble des exigences prudentielles est détaillé dans la formation [Bâle III / CRR3 : solvabilité et fonds propres](/formations/bale-3-crr3-solvabilite).`,
      },
    ],
    faq: [
      {
        q: "Le NSFR s'applique-t-il à toutes les banques européennes ?",
        a: "Oui, il s'applique aux établissements soumis au règlement CRR. Les petits établissements non complexes peuvent, sous conditions et avec l'accord de leur autorité, utiliser une version simplifiée du ratio.",
      },
      {
        q: "Pourquoi les dépôts de détail sont-ils jugés plus stables que les financements de gros ?",
        a: "Les dépôts de particuliers, garantis jusqu'à un certain montant et liés à une relation bancaire durable, ont historiquement montré une faible propension au retrait. Les financements de gros, en particulier ceux des institutions financières, sont beaucoup plus sensibles à la perception du risque de la banque.",
      },
      {
        q: "Un NSFR élevé est-il toujours une bonne nouvelle ?",
        a: "Pas nécessairement. Il traduit une liquidité structurelle solide, mais un excès de financement stable a un coût. L'objectif est un niveau cohérent avec l'appétit pour le risque, et non un ratio maximal.",
      },
    ],
    courseSlugs: ["risques-de-marche-liquidite", "bale-3-crr3-solvabilite"],
    related: ["ratio-lcr-liquidite-court-terme", "crr3-finalisation-bale-3"],
    sources: [
      { label: "Règlement (UE) 2019/876 (CRR2) — EUR-Lex", url: EURLEX("reg/2019/876") },
      { label: "Règlement (UE) n° 575/2013 (CRR) — EUR-Lex", url: EURLEX("reg/2013/575") },
      { label: "Autorité bancaire européenne (EBA)", url: "https://www.eba.europa.eu" },
    ],
  },

  /* ═══════════════════════════════ CRR3 ═══════════════════════════════ */
  {
    slug: "crr3-finalisation-bale-3",
    domain: "risques",
    title: "CRR3 : ce que change la finalisation de Bâle III pour les banques européennes",
    metaTitle: "CRR3 et finalisation de Bâle III : ce qui change",
    metaDescription:
      "CRR3 (règlement 2024/1623) : output floor, risque de crédit, risque opérationnel, report de la FRTB au 1er janvier 2027. Le point complet pour les banques.",
    excerpt:
      "Applicable depuis le 1er janvier 2025, CRR3 transpose dans l'Union européenne la dernière étape de Bâle III. Plancher de fonds propres, approches standard révisées, risque de marché : l'essentiel.",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    readingMin: 9,
    keyTakeaways: [
      "CRR3 (règlement (UE) 2024/1623) s'applique pour l'essentiel depuis le 1er janvier 2025.",
      "L'output floor limite l'avantage des modèles internes : 50 % des actifs pondérés en approche standard en 2025, jusqu'à 72,5 % à partir de 2030.",
      "Les approches standard du risque de crédit et du risque opérationnel sont profondément révisées.",
      "Les nouvelles exigences au titre du risque de marché (FRTB) ont été reportées au 1er janvier 2027 dans l'Union européenne.",
    ],
    sections: [
      {
        id: "contexte",
        title: "Le contexte : terminer Bâle III",
        body: `Après la crise financière, le Comité de Bâle a renforcé la quantité et la qualité des fonds propres, puis introduit les ratios de liquidité et le ratio de levier. Restait un chantier : **la variabilité excessive des actifs pondérés des risques** ([RWA](/ressources/glossaire#rwa)) calculés par les modèles internes. À portefeuille comparable, deux banques pouvaient afficher des exigences très différentes.

La « finalisation de Bâle III », adoptée par le Comité en 2017, répond à ce problème. Dans l'Union européenne, elle est transposée par le règlement (UE) 2024/1623, dit **CRR3**, qui modifie le règlement [CRR](/ressources/glossaire#crr), et par la directive (UE) 2024/1619, dite CRD6, qui traite notamment de la gouvernance, des succursales de pays tiers et de l'intégration des risques ESG.

CRR3 s'applique pour l'essentiel depuis le **1er janvier 2025**, avec de nombreuses dispositions transitoires qui étalent ses effets jusqu'à la fin de la décennie.`,
      },
      {
        id: "output-floor",
        title: "L'output floor : un plancher aux modèles internes",
        body: `Mesure emblématique de la réforme, l'[output floor](/ressources/glossaire#output-floor) impose que les actifs pondérés d'un établissement utilisant des modèles internes ne soient pas inférieurs à un pourcentage des actifs pondérés qu'il obtiendrait en approche standard.

| Année | Plancher |
| --- | --- |
| 2025 | 50 % |
| 2026 | 55 % |
| 2027 | 60 % |
| 2028 | 65 % |
| 2029 | 70 % |
| À partir de 2030 | 72,5 % |

Le plancher s'applique au niveau agrégé, et non exposition par exposition. Le règlement européen prévoit en outre des aménagements transitoires, notamment pour certaines expositions immobilières résidentielles et aux entreprises non notées. Concrètement, les banques qui bénéficiaient le plus de leurs modèles internes doivent désormais calculer **en parallèle** leurs exigences en approche standard, ce qui a un coût opérationnel significatif.`,
      },
      {
        id: "credit-operationnel",
        title: "Risque de crédit et risque opérationnel : des approches standard revues",
        body: `Pour le **risque de crédit**, l'approche standard devient plus granulaire et plus sensible au risque : pondérations différenciées pour l'immobilier selon le ratio prêt/valeur, traitement révisé des expositions sur les entreprises et les banques, encadrement du recours aux notations externes. L'usage des modèles internes est restreint pour certaines catégories d'expositions, et des planchers s'appliquent à certains paramètres comme la [PD](/ressources/glossaire#pd) et la [LGD](/ressources/glossaire#lgd).

Pour le **risque opérationnel**, les anciennes méthodes, y compris les approches de mesure avancées, cèdent la place à une **approche standard unique** fondée sur un indicateur d'activité calculé à partir des comptes. L'historique de pertes reste néanmoins un élément central de la gestion du risque et de la supervision.

Le risque d'ajustement de l'évaluation de crédit (CVA) est également revu, et les obligations de publication au titre du Pilier 3 sont élargies, y compris sur les risques ESG.`,
      },
      {
        id: "frtb",
        title: "Risque de marché : le report de la FRTB",
        body: `La [FRTB](/ressources/glossaire#frtb) (*Fundamental Review of the Trading Book*) refond le calcul des exigences de fonds propres au titre du risque de marché : frontière plus stricte entre portefeuille bancaire et portefeuille de négociation, nouvelle approche standard fondée sur les sensibilités, modèles internes fondés sur l'[expected shortfall](/ressources/glossaire#expected-shortfall) et soumis à des tests par desk.

Compte tenu des retards pris par d'autres grandes juridictions, la Commission européenne a reporté l'application de ces exigences au **1er janvier 2027** par le règlement délégué (UE) 2025/1496. Jusqu'à cette date, les établissements continuent d'appliquer le cadre de risque de marché antérieur. En juin 2026, la Commission a adopté de nouveaux ajustements ciblés et temporaires, d'une durée limitée à trois ans au plus, destinés à préserver l'égalité de concurrence avec les autres juridictions ; leur entrée en vigueur reste soumise à la procédure d'examen par le Parlement européen et le Conseil.

Pour les équipes concernées, ce calendrier mouvant impose de maintenir deux cadres en parallèle et de suivre de près les textes publiés au Journal officiel.`,
      },
      {
        id: "consequences",
        title: "Conséquences pour les banques et les professionnels",
        body: `CRR3 n'est pas qu'un sujet de calcul. La réforme modifie la tarification des crédits, l'allocation du capital entre métiers et les arbitrages entre approches standard et modèles internes. Elle renforce aussi le poids des fonctions risques, finance et reporting réglementaire, qui doivent produire des chiffres fiables selon plusieurs méthodologies.

Pour les professionnels, la maîtrise de ces mécanismes est devenue un prérequis : un analyste crédit doit comprendre la consommation de fonds propres d'un dossier, un contrôleur des risques doit savoir expliquer l'évolution du ratio [CET1](/ressources/glossaire#cet1), un auditeur doit identifier les zones de jugement.

La formation [Bâle III / CRR3 : solvabilité et fonds propres](/formations/bale-3-crr3-solvabilite) détaille ces mécanismes sur des cas chiffrés ; le risque de marché et la liquidité sont approfondis dans la formation [Risques de marché et de liquidité](/formations/risques-de-marche-liquidite).`,
      },
    ],
    faq: [
      {
        q: "CRR3 et Bâle IV, est-ce la même chose ?",
        a: "Oui, dans l'usage courant. Le Comité de Bâle parle de finalisation de Bâle III ; l'expression « Bâle IV » est employée par le marché pour souligner l'ampleur des changements. Dans l'Union européenne, ces règles sont mises en œuvre par CRR3 et CRD6.",
      },
      {
        q: "L'output floor s'applique-t-il aux banques qui n'utilisent pas de modèles internes ?",
        a: "Il n'a pas d'effet pour elles, puisque leurs actifs pondérés sont déjà calculés en approche standard. Il concerne les établissements autorisés à utiliser des modèles internes, généralement les grands groupes.",
      },
      {
        q: "Quand la FRTB s'appliquera-t-elle dans l'Union européenne ?",
        a: "Les exigences de fonds propres au titre de la FRTB ont été reportées au 1er janvier 2027. La Commission a par ailleurs adopté en juin 2026 des ajustements temporaires dont la mise en œuvre dépend de l'issue de la procédure d'examen par les colégislateurs : il convient de suivre les publications officielles.",
      },
    ],
    courseSlugs: ["bale-3-crr3-solvabilite", "risques-de-marche-liquidite"],
    related: ["ratio-lcr-liquidite-court-terme", "ifrs-9-provisionnement-pertes-attendues", "ratio-nsfr-financement-stable"],
    sources: [
      { label: "Règlement (UE) 2024/1623 (CRR3) — EUR-Lex", url: EURLEX("reg/2024/1623") },
      { label: "Règlement (UE) n° 575/2013 (CRR) — EUR-Lex", url: EURLEX("reg/2013/575") },
      { label: "Autorité bancaire européenne (EBA)", url: "https://www.eba.europa.eu" },
      { label: "Supervision bancaire de la BCE", url: "https://www.bankingsupervision.europa.eu" },
    ],
  },

  /* ═══════════════════════════════ DORA ═══════════════════════════════ */
  {
    slug: "dora-resilience-operationnelle-numerique",
    domain: "risques",
    title: "DORA : la résilience opérationnelle numérique du secteur financier",
    metaTitle: "DORA : obligations des banques et résilience numérique",
    metaDescription:
      "Règlement DORA (UE) 2022/2554, applicable depuis le 17 janvier 2025 : risque TIC, incidents, tests, prestataires tiers. Les obligations clés expliquées.",
    excerpt:
      "Depuis le 17 janvier 2025, DORA harmonise la manière dont les entités financières maîtrisent leurs risques technologiques. Les cinq piliers du règlement et ce qu'ils exigent concrètement.",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    readingMin: 9,
    keyTakeaways: [
      "DORA (règlement (UE) 2022/2554) s'applique depuis le 17 janvier 2025 à la quasi-totalité du secteur financier européen.",
      "L'organe de direction est responsable en dernier ressort du cadre de gestion du risque lié aux TIC.",
      "Les incidents majeurs liés aux TIC doivent être classifiés et déclarés selon un calendrier strict.",
      "Les contrats avec les prestataires TIC sont recensés dans un registre d'information et doivent contenir des clauses minimales.",
      "Les prestataires critiques sont désormais soumis à une surveillance européenne directe.",
    ],
    sections: [
      {
        id: "objectif",
        title: "Un règlement pour un risque devenu systémique",
        body: `La dépendance du secteur financier aux technologies de l'information n'a cessé de croître : cœurs bancaires, paiements instantanés, informatique en nuage, sous-traitance en cascade. Une cyberattaque ou la défaillance d'un prestataire peut désormais interrompre des services essentiels pour des millions de clients.

Le règlement (UE) 2022/2554, dit [DORA](/ressources/glossaire#dora) (*Digital Operational Resilience Act*), s'applique depuis le **17 janvier 2025**. Il remplace une mosaïque de lignes directrices nationales et européennes par un cadre unique, d'application directe, qui couvre banques, entreprises d'investissement, établissements de paiement, assureurs, sociétés de gestion et prestataires de services sur crypto-actifs, avec une application proportionnée à leur taille et à leur profil.

DORA s'inscrit dans la gestion du [risque opérationnel](/ressources/glossaire#risque-operationnel), dont il précise la composante technologique.`,
      },
      {
        id: "piliers",
        title: "Les cinq piliers de DORA",
        body: `Le règlement s'organise autour de cinq ensembles d'exigences :

1. **Gestion du risque lié aux TIC** : un cadre documenté, approuvé et supervisé par l'organe de direction, couvrant l'identification des actifs et des fonctions critiques, la protection, la détection, la réponse, la reprise et la communication de crise.
2. **Gestion et déclaration des incidents** : classification selon des critères harmonisés et notification des [incidents majeurs](/ressources/glossaire#incident-tic-majeur) à l'autorité compétente.
3. **Tests de résilience opérationnelle numérique** : programme de tests proportionné, et pour les entités désignées, des [tests d'intrusion fondés sur la menace](/ressources/glossaire#tlpt) au moins tous les trois ans.
4. **Gestion du risque lié aux prestataires tiers** : stratégie, analyse préalable, clauses contractuelles obligatoires, stratégies de sortie et [registre d'information](/ressources/glossaire#registre-information).
5. **Partage d'informations** sur les cybermenaces entre entités financières, sur une base volontaire.`,
      },
      {
        id: "incidents",
        title: "La déclaration des incidents majeurs",
        body: `DORA impose un processus de bout en bout : détection, journalisation, classification, escalade et déclaration. Les critères de classification portent notamment sur le nombre de clients et de contreparties touchés, la durée et l'indisponibilité du service, la répartition géographique, les pertes de données, la criticité des services affectés et l'impact économique.

Lorsqu'un incident est classé majeur, l'entité adresse à son autorité compétente une **notification initiale** dans un délai très court, puis un **rapport intermédiaire** et un **rapport final** analysant les causes profondes et les mesures correctrices. Les délais précis sont fixés par les normes techniques adoptées en application du règlement. Les clients doivent également être informés lorsque l'incident affecte leurs intérêts financiers.

Cette exigence suppose une coordination étroite entre la production informatique, la sécurité, la conformité, le risque opérationnel et la communication.`,
      },
      {
        id: "tiers",
        title: "Prestataires tiers : registre, contrats et surveillance européenne",
        body: `C'est souvent le chantier le plus lourd. Chaque entité tient un **registre d'information** recensant l'ensemble des accords contractuels relatifs à des services TIC, en distinguant ceux qui soutiennent des fonctions critiques ou importantes. Ce registre est transmis aux autorités.

Les contrats doivent comporter des clauses minimales : description des services, localisation des données, niveaux de service, droits d'accès et d'audit, assistance en cas d'incident, conditions de résiliation et stratégies de sortie. Le recours à la sous-traitance en chaîne doit être maîtrisé.

Enfin, DORA crée un cadre de surveillance des [prestataires tiers critiques](/ressources/glossaire#prestataire-tic-critique) de services TIC, désignés au niveau européen. Ils sont supervisés directement par l'une des autorités européennes de supervision, qui peut émettre des recommandations. La responsabilité de la banque vis-à-vis de ses propres obligations reste toutefois entière.`,
      },
      {
        id: "mise-en-oeuvre",
        title: "Mettre DORA en œuvre : les points d'attention",
        body: `Les premières années d'application ont fait ressortir des difficultés récurrentes : exhaustivité du registre d'information, qualification des fonctions critiques, renégociation des contrats avec des prestataires de grande taille, articulation avec les dispositifs de continuité d'activité existants et avec les obligations de la directive NIS 2 pour les entités qui y sont soumises.

La gouvernance est le point de départ : l'organe de direction doit disposer de connaissances suffisantes pour approuver la stratégie de résilience, les budgets et la politique de recours aux tiers. Les fonctions de contrôle, de la deuxième ligne à l'audit interne, doivent quant à elles pouvoir challenger la qualité des tests et des plans de remédiation.

La formation [Risque opérationnel et DORA](/formations/risque-operationnel-dora) traite ces sujets de manière opérationnelle, de la cartographie des risques à la conduite d'un incident majeur. Pour situer DORA parmi les autres risques bancaires, voir la formation [Risk management & conformité bancaire](/formations/risk-management-conformite).`,
      },
    ],
    faq: [
      {
        q: "DORA s'applique-t-il aux petites entités financières ?",
        a: "Oui, mais de manière proportionnée. Le règlement prévoit un cadre simplifié de gestion du risque lié aux TIC pour certaines entités de petite taille, et les tests d'intrusion fondés sur la menace ne sont exigés que des entités désignées par les autorités.",
      },
      {
        q: "Quelle est la différence entre DORA et NIS 2 ?",
        a: "NIS 2 est une directive transversale sur la cybersécurité de nombreux secteurs. DORA est un règlement sectoriel propre au secteur financier ; pour les entités financières qu'il couvre, il constitue la législation spécifique applicable en matière de résilience numérique.",
      },
      {
        q: "La banque reste-t-elle responsable si l'incident vient d'un prestataire ?",
        a: "Oui. Le recours à un prestataire, même critique et supervisé au niveau européen, ne transfère pas la responsabilité réglementaire. La banque doit démontrer qu'elle maîtrise le risque, notamment par ses clauses contractuelles, son suivi et ses stratégies de sortie.",
      },
    ],
    courseSlugs: ["risque-operationnel-dora", "risk-management-conformite"],
    related: ["crr3-finalisation-bale-3", "amlr-amla-reforme-lcb-ft"],
    sources: [
      { label: "Règlement (UE) 2022/2554 (DORA) — EUR-Lex", url: EURLEX("reg/2022/2554") },
      { label: "Autorité bancaire européenne (EBA)", url: "https://www.eba.europa.eu" },
      { label: "Autorité de contrôle prudentiel et de résolution (ACPR)", url: "https://acpr.banque-france.fr" },
    ],
  },

  /* ═══════════════════════════════ IFRS 9 ═══════════════════════════════ */
  {
    slug: "ifrs-9-provisionnement-pertes-attendues",
    domain: "risques",
    title: "IFRS 9 : le provisionnement des pertes de crédit attendues",
    metaTitle: "IFRS 9 : stages, pertes attendues (ECL) et provisions",
    metaDescription:
      "IFRS 9 expliquée : modèle de pertes de crédit attendues, trois stages, dégradation significative, PD, LGD, EAD, scénarios prospectifs et jugement d'expert.",
    excerpt:
      "Depuis 2018, les banques provisionnent leurs crédits sur la base des pertes attendues et non plus des pertes avérées. Les trois stages, le calcul de l'ECL et les zones de jugement.",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    readingMin: 8,
    keyTakeaways: [
      "IFRS 9, applicable depuis le 1er janvier 2018, remplace le modèle de pertes avérées d'IAS 39 par un modèle de pertes attendues.",
      "Les expositions sont réparties en trois stages : perte attendue à 12 mois en stage 1, sur la durée de vie en stages 2 et 3.",
      "La perte attendue combine probabilité de défaut, perte en cas de défaut et exposition, sous plusieurs scénarios macroéconomiques.",
      "Le passage en stage 2 repose sur la notion de dégradation significative du risque de crédit, source majeure de jugement.",
    ],
    sections: [
      {
        id: "principe",
        title: "D'IAS 39 à IFRS 9 : provisionner plus tôt",
        body: `Sous IAS 39, une banque ne dépréciait un crédit qu'en présence d'un événement de perte avéré. La crise de 2007-2008 a montré les limites de cette approche, jugée « trop peu, trop tard ». La norme IFRS 9, adoptée dans l'Union européenne et applicable depuis le **1er janvier 2018**, introduit un modèle fondé sur les **pertes de crédit attendues** ([ECL](/ressources/glossaire#ecl)).

Le principe : dès l'octroi, la banque constate une provision reflétant les pertes qu'elle anticipe, en intégrant des informations prospectives. La provision augmente ensuite si le risque se dégrade.

IFRS 9 traite aussi du classement et de l'évaluation des actifs financiers (selon le modèle de gestion et les caractéristiques des flux contractuels) et de la comptabilité de couverture. Le volet dépréciation est toutefois celui qui mobilise le plus les fonctions risques.`,
      },
      {
        id: "stages",
        title: "Les trois stages",
        body: `Le modèle répartit les expositions en [trois stages](/ressources/glossaire#stages-ifrs-9) :

| Stage | Situation | Horizon de la perte attendue | Produits d'intérêts |
| --- | --- | --- | --- |
| 1 | Pas de dégradation significative depuis l'origine | 12 mois | Sur la valeur brute |
| 2 | [Dégradation significative](/ressources/glossaire#sicr) du risque de crédit | Durée de vie | Sur la valeur brute |
| 3 | Actif déprécié (défaut) | Durée de vie | Sur la valeur nette de provision |

Le passage du stage 1 au stage 2 provoque un saut de provision, puisque l'horizon passe de 12 mois à toute la durée de vie restante. C'est ce qui rend l'évaluation de la dégradation significative si sensible. La norme pose une présomption réfutable de dégradation significative au-delà de 30 jours de retard, et une présomption réfutable de défaut au-delà de 90 jours.`,
      },
      {
        id: "calcul",
        title: "Calculer la perte attendue",
        body: `Dans sa forme la plus courante, la perte attendue résulte de la combinaison de trois paramètres, estimés pour chaque période puis actualisés :

- la [probabilité de défaut](/ressources/glossaire#pd) (PD), à 12 mois ou sur la durée de vie ;
- la [perte en cas de défaut](/ressources/glossaire#lgd) (LGD), après garanties et recouvrements ;
- l'[exposition en cas de défaut](/ressources/glossaire#ead) (EAD), qui intègre l'amortissement et les tirages attendus.

Ces paramètres sont **conditionnés à des scénarios macroéconomiques** (central, favorable, défavorable), pondérés par leur probabilité. Les paramètres comptables diffèrent des paramètres prudentiels : IFRS 9 vise une estimation « au point du cycle » et non biaisée, alors que les paramètres bâlois intègrent des marges de prudence et une logique de cycle complet. Les banques réutilisent souvent leurs modèles internes en les ajustant.`,
      },
      {
        id: "jugement",
        title: "Les zones de jugement scrutées par les auditeurs et les superviseurs",
        body: `IFRS 9 laisse une large place au jugement, ce qui en fait un sujet prioritaire pour les commissaires aux comptes et la supervision bancaire :

- **critères de dégradation significative** : seuils de variation de PD, listes de surveillance, restructurations ;
- **scénarios et pondérations** : cohérence avec les prévisions utilisées pour le budget et le plan stratégique ;
- **ajustements post-modèle** (*overlays*) : utilisés lorsque les modèles ne captent pas un risque émergent, ils doivent être justifiés, documentés et suivis ;
- **risques émergents** : secteurs exposés à la hausse des taux, à l'énergie ou aux risques climatiques.

Les variations de provisions affectent directement le coût du risque, donc le résultat et les fonds propres. Le lien avec la solvabilité est étroit : la différence entre provisions comptables et pertes attendues prudentielles est traitée dans le calcul des fonds propres.`,
      },
      {
        id: "pratique",
        title: "IFRS 9 dans la pratique d'une banque",
        body: `Le provisionnement mobilise plusieurs équipes : la modélisation des risques, la direction financière, les filières crédit et le recouvrement, puis l'audit interne et les commissaires aux comptes. Les comités de provisionnement arbitrent chaque trimestre les mouvements entre stages et les ajustements de modèles.

Pour un analyste crédit, comprendre IFRS 9 permet de mesurer le coût réel d'une dégradation de notation. Pour un contrôleur des risques, c'est un outil de pilotage de la qualité du portefeuille. Pour un auditeur, c'est l'un des principaux points clés de l'audit des comptes bancaires.

La formation [Risque de crédit et IFRS 9](/formations/risque-de-credit-ifrs-9) détaille le calcul de l'ECL sur des cas chiffrés, les critères de passage en stage 2 et la lecture des annexes. Le lien avec les exigences de fonds propres est approfondi dans la formation [Bâle III / CRR3 : solvabilité et fonds propres](/formations/bale-3-crr3-solvabilite).`,
      },
    ],
    faq: [
      {
        q: "IFRS 9 s'applique-t-elle à toutes les banques françaises ?",
        a: "Elle s'applique aux comptes consolidés établis en normes IFRS, donc aux groupes bancaires cotés ou qui ont choisi ce référentiel. Les comptes sociaux restent établis selon les normes comptables françaises, avec leurs propres règles de dépréciation.",
      },
      {
        q: "Une exposition peut-elle revenir du stage 2 au stage 1 ?",
        a: "Oui. Si le risque de crédit s'améliore et que la dégradation significative n'est plus constatée, l'exposition revient en stage 1 et la provision repasse à un horizon de 12 mois. Les banques appliquent souvent des périodes probatoires avant ce retour.",
      },
      {
        q: "Quelle différence entre défaut prudentiel et stage 3 ?",
        a: "Les deux notions sont distinctes mais, en pratique, les banques les alignent le plus souvent : une exposition en défaut au sens prudentiel est généralement classée en stage 3. Cet alignement est recommandé par les superviseurs pour assurer la cohérence des informations.",
      },
    ],
    courseSlugs: ["risque-de-credit-ifrs-9", "bale-3-crr3-solvabilite"],
    related: ["crr3-finalisation-bale-3", "risque-climatique-banque"],
    sources: [
      { label: "Règlement (UE) 2016/2067 adoptant IFRS 9 — EUR-Lex", url: EURLEX("reg/2016/2067") },
      { label: "IFRS Foundation", url: "https://www.ifrs.org" },
      { label: "Autorité bancaire européenne (EBA)", url: "https://www.eba.europa.eu" },
    ],
  },

  /* ═══════════════════════════════ AMLR / AMLA ═══════════════════════════════ */
  {
    slug: "amlr-amla-reforme-lcb-ft",
    domain: "conformite",
    title: "AMLR et AMLA : la réforme européenne de la LCB-FT",
    metaTitle: "AMLR et AMLA : la réforme européenne de la LCB-FT",
    metaDescription:
      "AMLR applicable le 10 juillet 2027, AMLA et supervision directe dès 2028 : ce que le paquet européen LCB-FT change pour les banques et la conformité.",
    excerpt:
      "Un règlement d'application directe, une sixième directive et une autorité européenne : le paquet LCB-FT adopté en 2024 transforme la lutte contre le blanchiment. Calendrier et impacts.",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    readingMin: 9,
    keyTakeaways: [
      "Le règlement AMLR (UE) 2024/1624 s'appliquera à partir du 10 juillet 2027 : les règles de vigilance deviennent identiques dans toute l'Union.",
      "La directive (UE) 2024/1640 (AMLD6) doit être transposée au plus tard le 10 juillet 2027 ; elle traite de la supervision, des cellules de renseignement financier et des registres.",
      "L'AMLA, établie à Francfort, supervisera directement une quarantaine de groupes transfrontières à partir du 1er janvier 2028.",
      "En France, Tracfin reste le destinataire des déclarations de soupçon et l'ACPR le superviseur des banques.",
    ],
    sections: [
      {
        id: "paquet",
        title: "Un paquet en trois textes",
        body: `Jusqu'ici, la [LCB-FT](/ressources/glossaire#lcb-ft) européenne reposait sur des directives successives, transposées différemment par chaque État membre. Les divergences d'application et plusieurs affaires de blanchiment d'ampleur ont conduit l'Union à adopter en 2024 un paquet législatif complet :

| Texte | Objet | Échéance clé |
| --- | --- | --- |
| Règlement (UE) 2024/1624 ([AMLR](/ressources/glossaire#amlr)) | Règles applicables aux entités assujetties | Application à partir du 10 juillet 2027 |
| Directive (UE) 2024/1640 (AMLD6) | Supervision nationale, cellules de renseignement financier, registres | Transposition au plus tard le 10 juillet 2027 |
| Règlement (UE) 2024/1620 ([AMLA](/ressources/glossaire#amla)) | Création de l'autorité européenne | Supervision directe à partir du 1er janvier 2028 |

Le passage d'une directive à un règlement est décisif : les obligations de vigilance seront désormais d'application directe et identiques dans les 27 États membres, sous réserve des normes techniques élaborées par l'AMLA.`,
      },
      {
        id: "amlr",
        title: "Ce que change l'AMLR pour les établissements",
        body: `L'AMLR reprend l'architecture connue de l'approche par les risques, mais en harmonise et en précise le contenu :

- **Vigilance à l'égard de la clientèle** ([KYC](/ressources/glossaire#kyc)) : informations d'identification harmonisées, règles communes de vérification, fréquence de mise à jour proportionnée au risque.
- **Bénéficiaires effectifs** : définition harmonisée du [bénéficiaire effectif](/ressources/glossaire#beneficiaire-effectif), avec un seuil de détention et la prise en compte du contrôle par d'autres moyens, ainsi que des règles plus précises pour les structures complexes.
- **Vigilance renforcée** : mesures spécifiques pour les pays tiers à haut risque, les [personnes politiquement exposées](/ressources/glossaire#ppe) et certaines relations de correspondance.
- **Organisation interne** : évaluation des risques à l'échelle de l'entité, politiques et procédures, fonction de conformité identifiée au sein de la direction, application à l'échelle du groupe.
- **Paiements en espèces** : plafond européen de 10 000 euros pour les paiements en espèces dans le cadre d'activités commerciales, les États pouvant maintenir des plafonds plus bas.

Le champ s'étend aussi à de nouveaux secteurs, en particulier les prestataires de services sur crypto-actifs.`,
      },
      {
        id: "amla",
        title: "L'AMLA : une autorité européenne au sommet du dispositif",
        body: `Établie à Francfort, l'AMLA a deux missions principales. D'une part, elle produit les normes techniques et orientations qui préciseront l'AMLR, et coordonne les superviseurs nationaux ainsi que les cellules de renseignement financier. D'autre part, elle exercera une **supervision directe** d'environ quarante groupes et entités du secteur financier.

Ces entités seront choisies parmi les établissements de crédit et institutions financières actifs dans au moins six États membres, au regard de leur profil de risque. Le premier processus de sélection débutera le **1er juillet 2027** et la supervision directe commencera le **1er janvier 2028**. La liste sera réexaminée périodiquement.

Pour les autres établissements, la supervision reste nationale, assurée en France par l'ACPR pour les banques, mais selon une méthodologie convergente pilotée par l'AMLA.`,
      },
      {
        id: "france",
        title: "Et en France : Tracfin, l'ACPR et la déclaration de soupçon",
        body: `La réforme ne modifie pas les fondamentaux du dispositif français. [Tracfin](/ressources/glossaire#tracfin) demeure la cellule de renseignement financier destinataire des [déclarations de soupçon](/ressources/glossaire#declaration-soupcon), et l'ACPR contrôle les dispositifs LCB-FT des établissements de crédit, des établissements de paiement et des assureurs. Le respect des mesures de [gel des avoirs](/ressources/glossaire#gel-des-avoirs) reste une obligation distincte, d'application immédiate et sans approche par les risques.

Le Code monétaire et financier devra néanmoins être profondément remanié : les dispositions qui transposaient les directives antérieures seront remplacées par l'application directe du règlement européen, et la transposition de la sixième directive viendra adapter l'organisation de la supervision et des registres.

Pour les équipes conformité, l'enjeu immédiat est l'analyse d'écart entre les procédures actuelles et l'AMLR : données KYC, bénéficiaires effectifs, politiques de groupe, contrôles et outils de surveillance des opérations.`,
      },
      {
        id: "preparer",
        title: "Se préparer à l'échéance de 2027",
        body: `Les établissements les plus avancés ont engagé leurs travaux selon une séquence classique : cartographie des exigences, analyse d'écart, plan de remédiation, mise à jour des systèmes d'information et formation des équipes. Plusieurs points demandent une anticipation particulière :

- la **remédiation du stock de dossiers clients**, qui devra être mis à niveau selon les nouvelles exigences ;
- la **qualité des données** sur les bénéficiaires effectifs et les structures de détention ;
- la **gouvernance**, avec la responsabilité d'un membre de la direction et l'indépendance de la fonction de conformité ;
- pour les grands groupes transfrontières, la perspective d'une **supervision par l'AMLA**, qui suppose une documentation homogène dans tout le groupe.

La formation [LCB-FT : KYC, vigilance et Tracfin](/formations/lcb-ft-kyc-tracfin) couvre ces obligations sur des cas pratiques, et la formation [Sanctions internationales, embargos et gel des avoirs](/formations/sanctions-embargos-gel-avoirs) complète le volet du filtrage.`,
      },
    ],
    faq: [
      {
        q: "L'AMLR remplace-t-il les règles françaises actuelles ?",
        a: "Pour l'essentiel des obligations des entités assujetties, oui : à partir du 10 juillet 2027, le règlement s'applique directement. Les dispositions nationales restent pertinentes pour l'organisation de la supervision, les sanctions et les sujets laissés aux États membres par le règlement ou la sixième directive.",
      },
      {
        q: "Ma banque sera-t-elle supervisée par l'AMLA ?",
        a: "Seule une quarantaine de groupes et d'entités, actifs dans au moins six États membres et présentant un profil de risque élevé, seront sélectionnés pour une supervision directe à partir de 2028. Les autres établissements restent supervisés par leur autorité nationale.",
      },
      {
        q: "La déclaration de soupçon change-t-elle avec la réforme ?",
        a: "Le principe demeure : l'entité déclare à la cellule de renseignement financier les opérations suspectes et ne doit pas en informer le client. Le règlement harmonise le cadre au niveau européen ; en France, la déclaration continue d'être adressée à Tracfin.",
      },
    ],
    courseSlugs: ["lcb-ft-kyc-tracfin", "sanctions-embargos-gel-avoirs"],
    related: ["dora-resilience-operationnelle-numerique", "crr3-finalisation-bale-3"],
    sources: [
      { label: "Règlement (UE) 2024/1624 (AMLR) — EUR-Lex", url: EURLEX("reg/2024/1624") },
      { label: "Directive (UE) 2024/1640 (AMLD6) — EUR-Lex", url: EURLEX("dir/2024/1640") },
      { label: "Règlement (UE) 2024/1620 (AMLA) — EUR-Lex", url: EURLEX("reg/2024/1620") },
      { label: "Tracfin", url: "https://www.economie.gouv.fr/tracfin" },
      { label: "Autorité de contrôle prudentiel et de résolution (ACPR)", url: "https://acpr.banque-france.fr" },
    ],
  },

  /* ═══════════════════════════════ CSRD ═══════════════════════════════ */
  {
    slug: "csrd-omnibus-reporting-durabilite",
    domain: "rse",
    title: "CSRD après l'Omnibus : qui doit publier un rapport de durabilité ?",
    metaTitle: "CSRD et Omnibus I : nouveau périmètre et calendrier",
    metaDescription:
      "CSRD après la directive Omnibus I (UE) 2026/470 : seuils de 1 000 salariés et 450 M€, calendrier, double matérialité et conséquences pour les banques.",
    excerpt:
      "La directive Omnibus I, publiée le 26 février 2026, a resserré le champ de la CSRD. Nouveaux seuils, calendrier, ESRS simplifiées : ce qu'il faut retenir, en particulier pour les banques.",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    readingMin: 8,
    keyTakeaways: [
      "La CSRD (directive (UE) 2022/2464) a été profondément modifiée par la directive Omnibus I (UE) 2026/470, publiée le 26 février 2026.",
      "À partir de l'exercice 2027, seules les entreprises dépassant à la fois 1 000 salariés et 450 millions d'euros de chiffre d'affaires net sont soumises à l'obligation.",
      "La double matérialité reste le principe structurant du rapport de durabilité.",
      "Pour les banques, la réduction du périmètre diminue les données publiées par leurs clients, ce qui complique la mesure de leurs propres risques ESG.",
    ],
    sections: [
      {
        id: "rappel",
        title: "La CSRD en bref",
        body: `La directive (UE) 2022/2464, dite [CSRD](/ressources/glossaire#csrd) (*Corporate Sustainability Reporting Directive*), a remplacé l'ancienne déclaration de performance extra-financière par un rapport de durabilité intégré au rapport de gestion, établi selon des normes européennes ([ESRS](/ressources/glossaire#esrs)) et soumis à une vérification par un tiers.

Son principe structurant est la [double matérialité](/ressources/glossaire#double-materialite) : l'entreprise publie les enjeux de durabilité importants au regard de ses impacts sur l'environnement et les personnes, et au regard de leurs effets sur sa performance financière.

Le calendrier initial prévoyait une entrée progressive par vagues, en commençant par les grandes entités d'intérêt public déjà soumises à l'ancienne directive. Les premiers rapports ont ainsi été publiés en 2025, au titre de l'exercice 2024.`,
      },
      {
        id: "omnibus",
        title: "Stop-the-clock puis Omnibus I : le périmètre resserré",
        body: `Dans le cadre de son programme de simplification, l'Union a d'abord adopté la directive (UE) 2025/794, dite *stop-the-clock*, qui a reporté de deux ans les obligations des deuxième et troisième vagues d'entreprises.

La directive [Omnibus I](/ressources/glossaire#omnibus-i), directive (UE) 2026/470, a ensuite été publiée au Journal officiel le **26 février 2026**. Elle modifie durablement le champ :

| Point | Après Omnibus I |
| --- | --- |
| Seuils (à partir de l'exercice 2027) | Plus de 1 000 salariés **et** plus de 450 millions d'euros de chiffre d'affaires net |
| Groupes de pays tiers | Plus de 450 millions d'euros de chiffre d'affaires dans l'Union et une filiale ou succursale européenne dépassant 200 millions d'euros |
| Exercices 2025 et 2026 | Possibilité pour les États d'exempter les entreprises de la première vague sous les nouveaux seuils |
| Transposition | Au plus tard le 19 mars 2027 |

Le texte allège également le devoir de vigilance (CSDDD) et limite les informations que les entreprises soumises peuvent exiger de leurs partenaires de plus petite taille dans la chaîne de valeur.`,
      },
      {
        id: "esrs",
        title: "Des normes ESRS en cours de simplification",
        body: `Parallèlement à la réduction du périmètre, les normes ESRS font l'objet d'une révision visant à réduire le nombre de points de données, à clarifier l'analyse de double matérialité et à améliorer l'articulation avec les normes internationales. Les normes révisées sont adoptées par actes délégués de la Commission, sur la base des travaux de l'EFRAG.

Pour les entreprises concernées, la logique reste la même : analyse de double matérialité documentée, définition des sujets matériels, collecte des données sur la chaîne de valeur, contrôle interne de l'information de durabilité et préparation de l'assurance par un tiers.

Les entreprises qui sortent du champ obligatoire peuvent continuer à publier de façon volontaire, notamment pour répondre aux demandes de leurs banques et investisseurs. Une norme volontaire simplifiée pour les PME sert de référence à ces échanges.`,
      },
      {
        id: "banques",
        title: "Ce que cela change pour les banques",
        body: `Les grands groupes bancaires restent dans le champ de la CSRD et publient leur propre rapport de durabilité. Mais l'effet le plus important est indirect : **les banques utilisent les informations publiées par leurs clients** pour mesurer leurs expositions aux risques climatiques et environnementaux, calculer leur [Green Asset Ratio](/ressources/glossaire#gar) et piloter leurs [plans de transition](/ressources/glossaire#plan-transition).

La réduction du nombre d'entreprises publiant des données normalisées oblige les banques à recourir davantage à des questionnaires clients, à des données sectorielles ou à des estimations. Or les attentes prudentielles ne diminuent pas : les orientations de l'EBA sur la gestion des risques ESG s'appliquent depuis le 11 janvier 2026 aux grands établissements, et la BCE continue de suivre la manière dont les banques intègrent ces risques.

Les fonctions risques, finance et RSE doivent donc construire une stratégie de données robuste, documenter leurs approximations et en expliquer les limites.`,
      },
      {
        id: "suite",
        title: "Les prochaines étapes",
        body: `D'ici à l'échéance de transposition du 19 mars 2027, chaque État membre doit adapter son droit national ; en France, le Code de commerce sera modifié en conséquence. Les entreprises concernées doivent vérifier précisément leur situation au regard des seuils, notamment au niveau des groupes, et suivre l'adoption des ESRS révisées.

Pour les professionnels de la banque, la CSRD est devenue une compétence transversale : elle conditionne la qualité des données ESG, la publication de l'établissement et le dialogue avec les entreprises clientes.

La formation [Finance durable : CSRD, SFDR et taxonomie](/formations/finance-durable-csrd-sfdr-taxonomie) présente ces textes et leurs interactions, et la formation [Risques climatiques et ESG en banque](/formations/risques-climatiques-esg-banque) en tire les conséquences pour la gestion des risques.`,
      },
    ],
    faq: [
      {
        q: "Une PME est-elle encore concernée par la CSRD ?",
        a: "Non, pas directement : après la directive Omnibus I, l'obligation vise les entreprises dépassant à la fois 1 000 salariés et 450 millions d'euros de chiffre d'affaires net. Une PME peut toutefois recevoir des demandes d'information de ses clients ou de ses banques, encadrées par une norme volontaire simplifiée.",
      },
      {
        q: "La double matérialité est-elle supprimée ?",
        a: "Non. Elle reste le principe structurant du rapport de durabilité. La simplification porte surtout sur le périmètre des entreprises concernées et sur le nombre de points de données exigés par les ESRS.",
      },
      {
        q: "Les entreprises qui ont déjà publié un rapport doivent-elles continuer ?",
        a: "Cela dépend de leur taille au regard des nouveaux seuils et des choix de transposition de leur État membre : pour les exercices 2025 et 2026, les États peuvent exempter les entreprises de la première vague qui se situent sous les nouveaux seuils.",
      },
    ],
    courseSlugs: ["finance-durable-csrd-sfdr-taxonomie", "risques-climatiques-esg-banque"],
    related: ["taxonomie-verte-europeenne", "sfdr-article-8-article-9", "risque-climatique-banque"],
    sources: [
      { label: "Directive (UE) 2022/2464 (CSRD) — EUR-Lex", url: EURLEX("dir/2022/2464") },
      { label: "Directive (UE) 2026/470 (Omnibus I) — EUR-Lex", url: EURLEX("dir/2026/470") },
      { label: "Autorité des marchés financiers (AMF)", url: "https://www.amf-france.org" },
    ],
  },

  /* ═══════════════════════════════ SFDR ═══════════════════════════════ */
  {
    slug: "sfdr-article-8-article-9",
    domain: "rse",
    title: "SFDR : articles 6, 8 et 9, et la révision en cours",
    metaTitle: "SFDR : fonds article 8, article 9 et révision SFDR 2.0",
    metaDescription:
      "SFDR expliqué : produits article 6, 8 et 9, principales incidences négatives, rôle du conseiller bancaire et projet de révision SFDR 2.0 en négociation.",
    excerpt:
      "Le règlement SFDR a imposé la transparence sur la durabilité des produits financiers. Comment lire la classification article 8 / article 9, et ce que prévoit la révision en cours de négociation.",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    readingMin: 8,
    keyTakeaways: [
      "SFDR (règlement (UE) 2019/2088) est un règlement de transparence, pas un label, même si ses articles 8 et 9 sont utilisés comme tels.",
      "L'article 8 vise les produits promouvant des caractéristiques environnementales ou sociales, l'article 9 ceux ayant un objectif d'investissement durable.",
      "La Commission a proposé en novembre 2025 une révision qui remplacerait cette logique par trois catégories de produits.",
      "Cette révision est en cours de négociation entre le Parlement européen et le Conseil ; elle n'est pas adoptée.",
    ],
    sections: [
      {
        id: "objet",
        title: "Un règlement de transparence",
        body: `Le règlement (UE) 2019/2088, dit [SFDR](/ressources/glossaire#sfdr) (*Sustainable Finance Disclosure Regulation*), s'applique depuis mars 2021 aux acteurs des marchés financiers (sociétés de gestion, assureurs, établissements fournissant de la gestion de portefeuille) et aux conseillers financiers, dont les banques.

Il impose des informations à deux niveaux :

- **au niveau de l'entité** : politique d'intégration des risques de durabilité, prise en compte des [principales incidences négatives](/ressources/glossaire#pai) des décisions d'investissement, politique de rémunération ;
- **au niveau du produit** : informations précontractuelles, sur le site internet et dans les rapports périodiques, selon des modèles normalisés.

SFDR n'a pas été conçu comme un système de classement. C'est pourtant ainsi que le marché l'a utilisé, en distinguant les fonds « article 8 » et « article 9 ».`,
      },
      {
        id: "articles",
        title: "Articles 6, 8 et 9 : la grille de lecture actuelle",
        body: `| Catégorie | Définition | Lecture pour l'investisseur |
| --- | --- | --- |
| Article 6 | Produit qui explique comment les risques de durabilité sont intégrés, ou pourquoi ils ne le sont pas | Aucune promesse de durabilité |
| Article 8 | Produit qui promeut des caractéristiques environnementales ou sociales, sous réserve de bonnes pratiques de gouvernance des émetteurs | Démarche ESG, d'intensité très variable |
| Article 9 | Produit qui a pour objectif l'investissement durable | Engagement le plus exigeant |

La notion d'« investissement durable » (contribution à un objectif environnemental ou social, absence de préjudice important, bonne gouvernance) laisse aux acteurs une marge d'interprétation importante. Il en a résulté une forte hétérogénéité entre produits d'une même catégorie et plusieurs vagues de reclassements. Les autorités européennes ont par ailleurs encadré l'usage de termes ESG dans le nom des fonds.`,
      },
      {
        id: "banque",
        title: "Le rôle de la banque dans la distribution",
        body: `Pour une banque, SFDR se combine avec MIF 2. Depuis août 2022, l'[évaluation de l'adéquation](/ressources/glossaire#adequation) doit intégrer les **préférences en matière de durabilité** du client : part minimale d'alignement sur la [taxonomie](/ressources/glossaire#taxonomie-verte), part minimale d'investissements durables au sens de SFDR, prise en compte des principales incidences négatives.

Le conseiller doit donc recueillir ces préférences de manière neutre, comprendre les informations publiées par les sociétés de gestion et proposer des produits cohérents. Une présentation trompeuse du caractère durable d'un produit expose l'établissement à un risque d'écoblanchiment, scruté par l'AMF et l'ACPR dans le cadre de leurs contrôles des pratiques commerciales.

La gouvernance produit, la formation des conseillers et la documentation du parcours client sont les principaux points de contrôle.`,
      },
      {
        id: "revision",
        title: "SFDR 2.0 : une révision en négociation",
        body: `Constatant les limites du dispositif, la Commission européenne a présenté en **novembre 2025** une proposition de révision, souvent appelée « SFDR 2.0 ». Elle remplacerait la logique des articles 8 et 9 par **trois catégories de produits** facultatives, assorties de critères minimaux :

- une catégorie **« Transition »**, pour les produits investissant dans des entreprises ou projets engagés dans une trajectoire de transition crédible ;
- une catégorie **« ESG Basics »**, pour les produits intégrant des approches ESG sans relever des deux autres catégories ;
- une catégorie **« Sustainable »**, pour les produits investissant majoritairement dans des actifs durables.

Le Conseil a adopté son mandat de négociation en juin 2026 et les négociations interinstitutionnelles avec le Parlement européen se sont engagées à l'automne 2026. Les critères précis de chaque catégorie, les exclusions et le traitement de certains fonds réservés aux professionnels restent débattus. **Le texte n'est pas adopté** : le cadre actuel continue de s'appliquer, et la mise en œuvre d'un nouveau régime nécessitera une période de transition.`,
      },
      {
        id: "retenir",
        title: "Ce qu'il faut retenir",
        body: `Pour les équipes de conformité et de distribution, deux horizons coexistent. À court terme, le cadre actuel s'applique pleinement : informations précontractuelles et périodiques, recueil des préférences de durabilité, prévention de l'écoblanchiment. À moyen terme, la révision changera la manière dont les produits sont catégorisés et présentés aux clients, ce qui imposera de revoir la gouvernance produit et les outils de conseil.

Dans les deux cas, la compétence clé est la même : savoir lire la documentation d'un produit, identifier ce qu'elle promet réellement et le traduire de manière exacte pour le client.

Pour approfondir, la formation [Finance durable : CSRD, SFDR et taxonomie](/formations/finance-durable-csrd-sfdr-taxonomie) présente l'articulation de ces textes, et la formation [Protection de la clientèle, MIF 2 et abus de marché](/formations/protection-clientele-mif2-abus-de-marche) traite le recueil des préférences de durabilité dans le conseil.`,
      },
    ],
    faq: [
      {
        q: "Un fonds article 9 est-il forcément plus vert qu'un fonds article 8 ?",
        a: "Pas nécessairement. L'article 9 implique un objectif d'investissement durable, donc un engagement plus exigeant sur le papier, mais les définitions laissent une marge d'interprétation. Il faut lire la documentation du produit : objectifs, méthodes, part d'investissements durables et d'alignement taxonomique.",
      },
      {
        q: "La révision de SFDR est-elle applicable ?",
        a: "Non. La proposition de la Commission de novembre 2025 est en cours de négociation entre le Parlement européen et le Conseil. Tant qu'un texte n'est pas adopté et publié au Journal officiel, le cadre actuel s'applique.",
      },
      {
        q: "Une banque est-elle concernée par SFDR si elle ne gère pas de fonds ?",
        a: "Oui, en tant que conseiller financier lorsqu'elle fournit du conseil en investissement, et en tant qu'acteur des marchés financiers si elle fournit de la gestion de portefeuille. Ses obligations se combinent avec celles de MIF 2 sur les préférences de durabilité.",
      },
    ],
    courseSlugs: ["finance-durable-csrd-sfdr-taxonomie", "protection-clientele-mif2-abus-de-marche"],
    related: ["taxonomie-verte-europeenne", "csrd-omnibus-reporting-durabilite"],
    sources: [
      { label: "Règlement (UE) 2019/2088 (SFDR) — EUR-Lex", url: EURLEX("reg/2019/2088") },
      { label: "Autorité des marchés financiers (AMF)", url: "https://www.amf-france.org" },
      { label: "Autorité de contrôle prudentiel et de résolution (ACPR)", url: "https://acpr.banque-france.fr" },
    ],
  },

  /* ═══════════════════════════════ Taxonomie ═══════════════════════════════ */
  {
    slug: "taxonomie-verte-europeenne",
    domain: "rse",
    title: "La taxonomie verte européenne : critères, alignement et Green Asset Ratio",
    metaTitle: "Taxonomie verte européenne : critères et Green Asset Ratio",
    metaDescription:
      "Taxonomie européenne (règlement 2020/852) : six objectifs, contribution substantielle, DNSH, garanties minimales, alignement et GAR des banques.",
    excerpt:
      "La taxonomie définit ce qu'est une activité économique durable sur le plan environnemental. Ses trois conditions d'alignement et la manière dont les banques en rendent compte avec le Green Asset Ratio.",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    readingMin: 8,
    keyTakeaways: [
      "La taxonomie (règlement (UE) 2020/852) est un système de classification des activités durables sur le plan environnemental.",
      "Une activité est alignée si elle contribue substantiellement à l'un des six objectifs, ne cause pas de préjudice important aux autres et respecte des garanties minimales.",
      "Il faut distinguer l'éligibilité (l'activité figure dans les actes délégués) de l'alignement (elle respecte les critères).",
      "Les établissements de crédit publient un Green Asset Ratio, dont la lecture exige de comprendre le dénominateur.",
    ],
    sections: [
      {
        id: "definition",
        title: "Un langage commun pour la finance durable",
        body: `Adoptée par le règlement (UE) 2020/852, la [taxonomie verte](/ressources/glossaire#taxonomie-verte) vise à donner aux entreprises, aux investisseurs et aux banques une définition commune de ce qui est durable sur le plan environnemental, afin d'orienter les capitaux et de limiter l'écoblanchiment.

Elle repose sur **six objectifs environnementaux** :

1. l'atténuation du changement climatique ;
2. l'adaptation au changement climatique ;
3. l'utilisation durable et la protection des ressources aquatiques et marines ;
4. la transition vers une économie circulaire ;
5. la prévention et la réduction de la pollution ;
6. la protection et la restauration de la biodiversité et des écosystèmes.

Les activités couvertes et leurs critères techniques sont précisés par des actes délégués de la Commission, régulièrement complétés.`,
      },
      {
        id: "conditions",
        title: "Les trois conditions de l'alignement",
        body: `Une activité économique est considérée comme durable, c'est-à-dire **alignée**, lorsqu'elle remplit cumulativement trois conditions :

- **Contribution substantielle** à au moins un des six objectifs, appréciée au regard de critères d'examen technique propres à chaque activité (par exemple un seuil d'émissions pour la production d'énergie ou une performance énergétique pour un bâtiment).
- **Absence de préjudice important** ([DNSH](/ressources/glossaire#dnsh)) aux cinq autres objectifs.
- **Respect de [garanties minimales](/ressources/glossaire#garanties-minimales)** sociales et de gouvernance, en référence aux principes directeurs de l'OCDE et des Nations unies.

Il faut distinguer l'**éligibilité**, qui signifie seulement que l'activité est décrite dans les actes délégués, de l'**alignement**, qui suppose la vérification effective des critères. Une part élevée d'activités éligibles ne dit rien de la performance environnementale réelle.`,
      },
      {
        id: "gar",
        title: "Le Green Asset Ratio des banques",
        body: `L'article 8 du règlement impose aux entreprises soumises au reporting de durabilité de publier la part de leur activité alignée. Pour les établissements de crédit, l'indicateur principal est le [Green Asset Ratio](/ressources/glossaire#gar) (GAR) : la part des actifs couverts qui finance des activités alignées.

Sa lecture appelle de la prudence. Le numérateur ne peut retenir que les expositions pour lesquelles l'alignement est démontré, ce qui suppose des données publiées par les contreparties ou collectées auprès d'elles. Le dénominateur, lui, comprend des expositions sur des entreprises qui ne publient pas ces informations. Le ratio est donc structurellement bas et peu comparable d'une banque à l'autre selon la composition de leur bilan.

La réduction du champ de la [CSRD](/ressources/csrd-omnibus-reporting-durabilite) accentue cette difficulté, puisque moins d'entreprises publieront des données taxonomiques normalisées.`,
      },
      {
        id: "simplification",
        title: "Une simplification engagée",
        body: `Dans le cadre du programme de simplification européen, la Commission a adopté en 2025 des aménagements des obligations de publication au titre de la taxonomie : allègement des modèles de déclaration, introduction de seuils de matérialité et ajustements des indicateurs propres aux établissements financiers. D'autres travaux portent sur la lisibilité des critères techniques.

Ces évolutions ne modifient pas la logique fondamentale du dispositif. Elles visent à réduire la charge déclarative et à concentrer l'effort sur les activités significatives.

Au-delà de la publication, la taxonomie sert de référence pour d'autres textes : la norme européenne d'obligations vertes, les préférences de durabilité recueillies dans le conseil en investissement, ou encore certains critères des produits relevant de [SFDR](/ressources/sfdr-article-8-article-9).`,
      },
      {
        id: "usage",
        title: "Utiliser la taxonomie dans le métier bancaire",
        body: `Pour une banque, la taxonomie est à la fois une contrainte de publication et un outil commercial. Elle permet de structurer une offre de financement de la transition (rénovation énergétique, mobilité bas carbone, énergies renouvelables), de documenter le caractère vert d'un crédit et de dialoguer avec les entreprises clientes sur leurs plans d'investissement.

Elle suppose cependant une collecte de données rigoureuse au moment de l'octroi : description de l'actif financé, preuves du respect des critères techniques, vérification des critères DNSH. Sans ces éléments, une exposition ne peut pas être déclarée alignée, même si le projet est vertueux.

La formation [Finance durable : CSRD, SFDR et taxonomie](/formations/finance-durable-csrd-sfdr-taxonomie) détaille la méthode d'analyse d'alignement et le calcul du GAR sur des exemples. Pour l'intégration dans la gestion des risques, voir la formation [Risques climatiques et ESG en banque](/formations/risques-climatiques-esg-banque).`,
      },
    ],
    faq: [
      {
        q: "Une activité éligible est-elle une activité verte ?",
        a: "Non. L'éligibilité signifie seulement que l'activité figure dans les actes délégués. Elle n'est considérée comme durable qu'une fois alignée, c'est-à-dire après vérification de la contribution substantielle, de l'absence de préjudice important et des garanties minimales.",
      },
      {
        q: "Pourquoi le Green Asset Ratio des banques est-il souvent faible ?",
        a: "Parce que le numérateur ne retient que les expositions dont l'alignement est démontré, alors que le dénominateur inclut des expositions sur des contreparties qui ne publient pas de données taxonomiques. Le ratio reflète autant la disponibilité des données que la composition réelle du portefeuille.",
      },
      {
        q: "La taxonomie couvre-t-elle les objectifs sociaux ?",
        a: "Non. La taxonomie européenne en vigueur ne porte que sur des objectifs environnementaux. Les dimensions sociales n'y figurent qu'au travers des garanties minimales.",
      },
    ],
    courseSlugs: ["finance-durable-csrd-sfdr-taxonomie", "risques-climatiques-esg-banque"],
    related: ["csrd-omnibus-reporting-durabilite", "sfdr-article-8-article-9", "risque-climatique-banque"],
    sources: [
      { label: "Règlement (UE) 2020/852 (Taxonomie) — EUR-Lex", url: EURLEX("reg/2020/852") },
      { label: "Autorité bancaire européenne (EBA)", url: "https://www.eba.europa.eu" },
      { label: "Autorité des marchés financiers (AMF)", url: "https://www.amf-france.org" },
    ],
  },

  /* ═══════════════════════════════ Risque climatique ═══════════════════════════════ */
  {
    slug: "risque-climatique-banque",
    domain: "rse",
    title: "Le risque climatique en banque : de l'identification au pilotage",
    metaTitle: "Risque climatique en banque : attentes BCE et EBA",
    metaDescription:
      "Risques physiques et de transition, canaux de transmission, attentes de la BCE, orientations ESG de l'EBA depuis 2026 et plans de transition.",
    excerpt:
      "Le risque climatique n'est pas une nouvelle famille de risques mais un facteur qui aggrave les risques existants. Comment les banques l'identifient, le mesurent et le pilotent sous le regard des superviseurs.",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    readingMin: 9,
    keyTakeaways: [
      "Le risque climatique se décompose en risque physique et risque de transition, qui se transmettent aux risques de crédit, de marché, de liquidité et opérationnel.",
      "La BCE a publié dès novembre 2020 un guide fixant ses attentes en matière de risques climatiques et environnementaux, et a déjà recouru à des astreintes envers des banques en retard.",
      "Les orientations de l'EBA sur la gestion des risques ESG s'appliquent depuis le 11 janvier 2026, au plus tard le 11 janvier 2027 pour les petits établissements non complexes.",
      "La CRD impose désormais aux banques des plans assortis d'objectifs quantifiables pour traiter les risques ESG.",
    ],
    sections: [
      {
        id: "typologie",
        title: "Risque physique, risque de transition",
        body: `Les superviseurs distinguent deux sources de risque :

- le [risque physique](/ressources/glossaire#risque-physique), lié aux effets matériels du changement climatique : événements aigus (inondations, tempêtes, sécheresses) et évolutions chroniques (hausse des températures, montée du niveau de la mer, stress hydrique) ;
- le [risque de transition](/ressources/glossaire#risque-transition), lié à l'ajustement vers une économie bas carbone : nouvelles réglementations, tarification du carbone, ruptures technologiques, évolution des préférences des consommateurs et des investisseurs.

La dégradation de l'environnement au sens large (perte de biodiversité, pollution, raréfaction de l'eau) relève de la même logique : on parle de risques climatiques et environnementaux. Ces facteurs ne constituent pas une nouvelle catégorie de risques bancaires ; ils **aggravent les risques existants**.`,
      },
      {
        id: "transmission",
        title: "Les canaux de transmission aux risques bancaires",
        body: `L'analyse consiste à relier chaque facteur climatique aux risques traditionnels :

| Risque bancaire | Exemple de transmission |
| --- | --- |
| Crédit | Baisse de la valeur des garanties immobilières en zone inondable ; dégradation de la rentabilité d'un emprunteur d'un secteur fortement émetteur |
| Marché | Réévaluation brutale des titres d'entreprises exposées à la transition |
| Liquidité | Tirages massifs sur les lignes de crédit après une catastrophe naturelle |
| Opérationnel | Indisponibilité de sites ou de centres de données lors d'un événement extrême |
| Réputation et juridique | Contentieux ou perte de confiance liés à des engagements climatiques non tenus |

Cette cartographie, appelée matérialité des risques ESG, est le point de départ de l'intégration du climat dans l'appétit pour le risque, l'[ICAAP](/ressources/glossaire#icaap), le processus d'octroi et le provisionnement [IFRS 9](/ressources/ifrs-9-provisionnement-pertes-attendues).`,
      },
      {
        id: "attentes",
        title: "Les attentes des superviseurs",
        body: `La BCE a publié en **novembre 2020** son guide relatif aux risques liés au climat et à l'environnement, qui décline ses attentes en matière de stratégie, de gouvernance, de gestion des risques et de publication. Après plusieurs revues thématiques et un stress test climatique, elle a fixé aux banques qu'elle supervise des échéances pour se conformer pleinement à ces attentes, et a déjà recouru à des **astreintes** à l'égard d'établissements en retard.

Le cadre est désormais aussi réglementaire. La directive CRD, telle que modifiée par CRD6, impose aux établissements d'intégrer les risques ESG dans leurs stratégies et processus, et d'établir des [plans](/ressources/glossaire#plan-transition) assortis d'objectifs quantifiables pour traiter les risques découlant de la transition (article 76, paragraphe 2). Les orientations de l'EBA sur la gestion des risques ESG (EBA/GL/2025/01) précisent ces exigences ; elles s'appliquent depuis le **11 janvier 2026**, et au plus tard le 11 janvier 2027 pour les petits établissements non complexes.`,
      },
      {
        id: "mesure",
        title: "Mesurer : données, indicateurs et scénarios",
        body: `La mesure du risque climatique se heurte d'abord à un problème de données : localisation précise des actifs, performance énergétique des biens immobiliers, émissions des contreparties, plans de transition des entreprises clientes. Les banques combinent données publiées, questionnaires clients, bases sectorielles et estimations, en documentant leurs approximations.

Plusieurs familles d'outils sont utilisées :

- des **indicateurs d'exposition** : concentration sectorielle, intensité carbone des portefeuilles, part des garanties situées en zones à risque ;
- des **analyses de scénarios** et des [stress tests climatiques](/ressources/glossaire#stress-test-climatique), souvent fondés sur les [scénarios du NGFS](/ressources/glossaire#scenarios-ngfs), sur des horizons longs ;
- des **trajectoires sectorielles** utilisées pour fixer et suivre des objectifs de décarbonation des portefeuilles.

Les résultats alimentent les publications au titre du Pilier 3 ESG et du rapport de durabilité.`,
      },
      {
        id: "integrer",
        title: "Intégrer le climat dans les décisions",
        body: `L'enjeu n'est plus de produire des analyses ponctuelles mais d'intégrer le climat dans les décisions courantes : politiques sectorielles, critères d'octroi, tarification, limites de concentration, revue des garanties, provisionnement. La gouvernance doit être claire : responsabilité de l'organe de direction, rôle de la fonction risques, contrôle de la deuxième ligne et revue par l'audit interne.

Les superviseurs examinent la cohérence d'ensemble : une banque qui affiche des objectifs climatiques ambitieux mais ne les traduit pas dans ses processus d'octroi s'expose à un risque prudentiel et réputationnel.

La formation [Risques climatiques et ESG en banque](/formations/risques-climatiques-esg-banque) traite ces sujets de bout en bout, de la matérialité aux plans de transition. Les textes de publication qui fournissent les données (CSRD, taxonomie, SFDR) sont présentés dans la formation [Finance durable : CSRD, SFDR et taxonomie](/formations/finance-durable-csrd-sfdr-taxonomie).`,
      },
    ],
    faq: [
      {
        q: "Le risque climatique est-il une nouvelle catégorie de risque ?",
        a: "Non. Les superviseurs le considèrent comme un facteur de risque qui se transmet aux catégories existantes : crédit, marché, liquidité, opérationnel, réputation. C'est pourquoi il doit être intégré dans les dispositifs déjà en place plutôt que traité à part.",
      },
      {
        q: "Les orientations de l'EBA sur les risques ESG s'appliquent-elles à toutes les banques ?",
        a: "Oui, de manière proportionnée. Elles s'appliquent depuis le 11 janvier 2026, et au plus tard à partir du 11 janvier 2027 pour les petits établissements non complexes.",
      },
      {
        q: "Qu'est-ce qu'un stress test climatique ?",
        a: "C'est une analyse de l'effet de scénarios climatiques, physiques et de transition, sur les portefeuilles d'une banque. Il porte généralement sur des horizons plus longs que les stress tests classiques et sert surtout à identifier les vulnérabilités et à éclairer la stratégie.",
      },
    ],
    courseSlugs: ["risques-climatiques-esg-banque", "finance-durable-csrd-sfdr-taxonomie"],
    related: ["taxonomie-verte-europeenne", "csrd-omnibus-reporting-durabilite", "ifrs-9-provisionnement-pertes-attendues"],
    sources: [
      { label: "Supervision bancaire de la BCE", url: "https://www.bankingsupervision.europa.eu" },
      { label: "Autorité bancaire européenne (EBA)", url: "https://www.eba.europa.eu" },
      { label: "Autorité de contrôle prudentiel et de résolution (ACPR)", url: "https://acpr.banque-france.fr" },
    ],
  },
];

export const getArticle = (slug: string) => ARTICLES.find((a) => a.slug === slug);
export const articlesForDomain = (d: CourseDomain) => ARTICLES.filter((a) => a.domain === d);
