/**
 * Phase 6 — DRM : moteur Shaka Player (CMAF CENC cbcs, Widevine / PlayReady / FairPlay), chargé à la demande
 * uniquement pour les vidéos `protection: "drm"`. Même interface que le moteur hls.js (engine.ts).
 *
 * Stratégie de robustesse : on sonde nous-mêmes (requestMediaKeySystemAccess) les combinaisons système/niveau
 * dans l'ordre « matériel d'abord » puis on configure Shaka avec UNE seule combinaison, ce qui permet de savoir
 * exactement quel niveau est actif (indicateur « Protection renforcée » sans jamais surévaluer).
 * Si la lecture échoue avec une combinaison (certains pilotes annoncent un DRM matériel qui ne fonctionne pas),
 * on passe à la suivante. Avec `requireHardware`, seules les combinaisons matérielles sont essayées.
 */
import type { DrmLicenseServer, DrmSecurityInfo, FairPlayLicenseServer, PlaybackDrm } from "@shared/drm";
import type { EngineHooks, EnginePlayback, MediaEngine } from "./engine";
import type { PlayerError } from "./errors";

type ServerKind = "widevine" | "playready" | "fairplay";

export interface DrmCandidate {
  keySystem: string;
  server: ServerKind;
  videoRobustness: string;
  audioRobustness: string;
  hardware: boolean;
  manifest: "dash" | "hls";
  label: string;
  /** Renseigné par la sonde : identifiant distinctif exigé par le CDM. */
  distinctiveIdentifier?: boolean;
}

const PLAYREADY_BASE = "com.microsoft.playready.recommendation";

/** Combinaisons à essayer, de la plus protectrice à la moins protectrice. */
export function drmCandidates(drm: Pick<PlaybackDrm, "widevine" | "playready" | "fairplay">, requireHardware: boolean): DrmCandidate[] {
  const list: DrmCandidate[] = [];
  if (drm.fairplay) {
    list.push({ keySystem: "com.apple.fps", server: "fairplay", videoRobustness: "", audioRobustness: "", hardware: true, manifest: "hls", label: "FairPlay (Apple)" });
  }
  if (drm.playready) {
    // Edge : robustesse « 3000 » ; Chrome Windows récent : système dédié « …recommendation.3000 ».
    list.push({ keySystem: PLAYREADY_BASE, server: "playready", videoRobustness: "3000", audioRobustness: "", hardware: true, manifest: "dash", label: "PlayReady SL3000 (matériel)" });
    list.push({ keySystem: `${PLAYREADY_BASE}.3000`, server: "playready", videoRobustness: "3000", audioRobustness: "", hardware: true, manifest: "dash", label: "PlayReady SL3000 (matériel)" });
  }
  if (drm.widevine) {
    for (const r of ["HW_SECURE_ALL", "HW_SECURE_DECODE"]) {
      list.push({ keySystem: "com.widevine.alpha", server: "widevine", videoRobustness: r, audioRobustness: "SW_SECURE_CRYPTO", hardware: true, manifest: "dash", label: `Widevine L1 (${r})` });
    }
  }
  if (!requireHardware) {
    if (drm.widevine) {
      for (const r of ["SW_SECURE_DECODE", "SW_SECURE_CRYPTO"]) {
        list.push({ keySystem: "com.widevine.alpha", server: "widevine", videoRobustness: r, audioRobustness: "SW_SECURE_CRYPTO", hardware: false, manifest: "dash", label: "Widevine L3 (logiciel)" });
      }
    }
    if (drm.playready) {
      list.push({ keySystem: PLAYREADY_BASE, server: "playready", videoRobustness: "2000", audioRobustness: "", hardware: false, manifest: "dash", label: "PlayReady SL2000 (logiciel)" });
    }
  }
  return list;
}

/**
 * Le navigateur accepte-t-il ce système de clés avec ce niveau de robustesse (cbcs, H.264) ?
 * Renvoie la combinaison complétée (identifiant distinctif requis ou non), ou null.
 */
async function probe(c: DrmCandidate): Promise<DrmCandidate | null> {
  if (typeof navigator === "undefined" || typeof navigator.requestMediaKeySystemAccess !== "function") return null;
  // Certains DRM matériels (PlayReady SL3000) exigent un identifiant distinctif : on l'essaie en second.
  for (const distinctive of c.hardware && c.server === "playready" ? [false, true] : [false]) {
    const config: MediaKeySystemConfiguration = {
      initDataTypes: c.manifest === "hls" ? ["sinf", "skd"] : ["cenc"],
      videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.4d401f"', robustness: c.videoRobustness, encryptionScheme: "cbcs" }],
      distinctiveIdentifier: distinctive ? "required" : "optional",
      persistentState: "optional",
      sessionTypes: ["temporary"],
    };
    try {
      const access = await navigator.requestMediaKeySystemAccess(c.keySystem, [config]);
      const got = access.getConfiguration().videoCapabilities?.[0]?.robustness ?? "";
      if (got === c.videoRobustness || c.videoRobustness === "") return { ...c, distinctiveIdentifier: distinctive };
    } catch {
      /* combinaison non prise en charge */
    }
  }
  return null;
}

const toU8 = (b: ArrayBuffer | ArrayBufferView): Uint8Array => (b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
const toBase64 = (u8: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]!);
  return btoa(s);
};
const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));

const UNSUPPORTED: PlayerError = {
  title: "Navigateur non compatible",
  message:
    "Cette vidéo est protégée par un DRM que votre navigateur ne prend pas en charge. Utilisez une version récente de Chrome, Edge, Firefox ou Safari (lecture protégée activée) puis réessayez.",
  retry: false,
};
const HARDWARE_REQUIRED: PlayerError = {
  title: "Protection matérielle requise",
  message:
    "Cette formation exige une lecture protégée par le matériel, indisponible sur ce navigateur. Utilisez Microsoft Edge sous Windows, Safari sur Mac, iPhone ou iPad, ou Chrome sur un appareil Android ou un Chromebook.",
  retry: false,
};

interface ShakaErrorLike {
  code?: number;
  category?: number;
  data?: unknown[];
}
const httpStatusOf = (e: ShakaErrorLike): number | undefined => {
  // 6007 LICENSE_REQUEST_FAILED → data[0] = erreur réseau (1001 BAD_HTTP_STATUS : [uri, status, …]).
  const inner = e.data?.[0] as ShakaErrorLike | undefined;
  const status = inner?.code === 1001 ? inner.data?.[1] : e.code === 1001 ? e.data?.[1] : undefined;
  return typeof status === "number" ? status : undefined;
};

export async function attachShakaEngine(video: HTMLVideoElement, playback: EnginePlayback, hooks: EngineHooks): Promise<MediaEngine> {
  const drm = playback.drm?.();
  if (!drm) {
    hooks.onFatal({ title: "Vidéo indisponible", message: "Informations de lecture protégée manquantes.", retry: true });
    return { destroy: () => {} };
  }

  const all = drmCandidates(drm, drm.requireHardware);
  const supported: DrmCandidate[] = [];
  for (const c of all) {
    const ok = await probe(c);
    if (ok) supported.push(ok);
  }
  if (!supported.length) {
    hooks.onFatal(drm.requireHardware ? HARDWARE_REQUIRED : UNSUPPORTED);
    return { destroy: () => {} };
  }

  const { default: shaka } = await import("shaka-player");
  shaka.polyfill.installAll();
  if (!shaka.Player.isBrowserSupported()) {
    hooks.onFatal(UNSUPPORTED);
    return { destroy: () => {} };
  }

  const player = new shaka.Player();
  await player.attach(video);
  const RequestType = shaka.net.NetworkingEngine.RequestType;
  let destroyed = false;
  let index = 0;
  let authRetries = 0;
  let netRetries = 0;
  let loading = false;
  let handling = false;

  const current = () => supported[index]!;
  const serverOf = (c: DrmCandidate): DrmLicenseServer | FairPlayLicenseServer | null => {
    const d = playback.drm?.() ?? drm;
    return d[c.server];
  };

  // Jeton de licence : renouvelé si proche de l'expiration, en-têtes du fournisseur ajoutés aux SEULES requêtes de licence.
  player.getNetworkingEngine()?.registerRequestFilter(async (type, request) => {
    if (type !== RequestType.LICENSE) return;
    if (Date.now() > playback.expiresAt() - 15_000) {
      await playback.refreshToken().catch(() => undefined); // un refus sera traité par l'erreur de licence
    }
    const c = current();
    const server = serverOf(c);
    if (!server) return;
    Object.assign(request.headers, server.headers);
    if (c.server === "fairplay" && (server as FairPlayLicenseServer).requestFormat === "spc-form" && request.body) {
      request.body = new TextEncoder().encode(`spc=${encodeURIComponent(toBase64(toU8(request.body)))}`);
      request.headers["Content-Type"] = "application/x-www-form-urlencoded";
    }
  });
  player.getNetworkingEngine()?.registerResponseFilter((type, response) => {
    if (type !== RequestType.LICENSE) return;
    const c = current();
    const server = serverOf(c);
    if (c.server === "fairplay" && server && (server as FairPlayLicenseServer).responseFormat === "base64") {
      response.data = fromBase64(new TextDecoder().decode(toU8(response.data)).trim());
    }
  });

  const configureFor = (c: DrmCandidate) => {
    const server = serverOf(c);
    const advanced: Record<string, unknown> = {
      videoRobustness: [c.videoRobustness],
      audioRobustness: [c.audioRobustness],
      sessionType: "temporary",
      persistentStateRequired: false,
      distinctiveIdentifierRequired: !!c.distinctiveIdentifier,
    };
    if (c.server === "fairplay") advanced.serverCertificateUri = (server as FairPlayLicenseServer).certificateUrl;
    player.resetConfiguration();
    player.configure({
      drm: {
        servers: { [c.keySystem]: server?.url ?? "" },
        advanced: { [c.keySystem]: advanced },
        preferredKeySystems: [c.keySystem],
        keySystemsMapping: c.keySystem === `${PLAYREADY_BASE}.3000` ? { "com.microsoft.playready": c.keySystem, [PLAYREADY_BASE]: c.keySystem } : {},
      },
      streaming: { bufferingGoal: 30, rebufferingGoal: 2, bufferBehind: 60, retryParameters: { maxAttempts: 4, baseDelay: 1000, backoffFactor: 2, timeout: 30_000 } },
      manifest: { retryParameters: { maxAttempts: 4, baseDelay: 1000, backoffFactor: 2, timeout: 30_000 } },
    });
  };

  const reportSecurity = (c: DrmCandidate) => {
    const info: DrmSecurityInfo = { keySystem: player.keySystem() || c.keySystem, robustness: c.videoRobustness, hardware: c.hardware, label: c.label };
    hooks.onSecurity?.(info);
  };

  const fatal = (e: PlayerError) => {
    if (destroyed) return;
    destroy();
    hooks.onFatal(e);
  };

  /** (Re)charge le manifeste avec la combinaison courante, en conservant la position et l'état de lecture. */
  const load = async (startTime: number | null) => {
    const wasPlaying = !video.paused;
    const c = current();
    configureFor(c);
    const d = playback.drm?.() ?? drm;
    loading = true;
    try {
      await player.load(c.manifest === "hls" ? d.hlsUrl : d.dashUrl, startTime);
    } finally {
      loading = false;
    }
    if (destroyed) return;
    reportSecurity(c);
    if (wasPlaying) void video.play().catch(() => undefined);
  };

  /** Erreur DRM/décodage avec une combinaison : passe à la suivante si possible. */
  const nextCandidate = async (): Promise<boolean> => {
    if (index + 1 >= supported.length) return false;
    index++;
    try {
      await load(video.currentTime || null);
      return true;
    } catch (err) {
      return handle(err as ShakaErrorLike);
    }
  };

  async function handle(e: ShakaErrorLike): Promise<boolean> {
    if (destroyed) return true;
    const code = e.code ?? 0;
    const status = httpStatusOf(e);
    // Licence refusée pour jeton expiré/invalide : on renouvelle le jeton et on recharge (2 fois max).
    if ((code === 6007 && (status === 401 || status === 403)) || code === 6014) {
      if (authRetries++ < 2) {
        try {
          await playback.refreshToken();
        } catch (err) {
          // Renouvellement refusé (droit retiré, limite d'appareils…) : le lecteur affiche l'erreur de getPlayback.
          destroy();
          hooks.onTokenError(err);
          return true;
        }
        try {
          await load(video.currentTime || null);
          return true;
        } catch (err) {
          return handle(err as ShakaErrorLike);
        }
      }
      fatal({ title: "Lecture interrompue", message: "Votre session de lecture n'a pas pu être renouvelée.", retry: true });
      return true;
    }
    if (status === 429) {
      fatal({ title: "Trop de requêtes", message: "Patientez quelques minutes avant de reprendre la lecture.", retry: true });
      return true;
    }
    // Système de clés indisponible, licence refusée (niveau de sécurité), décodage impossible → combinaison suivante.
    if (code === 6000 || code === 6001 || code === 6007 || code === 6008 || code === 6020 || code === 3016 || code === 4032) {
      if (await nextCandidate()) return true;
      if (code === 6000 || code === 6001 || code === 6020) fatal(drm!.requireHardware ? HARDWARE_REQUIRED : UNSUPPORTED);
      else if (code === 3016 || code === 4032) fatal({ title: "Erreur de lecture", message: "La vidéo protégée n'a pas pu être décodée par votre navigateur.", retry: true });
      else fatal({ title: "Licence refusée", message: "La licence de lecture a été refusée pour cet appareil. Essayez un autre navigateur ou contactez le support.", retry: true });
      return true;
    }
    if (e.category === 1) {
      // Réseau (Shaka a déjà réessayé selon retryParameters).
      if (netRetries++ < 2) {
        hooks.onNotice("Connexion instable, nouvelle tentative…");
        try {
          await load(video.currentTime || null);
          hooks.onNotice(null);
          return true;
        } catch (err) {
          return handle(err as ShakaErrorLike);
        }
      }
      fatal({ title: "Problème de connexion", message: "La vidéo n'a pas pu être chargée. Vérifiez votre connexion internet.", retry: true });
      return true;
    }
    fatal({ title: "Erreur de lecture", message: "Une erreur inattendue est survenue pendant la lecture.", retry: true });
    return true;
  }

  player.addEventListener("error", (evt) => {
    const detail = (evt as unknown as { detail?: ShakaErrorLike & { severity?: number } }).detail;
    // Pendant un chargement, l'échec est traité via le rejet de load() (pas de double traitement).
    if (!detail || detail.severity !== 2 || loading || handling) return; // 2 = CRITICAL
    handling = true;
    void handle(detail).finally(() => {
      handling = false;
    });
  });
  player.addEventListener("buffering", (evt) => {
    if (!(evt as unknown as { buffering?: boolean }).buffering) netRetries = 0;
  });

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    void player.destroy();
  }

  try {
    await load(null);
    if (!destroyed) hooks.onReady();
  } catch (err) {
    await handle(err as ShakaErrorLike);
    if (!destroyed) hooks.onReady();
  }
  return { destroy };
}
