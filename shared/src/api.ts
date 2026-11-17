/**
 * Contrat des Cloud Functions callables : nom → schéma d'entrée (zod) + type de sortie.
 * Le front appelle via `callFn("nom", data)` (web/app/lib/api.ts), le back valide avec le même schéma.
 */
import { z } from "zod";
import { FORUM_ACCESS_LEVELS, LIMITS } from "./constants";
// Phase 7 — MCP
import type { McpAuthRequestView, McpClientView, McpGrantView } from "./mcp";
import type { TranscriptSegment } from "./models"; // Phase 1 — lecteur
// Phase 3 — exercices
import { REVIEW_TEXT_MAX, type QuestionSolution } from "./models";
// Phase 6 — DRM
import type { DrmStatus, PlaybackDrm, VideoProtection } from "./drm";
// Édition marketing
import { marketingTargetsSchema } from "./marketing";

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

  // Phase 5 — retranscription
  adminTranscribeVideo: z.object({ videoId: id }),
  adminSaveTranscript: z.object({
    videoId: id,
    language: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, "Code de langue BCP-47 attendu").default("fr-FR"),
    segments: z
      .array(
        z
          .object({
            start: z.number().min(0).max(24 * 3600),
            end: z.number().min(0).max(24 * 3600),
            text: z.string().trim().min(1, "Texte vide").max(2_000),
          })
          .refine((s) => s.end > s.start, "La fin doit être après le début"),
      )
      .max(20_000),
    /** Supprime la version automatique en attente (autoSegments). */
    dropAuto: z.boolean().default(false),
  }),
  adminProposeCues: z.object({ courseId: id, lessonId: id, apply: z.boolean().default(false) }),
  // Phase 4 — statistiques
  /** Recalcule les statistiques quotidiennes (aujourd'hui + `backfillDays` jours passés) puis stats/summary. */
  adminRefreshStats: z.object({ backfillDays: z.number().int().min(1).max(180).optional() }),
  // Phase 7 — MCP (connecteur Claude : consentement OAuth + gestion des connexions)
  mcpGetAuthorizationRequest: z.object({ requestId: id }),
  mcpApproveAuthorization: z.object({ requestId: id }),
  mcpDenyAuthorization: z.object({ requestId: id }),
  mcpListConnections: z.object({}),
  mcpRevokeConnection: z.object({ grantId: id }),
  mcpRevokeClient: z.object({ clientId: id }),
  // Phase 1 — lecteur
  /** Plages réellement lues (secondes média) depuis le dernier envoi ; voir functions/src/watch.ts. */
  trackWatch: z.object({
    courseId: id,
    lessonId: id,
    /** Identifiant aléatoire d'une séance de lecture (un montage du lecteur). */
    sessionId: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
    /** Numéro d'envoi croissant dans la séance (anti-doublon en cas de nouvel essai réseau). */
    seq: z.number().int().min(0).max(1_000_000).optional(),
    ranges: z
      .array(z.object({ from: z.number().finite().min(0).max(86_400), to: z.number().finite().min(0).max(86_400) }))
      .min(1)
      .max(50),
  }),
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
  // Phase 6 — DRM
  /** Remplacement de la source d'une vidéo existante (mêmes leçons liées) avec la protection choisie. */
  adminReencodeVideo: z.object({ videoId: id, protection: z.enum(["aes128", "drm"]) }),
  adminDrmStatus: z.object({}),
  // Phase 2 — éditeur : brouillons des formations publiées (courses/{c}/drafts/*).
  adminPublishDrafts: z.object({ courseId: id }),
  adminDiscardDrafts: z.object({
    courseId: id,
    /** Clés des brouillons à abandonner ; absent = tous. */
    keys: z.array(z.string().min(1).max(400)).max(500).optional(),
  }),
  // Édition marketing : brouillons des pages publiques (pages/{id}/drafts/current, courseMarketing/{slug}/drafts/current).
  adminPublishMarketing: marketingTargetsSchema,
  adminDiscardMarketing: marketingTargetsSchema,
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
    /** Retranscription prête (transcripts/{videoId}, statut « ready »), sinon null. */
    transcript: TranscriptSegment[] | null;
    // Phase 6 — DRM (champs additionnels ; absents = "aes128" pour les anciens serveurs)
    /** "drm" : lire `drm` avec le moteur Shaka ; `masterUrl` vaut alors le manifeste HLS chiffré cbcs. */
    protection?: VideoProtection;
    drm?: PlaybackDrm | null;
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
  // Phase 5 — retranscription
  adminTranscribeVideo: { queued: true };
  adminSaveTranscript: { ok: true; segments: number };
  adminProposeCues: {
    cues: { t: number; slide: number; step: number }[];
    /** Une entrée par slide visible (ordre du deck) : début/fin retenus, null si non retrouvée. */
    slides: { slide: number; start: number | null; end: number | null; score: number }[];
    applied: boolean;
  };

  // Phase 4 — statistiques
  adminRefreshStats: { daysComputed: number; asOf: string };

  // Phase 7 — MCP
  mcpGetAuthorizationRequest: McpAuthRequestView;
  mcpApproveAuthorization: { redirectUrl: string };
  mcpDenyAuthorization: { redirectUrl: string };
  mcpListConnections: { clients: McpClientView[]; grants: McpGrantView[]; endpointUrl: string };
  mcpRevokeConnection: { ok: true };
  mcpRevokeClient: { ok: true; revokedGrants: number };

  // Phase 1 — lecteur
  trackWatch: { ok: true; recorded: boolean };

  // Phase 3 — exercices
  startQuizAttempt: { attemptId: string; startedAt: number; expiresAt: number | null; timeLimitSec: number | null };
  setWeeklyGoal: { weeklyGoal: number };
  issueCertificate: { certificateId: string; created: boolean };
  submitReview: { ratingAvg: number; ratingCount: number };
  adminModerateReview: { ok: true };
  // Phase 6 — DRM
  adminReencodeVideo: { videoId: string; uploadPath: string };
  adminDrmStatus: DrmStatus;

  // Phase 2 — éditeur
  /** published=false : rien n'a été écrit, `errors` liste les brouillons à corriger. */
  adminPublishDrafts: { published: boolean; applied: number; errors: { key: string; target: string; message: string }[] };
  adminDiscardDrafts: { discarded: number };

  // Édition marketing
  /** published=false : rien n'a été écrit, `errors` liste les brouillons à corriger. */
  adminPublishMarketing: { published: boolean; pages: number; courses: number; errors: { target: string; message: string }[] };
  adminDiscardMarketing: { discarded: number };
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
