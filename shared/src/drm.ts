/**
 * Phase 6 — DRM : contrat partagé (fonctions ↔ lecteur), indépendant du fournisseur de licences.
 * Voir docs/VIDEO_PIPELINE.md « DRM (Phase 6) ».
 */

export const DRM_PROVIDERS = ["none", "doverunner", "ezdrm", "axinom"] as const;
export type DrmProviderId = (typeof DRM_PROVIDERS)[number];

export const DRM_PROVIDER_LABELS: Record<DrmProviderId, string> = {
  none: "Aucun (HLS AES-128)",
  doverunner: "DoveRunner (ex-PallyCon)",
  ezdrm: "EZDRM",
  axinom: "Axinom DRM",
};

/** Protection d'une vidéo encodée : HLS AES-128 historique, ou CMAF CENC cbcs multi-DRM. */
export type VideoProtection = "aes128" | "drm";

/** Serveur de licences d'un système de clés : URL + en-têtes à joindre à chaque requête de licence. */
export interface DrmLicenseServer {
  url: string;
  /** En-têtes propres au fournisseur (jeton de licence court). Jamais journalisés. */
  headers: Record<string, string>;
}

export interface FairPlayLicenseServer extends DrmLicenseServer {
  /** Certificat public FairPlay (format DER). */
  certificateUrl: string;
  /** Corps de la requête : SPC brut, ou formulaire `spc=<base64 url-encodé>` (DoveRunner). */
  requestFormat: "raw" | "spc-form";
  /** Réponse : CKC brut, ou CKC en base64 (DoveRunner). */
  responseFormat: "raw" | "base64";
}

/** Données de lecture DRM renvoyées par getPlayback (vidéos `protection: "drm"`). */
export interface PlaybackDrm {
  provider: Exclude<DrmProviderId, "none">;
  /** Manifeste DASH (Chromium, Firefox). */
  dashUrl: string;
  /** Manifeste HLS (Safari / FairPlay). Le lecteur choisit côté client. */
  hlsUrl: string;
  widevine: DrmLicenseServer | null;
  playready: DrmLicenseServer | null;
  fairplay: FairPlayLicenseServer | null;
  /** Bloquer la lecture si seul un DRM logiciel est disponible (réglage DRM_REQUIRE_HARDWARE). */
  requireHardware: boolean;
}

/** État du DRM côté serveur (lecture seule, admin). Ne contient jamais de valeur secrète. */
export interface DrmStatus {
  provider: DrmProviderId;
  providerLabel: string;
  /** Fournisseur choisi ET entièrement configuré (paramètres + secrets) : getPlayback émet des licences. */
  licensingReady: boolean;
  /** Les nouveaux encodages produiront du CMAF chiffré (fournisseur choisi, paramètres non secrets présents, packager trouvé). */
  packagingReady: boolean;
  requireHardware: boolean;
  requireHdcp: boolean;
  /** Paramètres / secrets manquants ou problèmes (noms, jamais de valeurs). */
  missing: string[];
  packager: { found: boolean; source: "param" | "npm" | null; path: string | null };
  /** Origines à autoriser dans `connect-src` (CSP) pour ce fournisseur. */
  licenseHosts: string[];
  videos: { drm: number; aes128: number };
}

/** Description du niveau de protection effectivement obtenu par le lecteur. */
export interface DrmSecurityInfo {
  keySystem: string;
  /** Niveau de robustesse obtenu (« HW_SECURE_ALL », « 3000 », « » pour FairPlay…). */
  robustness: string;
  /** DRM matériel effectif : la vidéo n'apparaît pas dans une capture d'écran sur ces plateformes. */
  hardware: boolean;
  label: string;
}
