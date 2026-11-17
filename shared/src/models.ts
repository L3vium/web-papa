/**
 * Modèle de données Firestore — partagé entre le front (web/) et les Cloud Functions (functions/).
 * Les chemins sont centralisés dans `paths` pour éviter les fautes de frappe.
 * Toute modification ici doit être répercutée dans firestore.rules.
 */
import type { ForumAccess } from "./constants";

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

/** courses/{courseId} — courseId === slug. Lecture publique si publié. */
export interface Course {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  metier: string; // slug d'un métier (voir shared/src/catalog.ts)
  level: CourseLevel;
  coverUrl?: string;
  published: boolean;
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

export type LessonType = "video" | "quiz" | "text";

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
}

/** courses/{courseId}/content/{lessonId} — réservé aux ayants droit (ou aperçu gratuit). */
export interface LessonContent {
  body: string; // Markdown (rendu sans HTML brut)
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
}
/** videoKeys/{videoId} — serveur uniquement (aucun accès client, même admin). */
export interface VideoKey {
  keyB64: string;
  createdAt: Ts;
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
} as const;
