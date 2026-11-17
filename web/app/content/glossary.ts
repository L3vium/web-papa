/**
 * Glossaire de la réglementation et des risques bancaires — /ressources/glossaire.
 * Définitions volontairement courtes et intemporelles ; les dates citées ont été vérifiées en novembre 2026.
 * Chaque terme peut renvoyer vers un article de fond (articleSlug) et/ou une formation (courseSlug).
 */
import type { CourseDomain } from "@shared/models";

export interface GlossaryTerm {
  /** Ancre kebab-case (/ressources/glossaire#id). */
  id: string;
  term: string;
  /** Sigle développé. */
  expansion?: string;
  /** 1 à 3 phrases, texte brut. */
  definition: string;
  domain: CourseDomain;
  articleSlug?: string;
  courseSlug?: string;
}

const TERMS: GlossaryTerm[] = [
  /* ───────────── Risques bancaires ───────────── */
  {
    id: "alm",
    term: "ALM",
    expansion: "Asset and Liability Management (gestion actif-passif)",
    definition:
      "Fonction qui pilote les risques structurels du bilan bancaire : liquidité, taux d'intérêt du portefeuille bancaire et change structurel. Elle encadre la transformation d'échéances et propose au comité ALCO les décisions de refinancement et de couverture.",
    domain: "risques",
    courseSlug: "risques-de-marche-liquidite",
  },
  {
    id: "asf-rsf",
    term: "ASF / RSF",
    expansion: "Available Stable Funding / Required Stable Funding",
    definition:
      "Numérateur et dénominateur du ratio NSFR. Le financement stable disponible pondère les passifs selon leur stabilité à un an ; le financement stable requis pondère les actifs selon leur liquidité et leur échéance.",
    domain: "risques",
    articleSlug: "ratio-nsfr-financement-stable",
    courseSlug: "risques-de-marche-liquidite",
  },
  {
    id: "cet1",
    term: "CET1",
    expansion: "Common Equity Tier 1 (fonds propres de base de catégorie 1)",
    definition:
      "Fonds propres de la meilleure qualité : capital social, primes, réserves et résultats mis en réserve, après déductions prudentielles. Le ratio CET1 rapporte ces fonds propres aux actifs pondérés des risques.",
    domain: "risques",
    articleSlug: "crr3-finalisation-bale-3",
    courseSlug: "bale-3-crr3-solvabilite",
  },
  {
    id: "coussins-fonds-propres",
    term: "Coussins de fonds propres",
    definition:
      "Exigences de CET1 qui s'ajoutent aux minimums de Pilier 1 et de Pilier 2 : coussin de conservation, coussin contracyclique, coussins pour établissements systémiques et coussin pour le risque systémique. Leur non-respect restreint les distributions (dividendes, rémunérations variables, coupons AT1).",
    domain: "risques",
    courseSlug: "bale-3-crr3-solvabilite",
  },
  {
    id: "crr",
    term: "CRR / CRD",
    expansion: "Capital Requirements Regulation / Capital Requirements Directive",
    definition:
      "Socle européen de la réglementation prudentielle bancaire issu des accords de Bâle. Le règlement CRR, d'application directe, fixe les exigences de fonds propres, de liquidité et de publication ; la directive CRD encadre l'agrément, la gouvernance, le Pilier 2 et les coussins.",
    domain: "risques",
    articleSlug: "crr3-finalisation-bale-3",
    courseSlug: "bale-3-crr3-solvabilite",
  },
  {
    id: "dora",
    term: "DORA",
    expansion: "Digital Operational Resilience Act",
    definition:
      "Règlement (UE) 2022/2554 sur la résilience opérationnelle numérique du secteur financier, applicable depuis le 17 janvier 2025. Il harmonise la gestion du risque lié aux technologies de l'information et de la communication, la déclaration des incidents, les tests de résilience et la maîtrise des prestataires tiers.",
    domain: "risques",
    articleSlug: "dora-resilience-operationnelle-numerique",
    courseSlug: "risque-operationnel-dora",
  },
  {
    id: "ead",
    term: "EAD",
    expansion: "Exposure at Default (exposition en cas de défaut)",
    definition:
      "Montant de l'exposition au moment du défaut, incluant la part attendue des engagements hors bilan qui seront tirés d'ici là. C'est l'un des trois paramètres du calcul de la perte attendue.",
    domain: "risques",
    articleSlug: "ifrs-9-provisionnement-pertes-attendues",
    courseSlug: "risque-de-credit-ifrs-9",
  },
  {
    id: "ecl",
    term: "ECL",
    expansion: "Expected Credit Loss (pertes de crédit attendues)",
    definition:
      "Montant de provision exigé par IFRS 9 : moyenne pondérée par les probabilités des pertes de crédit, actualisée et fondée sur des informations prospectives. Il est mesuré à 12 mois ou sur la durée de vie selon le stage de l'exposition.",
    domain: "risques",
    articleSlug: "ifrs-9-provisionnement-pertes-attendues",
    courseSlug: "risque-de-credit-ifrs-9",
  },
  {
    id: "expected-shortfall",
    term: "Expected shortfall",
    expansion: "Perte moyenne au-delà de la VaR",
    definition:
      "Moyenne des pertes observées au-delà d'un quantile donné de la distribution. Contrairement à la VaR, elle mesure la sévérité des pertes extrêmes ; c'est la mesure retenue par la refonte du risque de marché (FRTB).",
    domain: "risques",
    courseSlug: "risques-de-marche-liquidite",
  },
  {
    id: "frtb",
    term: "FRTB",
    expansion: "Fundamental Review of the Trading Book",
    definition:
      "Refonte bâloise du calcul des exigences de fonds propres au titre du risque de marché (frontière portefeuille bancaire / de négociation, nouvelles approches standard et modèles internes). Dans l'Union européenne, l'application de ces exigences a été reportée au 1er janvier 2027.",
    domain: "risques",
    articleSlug: "crr3-finalisation-bale-3",
    courseSlug: "risques-de-marche-liquidite",
  },
  {
    id: "hqla",
    term: "HQLA",
    expansion: "High Quality Liquid Assets (actifs liquides de haute qualité)",
    definition:
      "Actifs mobilisables sans perte de valeur significative en période de tension : réserves en banque centrale, certains titres souverains (niveau 1), puis actifs de niveaux 2A et 2B soumis à décotes et plafonds. Ils constituent le numérateur du LCR.",
    domain: "risques",
    articleSlug: "ratio-lcr-liquidite-court-terme",
    courseSlug: "risques-de-marche-liquidite",
  },
  {
    id: "icaap",
    term: "ICAAP",
    expansion: "Internal Capital Adequacy Assessment Process",
    definition:
      "Processus interne par lequel la banque évalue l'adéquation de son capital à l'ensemble de ses risques, y compris ceux non couverts par le Pilier 1, dans une perspective normative et économique. Il est revu par le superviseur dans le cadre du SREP.",
    domain: "risques",
    courseSlug: "bale-3-crr3-solvabilite",
  },
  {
    id: "incident-tic-majeur",
    term: "Incident majeur lié aux TIC",
    definition:
      "Incident lié aux technologies de l'information et de la communication qui dépasse les seuils de classification fixés en application de DORA (clients touchés, durée, données, impact économique, services critiques). Il doit être notifié à l'autorité compétente selon un calendrier de rapports initial, intermédiaire et final.",
    domain: "risques",
    articleSlug: "dora-resilience-operationnelle-numerique",
    courseSlug: "risque-operationnel-dora",
  },
  {
    id: "irrbb",
    term: "IRRBB",
    expansion: "Interest Rate Risk in the Banking Book",
    definition:
      "Risque de taux d'intérêt du portefeuille bancaire : effet d'une variation des taux sur la valeur économique des fonds propres et sur la marge nette d'intérêt. Il est encadré par des tests prudentiels de valeur aberrante (outlier tests).",
    domain: "risques",
    courseSlug: "risques-de-marche-liquidite",
  },
  {
    id: "lcr",
    term: "LCR",
    expansion: "Liquidity Coverage Ratio (ratio de liquidité à court terme)",
    definition:
      "Rapport entre le stock d'actifs liquides de haute qualité et les sorties nettes de trésorerie sur 30 jours calendaires de stress. Le minimum réglementaire est de 100 %.",
    domain: "risques",
    articleSlug: "ratio-lcr-liquidite-court-terme",
    courseSlug: "risques-de-marche-liquidite",
  },
  {
    id: "lgd",
    term: "LGD",
    expansion: "Loss Given Default (perte en cas de défaut)",
    definition:
      "Part de l'exposition qui ne sera pas récupérée en cas de défaut, après prise en compte des garanties, des sûretés et des coûts de recouvrement. Elle s'exprime en pourcentage de l'EAD.",
    domain: "risques",
    articleSlug: "ifrs-9-provisionnement-pertes-attendues",
    courseSlug: "risque-de-credit-ifrs-9",
  },
  {
    id: "nsfr",
    term: "NSFR",
    expansion: "Net Stable Funding Ratio (ratio de financement stable net)",
    definition:
      "Rapport entre le financement stable disponible et le financement stable requis sur un horizon d'un an. Le minimum de 100 % s'applique dans l'Union européenne depuis juin 2021 (CRR2).",
    domain: "risques",
    articleSlug: "ratio-nsfr-financement-stable",
    courseSlug: "risques-de-marche-liquidite",
  },
  {
    id: "output-floor",
    term: "Output floor",
    expansion: "Plancher de fonds propres",
    definition:
      "Plancher qui empêche les actifs pondérés calculés par modèles internes de descendre sous un pourcentage des actifs pondérés en approche standard. Dans l'Union européenne, il monte de 50 % en 2025 à 72,5 % à partir de 2030.",
    domain: "risques",
    articleSlug: "crr3-finalisation-bale-3",
    courseSlug: "bale-3-crr3-solvabilite",
  },
  {
    id: "pd",
    term: "PD",
    expansion: "Probability of Default (probabilité de défaut)",
    definition:
      "Probabilité qu'une contrepartie fasse défaut sur un horizon donné, généralement un an pour les besoins prudentiels. En IFRS 9, elle est estimée à 12 mois ou sur la durée de vie et intègre des scénarios macroéconomiques.",
    domain: "risques",
    articleSlug: "ifrs-9-provisionnement-pertes-attendues",
    courseSlug: "risque-de-credit-ifrs-9",
  },
  {
    id: "pilier-2",
    term: "Pilier 2",
    definition:
      "Volet de surveillance prudentielle de Bâle : le superviseur évalue les risques propres à chaque banque et peut exiger des fonds propres supplémentaires (P2R), assortis d'une recommandation (P2G) que la banque est censée respecter.",
    domain: "risques",
    courseSlug: "bale-3-crr3-solvabilite",
  },
  {
    id: "pilier-3",
    term: "Pilier 3",
    definition:
      "Volet de discipline de marché : les banques publient selon des formats normalisés leurs fonds propres, leurs risques, leur liquidité et, de plus en plus, leurs expositions aux risques ESG.",
    domain: "risques",
    courseSlug: "bale-3-crr3-solvabilite",
  },
  {
    id: "prestataire-tic-critique",
    term: "Prestataire tiers critique de services TIC",
    definition:
      "Fournisseur de services technologiques désigné comme critique pour le secteur financier européen au titre de DORA. Il est soumis à une surveillance directe exercée par une autorité européenne de supervision désignée comme superviseur principal.",
    domain: "risques",
    articleSlug: "dora-resilience-operationnelle-numerique",
    courseSlug: "risque-operationnel-dora",
  },
  {
    id: "registre-information",
    term: "Registre d'information",
    definition:
      "Inventaire, exigé par DORA, de tous les accords contractuels portant sur des services TIC fournis par des tiers, avec les fonctions qu'ils soutiennent. Il est transmis aux autorités compétentes et alimente la désignation des prestataires critiques.",
    domain: "risques",
    articleSlug: "dora-resilience-operationnelle-numerique",
    courseSlug: "risque-operationnel-dora",
  },
  {
    id: "risque-operationnel",
    term: "Risque opérationnel",
    definition:
      "Risque de pertes résultant de l'inadéquation ou de la défaillance de processus internes, de personnes et de systèmes, ou d'événements extérieurs, y compris le risque juridique. Le risque lié aux TIC en est une composante désormais encadrée par DORA.",
    domain: "risques",
    courseSlug: "risque-operationnel-dora",
  },
  {
    id: "rwa",
    term: "RWA",
    expansion: "Risk-Weighted Assets (actifs pondérés des risques)",
    definition:
      "Expositions pondérées selon leur risque de crédit, de marché, opérationnel et d'ajustement de l'évaluation de crédit. Ils forment le dénominateur des ratios de solvabilité (CET1, Tier 1, total capital).",
    domain: "risques",
    articleSlug: "crr3-finalisation-bale-3",
    courseSlug: "bale-3-crr3-solvabilite",
  },
  {
    id: "sicr",
    term: "SICR",
    expansion: "Significant Increase in Credit Risk",
    definition:
      "Augmentation significative du risque de crédit depuis la comptabilisation initiale, qui fait passer une exposition du stage 1 au stage 2 d'IFRS 9. Un retard de plus de 30 jours en constitue une présomption réfutable.",
    domain: "risques",
    articleSlug: "ifrs-9-provisionnement-pertes-attendues",
    courseSlug: "risque-de-credit-ifrs-9",
  },
  {
    id: "srep",
    term: "SREP",
    expansion: "Supervisory Review and Evaluation Process",
    definition:
      "Évaluation annuelle par le superviseur du modèle d'affaires, de la gouvernance, des risques, du capital et de la liquidité d'une banque. Elle débouche sur les exigences de Pilier 2 et, le cas échéant, sur des mesures qualitatives.",
    domain: "risques",
    courseSlug: "bale-3-crr3-solvabilite",
  },
  {
    id: "stages-ifrs-9",
    term: "Stages IFRS 9",
    definition:
      "Classement des expositions en trois catégories : stage 1 (pas de dégradation significative, perte attendue à 12 mois), stage 2 (dégradation significative, perte attendue sur la durée de vie) et stage 3 (actif déprécié, perte attendue sur la durée de vie et intérêts calculés sur la valeur nette).",
    domain: "risques",
    articleSlug: "ifrs-9-provisionnement-pertes-attendues",
    courseSlug: "risque-de-credit-ifrs-9",
  },
  {
    id: "tlpt",
    term: "TLPT",
    expansion: "Threat-Led Penetration Testing",
    definition:
      "Test d'intrusion fondé sur la menace, mené sur les systèmes de production qui soutiennent les fonctions critiques. DORA l'impose au moins tous les trois ans aux entités financières désignées par les autorités.",
    domain: "risques",
    articleSlug: "dora-resilience-operationnelle-numerique",
    courseSlug: "risque-operationnel-dora",
  },
  {
    id: "var",
    term: "VaR",
    expansion: "Value at Risk",
    definition:
      "Perte maximale qu'un portefeuille ne devrait pas dépasser sur un horizon et avec un niveau de confiance donnés, par exemple à 99 % sur 10 jours. Elle ne dit rien de l'ampleur des pertes au-delà de ce seuil.",
    domain: "risques",
    courseSlug: "risques-de-marche-liquidite",
  },

  /* ───────────── Conformité ───────────── */
  {
    id: "abus-de-marche",
    term: "Abus de marché (MAR)",
    expansion: "Market Abuse Regulation — Règlement (UE) n° 596/2014",
    definition:
      "Ensemble des comportements interdits par le règlement européen sur les abus de marché : opérations d'initié, divulgation illicite d'informations privilégiées et manipulation de marché. Les établissements doivent détecter et déclarer les ordres et transactions suspects.",
    domain: "conformite",
    courseSlug: "protection-clientele-mif2-abus-de-marche",
  },
  {
    id: "adequation",
    term: "Évaluation de l'adéquation",
    definition:
      "Obligation MIF 2 de vérifier, avant tout conseil en investissement ou toute gestion de portefeuille, que l'opération correspond aux connaissances, à l'expérience, à la situation financière, aux objectifs et aux préférences en matière de durabilité du client.",
    domain: "conformite",
    courseSlug: "protection-clientele-mif2-abus-de-marche",
  },
  {
    id: "amla",
    term: "AMLA",
    expansion: "Anti-Money Laundering Authority",
    definition:
      "Autorité européenne de lutte contre le blanchiment de capitaux et le financement du terrorisme, instituée par le règlement (UE) 2024/1620 et établie à Francfort. Elle supervisera directement une quarantaine de groupes transfrontières à partir du 1er janvier 2028.",
    domain: "conformite",
    articleSlug: "amlr-amla-reforme-lcb-ft",
    courseSlug: "lcb-ft-kyc-tracfin",
  },
  {
    id: "amlr",
    term: "AMLR",
    expansion: "Anti-Money Laundering Regulation — Règlement (UE) 2024/1624",
    definition:
      "Règlement européen d'application directe qui fixe un corpus unique de règles LCB-FT pour les entités assujetties : vigilance à l'égard de la clientèle, bénéficiaires effectifs, contrôle interne, déclarations. Il s'applique à partir du 10 juillet 2027.",
    domain: "conformite",
    articleSlug: "amlr-amla-reforme-lcb-ft",
    courseSlug: "lcb-ft-kyc-tracfin",
  },
  {
    id: "beneficiaire-effectif",
    term: "Bénéficiaire effectif",
    definition:
      "Personne physique qui, en dernier lieu, possède ou contrôle le client, directement ou indirectement, notamment au-delà d'un seuil de détention du capital ou des droits de vote, ou par tout autre moyen de contrôle. Son identification et la vérification de son identité sont au cœur de la vigilance.",
    domain: "conformite",
    articleSlug: "amlr-amla-reforme-lcb-ft",
    courseSlug: "lcb-ft-kyc-tracfin",
  },
  {
    id: "declaration-soupcon",
    term: "Déclaration de soupçon",
    definition:
      "Déclaration adressée à Tracfin par une entité assujettie lorsqu'elle sait, soupçonne ou a de bonnes raisons de soupçonner qu'une opération porte sur des fonds provenant d'une infraction punie d'une peine de prison supérieure à un an ou participe au financement du terrorisme (article L. 561-15 du Code monétaire et financier). Son existence est confidentielle.",
    domain: "conformite",
    articleSlug: "amlr-amla-reforme-lcb-ft",
    courseSlug: "lcb-ft-kyc-tracfin",
  },
  {
    id: "gel-des-avoirs",
    term: "Gel des avoirs",
    definition:
      "Mesure restrictive qui interdit tout mouvement, transfert ou utilisation des fonds et ressources économiques appartenant à des personnes ou entités désignées, et toute mise à disposition de fonds à leur profit. En France, les mesures applicables sont recensées dans le registre national des gels tenu par la direction générale du Trésor.",
    domain: "conformite",
    courseSlug: "sanctions-embargos-gel-avoirs",
  },
  {
    id: "information-privilegiee",
    term: "Information privilégiée",
    definition:
      "Information précise, non publique, concernant directement ou indirectement un émetteur ou un instrument financier, et qui serait susceptible d'influencer sensiblement le cours si elle était rendue publique. Sa détention impose l'abstention et sa circulation doit être tracée (listes d'initiés).",
    domain: "conformite",
    courseSlug: "protection-clientele-mif2-abus-de-marche",
  },
  {
    id: "kyc",
    term: "KYC",
    expansion: "Know Your Customer (connaissance du client)",
    definition:
      "Ensemble des diligences d'identification, de vérification d'identité et de connaissance de la relation d'affaires (objet, nature, origine des fonds) menées à l'entrée en relation puis tout au long de celle-ci, avec une intensité proportionnée au risque.",
    domain: "conformite",
    articleSlug: "amlr-amla-reforme-lcb-ft",
    courseSlug: "lcb-ft-kyc-tracfin",
  },
  {
    id: "lcb-ft",
    term: "LCB-FT",
    expansion: "Lutte contre le blanchiment de capitaux et le financement du terrorisme",
    definition:
      "Dispositif réglementaire imposant aux établissements financiers une approche par les risques : classification des risques, vigilance à l'égard de la clientèle, surveillance des opérations, déclaration de soupçon et respect des mesures de gel des avoirs.",
    domain: "conformite",
    articleSlug: "amlr-amla-reforme-lcb-ft",
    courseSlug: "lcb-ft-kyc-tracfin",
  },
  {
    id: "mesures-restrictives",
    term: "Mesures restrictives",
    definition:
      "Sanctions économiques et financières adoptées par l'Union européenne, l'ONU ou les États : gels d'avoirs, embargos, restrictions sectorielles, interdictions d'exportation. Leur respect suppose un filtrage des clients et des opérations ainsi qu'une analyse des structures de contournement.",
    domain: "conformite",
    courseSlug: "sanctions-embargos-gel-avoirs",
  },
  {
    id: "mif-2",
    term: "MIF 2",
    expansion: "Directive 2014/65/UE concernant les marchés d'instruments financiers",
    definition:
      "Cadre européen des services d'investissement : catégorisation des clients, évaluation de l'adéquation et du caractère approprié, gouvernance des produits, transparence des coûts, gestion des conflits d'intérêts et règles sur les rémunérations.",
    domain: "conformite",
    courseSlug: "protection-clientele-mif2-abus-de-marche",
  },
  {
    id: "ppe",
    term: "PPE",
    expansion: "Personne politiquement exposée",
    definition:
      "Personne qui exerce ou a exercé une fonction publique importante, ainsi que les membres de sa famille et ses proches associés. L'entrée et le maintien en relation d'affaires avec une PPE appellent des mesures de vigilance renforcée et l'accord d'un membre de la direction.",
    domain: "conformite",
    courseSlug: "lcb-ft-kyc-tracfin",
  },
  {
    id: "tracfin",
    term: "Tracfin",
    expansion: "Traitement du renseignement et action contre les circuits financiers clandestins",
    definition:
      "Cellule de renseignement financier française, rattachée aux ministères économiques et financiers. Elle reçoit et analyse les déclarations de soupçon et peut transmettre ses informations à l'autorité judiciaire et aux services partenaires.",
    domain: "conformite",
    articleSlug: "amlr-amla-reforme-lcb-ft",
    courseSlug: "lcb-ft-kyc-tracfin",
  },
  {
    id: "vigilance-renforcee",
    term: "Vigilance renforcée",
    definition:
      "Mesures complémentaires appliquées aux situations à risque élevé : PPE, pays tiers à haut risque, opérations complexes ou inhabituelles. Elles portent notamment sur l'origine des fonds et du patrimoine, l'approbation hiérarchique et un suivi plus fréquent de la relation.",
    domain: "conformite",
    courseSlug: "lcb-ft-kyc-tracfin",
  },

  /* ───────────── RSE & finance durable ───────────── */
  {
    id: "csrd",
    term: "CSRD",
    expansion: "Corporate Sustainability Reporting Directive — Directive (UE) 2022/2464",
    definition:
      "Directive européenne sur la publication d'informations en matière de durabilité, fondée sur les normes ESRS et la double matérialité. Depuis la directive Omnibus I, l'obligation vise, à partir de l'exercice 2027, les entreprises dépassant à la fois 1 000 salariés et 450 millions d'euros de chiffre d'affaires net.",
    domain: "rse",
    articleSlug: "csrd-omnibus-reporting-durabilite",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
  },
  {
    id: "dnsh",
    term: "DNSH",
    expansion: "Do No Significant Harm (absence de préjudice important)",
    definition:
      "Condition de la taxonomie européenne : une activité qui contribue substantiellement à un objectif environnemental ne doit causer de préjudice important à aucun des cinq autres objectifs.",
    domain: "rse",
    articleSlug: "taxonomie-verte-europeenne",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
  },
  {
    id: "double-materialite",
    term: "Double matérialité",
    definition:
      "Principe de la CSRD selon lequel une entreprise publie les sujets de durabilité importants soit par leurs impacts sur les personnes et l'environnement (matérialité d'impact), soit par leurs effets sur sa situation financière (matérialité financière), soit les deux.",
    domain: "rse",
    articleSlug: "csrd-omnibus-reporting-durabilite",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
  },
  {
    id: "esrs",
    term: "ESRS",
    expansion: "European Sustainability Reporting Standards",
    definition:
      "Normes européennes d'information en matière de durabilité adoptées par actes délégués de la Commission sur la base des travaux de l'EFRAG. Elles structurent le rapport de durabilité en normes transversales et thématiques (environnement, social, gouvernance).",
    domain: "rse",
    articleSlug: "csrd-omnibus-reporting-durabilite",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
  },
  {
    id: "gar",
    term: "GAR",
    expansion: "Green Asset Ratio",
    definition:
      "Indicateur publié par les établissements de crédit au titre de l'article 8 du règlement Taxonomie : part de leurs actifs couverts qui finance des activités alignées sur la taxonomie européenne.",
    domain: "rse",
    articleSlug: "taxonomie-verte-europeenne",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
  },
  {
    id: "garanties-minimales",
    term: "Garanties minimales",
    definition:
      "Troisième condition d'alignement de la taxonomie : l'entreprise qui exerce l'activité doit appliquer des procédures conformes aux principes directeurs de l'OCDE et des Nations unies en matière d'entreprises et de droits de l'homme.",
    domain: "rse",
    articleSlug: "taxonomie-verte-europeenne",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
  },
  {
    id: "omnibus-i",
    term: "Omnibus I",
    expansion: "Directive (UE) 2026/470",
    definition:
      "Directive de simplification publiée au Journal officiel de l'Union européenne le 26 février 2026, qui réduit le champ de la CSRD et allège le devoir de vigilance (CSDDD). Les États membres doivent transposer les modifications de la CSRD au plus tard le 19 mars 2027.",
    domain: "rse",
    articleSlug: "csrd-omnibus-reporting-durabilite",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
  },
  {
    id: "pai",
    term: "PAI",
    expansion: "Principal Adverse Impacts (principales incidences négatives)",
    definition:
      "Indicateurs SFDR mesurant les effets négatifs des décisions d'investissement sur les facteurs de durabilité : émissions de gaz à effet de serre, biodiversité, eau, déchets, questions sociales et de gouvernance.",
    domain: "rse",
    articleSlug: "sfdr-article-8-article-9",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
  },
  {
    id: "plan-transition",
    term: "Plan de transition",
    definition:
      "Document qui décrit les objectifs, les étapes et les moyens par lesquels une entité aligne son modèle d'affaires sur la transition vers une économie neutre en carbone. Pour les banques, la CRD (article 76, paragraphe 2) exige des plans assortis d'objectifs quantifiables pour traiter les risques ESG.",
    domain: "rse",
    articleSlug: "risque-climatique-banque",
    courseSlug: "risques-climatiques-esg-banque",
  },
  {
    id: "risque-physique",
    term: "Risque physique",
    definition:
      "Risque de pertes lié aux effets matériels du changement climatique et de la dégradation de l'environnement : événements aigus (inondations, tempêtes, vagues de chaleur) ou évolutions chroniques (hausse des températures, montée des eaux, stress hydrique).",
    domain: "rse",
    articleSlug: "risque-climatique-banque",
    courseSlug: "risques-climatiques-esg-banque",
  },
  {
    id: "risque-transition",
    term: "Risque de transition",
    definition:
      "Risque de pertes résultant de l'ajustement vers une économie bas carbone : évolution des politiques publiques, des technologies, des préférences des marchés et de la réputation. Il affecte en particulier les secteurs fortement émetteurs et les actifs susceptibles d'être dépréciés.",
    domain: "rse",
    articleSlug: "risque-climatique-banque",
    courseSlug: "risques-climatiques-esg-banque",
  },
  {
    id: "scenarios-ngfs",
    term: "Scénarios NGFS",
    expansion: "Network for Greening the Financial System",
    definition:
      "Scénarios climatiques de référence élaborés par le réseau des banques centrales et superviseurs pour le verdissement du système financier (transition ordonnée, désordonnée, monde réchauffé). Ils servent de base à de nombreux exercices de stress test climatique.",
    domain: "rse",
    articleSlug: "risque-climatique-banque",
    courseSlug: "risques-climatiques-esg-banque",
  },
  {
    id: "sfdr",
    term: "SFDR",
    expansion: "Sustainable Finance Disclosure Regulation — Règlement (UE) 2019/2088",
    definition:
      "Règlement européen sur la publication d'informations en matière de durabilité dans le secteur des services financiers. Il distingue notamment les produits promouvant des caractéristiques environnementales ou sociales (article 8) et ceux ayant un objectif d'investissement durable (article 9) ; sa révision est en cours de négociation.",
    domain: "rse",
    articleSlug: "sfdr-article-8-article-9",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
  },
  {
    id: "stress-test-climatique",
    term: "Stress test climatique",
    definition:
      "Exercice qui projette l'effet de scénarios climatiques (physiques et de transition) sur les portefeuilles d'une banque, généralement sur des horizons plus longs que les stress tests classiques. Il éclaire la concentration des expositions et la robustesse du modèle d'affaires.",
    domain: "rse",
    articleSlug: "risque-climatique-banque",
    courseSlug: "risques-climatiques-esg-banque",
  },
  {
    id: "taxonomie-verte",
    term: "Taxonomie verte",
    expansion: "Règlement (UE) 2020/852",
    definition:
      "Système européen de classification des activités économiques durables sur le plan environnemental. Une activité est alignée si elle contribue substantiellement à l'un des six objectifs environnementaux, ne cause de préjudice important à aucun autre et respecte des garanties minimales.",
    domain: "rse",
    articleSlug: "taxonomie-verte-europeenne",
    courseSlug: "finance-durable-csrd-sfdr-taxonomie",
  },
];

export const GLOSSARY: GlossaryTerm[] = [...TERMS].sort((a, b) => a.term.localeCompare(b.term, "fr"));
