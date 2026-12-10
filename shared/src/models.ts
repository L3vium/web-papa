/**
 * Modèle de données Firestore — partagé entre le front (web/) et les Cloud Functions (functions/).
 * Les chemins sont centralisés dans `paths` pour éviter les fautes de frappe.
 * Toute modification ici doit être répercutée dans firestore.rules.
 */
import type { ForumAccess } from "./constants";
import type { DrmProviderId, VideoProtection } from "./drm"; // Phase 6 — DRM

/** Timestamp structurel compatible SDK client et Admin SDK. */
export interface Ts {
  toMillis(): number;
  toDate(): Date;
}

/* ───────────────────────────── Configuration ───────────────────────────── */

/** config/site — lisible publiquement, modifiable par les admins. */
export interface SiteConfig {
  forumAccess: ForumAccess;
  brandName?: string;
  maintenance: boolean;
  announcement?: string;
  updatedAt?: Ts;
}

/* ───────────────────────────── Catalogue ───────────────────────────── */

export type CourseLevel = "debutant" | "intermediaire" | "avance";

/**
 * Cycle de vie d'une formation :
 *  - draft     : en préparation, visible uniquement par l'admin ;
 *  - published : au catalogue, achetable ;
 *  - hidden    : hors catalogue (lien direct seulement, non indexé), les acheteurs gardent l'accès ;
 *  - archived  : retirée de la vente, les acheteurs gardent l'accès.
 */
export const COURSE_STATUSES = ["draft", "published", "hidden", "archived"] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];
/** Statuts lisibles par les non-admins (fiche, plan de cours). */
export const READABLE_COURSE_STATUSES = ["published", "hidden", "archived"] as const satisfies readonly CourseStatus[];
/** Statuts pour lesquels la formation peut être achetée à l'unité. */
export const PURCHASABLE_COURSE_STATUSES = ["published", "hidden"] as const satisfies readonly CourseStatus[];

export const isReadableCourse = (c: Pick<Course, "status"> | undefined | null): boolean =>
  !!c && (READABLE_COURSE_STATUSES as readonly string[]).includes(c.status);
export const isPurchasableCourse = (c: Pick<Course, "status"> | undefined | null): boolean =>
  !!c && (PURCHASABLE_COURSE_STATUSES as readonly string[]).includes(c.status);

/** Pôles thématiques du catalogue bancaire. */
export const COURSE_DOMAINS = ["risques", "conformite", "rse"] as const;
export type CourseDomain = (typeof COURSE_DOMAINS)[number];

/** courses/{courseId} — courseId === slug. Lecture publique sauf brouillon. */
export interface Course {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  metier: string; // slug d'un métier (voir shared/src/catalog.ts)
  domain?: CourseDomain;
  /** Compétences évaluées (ex. « LCB-FT », « Bâle III ») — alimentent la maîtrise par compétence. */
  competencies?: string[];
  level: CourseLevel;
  coverUrl?: string;
  status: CourseStatus;
  order: number;
  lessonCount: number;
  totalDurationSec: number;
  updatedAt?: Ts;
}

/** courses/{courseId}/modules/{moduleId} */
export interface CourseModule {
  title: string;
  order: number;
}

export const LESSON_TYPES = ["video", "slides", "quiz", "text"] as const;
export type LessonType = (typeof LESSON_TYPES)[number];

/**
 * Mise en page d'une leçon vidéo :
 *  - talking-head : la vidéo occupe la scène ;
 *  - presenter    : le support (deck) occupe la scène, la vidéo du formateur est en vignette ;
 *  - voice-slides : le support occupe la scène, la vidéo n'apporte que la voix (pas d'image).
 */
export const LESSON_LAYOUTS = ["talking-head", "presenter", "voice-slides"] as const;
export type LessonLayout = (typeof LESSON_LAYOUTS)[number];

/**
 * Point de synchronisation vidéo → support : à `t` secondes, afficher la slide `slide` à l'étape `step`.
 * `slide` = position parmi les slides NON masquées, triées par `order` (ce que voit l'apprenant).
 */
export interface SlideCue {
  t: number;
  slide: number;
  step: number;
}

/** courses/{courseId}/lessons/{lessonId} — métadonnées publiques (plan de cours). */
export interface Lesson {
  moduleId: string;
  title: string;
  order: number;
  type: LessonType;
  durationSec: number;
  freePreview: boolean;
  published: boolean;
  videoId?: string;
  /** Leçons vidéo uniquement (défaut : talking-head). */
  layout?: LessonLayout;
  /** Un deck existe à courses/{c}/decks/{lessonId}. */
  hasDeck?: boolean;
  /** Synchronisation vidéo → deck, triée par `t` croissant. */
  cues?: SlideCue[];
  /** Exercice proposé en fin de vidéo (questions dans courses/{c}/quizzes/{lessonId}). */
  hasExercise?: boolean;
}

/** courses/{courseId}/content/{lessonId} — réservé aux ayants droit (ou aperçu gratuit). */
export interface LessonContent {
  body: string; // Markdown (rendu sans HTML brut)
  /** Forfait gratuit : vidéo de la leçon hébergée sur YouTube (non répertoriée), identifiant à 11 caractères. */
  youtubeId?: string;
  resources: { name: string; path: string }[]; // chemins Storage resources/{courseId}/...
}

export interface QuizOption {
  id: string;
  text: string;
}
export interface QuizQuestion {
  id: string;
  prompt: string;
  options: QuizOption[];
  multiple: boolean;
}
/** courses/{courseId}/quizzes/{lessonId} — questions SANS les réponses. */
export interface Quiz {
  questions: QuizQuestion[];
  passPercent: number;
  /** Temps imparti (secondes), contrôlé côté serveur. Absent ou null = pas de minuteur. */
  timeLimitSec?: number | null;
}
/** courses/{courseId}/quizAnswers/{lessonId} — admin uniquement, jamais lisible par un élève. */
export interface QuizAnswers {
  answers: Record<string, string[]>;
  explanations: Record<string, string>;
}

/* ───────────────────────────── Vidéos ───────────────────────────── */

export type VideoStatus = "awaiting_upload" | "uploaded" | "processing" | "ready" | "error";

/** videos/{videoId} — admin uniquement. Le statut est mis à jour par le pipeline d'encodage. */
export interface Video {
  title: string;
  status: VideoStatus;
  progress: number; // 0..100
  error?: string;
  durationSec?: number;
  renditions?: string[]; // ex. ["480p", "720p"]
  /** Préfixe des objets HLS dans R2 : videos/{videoId}/ */
  hlsPrefix?: string;
  /** Où sont stockées les sorties HLS : R2 (`videos/…`) ou repli Firebase Storage (`hls/…`). */
  storage?: "r2" | "firebase";
  createdAt: Ts;
  updatedAt?: Ts;
  createdBy: string;
  // Phase 6 — DRM
  /** Protection des sorties publiées (absent = "aes128", vidéos antérieures à la phase 6). */
  protection?: VideoProtection;
  /** Protection demandée pour le prochain encodage (adminReencodeVideo) ; sinon selon la configuration DRM. */
  requestedProtection?: VideoProtection;
  /** Empaquetage DRM (KID publics uniquement ; les clés restent dans videoKeys/{id}). */
  drm?: { scheme: "cbcs"; kid: string; audioKid?: string | null; provider: Exclude<DrmProviderId, "none"> };
}
/** Segment de retranscription (secondes depuis le début de la vidéo). */
export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}
/**
 * transcripts/{videoId} — écrit par le pipeline / l'admin, jamais lu directement par un élève :
 * il est servi par getPlayback, après le contrôle d'accès.
 */
export interface Transcript {
  status: "pending" | "processing" | "ready" | "error";
  language: string; // BCP-47, ex. "fr-FR"
  segments: TranscriptSegment[];
  error?: string;
  /** true dès qu'un humain a relu/corrigé le texte (l'auto-transcription ne l'écrase plus). */
  edited?: boolean;
  updatedAt?: Ts;
  // Phase 5 — retranscription
  /** Retranscription automatique produite alors que `edited` était vrai (proposée à l'admin, jamais servie). */
  autoSegments?: TranscriptSegment[];
  autoUpdatedAt?: Ts;
  /** Erreur de la dernière retranscription automatique quand une version utilisable existe (le statut reste « ready »). */
  autoError?: string;
  /**
   * Retranscription automatique en cours (null sinon). `operation` = opération Speech-to-Text,
   * reprise si la tâche est réessayée. Tant qu'une version utilisable existe (éditée, ou prête),
   * `status` reste « ready » et le suivi se fait ici.
   */
  job?: { state: "pending" | "processing"; operation?: string; progress?: number; startedAt: Ts } | null;
  /** Modèle et région de la dernière retranscription automatique (ex. "chirp_2 @ europe-west4"). */
  engine?: string;
}

/* ───────────────────────────── Audience ───────────────────────────── */

/** Granularité des statistiques d'audience (secondes par tranche). */
export const WATCH_BUCKET_SEC = 5;

/**
 * users/{uid}/watch/{videoId} — serveur uniquement. `counts[i]` = nombre de passages de l'élève
 * sur la tranche i (0 = jamais vue, 1 = vue une fois, ≥ 2 = revue).
 */
export interface UserWatchState {
  courseId: string;
  lessonId: string;
  counts: number[];
  watchedSec: number;
  completed: boolean;
  updatedAt: Ts;
}

/**
 * videoStats/{videoId} (totaux) et videoStats/{videoId}/days/{yyyy-mm-dd} (par jour) — serveur
 * uniquement, lisible par les admins. Maps indexées par numéro de tranche de WATCH_BUCKET_SEC secondes
 * (des maps et non des tableaux, pour pouvoir incrémenter atomiquement `viewers.12`) :
 *  - viewers[i] : nombre d'élèves distincts ayant vu la tranche i au moins une fois (courbe d'attention) ;
 *  - rewatches[i] : nombre de revisionnages de la tranche i (carte de chaleur).
 */
export interface VideoStats {
  courseId: string;
  lessonId: string;
  durationSec: number;
  viewers: Record<string, number>;
  rewatches: Record<string, number>;
  /** Élèves distincts ayant lancé la vidéo. */
  uniqueViewers: number;
  /** Élèves distincts ayant atteint le seuil de complétion. */
  completions: number;
  watchedSec: number;
  updatedAt?: Ts;
}

/** videoKeys/{videoId} — serveur uniquement (aucun accès client, même admin). */
export interface VideoKey {
  keyB64: string;
  createdAt: Ts;
  // Phase 6 — DRM : pour une vidéo `protection: "drm"`, `keyB64` est absent et seules ces clés existent.
  drm?: { label: "VIDEO" | "AUDIO"; kidHex: string; keyHex: string; ivHex: string }[];
}

/* ───────────────────────────── Boutique ───────────────────────────── */

export type ProductKind = "course" | "subscription";

/** products/{productId} — miroir des prix Stripe. Lecture publique, écriture serveur. */
export interface Product {
  kind: ProductKind;
  label: string;
  description?: string;
  courseId?: string; // si kind === "course"
  interval?: "month" | "year"; // si kind === "subscription"
  amount: number; // centimes TTC
  compareAtAmount?: number; // prix barré (ancrage)
  currency: "eur";
  active: boolean;
  highlight?: boolean;
  order: number;
  stripeProductId: string;
  stripePriceId: string;
  updatedAt?: Ts;
}

/** orders/{orderId} — serveur uniquement, lisible par son propriétaire et les admins. */
export interface Order {
  uid: string;
  productId: string;
  kind: ProductKind;
  amount: number;
  currency: string;
  status: "paid" | "refunded";
  /** Vide ("") pour les commandes issues d'une facture d'abonnement (voir stripeInvoiceId). */
  stripeSessionId: string;
  stripeInvoiceId?: string;
  paymentIntentId?: string | null;
  courseId?: string | null;
  /** Montant remboursé (centimes) — remboursement partiel ou total. */
  amountRefunded?: number;
  refundedAt?: Ts | null;
  /** Preuve de la renonciation au droit de rétractation (contenu numérique) conservée avec la commande. */
  withdrawalWaiverAt?: Ts | null;
  createdAt: Ts;
}

/* ───────────────────────────── Utilisateurs ───────────────────────────── */

/** users/{uid} — privé (propriétaire + admins). Créé par le trigger auth onCreate. */
export interface UserDoc {
  email: string;
  displayName: string;
  createdAt: Ts;
  banned?: boolean;
  bannedUntil?: Ts | null;
  roles?: { admin?: boolean; moderator?: boolean };
  member?: boolean;
}

/** profiles/{uid} — profil public (forum). */
export interface PublicProfile {
  displayName: string;
  bio?: string;
  avatarUrl?: string;
  badge?: "admin" | "moderator" | "member" | null;
  postCount: number;
  createdAt: Ts;
}

/** users/{uid}/entitlements/{courseId | "all"} — écrit UNIQUEMENT par le serveur. */
export interface Entitlement {
  type: "course" | "subscription";
  courseId?: string;
  active: boolean;
  source: "stripe" | "admin";
  status?: string; // statut Stripe brut (active, past_due, canceled…)
  currentPeriodEnd?: Ts | null;
  cancelAtPeriodEnd?: boolean;
  /** Abonnement Stripe à l'origine du droit « all » / commande à l'origine d'un droit « course ». */
  subscriptionId?: string | null;
  orderId?: string | null;
  productId?: string | null;
  createdAt: Ts;
  updatedAt?: Ts;
}

/** users/{uid}/progress/{courseId} — écrit par l'élève (validé par les règles). */
export interface CourseProgress {
  completedLessons: string[];
  lastLessonId?: string;
  positions: Record<string, number>; // lessonId → secondes
  updatedAt: Ts;
}

/** users/{uid}/quizAttempts/{attemptId} — serveur uniquement. */
export interface QuizAttempt {
  courseId: string;
  lessonId: string;
  score: number;
  total: number;
  passed: boolean;
  createdAt: Ts;
}

/** users/{uid}/notifications/{id} — serveur écrit, propriétaire lit et peut marquer `read`. */
export interface AppNotification {
  kind: "forum_reply" | "forum_accepted" | "system";
  title: string;
  link: string;
  read: boolean;
  createdAt: Ts;
}

/* ───────────────────────────── Forum ───────────────────────────── */

/** forumCategories/{categoryId} — admin écrit. */
export interface ForumCategory {
  title: string;
  description: string;
  order: number;
  icon?: string;
  threadCount: number;
  /** Si true, seuls admins/modérateurs peuvent créer des fils (ex. annonces). */
  staffOnly?: boolean;
}

/** threads/{threadId} — écriture via Cloud Functions uniquement. */
export interface ForumThread {
  categoryId: string;
  title: string;
  authorId: string;
  authorName: string;
  createdAt: Ts;
  lastPostAt: Ts;
  lastPostAuthorName: string;
  postCount: number;
  pinned: boolean;
  locked: boolean;
  hidden: boolean;
  tags: string[];
  /** Mots-clés normalisés (minuscules, sans accents) pour la recherche array-contains. */
  keywords: string[];
  acceptedPostId?: string | null;
  courseId?: string | null;
}

/** threads/{threadId}/posts/{postId} — écriture via Cloud Functions uniquement. */
export interface ForumPost {
  authorId: string;
  authorName: string;
  body: string;
  createdAt: Ts;
  editedAt?: Ts | null;
  hidden: boolean;
  deleted: boolean;
  votes: number;
  isFirst: boolean;
}

/** reports/{reportId} — créé via Function, lisible par modérateurs. */
export interface ForumReport {
  threadId: string;
  postId?: string | null;
  reason: string;
  reporterId: string;
  status: "open" | "resolved" | "dismissed";
  createdAt: Ts;
  resolvedBy?: string;
}

/** auditLogs/{id} — serveur uniquement, lisible par les admins. */
export interface AuditLog {
  actorId: string;
  action: string;
  target?: string;
  details?: Record<string, unknown>;
  createdAt: Ts;
}

/* ───────────────────────────── Chemins ───────────────────────────── */

export const paths = {
  siteConfig: () => "config/site",
  courses: () => "courses",
  course: (c: string) => `courses/${c}`,
  modules: (c: string) => `courses/${c}/modules`,
  lessons: (c: string) => `courses/${c}/lessons`,
  lesson: (c: string, l: string) => `courses/${c}/lessons/${l}`,
  lessonContent: (c: string, l: string) => `courses/${c}/content/${l}`,
  quiz: (c: string, l: string) => `courses/${c}/quizzes/${l}`,
  quizAnswers: (c: string, l: string) => `courses/${c}/quizAnswers/${l}`,
  deck: (c: string, l: string) => `courses/${c}/decks/${l}`,
  slides: (c: string, l: string) => `courses/${c}/decks/${l}/slides`,
  slide: (c: string, l: string, s: string) => `courses/${c}/decks/${l}/slides/${s}`,
  /** Image d'un support stockée dans Firestore (forfait gratuit, sans Storage) : { data: data URL, type }. */
  deckAsset: (c: string, l: string, a: string) => `courses/${c}/decks/${l}/assets/${a}`,
  deckAssets: (c: string, l: string) => `courses/${c}/decks/${l}/assets`,
  transcript: (v: string) => `transcripts/${v}`,
  videoStats: (v: string) => `videoStats/${v}`,
  videoStatsDay: (v: string, day: string) => `videoStats/${v}/days/${day}`,
  userWatch: (u: string, v: string) => `users/${u}/watch/${v}`,
  videos: () => "videos",
  video: (v: string) => `videos/${v}`,
  videoKey: (v: string) => `videoKeys/${v}`,
  products: () => "products",
  product: (p: string) => `products/${p}`,
  orders: () => "orders",
  user: (u: string) => `users/${u}`,
  profile: (u: string) => `profiles/${u}`,
  entitlements: (u: string) => `users/${u}/entitlements`,
  entitlement: (u: string, id: string) => `users/${u}/entitlements/${id}`,
  progress: (u: string, c: string) => `users/${u}/progress/${c}`,
  notifications: (u: string) => `users/${u}/notifications`,
  stripeCustomer: (u: string) => `users/${u}/private/stripe`,
  forumCategories: () => "forumCategories",
  threads: () => "threads",
  thread: (t: string) => `threads/${t}`,
  posts: (t: string) => `threads/${t}/posts`,
  post: (t: string, p: string) => `threads/${t}/posts/${p}`,
  reports: () => "reports",
  auditLogs: () => "auditLogs",
} as const;

/** Chemins Cloud Storage. */
export const storagePaths = {
  rawVideo: (videoId: string) => `uploads/raw/${videoId}/source`,
  avatar: (uid: string) => `avatars/${uid}/avatar`,
  resource: (courseId: string, file: string) => `resources/${courseId}/${file}`,
  deckAsset: (courseId: string, lessonId: string, file: string) => `deck-assets/${courseId}/${lessonId}/${file}`,
  // Phase 5 — retranscription : audio mono 16 kHz extrait à l'encodage, serveur uniquement.
  transcriptionAudio: (videoId: string) => `transcription-audio/${videoId}.flac`,
} as const;

/* ───────────────────────────── Phase 4 — statistiques ───────────────────────────── */
// Phase 4 — statistiques

/**
 * stats/daily/days/{yyyy-mm-dd} — serveur uniquement (rollupStats / adminRefreshStats), lisible par les admins.
 * Jour calendaire Europe/Paris. Recalcul idempotent à partir des sources (users, orders, entitlements).
 */
export interface DailyStats {
  day: string;
  newUsers: number;
  /** Commandes créées ce jour (payées ou remboursées depuis). */
  orders: number;
  /** Chiffre d'affaires brut TTC (centimes) des commandes du jour. */
  revenueCents: number;
  /** Remboursements effectués ce jour (centimes). */
  refundsCents: number;
  /** Abonnements actifs au moment du calcul (instantané ; conservé lors d'un recalcul ultérieur d'un jour ancien). */
  activeSubscriptions: number;
  /** courseId → acheteurs distincts du jour. */
  buyersByCourse: Record<string, number>;
  computedAt?: Ts;
}

/** Indicateurs d'une fenêtre glissante (N derniers jours complets) et de la période précédente de même durée. */
export interface StatsWindow {
  days: number;
  revenueCents: number;
  prevRevenueCents: number;
  refundsCents: number;
  orders: number;
  prevOrders: number;
  newUsers: number;
  prevNewUsers: number;
}

/** Entonnoir et quiz d'une formation (stats/summary.courses[courseId]). */
export interface CourseStatsSummary {
  title: string;
  lessonCount: number;
  /** Droits « formation » actifs (achat ou accès offert). */
  buyers: number;
  /** Chiffre d'affaires TTC cumulé des commandes payées de la formation (centimes). */
  revenueCents: number;
  /** Élèves ayant un document de progression pour la formation. */
  started: number;
  reached50: number;
  completed: number;
  quizCount: number;
  quizAttempts: number;
  quizPasses: number;
  /** Moyenne des taux de réussite des quiz ayant au moins une tentative (0..1), null sinon. */
  quizPassRate: number | null;
}

/** stats/summary — serveur uniquement, lisible par les admins : un seul document pour le tableau de bord. */
export interface StatsSummary {
  /** Dernier jour complet inclus dans les fenêtres (yyyy-mm-dd, Europe/Paris). */
  asOf: string;
  totals: {
    users: number;
    /** Acheteurs distincts (au moins une commande payée). */
    buyers: number;
    activeSubscriptions: number;
    revenueCents: number;
    orders: number;
  };
  windows: { d7: StatsWindow; d30: StatsWindow; d90: StatsWindow };
  /** Série quotidienne compacte (90 derniers jours complets, ordre chronologique). */
  series: { day: string; newUsers: number; orders: number; revenueCents: number }[];
  courses: Record<string, CourseStatsSummary>;
  computedAt?: Ts;
}

/** quizStats/{courseId}__{lessonId} — écrit par le serveur (correction des quiz) ; lu en lecture seule ici. */
export interface QuizStatsDoc {
  courseId: string;
  lessonId: string;
  attempts: number;
  passes: number;
  byQuestion: Record<string, { attempts: number; correct: number }>;
}

/** Chemins des statistiques (séparés de `paths` pour limiter les conflits entre phases). */
export const statsPaths = {
  summary: () => "stats/summary",
  days: () => "stats/daily/days",
  day: (day: string) => `stats/daily/days/${day}`,
  quizStats: () => "quizStats",
  quizStatsDoc: (c: string, l: string) => `quizStats/${c}__${l}`,
  videoStats: () => "videoStats",
  videoStatsDays: (v: string) => `videoStats/${v}/days`,
} as const;

/* ───────────────────────────── Phase 1 — lecteur ───────────────────────────── */

/** Nombre maximal de saisies conservées par support et par apprenant. */
export const DECK_DATA_MAX_KEYS = 200;
/** Longueur maximale d'une saisie (caractères). */
export const DECK_DATA_MAX_VALUE = 5000;
/** Nombre maximal de clés modifiées par écriture (les règles valident chacune). */
export const DECK_DATA_MAX_CHANGED = 10;

/**
 * users/{uid}/deckData/{courseId}__{lessonId} — saisies de l'apprenant dans un support (champs `input`,
 * cellules de tableur modifiables). Clés : `{elementId}` ou `{elementId}:{ligne}:{colonne}`.
 * `changed` liste les clés modifiées par la dernière écriture (les règles valident chacune).
 */
export interface DeckLearnerData {
  values: Record<string, string>;
  changed: string[];
  updatedAt: Ts;
}
export const deckDataId = (courseId: string, lessonId: string) => `${courseId}__${lessonId}`;
export const deckDataPath = (uid: string, courseId: string, lessonId: string) => `users/${uid}/deckData/${deckDataId(courseId, lessonId)}`;

/**
 * Document users/{uid}/watch/{videoId} tel qu'écrit par trackWatch : l'état agrégé plus la séance en cours,
 * pour qu'un envoi qui prolonge le précédent (même séance, reprise à `lastEnd`) ne compte pas comme un revisionnage.
 */
export type UserWatchDoc = UserWatchState & {
  videoId: string;
  sessionId?: string;
  /** Début du segment de lecture continu en cours dans la séance. */
  segStart?: number;
  /** Fin du dernier segment reçu (secondes). */
  lastEnd?: number;
  /** Dernier numéro d'envoi traité dans la séance. */
  lastSeq?: number;
};

/** videoStats/{videoId} et …/days/{yyyy-mm-dd} tels qu'écrits par trackWatch (champs en plus de VideoStats). */
export type VideoStatsDoc = VideoStats & {
  /** Nombre de séances de lecture (une par montage du lecteur ayant envoyé des plages). */
  plays?: number;
  /** Jour (Europe/Paris) pour les documents journaliers. */
  day?: string;
};

/* ───────────────────────────── Phase 3 — exercices ─────────────────────────────
 * Exercices variés, minuteur serveur, progression professionnelle, attestations et avis.
 * Les interfaces ci-dessous COMPLÈTENT celles déclarées plus haut (fusion de déclarations TypeScript) :
 * tous les champs ajoutés sont optionnels, les données existantes restent valides.
 */

/** Types de question. Sans `kind`, une question est « single » ou « multiple » selon `multiple` (historique). */
export const QUESTION_KINDS = ["single", "multiple", "truefalse", "numeric", "ordering", "matching", "cloze", "sheet"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];
/** Types corrigés par comparaison d'options cochées (`QuizAnswers.answers`). */
export const CHOICE_KINDS = ["single", "multiple", "truefalse"] as const satisfies readonly QuestionKind[];
export type ChoiceKind = (typeof CHOICE_KINDS)[number];

export const questionKind = (q: Pick<QuizQuestion, "kind" | "multiple">): QuestionKind => q.kind ?? (q.multiple ? "multiple" : "single");
export const isChoiceKind = (k: QuestionKind): k is ChoiceKind => (CHOICE_KINDS as readonly string[]).includes(k);

/** Options fixes d'une question vrai/faux. */
export const TRUE_FALSE_OPTIONS: QuizOption[] = [
  { id: "true", text: "Vrai" },
  { id: "false", text: "Faux" },
];

/** Marqueur d'un blanc dans un texte à trous : `{{b1}}`. */
export const CLOZE_BLANK_RE = /\{\{([A-Za-z0-9_-]{1,32})\}\}/g;
/** Identifiants des blancs d'un texte à trous, dans l'ordre d'apparition. */
export const clozeBlankIds = (text: string | undefined): string[] => [...(text ?? "").matchAll(CLOZE_BLANK_RE)].map((m) => m[1]!);

/**
 * Grille d'un exercice tableur. Firestore interdit les tableaux de tableaux : une ligne = `{ cells }`.
 * Une cellule contient une valeur (« 1200 », « Encours ») ou une formule (« =B2*C2 »).
 */
export interface SheetRow {
  cells: string[];
}
export interface SheetSpec {
  rows: SheetRow[];
  /** Cellules saisissables par l'apprenant (références A1, ex. « C4 »). */
  editable: string[];
  /** Cellules vérifiées à la correction (attendus dans QuizAnswers.keys). */
  targets: string[];
}

/** Étude de cas : contexte partagé par les questions consécutives qui y font référence (`contextId`). */
export interface QuizContext {
  id: string;
  title: string;
  /** Markdown (rendu sans HTML brut). */
  md: string;
}

export interface QuizQuestion {
  kind?: QuestionKind;
  /** Compétence évaluée (sinon : compétences de la formation). */
  competency?: string;
  /** Étude de cas : identifiant d'un `Quiz.contexts[]`. */
  contextId?: string;
  /** numeric : unité affichée (« % », « M€ »…). */
  unit?: string;
  /** ordering : éléments à remettre dans l'ordre (stockés MÉLANGÉS, l'ordre juste est dans le corrigé). */
  items?: QuizOption[];
  /** matching : colonne de gauche (fixe) et colonne de droite (mélangée). */
  left?: QuizOption[];
  right?: QuizOption[];
  /** cloze : texte avec des blancs `{{id}}`. */
  clozeText?: string;
  /** sheet : grille de départ. */
  sheet?: SheetSpec;
}

export interface Quiz {
  /** Contextes d'étude de cas. */
  contexts?: QuizContext[];
}

/** Attendu pour une cellule d'exercice tableur. */
export interface SheetExpectation {
  /** Valeur attendue : nombre, ou texte (comparé sans accents ni casse). */
  value: number | string;
  /** Tolérance absolue pour une valeur numérique (défaut : SHEET_DEFAULT_TOLERANCE). */
  tolerance?: number;
  /** La cellule doit contenir une formule (et non une valeur saisie). */
  requireFormula?: boolean;
}
export const SHEET_DEFAULT_TOLERANCE = 0.005;

/** Corrigé d'une question non-QCM (dans courses/{c}/quizAnswers/{l}.keys). */
export type QuestionKey =
  | { kind: "numeric"; value: number; tolerance: number; toleranceMode: "abs" | "pct" }
  | { kind: "ordering"; order: string[] }
  | { kind: "matching"; pairs: Record<string, string> }
  | { kind: "cloze"; blanks: Record<string, string[]> }
  | {
      kind: "sheet";
      cells: Record<string, SheetExpectation>;
      /** Solution de référence de l'auteur (saisies des cellules éditables) — sert à recalculer les attendus. */
      solution?: Record<string, string>;
    };

export interface QuizAnswers {
  /** Corrigés des questions non-QCM, par identifiant de question. */
  keys?: Record<string, QuestionKey>;
}

/** Solution renvoyée après correction (affichage des corrections). */
export type QuestionSolution =
  | { kind: "numeric"; value: number; tolerance: number; toleranceMode: "abs" | "pct" }
  | { kind: "ordering"; order: string[] }
  | { kind: "matching"; pairs: Record<string, string> }
  | { kind: "cloze"; blanks: Record<string, string> }
  | { kind: "sheet"; cells: Record<string, { expected: string; got: string; requireFormula?: boolean }> };

/** Réponse soumise : options cochées / ordre / valeur (liste) ou couples clé → valeur (association, blancs, cellules). */
export type SubmittedAnswer = string[] | Record<string, string>;

export interface Course {
  /** Parcours séquentiel : un module n'est accessible qu'une fois le précédent terminé. */
  sequential?: boolean;
  /** Avis vérifiés (maintenus par le serveur, avis masqués exclus). */
  ratingAvg?: number;
  ratingCount?: number;
  ratingSum?: number;
}

export interface CourseProgress {
  /** Date de complétion de chaque leçon (objectif hebdomadaire, régularité). */
  completedAt?: Record<string, Ts>;
}

export interface UserDoc {
  /** Objectif hebdomadaire choisi par l'apprenant (leçons par semaine, 0 = aucun). */
  weeklyGoal?: number;
}

export interface QuizAttempt {
  /** Réussite question par question (identifiant → juste). */
  byQuestion?: Record<string, boolean>;
}

/** users/{uid}/quizSessions/{attemptId} — serveur uniquement : minuteur appliqué côté serveur, usage unique. */
export interface QuizSession {
  courseId: string;
  lessonId: string;
  startedAt: Ts;
  /** null = quiz sans minuteur. */
  expiresAt: Ts | null;
  usedAt: Ts | null;
}

/** Marge accordée après la fin du minuteur (latence réseau). */
export const QUIZ_TIMER_GRACE_SEC = 10;

/** quizStats/{courseId}__{lessonId} — serveur uniquement, lisible par les admins (analytique). */
export interface QuizStats {
  courseId: string;
  lessonId: string;
  attempts: number;
  passes: number;
  byQuestion: Record<string, { attempts: number; correct: number }>;
  updatedAt?: Ts;
}

/** users/{uid}/stats/mastery — serveur uniquement : maîtrise par compétence, alimentée par submitQuiz. */
export interface MasteryStats {
  byCompetency: Record<string, { correct: number; total: number }>;
  updatedAt?: Ts;
}

/** certificates/{certificateId} — lecture publique unitaire (vérification), écriture serveur. */
export interface Certificate {
  uid: string;
  displayName: string;
  courseId: string;
  courseTitle: string;
  durationSec: number;
  issuedAt: Ts;
}
/** users/{uid}/certificates/{courseId} — pointeur vers l'attestation (idempotence par élève et formation). */
export interface CertificatePointer {
  certificateId: string;
  issuedAt: Ts;
}

/** courses/{courseId}/reviews/{uid} — avis d'un apprenant vérifié, écrit par submitReview. */
export interface CourseReview {
  rating: number;
  text: string;
  displayName: string;
  createdAt: Ts;
  updatedAt: Ts;
  hidden: boolean;
}
export const REVIEW_TEXT_MAX = 2000;

export const phase3Paths = {
  quizSessions: (u: string) => `users/${u}/quizSessions`,
  quizSession: (u: string, id: string) => `users/${u}/quizSessions/${id}`,
  quizAttempts: (u: string) => `users/${u}/quizAttempts`,
  quizStats: (c: string, l: string) => `quizStats/${c}__${l}`,
  mastery: (u: string) => `users/${u}/stats/mastery`,
  certificates: () => "certificates",
  certificate: (id: string) => `certificates/${id}`,
  certificatePointer: (u: string, c: string) => `users/${u}/certificates/${c}`,
  reviews: (c: string) => `courses/${c}/reviews`,
  review: (c: string, u: string) => `courses/${c}/reviews/${u}`,
} as const;
