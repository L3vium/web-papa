/**
 * Données de démonstration pour les ÉMULATEURS Firebase (jamais la production).
 *
 *   npm run seed               → catalogue, quiz, produits (prix Stripe fictifs), forum, comptes de démo
 *   npm run seed -- --stripe   → crée en plus de vrais produits/prix Stripe en MODE TEST
 *                                (STRIPE_SECRET_KEY=sk_test_… requis ; les clés sk_live_ sont refusées)
 *
 * Prérequis : émulateurs démarrés (auth, firestore[, storage, functions]) sur le projet demo-papa.
 * Idempotent : peut être relancé sans dupliquer les données (identifiants fixes, écritures en merge).
 */
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { COURSES } from "../shared/src/catalog";
import { toKeywords } from "../shared/src/api";
import type { QuizQuestion } from "../shared/src/models";
import { DEMO_CUES, DEMO_DECK_SLIDES } from "./demo-deck";

/** Mot de passe commun aux comptes de démo — ÉMULATEUR UNIQUEMENT. */
const DEV_PASSWORD = "Demo-Finance-2026!";

const PROJECT_ID = "demo-papa";

/* ───────────────────────────── Garde-fous ───────────────────────────── */

function fail(msg: string): never {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  fail("GOOGLE_APPLICATION_CREDENTIALS est défini : le seed refuse de s'exécuter (risque d'écrire en production).");
}
process.env.FIRESTORE_EMULATOR_HOST ||= "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= "127.0.0.1:9099";
process.env.FIREBASE_STORAGE_EMULATOR_HOST ||= "127.0.0.1:9199";
process.env.GCLOUD_PROJECT = PROJECT_ID;

const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\]):\d{2,5}$/;
for (const v of ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST", "FIREBASE_STORAGE_EMULATOR_HOST"]) {
  if (!LOCAL_HOST.test(process.env[v] ?? "")) fail(`${v}=${process.env[v]} ne pointe pas vers un émulateur local.`);
}

async function ping(name: string, hostVar: string) {
  try {
    await fetch(`http://${process.env[hostVar]}/`, { signal: AbortSignal.timeout(3000) });
  } catch {
    fail(`L'émulateur ${name} ne répond pas sur ${process.env[hostVar]}. Lancez d'abord : npm run dev (ou firebase emulators:start).`);
  }
}
await ping("Firestore", "FIRESTORE_EMULATOR_HOST");
await ping("Auth", "FIREBASE_AUTH_EMULATOR_HOST");

const withStripe = process.argv.includes("--stripe");
if (withStripe) {
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  if (!key) fail("--stripe nécessite STRIPE_SECRET_KEY (clé de TEST sk_test_…).");
  if (!key.startsWith("sk_test_") && !key.startsWith("rk_test_")) fail("Seules les clés Stripe de TEST (sk_test_…) sont acceptées.");
}

initializeApp({ projectId: PROJECT_ID, storageBucket: `${PROJECT_ID}.appspot.com` });
const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });
const auth = getAuth();

const now = Date.now();
const daysAgo = (d: number, h = 0) => Timestamp.fromMillis(now - d * 86_400_000 - h * 3_600_000);

/* ───────────────────────────── Configuration ───────────────────────────── */

await db.doc("config/site").set({ forumAccess: "paid", maintenance: false, updatedAt: FieldValue.serverTimestamp() }, { merge: true });

/* ───────────────────────────── Quiz (banque de questions) ───────────────────────────── */

interface Q {
  prompt: string;
  options: string[];
  correct: number[];
  explanation: string;
}

const QUESTION_BANK: Record<string, Q[]> = {
  fondamentaux: [
    {
      prompt: "Une entreprise a un EBE positif mais une trésorerie qui se dégrade. Quelle est l'explication la plus probable ?",
      options: ["Une hausse du BFR (stocks, créances clients)", "Une baisse des dotations aux amortissements", "Une augmentation du capital social", "Une baisse du taux d'imposition"],
      correct: [0],
      explanation: "L'EBE ne tient pas compte de la variation du BFR : si les stocks ou les créances clients augmentent, le cash ne suit pas le résultat.",
    },
    {
      prompt: "Quels éléments figurent au passif du bilan ?",
      options: ["Les capitaux propres", "Les dettes fournisseurs", "Les créances clients", "Les emprunts bancaires"],
      correct: [0, 1, 3],
      explanation: "Le passif décrit les ressources : capitaux propres et dettes (financières et d'exploitation). Les créances clients sont à l'actif.",
    },
    {
      prompt: "Un projet a une VAN positive au taux de 8 %. Que peut-on en conclure ?",
      options: ["Son TRI est supérieur à 8 %", "Il est forcément rentable dès la première année", "Il détruit de la valeur", "Son délai de récupération est inférieur à 8 ans"],
      correct: [0],
      explanation: "Une VAN positive au taux d'actualisation signifie que le TRI est supérieur à ce taux : le projet crée de la valeur.",
    },
    {
      prompt: "Le ROE (rentabilité des capitaux propres) peut augmenter grâce à l'effet de levier si…",
      options: ["La rentabilité économique est supérieure au coût de la dette", "Le coût de la dette est supérieur à la rentabilité économique", "L'entreprise n'a aucune dette", "Les dividendes augmentent"],
      correct: [0],
      explanation: "L'endettement améliore le ROE tant que l'actif rapporte plus que ce que coûte la dette (après impôt).",
    },
    {
      prompt: "Quelle opération n'a aucun impact sur le résultat mais réduit la trésorerie ?",
      options: ["Le remboursement du capital d'un emprunt", "Le paiement des intérêts d'un emprunt", "Une dotation aux amortissements", "Le versement des salaires"],
      correct: [0],
      explanation: "Le remboursement du principal est un flux de financement : il diminue la dette et le cash, sans charge au compte de résultat.",
    },
    {
      prompt: "Le free cash flow (flux de trésorerie disponible) se calcule à partir de l'EBITDA en retranchant…",
      options: ["L'impôt normatif", "La variation du BFR", "Les investissements (capex)", "Les dotations aux amortissements"],
      correct: [0, 1, 2],
      explanation: "FCF ≈ EBITDA − impôt − variation de BFR − capex. Les amortissements ne sont pas un décaissement.",
    },
  ],
  valorisation: [
    {
      prompt: "Dans un DCF, le taux d'actualisation des flux disponibles pour l'ensemble des apporteurs de capitaux est…",
      options: ["Le WACC", "Le coût des fonds propres seul", "Le taux sans risque", "Le taux d'inflation"],
      correct: [0],
      explanation: "Les flux de trésorerie disponibles (unlevered) s'actualisent au coût moyen pondéré du capital (WACC).",
    },
    {
      prompt: "Pour passer de la valeur d'entreprise (EV) à la valeur des fonds propres, on…",
      options: ["Soustrait la dette nette", "Ajoute la dette nette", "Soustrait le BFR", "Ajoute les capex"],
      correct: [0],
      explanation: "Equity value = Enterprise value − dette nette (et autres ajustements : intérêts minoritaires, provisions assimilées à de la dette…).",
    },
    {
      prompt: "Quels multiples sont des multiples de valeur d'entreprise ?",
      options: ["EV/EBITDA", "EV/CA", "PER (cours/bénéfice)", "EV/EBIT"],
      correct: [0, 1, 3],
      explanation: "Le PER rapporte la capitalisation au résultat net : c'est un multiple de fonds propres, pas de valeur d'entreprise.",
    },
    {
      prompt: "Dans un modèle financier 3 états, quelle vérification garantit la cohérence du modèle ?",
      options: ["Actif = passif à chaque période", "Le CA progresse chaque année", "L'EBITDA est positif", "La trésorerie est constante"],
      correct: [0],
      explanation: "Le bilan doit s'équilibrer à chaque période ; un « check » actif − passif = 0 est indispensable dans tout modèle.",
    },
    {
      prompt: "Une hausse du taux de croissance à l'infini (g) dans la formule de Gordon-Shapiro…",
      options: ["Augmente la valeur terminale", "Diminue la valeur terminale", "N'a aucun effet", "Diminue le WACC"],
      correct: [0],
      explanation: "VT = FCF × (1+g) / (WACC − g) : g augmente le numérateur et réduit le dénominateur, donc la valeur terminale.",
    },
    {
      prompt: "Dans un LBO, quels leviers créent de la valeur pour le fonds ?",
      options: ["Le désendettement grâce aux cash flows", "La croissance de l'EBITDA", "L'expansion du multiple de sortie", "L'augmentation des frais de transaction"],
      correct: [0, 1, 2],
      explanation: "Les trois moteurs classiques d'un LBO : deleveraging, croissance opérationnelle et multiple arbitrage.",
    },
  ],
  controle: [
    {
      prompt: "Un écart sur coût de matière se décompose classiquement en…",
      options: ["Écart sur prix et écart sur quantité", "Écart sur chiffre d'affaires et écart sur marge", "Écart de trésorerie et écart de BFR", "Écart fiscal et écart social"],
      correct: [0],
      explanation: "On isole l'effet prix (coût unitaire) et l'effet quantité (consommation) pour identifier le responsable de l'écart.",
    },
    {
      prompt: "Le seuil de rentabilité est atteint lorsque…",
      options: ["La marge sur coûts variables couvre les charges fixes", "Le chiffre d'affaires couvre les charges variables", "La trésorerie est positive", "Le résultat net est égal aux dividendes"],
      correct: [0],
      explanation: "Seuil de rentabilité = charges fixes / taux de marge sur coûts variables : à ce niveau de CA, le résultat est nul.",
    },
    {
      prompt: "Quels indicateurs ont leur place dans un tableau de bord de pilotage commercial ?",
      options: ["Taux de transformation des devis", "Panier moyen", "Délai moyen de paiement clients", "Taux d'imposition effectif"],
      correct: [0, 1, 2],
      explanation: "Le taux d'imposition est un indicateur financier de groupe, rarement actionnable par une équipe commerciale.",
    },
    {
      prompt: "Un reforecast sert principalement à…",
      options: ["Réestimer l'atterrissage de l'année en cours", "Remplacer la comptabilité générale", "Calculer l'impôt sur les sociétés", "Fixer le budget de l'année suivante"],
      correct: [0],
      explanation: "Le reforecast actualise la prévision de fin d'année à partir du réalisé et des nouvelles hypothèses.",
    },
    {
      prompt: "La méthode ABC (activity-based costing) répartit les charges indirectes…",
      options: ["Selon les activités et leurs inducteurs de coûts", "Uniquement au prorata du chiffre d'affaires", "Selon l'ordre alphabétique des produits", "Selon les heures de main-d'œuvre directe uniquement"],
      correct: [0],
      explanation: "L'ABC rattache les charges aux activités puis aux produits via des inducteurs (nombre de commandes, de lots…).",
    },
    {
      prompt: "Un coût fixe se caractérise par…",
      options: ["Un montant total indépendant du volume à court terme", "Un coût unitaire constant quel que soit le volume", "Une disparition dès que l'activité baisse", "Un montant proportionnel aux ventes"],
      correct: [0],
      explanation: "Le total ne varie pas avec le volume (à capacité donnée) ; c'est son coût UNITAIRE qui baisse quand le volume augmente.",
    },
  ],
  patrimoine: [
    {
      prompt: "En France, après 8 ans de détention d'un contrat d'assurance-vie, les gains bénéficient…",
      options: ["D'un abattement annuel sur les intérêts rachetés", "D'une exonération totale de prélèvements sociaux", "D'une exonération d'impôt sur la fortune immobilière", "D'un taux d'imposition de 45 %"],
      correct: [0],
      explanation: "Après 8 ans, un abattement annuel (4 600 € / 9 200 € pour un couple) s'applique ; les prélèvements sociaux restent dus.",
    },
    {
      prompt: "Quels éléments font partie de la démarche de conseil en gestion de patrimoine ?",
      options: ["Recueillir la situation et les objectifs du client", "Évaluer son profil de risque", "Formaliser une lettre de mission et une déclaration d'adéquation", "Garantir un rendement minimal"],
      correct: [0, 1, 2],
      explanation: "Le conseiller ne peut pas garantir de rendement ; il doit en revanche connaître son client et justifier l'adéquation du conseil.",
    },
    {
      prompt: "La diversification d'un portefeuille permet surtout de réduire…",
      options: ["Le risque spécifique", "Le risque de marché (systématique)", "L'inflation", "Les frais de gestion"],
      correct: [0],
      explanation: "Le risque propre à chaque titre se dilue avec la diversification ; le risque systématique demeure.",
    },
    {
      prompt: "Le démembrement de propriété sépare…",
      options: ["L'usufruit et la nue-propriété", "Le capital et les intérêts", "L'actif et le passif", "Le revenu et la plus-value"],
      correct: [0],
      explanation: "L'usufruitier perçoit les revenus et utilise le bien ; le nu-propriétaire en récupère la pleine propriété au terme.",
    },
    {
      prompt: "Un PER (plan d'épargne retraite) individuel permet notamment…",
      options: ["De déduire les versements volontaires du revenu imposable, dans certaines limites", "De débloquer l'épargne pour l'achat de la résidence principale", "D'échapper à toute imposition à la sortie", "De garantir un capital doublé"],
      correct: [0, 1],
      explanation: "Les versements sont déductibles (dans la limite des plafonds) ; la sortie reste imposée selon les modalités choisies.",
    },
    {
      prompt: "Un client « prudent » avec un horizon de 2 ans devrait plutôt privilégier…",
      options: ["Des supports peu volatils (fonds euros, monétaire)", "100 % d'actions de petites capitalisations", "Des produits à effet de levier", "Des cryptoactifs"],
      correct: [0],
      explanation: "Horizon court et faible tolérance au risque : la priorité est la préservation du capital.",
    },
  ],
  marches: [
    {
      prompt: "Quand les taux d'intérêt montent, le prix d'une obligation à taux fixe existante…",
      options: ["Baisse", "Monte", "Reste identique", "Devient nul"],
      correct: [0],
      explanation: "Les nouveaux titres offrent un meilleur coupon : le prix des anciennes obligations baisse pour aligner leur rendement.",
    },
    {
      prompt: "La duration d'une obligation mesure…",
      options: ["La sensibilité de son prix aux variations de taux", "Sa durée restante exacte en jours", "Son risque de défaut", "Sa liquidité"],
      correct: [0],
      explanation: "La duration (modifiée) donne la variation approximative du prix pour une variation de 1 point des taux.",
    },
    {
      prompt: "Quels instruments sont des produits dérivés ?",
      options: ["Les options", "Les contrats à terme (futures)", "Les swaps de taux", "Les actions ordinaires"],
      correct: [0, 1, 2],
      explanation: "Un dérivé tire sa valeur d'un sous-jacent ; une action est un titre de propriété, pas un dérivé.",
    },
    {
      prompt: "La VaR (Value at Risk) à 99 % sur 1 jour de 1 M€ signifie que…",
      options: ["La perte ne devrait pas dépasser 1 M€ dans 99 % des jours", "La perte maximale possible est 1 M€", "Le gain moyen est de 1 M€", "Le portefeuille perdra 1 M€ un jour sur 100 exactement"],
      correct: [0],
      explanation: "La VaR est un quantile : elle ne dit rien de l'ampleur des pertes au-delà du seuil (d'où l'intérêt de l'expected shortfall).",
    },
    {
      prompt: "Le dispositif LCB-FT d'un établissement financier vise à…",
      options: ["Lutter contre le blanchiment et le financement du terrorisme", "Limiter les commissions bancaires", "Calculer les fonds propres réglementaires", "Fixer les taux directeurs"],
      correct: [0],
      explanation: "La LCB-FT impose la connaissance client (KYC), la surveillance des opérations et les déclarations de soupçon.",
    },
    {
      prompt: "Le ratio de solvabilité bancaire (Bâle III) rapporte les fonds propres…",
      options: ["Aux actifs pondérés par les risques (RWA)", "Au chiffre d'affaires", "Aux dépôts de la clientèle", "Au résultat net"],
      correct: [0],
      explanation: "Le ratio CET1 = fonds propres de base / RWA ; il doit dépasser les minimums réglementaires et coussins.",
    },
  ],
};

const THEME_BY_COURSE: Record<string, keyof typeof QUESTION_BANK> = {
  "fondamentaux-finance-entreprise": "fondamentaux",
  "audit-financier": "fondamentaux",
  "excel-modelisation-financiere": "valorisation",
  "analyse-financiere-valorisation": "valorisation",
  "fusions-acquisitions-lbo": "valorisation",
  "controle-de-gestion": "controle",
  "gestion-de-patrimoine": "patrimoine",
  "risk-management-conformite": "marches",
  "marches-financiers-trading": "marches",
  // Phase 8 — SEO : catalogue recentré sur la banque (banque de questions la plus proche en attendant des quiz dédiés).
  "risque-de-credit-ifrs-9": "marches",
  "risques-de-marche-liquidite": "marches",
  "risque-operationnel-dora": "marches",
  "bale-3-crr3-solvabilite": "marches",
  "lcb-ft-kyc-tracfin": "marches",
  "sanctions-embargos-gel-avoirs": "marches",
  "protection-clientele-mif2-abus-de-marche": "marches",
  "finance-durable-csrd-sfdr-taxonomie": "marches",
  "risques-climatiques-esg-banque": "marches",
};

function buildQuiz(courseSlug: string, quizIndex: number) {
  const bank = QUESTION_BANK[THEME_BY_COURSE[courseSlug] ?? "fondamentaux"]!;
  const start = (quizIndex * 3) % bank.length;
  const picked = [0, 1, 2].map((k) => bank[(start + k) % bank.length]!);
  const questions: QuizQuestion[] = [];
  const answers: Record<string, string[]> = {};
  const explanations: Record<string, string> = {};
  picked.forEach((q, i) => {
    const qid = `q${i + 1}`;
    const ids = ["a", "b", "c", "d", "e"];
    questions.push({
      id: qid,
      prompt: q.prompt,
      multiple: q.correct.length > 1,
      options: q.options.map((text, j) => ({ id: ids[j]!, text })),
    });
    answers[qid] = q.correct.map((j) => ids[j]!);
    explanations[qid] = q.explanation;
  });
  return { quiz: { questions, passPercent: 70 }, key: { answers, explanations } };
}

function lessonBody(courseTitle: string, moduleTitle: string, title: string, type: string): string {
  const intro = `## ${title}\n\n*Formation « ${courseTitle} » — module « ${moduleTitle} »*\n\n`;
  if (type === "text") {
    return (
      intro +
      "Cette fiche synthétise les notions clés du module. Imprimez-la ou gardez-la ouverte pendant les exercices.\n\n" +
      "### À retenir\n\n" +
      "- **Partir de l'intuition** avant la formule : que mesure l'indicateur, et pour qui ?\n" +
      "- **Vérifier la cohérence** : un chiffre isolé ne dit rien, comparez-le (historique, concurrents, budget).\n" +
      "- **Relier résultat et trésorerie** : une entreprise rentable peut manquer de cash.\n\n" +
      "### Exercice\n\n" +
      "1. Reprenez l'exemple de la vidéo précédente.\n" +
      "2. Refaites le calcul sans regarder la correction.\n" +
      "3. Rédigez en trois phrases la conclusion que vous présenteriez à un manager.\n\n" +
      "> Astuce entretien : savoir expliquer simplement une notion vaut mieux que réciter une définition.\n"
    );
  }
  return (
    intro +
    "### Objectifs de la leçon\n\n" +
    "- Comprendre la notion présentée et savoir l'expliquer avec vos mots.\n" +
    "- Savoir l'appliquer sur un cas chiffré.\n" +
    "- Identifier les pièges classiques en entretien.\n\n" +
    "### Pour aller plus loin\n\n" +
    "Posez vos questions sur le forum, rubrique **Questions sur les formations** : l'équipe et la communauté vous répondent.\n"
  );
}

/* ───────────────────────────── Catalogue ───────────────────────────── */

if (COURSES.length === 0) console.warn("⚠ shared/src/catalog.ts ne contient aucune formation : catalogue non semé.");

let lessonsSeeded = 0;
let quizzesSeeded = 0;
for (const [ci, c] of COURSES.entries()) {
  const courseRef = db.doc(`courses/${c.slug}`);
  const allLessons = c.curriculum.flatMap((m) => m.lessons);
  await courseRef.set(
    {
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      description: c.promise,
      // Phase 8 — SEO : les métiers sont retirés, le pôle (domain) et les compétences les remplacent.
      metier: "",
      domain: c.domain,
      competencies: c.competencies,
      level: c.level,
      status: "published",
      order: ci,
      lessonCount: allLessons.length,
      totalDurationSec: allLessons.reduce((n, l) => n + l.durationMin * 60, 0),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  let order = 0;
  let quizIndex = 0;
  for (const [mi, m] of c.curriculum.entries()) {
    const moduleId = `m${mi + 1}`;
    await courseRef.collection("modules").doc(moduleId).set({ title: m.module, order: mi }, { merge: true });
    for (const [li, l] of m.lessons.entries()) {
      const lessonId = `${moduleId}-l${li + 1}`;
      const lessonRef = courseRef.collection("lessons").doc(lessonId);
      const existing = await lessonRef.get();
      await lessonRef.set(
        {
          moduleId,
          title: l.title,
          order: order++,
          type: l.type,
          durationSec: l.durationMin * 60,
          freePreview: Boolean(l.freePreview),
          published: true,
          // videoId : attribué depuis /admin après encodage — jamais écrasé par un nouveau seed.
          ...(existing.exists ? {} : l.type === "video" ? { videoId: "" } : {}),
        },
        { merge: true },
      );
      await courseRef.collection("content").doc(lessonId).set({ body: lessonBody(c.title, m.module, l.title, l.type), resources: [] });
      if (l.type === "quiz") {
        const { quiz, key } = buildQuiz(c.slug, quizIndex++);
        await courseRef.collection("quizzes").doc(lessonId).set(quiz);
        await courseRef.collection("quizAnswers").doc(lessonId).set(key);
        quizzesSeeded++;
      }
      lessonsSeeded++;
    }
  }
}

/* ─────────────── Support interactif synchronisé (démo du lecteur) ─────────────── */

const DEMO_COURSE = "risk-management-conformite";
const DEMO_LESSON = "m1-l1";
let deckSeeded = false;
if (COURSES.some((c) => c.slug === DEMO_COURSE)) {
  const courseRef = db.doc(`courses/${DEMO_COURSE}`);
  const deckRef = courseRef.collection("decks").doc(DEMO_LESSON);
  // Remplace intégralement les slides (identifiants fixes s0…sN, suppression des slides en trop).
  const old = await deckRef.collection("slides").listDocuments();
  await Promise.all(old.map((d) => d.delete()));
  await deckRef.set({
    title: "La carte des risques bancaires",
    theme: { primary: "#0b1f3a", accent: "#0f9d75", background: "#ffffff", text: "#14213d" },
    slideCount: DEMO_DECK_SLIDES.length,
  });
  await Promise.all(DEMO_DECK_SLIDES.map((slide, i) => deckRef.collection("slides").doc(`s${i}`).set(slide)));
  await courseRef.collection("lessons").doc(DEMO_LESSON).set(
    { layout: "presenter", hasDeck: true, cues: DEMO_CUES, hasExercise: true },
    { merge: true },
  );
  // Exercice de fin de vidéo, chronométré (90 s).
  const { quiz, key } = buildQuiz(DEMO_COURSE, 0);
  await courseRef.collection("quizzes").doc(DEMO_LESSON).set({ ...quiz, timeLimitSec: 90 });
  await courseRef.collection("quizAnswers").doc(DEMO_LESSON).set(key);
  deckSeeded = true;
}

/* ───────────────────────────── Produits ───────────────────────────── */

interface SeedProduct {
  id: string;
  kind: "course" | "subscription";
  label: string;
  description?: string;
  courseId?: string;
  interval?: "month" | "year";
  amount: number;
  compareAtAmount?: number;
  highlight?: boolean;
  order: number;
}

const products: SeedProduct[] = [
  {
    id: "sub-monthly",
    kind: "subscription",
    label: "Accès total — mensuel",
    description: "Toutes les formations, les quiz et le forum. Sans engagement, résiliable en ligne.",
    interval: "month",
    amount: 2900,
    order: 0,
  },
  {
    id: "sub-yearly",
    kind: "subscription",
    label: "Accès total — annuel",
    description: "Toutes les formations pendant 12 mois, soit plus de 4 mois offerts par rapport au mensuel.",
    interval: "year",
    amount: 24900,
    compareAtAmount: 34800,
    highlight: true,
    order: 1,
  },
  ...COURSES.map<SeedProduct>((c, i) => ({
    id: `course-${c.slug}`,
    kind: "course",
    label: c.title,
    description: c.subtitle.slice(0, 300),
    courseId: c.slug,
    amount: Math.round(c.priceEur * 100),
    order: 10 + i,
  })),
];

type StripeLike = {
  prices: {
    list(p: Record<string, unknown>): Promise<{ data: { id: string; product: string | { id: string } }[] }>;
    create(p: Record<string, unknown>): Promise<{ id: string }>;
  };
  products: { create(p: Record<string, unknown>): Promise<{ id: string }> };
};
let stripe: StripeLike | null = null;
if (withStripe) {
  const { default: Stripe } = await import("stripe");
  stripe = new Stripe(process.env.STRIPE_SECRET_KEY!) as unknown as StripeLike;
}

async function stripeIds(p: SeedProduct): Promise<{ stripeProductId: string; stripePriceId: string }> {
  const ref = await db.doc(`products/${p.id}`).get();
  const cur = ref.data() as { stripeProductId?: string; stripePriceId?: string } | undefined;
  const isReal = (id?: string) => Boolean(id && id.startsWith("price_") && !id.startsWith("price_dev_"));
  if (cur && isReal(cur.stripePriceId)) return { stripeProductId: cur.stripeProductId!, stripePriceId: cur.stripePriceId! };
  if (!stripe) return { stripeProductId: `prod_dev_${p.id}`, stripePriceId: `price_dev_${p.id}` };

  const lookupKey = `seed_${p.id}`;
  const found = await stripe.prices.list({ lookup_keys: [lookupKey], limit: 1 });
  const hit = found.data[0];
  if (hit) return { stripeProductId: typeof hit.product === "string" ? hit.product : hit.product.id, stripePriceId: hit.id };
  const product = await stripe.products.create({ name: p.label, description: p.description, metadata: { seedId: p.id } });
  const price = await stripe.prices.create({
    product: product.id,
    currency: "eur",
    unit_amount: p.amount,
    tax_behavior: "inclusive",
    lookup_key: lookupKey,
    ...(p.interval ? { recurring: { interval: p.interval } } : {}),
  });
  return { stripeProductId: product.id, stripePriceId: price.id };
}

for (const p of products) {
  const ids = await stripeIds(p);
  await db.doc(`products/${p.id}`).set(
    {
      kind: p.kind,
      label: p.label,
      description: p.description,
      courseId: p.courseId,
      interval: p.interval,
      amount: p.amount,
      compareAtAmount: p.compareAtAmount,
      currency: "eur",
      active: true,
      highlight: p.highlight ?? false,
      order: p.order,
      ...ids,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}

/* ───────────────────────────── Forum : catégories ───────────────────────────── */

const categories = [
  { id: "annonces", title: "Annonces", description: "Nouveautés de la plateforme, nouvelles formations et événements.", icon: "megaphone", staffOnly: true },
  { id: "presentations", title: "Présentations", description: "Présentez-vous : parcours, objectifs, métier visé.", icon: "users" },
  { id: "questions-formations", title: "Questions sur les formations", description: "Une notion pas claire ? Un exercice qui coince ? Posez votre question ici.", icon: "book-open" },
  { id: "entretiens-carriere", title: "Entretiens & carrière", description: "Préparation aux entretiens, CV, stages, alternances et premiers postes.", icon: "briefcase" },
  { id: "marches-actualite", title: "Marchés & actualité financière", description: "Taux, résultats d'entreprises, opérations de M&A : on en discute.", icon: "chart-line" },
  { id: "excel-modelisation", title: "Excel & modélisation", description: "Formules, raccourcis, structure de modèles et bonnes pratiques.", icon: "calculator" },
  { id: "entraide-methodes", title: "Entraide & méthodes de travail", description: "Organisation, motivation, groupes de révision et partage d'astuces.", icon: "lightbulb" },
];
for (const [i, c] of categories.entries()) {
  await db.doc(`forumCategories/${c.id}`).set(
    { title: c.title, description: c.description, icon: c.icon, order: i, staffOnly: c.staffOnly ?? false },
    { merge: true },
  );
}

/* ───────────────────────────── Comptes de démo ───────────────────────────── */

interface DemoUser {
  uid: string;
  email: string;
  displayName: string;
  claims: Record<string, boolean>;
  badge: "admin" | "moderator" | "member" | null;
  roles?: { admin?: boolean; moderator?: boolean };
  member: boolean;
  bio: string;
}

const users: DemoUser[] = [
  {
    uid: "demo-admin",
    email: "admin@demo.local",
    displayName: "Équipe pédagogique",
    claims: { admin: true, mfaExempt: true },
    badge: "admin",
    roles: { admin: true },
    member: false,
    bio: "Compte administrateur de démonstration.",
  },
  {
    uid: "demo-moderator",
    email: "moderateur@demo.local",
    displayName: "Sophie (modération)",
    claims: { moderator: true },
    badge: "moderator",
    roles: { moderator: true },
    member: false,
    bio: "Je veille à la qualité des échanges du forum.",
  },
  {
    uid: "demo-member",
    email: "membre@demo.local",
    displayName: "Camille M.",
    claims: { member: true },
    badge: "member",
    member: true,
    bio: "Master finance, je vise l'analyse financière en banque d'affaires.",
  },
  {
    uid: "demo-free",
    email: "gratuit@demo.local",
    displayName: "Lucas B.",
    claims: {},
    badge: null,
    member: false,
    bio: "En reconversion depuis le commerce, curieux du contrôle de gestion.",
  },
];

for (const u of users) {
  try {
    await auth.getUser(u.uid);
    await auth.updateUser(u.uid, { email: u.email, password: DEV_PASSWORD, displayName: u.displayName, emailVerified: true, disabled: false });
  } catch (err) {
    if ((err as { code?: string }).code !== "auth/user-not-found") throw err;
    await auth.createUser({ uid: u.uid, email: u.email, password: DEV_PASSWORD, displayName: u.displayName, emailVerified: true });
  }
  await auth.setCustomUserClaims(u.uid, u.claims);

  const userRef = db.doc(`users/${u.uid}`);
  const profileRef = db.doc(`profiles/${u.uid}`);
  const [us, ps] = await Promise.all([userRef.get(), profileRef.get()]);
  await userRef.set(
    {
      email: u.email,
      displayName: u.displayName,
      roles: u.roles ?? {},
      member: u.member,
      ...(us.data()?.createdAt ? {} : { createdAt: daysAgo(40) }),
    },
    { merge: true },
  );
  await profileRef.set(
    {
      displayName: u.displayName,
      bio: u.bio,
      badge: u.badge,
      ...(ps.data()?.createdAt ? {} : { createdAt: daysAgo(40) }),
      ...(typeof ps.data()?.postCount === "number" ? {} : { postCount: 0 }),
    },
    { merge: true },
  );
}

// Abonnement « Accès total » offert au membre de démo.
await db.doc("users/demo-member/entitlements/all").set(
  {
    type: "subscription",
    active: true,
    source: "admin",
    status: "active",
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    createdAt: daysAgo(30),
    updatedAt: FieldValue.serverTimestamp(),
  },
  { merge: true },
);

/* ───────────────────────────── Forum : fils de démo ───────────────────────────── */

const byUid = Object.fromEntries(users.map((u) => [u.uid, u]));
const firstCourse = COURSES[0]?.slug ?? null;

interface SeedThread {
  id: string;
  categoryId: string;
  title: string;
  tags: string[];
  pinned?: boolean;
  courseId?: string | null;
  posts: { authorId: string; body: string; ageDays: number; votes?: number }[];
  acceptedIndex?: number;
}

const threads: SeedThread[] = [
  {
    id: "demo-bienvenue",
    categoryId: "annonces",
    title: "Bienvenue sur le forum : mode d'emploi et règles de la communauté",
    tags: ["bienvenue", "regles"],
    pinned: true,
    posts: [
      {
        authorId: "demo-admin",
        ageDays: 30,
        body:
          "Bienvenue à toutes et à tous !\n\nQuelques règles simples :\n\n1. **Bienveillance** : tout le monde a commencé un jour.\n2. **Une question par fil**, avec un titre précis.\n3. **Pas de partage de contenus des formations** (vidéos, fiches) en dehors de la plateforme.\n4. Pensez à **marquer la réponse acceptée** quand votre question est résolue.\n\nBonne formation !",
      },
    ],
  },
  {
    id: "demo-bfr-negatif",
    categoryId: "questions-formations",
    title: "BFR négatif : est-ce une bonne ou une mauvaise nouvelle ?",
    tags: ["bfr", "tresorerie"],
    courseId: firstCourse,
    acceptedIndex: 1,
    posts: [
      {
        authorId: "demo-free",
        ageDays: 6,
        body: "Dans la leçon sur le BFR, on voit que la grande distribution a souvent un BFR négatif. Je ne comprends pas si c'est un signe de bonne santé ou un risque ?",
      },
      {
        authorId: "demo-member",
        ageDays: 6,
        votes: 4,
        body:
          "Les deux, selon le contexte ! Un BFR négatif signifie que tes clients te paient **avant** que tu ne paies tes fournisseurs : l'exploitation *génère* de la trésorerie.\n\n- Grande distribution : clients payés comptant, fournisseurs à 45-60 jours → modèle sain tant que l'activité est stable.\n- Le risque : si le chiffre d'affaires baisse, cette ressource se contracte et la trésorerie fond très vite.",
      },
      {
        authorId: "demo-free",
        ageDays: 5,
        body: "Merci, c'est beaucoup plus clair avec l'exemple de la baisse d'activité !",
      },
    ],
  },
  {
    id: "demo-entretien-dcf",
    categoryId: "entretiens-carriere",
    title: "« Walk me through a DCF » : comment structurer sa réponse en 2 minutes ?",
    tags: ["entretien", "dcf", "valorisation"],
    posts: [
      {
        authorId: "demo-member",
        ageDays: 3,
        body: "J'ai un entretien en M&A la semaine prochaine. Comment répondre à cette question de façon claire sans me perdre dans les détails ?",
      },
      {
        authorId: "demo-moderator",
        ageDays: 2,
        votes: 6,
        body:
          "Une structure qui fonctionne bien :\n\n1. **Projeter les flux de trésorerie disponibles** sur 5 à 10 ans (EBITDA − impôt − capex − variation de BFR).\n2. **Calculer une valeur terminale** (croissance à l'infini ou multiple de sortie).\n3. **Actualiser** flux et valeur terminale au **WACC**.\n4. Obtenir la **valeur d'entreprise**, puis retrancher la **dette nette** pour la valeur des fonds propres.\n\nTerminez par les limites : sensibilité forte au WACC et à g, d'où les tableaux de sensibilité.",
      },
    ],
  },
  {
    id: "demo-raccourcis-excel",
    categoryId: "excel-modelisation",
    title: "Vos raccourcis Excel indispensables pour la modélisation",
    tags: ["excel", "raccourcis"],
    posts: [
      {
        authorId: "demo-free",
        ageDays: 2,
        body: "Je commence le module de modélisation : quels raccourcis vous font gagner le plus de temps ?",
      },
      {
        authorId: "demo-member",
        ageDays: 1,
        votes: 3,
        body: "Mon top 3 : `Ctrl + flèches` pour naviguer, `F4` pour figer les références, et `Ctrl + [` pour remonter aux cellules sources d'une formule.",
      },
    ],
  },
];

for (const t of threads) {
  const threadRef = db.doc(`threads/${t.id}`);
  const postIds = t.posts.map((_, i) => `p${i + 1}`);
  const first = t.posts[0]!;
  const last = t.posts[t.posts.length - 1]!;
  await threadRef.set(
    {
      categoryId: t.categoryId,
      title: t.title,
      authorId: first.authorId,
      authorName: byUid[first.authorId]!.displayName,
      createdAt: daysAgo(first.ageDays, 2),
      lastPostAt: daysAgo(last.ageDays),
      lastPostAuthorName: byUid[last.authorId]!.displayName,
      postCount: t.posts.length,
      pinned: t.pinned ?? false,
      locked: false,
      hidden: false,
      tags: t.tags,
      keywords: toKeywords(`${t.title} ${t.tags.join(" ")}`),
      acceptedPostId: t.acceptedIndex !== undefined ? postIds[t.acceptedIndex] : null,
      courseId: t.courseId ?? null,
    },
    { merge: true },
  );
  for (const [i, p] of t.posts.entries()) {
    await threadRef.collection("posts").doc(postIds[i]!).set(
      {
        authorId: p.authorId,
        authorName: byUid[p.authorId]!.displayName,
        body: p.body,
        createdAt: daysAgo(p.ageDays, i === 0 ? 2 : 0),
        editedAt: null,
        hidden: false,
        deleted: false,
        votes: p.votes ?? 0,
        isFirst: i === 0,
      },
      { merge: true },
    );
  }
}

// Compteurs recalculés depuis les données réelles (idempotent, n'écrase pas l'activité existante).
for (const c of categories) {
  const n = (await db.collection("threads").where("categoryId", "==", c.id).count().get()).data().count;
  await db.doc(`forumCategories/${c.id}`).set({ threadCount: n }, { merge: true });
}
for (const u of users) {
  const n = (await db.collectionGroup("posts").where("authorId", "==", u.uid).count().get()).data().count;
  await db.doc(`profiles/${u.uid}`).set({ postCount: n }, { merge: true });
}

/* ───────────────────────────── Résumé ───────────────────────────── */

console.log(`
✔ Seed terminé (projet ${PROJECT_ID}, émulateurs)
  • ${COURSES.length} formations, ${lessonsSeeded} leçons, ${quizzesSeeded} quiz${deckSeeded ? `, 1 support synchronisé (${DEMO_COURSE}/${DEMO_LESSON})` : ""}
  • ${products.length} produits (${withStripe ? "prix Stripe de TEST" : "identifiants Stripe fictifs price_dev_…"})
  • ${categories.length} catégories et ${threads.length} fils de forum
  • Comptes : ${users.map((u) => u.email).join(", ")}
    (mot de passe : constante DEV_PASSWORD en tête de scripts/seed.ts)
`);
process.exit(0);
