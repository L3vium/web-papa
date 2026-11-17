/**
 * Contrat des Cloud Functions callables : nom → schéma d'entrée (zod) + type de sortie.
 * Le front appelle via `callFn("nom", data)` (web/app/lib/api.ts), le back valide avec le même schéma.
 */
import { z } from "zod";
import { FORUM_ACCESS_LEVELS, LIMITS } from "./constants";
// Phase 3 — exercices
import { REVIEW_TEXT_MAX, type QuestionSolution } from "./models";

const id = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/, "Identifiant invalide");

// Phase 3 — exercices : réponse soumise selon le type de question (options / ordre / valeur, ou couples clé → valeur).
const submittedAnswer = z.union([
  z.array(z.string().max(500)).max(50),
  z
    .record(z.string().max(64), z.string().max(500))
    .refine((o) => Object.keys(o).length <= 100, "Trop de réponses pour une question."),
]);

export const schemas = {
  /* ── Paiement ── */
  createCheckoutSession: z.object({
    productId: id,
    /** Renonciation expresse au droit de rétractation (contenu numérique — art. L221-28 13° C. conso). */
    waiverAccepted: z.literal(true),
  }),
  createPortalSession: z.object({}),

  /* ── Cours ── */
  getPlayback: z.object({ courseId: id, lessonId: id, deviceId: z.string().min(8).max(64) }),
  submitQuiz: z.object({
    courseId: id,
    lessonId: id,
    answers: z
      .record(z.string().max(64), submittedAnswer)
      .refine((o) => Object.keys(o).length <= 200, "Trop de questions."),
    /** Tentative ouverte par startQuizAttempt (obligatoire pour un quiz minuté). */
    attemptId: id.optional(),
  }),

  /* ── Compte ── */
  updateProfile: z.object({
    displayName: z.string().trim().min(LIMITS.displayName.min).max(LIMITS.displayName.max),
    bio: z.string().trim().max(LIMITS.bio).optional(),
  }),
  exportMyData: z.object({}),
  deleteMyAccount: z.object({ confirm: z.literal("SUPPRIMER") }),
  refreshClaims: z.object({}),

  /* ── Forum ── */
  forumCreateThread: z.object({
    categoryId: id,
    title: z.string().trim().min(LIMITS.threadTitle.min).max(LIMITS.threadTitle.max),
    body: z.string().trim().min(LIMITS.postBody.min).max(LIMITS.postBody.max),
    tags: z
      .array(z.string().trim().toLowerCase().min(2).max(LIMITS.tagLength).regex(/^[\p{L}\p{N}-]+$/u))
      .max(LIMITS.tagsPerThread)
      .default([]),
    courseId: id.optional(),
  }),
  forumCreatePost: z.object({
    threadId: id,
    body: z.string().trim().min(LIMITS.postBody.min).max(LIMITS.postBody.max),
  }),
  forumEditPost: z.object({
    threadId: id,
    postId: id,
    body: z.string().trim().min(LIMITS.postBody.min).max(LIMITS.postBody.max),
  }),
  forumDeletePost: z.object({ threadId: id, postId: id }),
  forumVote: z.object({ threadId: id, postId: id, value: z.union([z.literal(0), z.literal(1)]) }),
  forumAcceptAnswer: z.object({ threadId: id, postId: id.nullable() }),
  forumReport: z.object({
    threadId: id,
    postId: id.optional(),
    reason: z.string().trim().min(5).max(LIMITS.reportReason),
  }),
  forumSubscribe: z.object({ threadId: id, subscribe: z.boolean() }),
  forumModerate: z.object({
    action: z.enum(["pin", "unpin", "lock", "unlock", "hide", "unhide", "hidePost", "unhidePost", "deleteThread"]),
    threadId: id,
    postId: id.optional(),
  }),
  forumResolveReport: z.object({ reportId: id, status: z.enum(["resolved", "dismissed"]) }),

  /* ── Admin ── */
  adminSetSettings: z.object({
    forumAccess: z.enum(FORUM_ACCESS_LEVELS),
    maintenance: z.boolean(),
    announcement: z.string().max(280).optional(),
  }),
  adminSetRole: z.object({
    uid: id,
    role: z.enum(["admin", "moderator"]),
    enabled: z.boolean(),
  }),
  adminGrantAccess: z.object({
    uid: id,
    /** courseId, ou "all" pour l'accès total. */
    entitlementId: id,
    active: z.boolean(),
  }),
  adminBanUser: z.object({
    uid: id,
    banned: z.boolean(),
    /** Durée en jours ; absent = définitif. */
    days: z.number().int().min(1).max(3650).optional(),
  }),
  adminUpsertProduct: z.object({
    productId: id.optional(),
    kind: z.enum(["course", "subscription"]),
    label: z.string().trim().min(2).max(80),
    description: z.string().trim().max(300).optional(),
    courseId: id.optional(),
    interval: z.enum(["month", "year"]).optional(),
    amount: z.number().int().min(100).max(1_000_000),
    compareAtAmount: z.number().int().min(0).max(1_000_000).optional(),
    active: z.boolean(),
    highlight: z.boolean().optional(),
    order: z.number().int().min(0).max(1000).default(0),
  }),
  adminCreateVideo: z.object({ title: z.string().trim().min(2).max(140) }),
  adminDeleteVideo: z.object({ videoId: id }),
  adminStats: z.object({}),

  // Phase 3 — exercices
  startQuizAttempt: z.object({ courseId: id, lessonId: id }),
  setWeeklyGoal: z.object({ lessonsPerWeek: z.number().int().min(0).max(20) }),
  issueCertificate: z.object({ courseId: id }),
  submitReview: z.object({
    courseId: id,
    rating: z.number().int().min(1).max(5),
    text: z.string().trim().max(REVIEW_TEXT_MAX).default(""),
  }),
  adminModerateReview: z.object({ courseId: id, uid: id, hidden: z.boolean() }),
} as const;

export type FnName = keyof typeof schemas;
export type FnInput<N extends FnName> = z.input<(typeof schemas)[N]>;

/** Types de retour des callables. */
export interface FnOutputs {
  createCheckoutSession: { url: string };
  createPortalSession: { url: string };
  getPlayback: {
    /** URL du master playlist HLS (R2). */
    masterUrl: string;
    /** Jeton signé à envoyer en `Authorization: Bearer` sur /api/video-key. */
    token: string;
    expiresAt: number;
    watermark: string;
  };
  submitQuiz: {
    score: number;
    total: number;
    passed: boolean;
    corrections: {
      questionId: string;
      correct: boolean;
      correctOptionIds: string[];
      explanation?: string;
      // Phase 3 — exercices : solution des questions non-QCM et détail par blanc / cellule.
      solution?: QuestionSolution;
      parts?: Record<string, boolean>;
    }[];
  };
  updateProfile: { ok: true };
  exportMyData: { data: Record<string, unknown> };
  deleteMyAccount: { ok: true };
  refreshClaims: { member: boolean };
  forumCreateThread: { threadId: string };
  forumCreatePost: { postId: string };
  forumEditPost: { ok: true };
  forumDeletePost: { ok: true };
  forumVote: { votes: number };
  forumAcceptAnswer: { ok: true };
  forumReport: { ok: true };
  forumSubscribe: { subscribed: boolean };
  forumModerate: { ok: true };
  forumResolveReport: { ok: true };
  adminSetSettings: { ok: true };
  adminSetRole: { ok: true };
  adminGrantAccess: { ok: true };
  adminBanUser: { ok: true };
  adminUpsertProduct: { productId: string };
  adminCreateVideo: { videoId: string; uploadPath: string };
  adminDeleteVideo: { ok: true };
  adminStats: {
    users: number;
    members: number;
    activeSubscriptions: number;
    revenue30dCents: number;
    orders30d: number;
    openReports: number;
  };

  // Phase 3 — exercices
  startQuizAttempt: { attemptId: string; startedAt: number; expiresAt: number | null; timeLimitSec: number | null };
  setWeeklyGoal: { weeklyGoal: number };
  issueCertificate: { certificateId: string; created: boolean };
  submitReview: { ratingAvg: number; ratingCount: number };
  adminModerateReview: { ok: true };
}

/** Jeton de lecture vidéo (payload signé HMAC-SHA256 côté serveur). */
export interface PlaybackTokenPayload {
  uid: string;
  videoId: string;
  deviceId: string;
  exp: number; // epoch secondes
}

/** Normalise un texte pour la recherche forum (minuscules, sans accents, mots ≥ 3 lettres). */
export function toKeywords(text: string, max = 40): string[] {
  const words = text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  return [...new Set(words)].slice(0, max);
}
