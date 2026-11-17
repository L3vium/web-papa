/**
 * Moteur média : isole la technologie de lecture (aujourd'hui hls.js + HLS AES-128 + /api/video-key ;
 * en phase 6, Shaka Player + multi-DRM) derrière une petite interface :
 *
 *   const engine = await attachEngine(video, playback, hooks);
 *   …
 *   engine.destroy();
 *
 * Le lecteur (contrôles, filigrane, statistiques, slides) ne connaît que cette interface.
 */
import type { ErrorData } from "hls.js";
import { BRAND } from "@shared/brand";
import type { PlayerError } from "./errors";
import type { DrmSecurityInfo, PlaybackDrm, VideoProtection } from "@shared/drm"; // Phase 6 — DRM

/** Accès au jeton de lecture, géré par le lecteur (getPlayback + renouvellement). */
export interface EnginePlayback {
  /** Source principale (aujourd'hui : playlist maître HLS). */
  masterUrl: string;
  token: () => string;
  expiresAt: () => number;
  /** Renouvelle le jeton (dédoublonné par le lecteur). */
  refreshToken: () => Promise<void>;
  // Phase 6 — DRM
  /** "drm" : moteur Shaka Player + multi-DRM ; absent / "aes128" : hls.js (inchangé). */
  protection?: VideoProtection;
  /** Données DRM les plus récentes (jetons de licence renouvelés avec le jeton de lecture). */
  drm?: () => PlaybackDrm | null;
}

export interface EngineHooks {
  /** Manifest prêt : la lecture peut commencer. */
  onReady: () => void;
  /** Message transitoire (connexion instable…), null pour l'effacer. */
  onNotice: (msg: string | null) => void;
  /** Erreur définitive : le lecteur affiche l'erreur et détruit le moteur. */
  onFatal: (err: PlayerError) => void;
  /** Renouvellement du jeton refusé (droit retiré, appareils…) : erreur brute de getPlayback. */
  onTokenError: (err: unknown) => void;
  /** Phase 6 — DRM : niveau de protection effectivement obtenu (moteur DRM uniquement). */
  onSecurity?: (info: DrmSecurityInfo) => void;
}

export interface MediaEngine {
  destroy: () => void;
}

/** N'envoie le jeton qu'à notre propre serveur de clés (même origine ou domaine de production). */
function isKeyUrl(url: string): boolean {
  try {
    const u = new URL(url, window.location.href);
    const trusted = u.origin === window.location.origin || u.origin === new URL(BRAND.url).origin;
    return trusted && u.pathname.startsWith("/api/video-key");
  } catch {
    return false;
  }
}

/** Source acceptée : https (ou localhost en développement). */
export function isSafeSource(url: string): boolean {
  try {
    const u = new URL(url, window.location.href);
    return u.protocol === "https:" || u.hostname === "localhost" || u.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

/** Implémentation hls.js (HLS AES-128 + serveur de clés authentifié par jeton court). */
export async function attachEngine(video: HTMLVideoElement, playback: EnginePlayback, hooks: EngineHooks): Promise<MediaEngine> {
  if (!isSafeSource(playback.masterUrl)) {
    hooks.onFatal({ title: "Vidéo indisponible", message: "Source vidéo invalide.", retry: false });
    return { destroy: () => {} };
  }
  // Phase 6 — DRM : moteur Shaka (chargé à la demande, avec shaka-player) pour les vidéos multi-DRM.
  if (playback.protection === "drm") {
    const drm = playback.drm?.();
    if (!drm || !isSafeSource(drm.dashUrl) || !isSafeSource(drm.hlsUrl)) {
      hooks.onFatal({ title: "Vidéo indisponible", message: "Source vidéo invalide.", retry: false });
      return { destroy: () => {} };
    }
    const { attachShakaEngine } = await import("./shakaEngine");
    return attachShakaEngine(video, playback, hooks);
  }

  const { default: Hls } = await import("hls.js");
  if (!Hls.isSupported()) {
    hooks.onFatal({
      title: "Mettez à jour votre navigateur",
      message: "Votre navigateur ne permet pas la lecture sécurisée de nos vidéos. Mettez-le à jour (ou utilisez Chrome, Firefox, Edge ou Safari récent) puis réessayez.",
      retry: false,
    });
    return { destroy: () => {} };
  }

  let destroyed = false;
  let netRetries = 0;
  let mediaRecoveries = 0;
  let keyRetries = 0;

  const hls = new Hls({
    enableWorker: true,
    backBufferLength: 60,
    maxBufferLength: 30,
    xhrSetup: async (xhr, url) => {
      if (!isKeyUrl(url)) return;
      if (Date.now() > playback.expiresAt() - 15_000) {
        try {
          await playback.refreshToken();
        } catch {
          /* la requête partira avec l'ancien jeton ; l'erreur sera traitée par KEY_LOAD_ERROR */
        }
      }
      xhr.open("GET", url, true);
      xhr.setRequestHeader("Authorization", `Bearer ${playback.token()}`);
    },
  });

  const fatal = (e: PlayerError) => {
    if (destroyed) return;
    destroy();
    hooks.onFatal(e);
  };

  hls.on(Hls.Events.MANIFEST_PARSED, () => {
    if (!destroyed) hooks.onReady();
  });
  hls.on(Hls.Events.FRAG_LOADED, () => {
    netRetries = 0;
    keyRetries = 0;
    hooks.onNotice(null);
  });
  hls.on(Hls.Events.ERROR, (_evt, data: ErrorData) => {
    if (destroyed) return;
    const httpCode = data.response?.code;

    if (data.details === Hls.ErrorDetails.KEY_LOAD_ERROR && (httpCode === 401 || httpCode === 403)) {
      if (keyRetries++ < 2) {
        playback
          .refreshToken()
          .then(() => !destroyed && hls.startLoad(video.currentTime))
          .catch((err) => {
            if (!destroyed) hooks.onTokenError(err);
          });
      } else {
        fatal({ title: "Lecture interrompue", message: "Votre session de lecture n'a pas pu être renouvelée.", retry: true });
      }
      return;
    }
    if (httpCode === 429) {
      return fatal({ title: "Trop de requêtes", message: "Patientez quelques minutes avant de reprendre la lecture.", retry: true });
    }
    if (!data.fatal) return;

    if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
      if (netRetries < 3) {
        const wait = 1000 * 2 ** netRetries++;
        hooks.onNotice("Connexion instable, nouvelle tentative…");
        setTimeout(() => !destroyed && hls.startLoad(video.currentTime), wait);
      } else {
        fatal({ title: "Problème de connexion", message: "La vidéo n'a pas pu être chargée. Vérifiez votre connexion internet.", retry: true });
      }
    } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
      if (mediaRecoveries === 0) hls.recoverMediaError();
      else if (mediaRecoveries === 1) {
        hls.swapAudioCodec();
        hls.recoverMediaError();
      } else fatal({ title: "Erreur de lecture", message: "La vidéo n'a pas pu être décodée par votre navigateur.", retry: true });
      mediaRecoveries++;
    } else {
      fatal({ title: "Erreur de lecture", message: "Une erreur inattendue est survenue pendant la lecture.", retry: true });
    }
  });

  hls.loadSource(playback.masterUrl);
  hls.attachMedia(video);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    hls.destroy();
  }
  return { destroy };
}
