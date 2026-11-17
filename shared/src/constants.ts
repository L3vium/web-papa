/** Région de toutes les Cloud Functions (Belgique — données UE). */
export const FUNCTIONS_REGION = "europe-west1";

/** Identifiant d'entitlement réservé à l'abonnement « Accès total ». */
export const ALL_ACCESS_ENTITLEMENT = "all";

export const FORUM_ACCESS_LEVELS = ["paid", "registered", "public_read"] as const;
export type ForumAccess = (typeof FORUM_ACCESS_LEVELS)[number];

export const LIMITS = {
  threadTitle: { min: 8, max: 140 },
  postBody: { min: 2, max: 10_000 },
  tagsPerThread: 5,
  tagLength: 24,
  /** Délai minimum entre deux messages d'un même utilisateur (secondes). */
  postCooldownSec: 20,
  /** Nombre max de messages par heure et par utilisateur. */
  postsPerHour: 30,
  /** Nombre max de liens dans un message pour un compte de moins de 7 jours. */
  newAccountMaxLinks: 0,
  newAccountDays: 7,
  displayName: { min: 2, max: 40 },
  bio: 280,
  reportReason: 500,
  /** Durée de validité d'un jeton de lecture vidéo (secondes). */
  playbackTokenTtlSec: 10 * 60,
  /** Nombre d'appareils pouvant lire des vidéos simultanément sur un compte. */
  maxConcurrentDevices: 2,
  /** Fenêtre (secondes) pendant laquelle un appareil est considéré actif. */
  deviceActiveWindowSec: 2 * 60 * 60,
  /** Nombre max de récupérations de clé vidéo par heure et par utilisateur. */
  videoKeysPerHour: 120,
  avatarMaxBytes: 2 * 1024 * 1024,
  videoMaxBytes: 5 * 1024 * 1024 * 1024,
} as const;

/** Rôles stockés en custom claims Firebase Auth (jamais modifiables côté client). */
export type Role = "admin" | "moderator";
