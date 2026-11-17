/**
 * Lecteur vidéo protégé (HLS chiffré AES-128 + serveur de clés) — voir plan §2.
 *
 *  1. `getPlayback` (callable) vérifie l'accès et renvoie : playlist maître, jeton court, filigrane.
 *  2. hls.js charge la playlist ; seules les requêtes vers /api/video-key reçoivent
 *     `Authorization: Bearer <jeton>` (jamais envoyé à un autre domaine).
 *  3. Le jeton est renouvelé ~60 s avant expiration (et à la volée si une clé est refusée).
 *  4. Filigrane dynamique toujours visible, y compris en plein écran (plein écran sur le conteneur).
 *
 * Sans DRM, une capture d'écran reste possible : ces mesures la compliquent et rendent toute fuite traçable.
 */
import type HlsType from "hls.js";
import type { ErrorData } from "hls.js";
import { AlertTriangle, Maximize, Minimize, RotateCcw } from "lucide-react";
import { FunctionsError } from "firebase/functions";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { BRAND } from "@shared/brand";
import { LIMITS } from "@shared/constants";
import { Button, cx, Spinner } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { getDeviceId } from "~/lib/device";
import { Watermark } from "./Watermark";

export interface ProtectedVideoPlayerProps {
  courseId: string;
  lessonId: string;
  title?: string;
  /** Position de reprise (secondes). */
  startAt?: number;
  /** Leçon déjà terminée : n'émet plus onComplete. */
  completed?: boolean;
  /** Sauvegarde de la position (throttlée par le lecteur). */
  onPosition?: (seconds: number) => void;
  /** Appelé une fois quand ≥ 90 % de la vidéo a été vue. */
  onComplete?: (seconds: number) => void;
}

type PlayerError = { title: string; message: string; retry: boolean };

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const RATE_KEY = "fc.playbackRate";
const SAVE_EVERY_MS = 15_000;
const SAVE_MIN_DELTA = 5;
const COMPLETE_RATIO = 0.9;
const REFRESH_BEFORE_MS = 60_000;

function readRate(): number {
  try {
    const r = Number(localStorage.getItem(RATE_KEY));
    return SPEEDS.includes(r) ? r : 1;
  } catch {
    return 1;
  }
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

function playbackError(err: unknown): PlayerError {
  const code = err instanceof FunctionsError ? err.code : (err as { code?: string })?.code;
  switch (code) {
    case "functions/resource-exhausted":
      return {
        title: "Lecture momentanément impossible",
        message: `${errorMessage(err)} Rappel : vous pouvez regarder les vidéos sur ${LIMITS.maxConcurrentDevices} appareils au maximum. Arrêtez la lecture sur un autre appareil puis réessayez.`,
        retry: true,
      };
    case "functions/permission-denied":
      return { title: "Accès refusé", message: "Vous n'avez pas accès à cette vidéo.", retry: false };
    case "functions/unauthenticated":
      return { title: "Session expirée", message: "Reconnectez-vous pour regarder cette vidéo.", retry: false };
    case "functions/not-found":
    case "functions/failed-precondition":
      return { title: "Vidéo indisponible", message: errorMessage(err), retry: false };
    case "functions/unavailable":
    case "functions/deadline-exceeded":
    case "functions/internal":
      return { title: "Problème de connexion", message: "Impossible de joindre le serveur vidéo. Vérifiez votre connexion.", retry: true };
    default:
      return { title: "Lecture impossible", message: errorMessage(err), retry: true };
  }
}

export function ProtectedVideoPlayer({ courseId, lessonId, title, startAt = 0, completed = false, onPosition, onComplete }: ProtectedVideoPlayerProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<HlsType | null>(null);

  const tokenRef = useRef("");
  const expRef = useRef(0);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const refreshing = useRef<Promise<void> | null>(null);

  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<PlayerError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [watermark, setWatermark] = useState("");
  const [rate, setRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [pseudoFs, setPseudoFs] = useState(false);
  const [fsSupported, setFsSupported] = useState(false);
  const speedId = useId();
  const hintId = useId();

  // Callbacks via refs : le lecteur n'est jamais réinitialisé quand le parent se re-rend.
  const cb = useRef({ onPosition, onComplete, startAt, completed });
  cb.current = { onPosition, onComplete, startAt, completed };

  useEffect(() => {
    setRate(readRate());
    const d = document as Document & { webkitFullscreenEnabled?: boolean };
    setFsSupported(Boolean(d.fullscreenEnabled || d.webkitFullscreenEnabled));
  }, []);

  /* ── Jeton de lecture ── */

  const applyPlayback = useCallback((pb: { token: string; expiresAt: number; watermark: string }) => {
    tokenRef.current = pb.token;
    const expMs = pb.expiresAt < 1e12 ? pb.expiresAt * 1000 : pb.expiresAt;
    // Tolérance au décalage d'horloge : jamais plus que la durée de vie nominale du jeton.
    expRef.current = Math.min(expMs, Date.now() + LIMITS.playbackTokenTtlSec * 1000);
    setWatermark(pb.watermark);
  }, []);

  const refreshToken = useCallback(async (): Promise<void> => {
    if (refreshing.current) return refreshing.current;
    const p = (async () => {
      const pb = await callFn("getPlayback", { courseId, lessonId, deviceId: getDeviceId() });
      applyPlayback(pb);
      scheduleRefresh();
    })().finally(() => {
      refreshing.current = null;
    });
    refreshing.current = p;
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, lessonId, applyPlayback]);

  function scheduleRefresh() {
    clearTimeout(refreshTimer.current);
    const delay = Math.max(5_000, expRef.current - Date.now() - REFRESH_BEFORE_MS);
    refreshTimer.current = setTimeout(() => {
      refreshToken().catch((err) => {
        const e = playbackError(err);
        // Limite d'appareils / droit retiré : on coupe la lecture. Erreur réseau : nouvelle tentative à la volée.
        if (e.title !== "Problème de connexion") fail(e);
      });
    }, delay);
  }

  function fail(e: PlayerError) {
    videoRef.current?.pause();
    hlsRef.current?.destroy();
    hlsRef.current = null;
    clearTimeout(refreshTimer.current);
    setError(e);
    setStatus("error");
  }

  /* ── Initialisation HLS ── */

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    let netRetries = 0;
    let mediaRecoveries = 0;
    let keyRetries = 0;
    setStatus("loading");
    setError(null);
    setNotice(null);

    (async () => {
      let pb;
      try {
        pb = await callFn("getPlayback", { courseId, lessonId, deviceId: getDeviceId() });
      } catch (err) {
        if (!cancelled) fail(playbackError(err));
        return;
      }
      if (cancelled) return;
      applyPlayback(pb);
      scheduleRefresh();

      let masterOk = false;
      try {
        const u = new URL(pb.masterUrl, window.location.href);
        masterOk = u.protocol === "https:" || u.hostname === "localhost" || u.hostname === "127.0.0.1";
      } catch {
        masterOk = false;
      }
      if (!masterOk) return fail({ title: "Vidéo indisponible", message: "Source vidéo invalide.", retry: false });

      const { default: Hls } = await import("hls.js");
      if (cancelled) return;
      if (!Hls.isSupported()) {
        return fail({
          title: "Mettez à jour votre navigateur",
          message: "Votre navigateur ne permet pas la lecture sécurisée de nos vidéos. Mettez-le à jour (ou utilisez Chrome, Firefox, Edge ou Safari récent) puis réessayez.",
          retry: false,
        });
      }

      const hls = new Hls({
        enableWorker: true,
        backBufferLength: 60,
        maxBufferLength: 30,
        xhrSetup: async (xhr, url) => {
          if (!isKeyUrl(url)) return;
          if (Date.now() > expRef.current - 15_000) {
            try {
              await refreshToken();
            } catch {
              /* la requête partira avec l'ancien jeton ; l'erreur sera traitée par KEY_LOAD_ERROR */
            }
          }
          xhr.open("GET", url, true);
          xhr.setRequestHeader("Authorization", `Bearer ${tokenRef.current}`);
        },
      });
      hlsRef.current = hls;

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!cancelled) setStatus("ready");
      });
      hls.on(Hls.Events.FRAG_LOADED, () => {
        netRetries = 0;
        keyRetries = 0;
        setNotice(null);
      });
      hls.on(Hls.Events.ERROR, (_evt, data: ErrorData) => {
        if (cancelled) return;
        const httpCode = data.response?.code;

        if (data.details === Hls.ErrorDetails.KEY_LOAD_ERROR && (httpCode === 401 || httpCode === 403)) {
          if (keyRetries++ < 2) {
            refreshToken()
              .then(() => hls.startLoad(video.currentTime))
              .catch((err) => fail(playbackError(err)));
          } else {
            fail({ title: "Lecture interrompue", message: "Votre session de lecture n'a pas pu être renouvelée.", retry: true });
          }
          return;
        }
        if (httpCode === 429) {
          return fail({ title: "Trop de requêtes", message: "Patientez quelques minutes avant de reprendre la lecture.", retry: true });
        }
        if (!data.fatal) return;

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          if (netRetries < 3) {
            const wait = 1000 * 2 ** netRetries++;
            setNotice("Connexion instable, nouvelle tentative…");
            setTimeout(() => !cancelled && hlsRef.current === hls && hls.startLoad(video.currentTime), wait);
          } else {
            fail({ title: "Problème de connexion", message: "La vidéo n'a pas pu être chargée. Vérifiez votre connexion internet.", retry: true });
          }
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          if (mediaRecoveries === 0) hls.recoverMediaError();
          else if (mediaRecoveries === 1) {
            hls.swapAudioCodec();
            hls.recoverMediaError();
          } else fail({ title: "Erreur de lecture", message: "La vidéo n'a pas pu être décodée par votre navigateur.", retry: true });
          mediaRecoveries++;
        } else {
          fail({ title: "Erreur de lecture", message: "Une erreur inattendue est survenue pendant la lecture.", retry: true });
        }
      });

      hls.loadSource(pb.masterUrl);
      hls.attachMedia(video);
    })();

    return () => {
      cancelled = true;
      clearTimeout(refreshTimer.current);
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, lessonId, attempt]);

  /* ── Reprise, sauvegarde de position, complétion ── */

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let lastSaved = cb.current.startAt ?? 0;
    let lastSaveAt = Date.now();
    let completeSent = cb.current.completed;
    let resumed = false;

    const save = (t: number, minDelta: number) => {
      if (!Number.isFinite(t) || Math.abs(t - lastSaved) < minDelta) return;
      lastSaved = t;
      lastSaveAt = Date.now();
      cb.current.onPosition?.(t);
    };
    const onMeta = () => {
      video.defaultPlaybackRate = readRate();
      video.playbackRate = video.defaultPlaybackRate;
      const s = cb.current.startAt ?? 0;
      if (!resumed && s > 5 && video.duration && s < video.duration - 10) video.currentTime = s;
      resumed = true;
    };
    const onTime = () => {
      const t = video.currentTime;
      if (!completeSent && video.duration > 0 && t / video.duration >= COMPLETE_RATIO) {
        completeSent = true;
        lastSaved = t;
        lastSaveAt = Date.now();
        cb.current.onComplete?.(t);
        return;
      }
      if (Date.now() - lastSaveAt >= SAVE_EVERY_MS) save(t, SAVE_MIN_DELTA);
    };
    const onPause = () => save(video.currentTime, 1);
    const onFsBegin = () => {
      // iOS : plein écran natif de la balise vidéo (sans filigrane) → refusé.
      (video as HTMLVideoElement & { webkitExitFullscreen?: () => void }).webkitExitFullscreen?.();
    };

    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("pause", onPause);
    video.addEventListener("webkitbeginfullscreen", onFsBegin);
    return () => {
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("webkitbeginfullscreen", onFsBegin);
      if (resumed) save(video.currentTime, 1);
    };
  }, [courseId, lessonId]);

  /* ── Vitesse ── */

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.defaultPlaybackRate = rate;
    v.playbackRate = rate;
    try {
      localStorage.setItem(RATE_KEY, String(rate));
    } catch {
      /* préférence non mémorisée */
    }
  }, [rate]);

  /* ── Plein écran (sur le conteneur, pour garder le filigrane) ── */

  useEffect(() => {
    const onChange = () => {
      const d = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
      const el = document.fullscreenElement ?? d.webkitFullscreenElement ?? null;
      // La vidéo seule ne doit jamais passer en plein écran (le filigrane serait hors cadre).
      if (el && el === videoRef.current) {
        void (document.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
        return;
      }
      setFullscreen(el === wrapperRef.current && el !== null);
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);

  useEffect(() => {
    if (!pseudoFs) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [pseudoFs]);

  const toggleFullscreen = useCallback(async () => {
    const el = wrapperRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null;
    if (!el) return;
    const d = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
    if (!fsSupported) {
      setPseudoFs((v) => !v);
      return;
    }
    try {
      if (document.fullscreenElement ?? d.webkitFullscreenElement) await (document.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
      else await (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.());
    } catch {
      setPseudoFs((v) => !v);
    }
  }, [fsSupported]);

  const isFs = fullscreen || pseudoFs;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target.tagName === "SELECT" || target.tagName === "INPUT") return;
    const v = videoRef.current;
    if (!v) return;
    switch (e.key) {
      case "f":
      case "F":
        e.preventDefault();
        void toggleFullscreen();
        break;
      case "k":
      case "K":
        e.preventDefault();
        if (v.paused) void v.play().catch(() => {});
        else v.pause();
        break;
      case "j":
      case "J":
        e.preventDefault();
        v.currentTime = Math.max(0, v.currentTime - 10);
        break;
      case "l":
      case "L":
        e.preventDefault();
        v.currentTime = Math.min(v.duration || Infinity, v.currentTime + 10);
        break;
      case "Escape":
        if (pseudoFs) {
          e.preventDefault();
          setPseudoFs(false);
        }
        break;
    }
  }

  return (
    <div
      ref={wrapperRef}
      className={cx(
        "relative flex flex-col overflow-hidden bg-black text-white select-none",
        isFs ? "h-full w-full" : "rounded-2xl shadow-lg ring-1 ring-ink-900/10",
        pseudoFs && "fixed inset-0 z-[100] rounded-none",
      )}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onKeyDown={onKeyDown}
      role="region"
      aria-label={title ? `Lecteur vidéo : ${title}` : "Lecteur vidéo"}
      aria-describedby={hintId}
    >
      <div className={cx("relative w-full", isFs ? "min-h-0 flex-1" : "aspect-video")}>
        <video
          ref={videoRef}
          className="absolute inset-0 size-full bg-black object-contain"
          controls={status === "ready"}
          controlsList="nodownload nofullscreen noremoteplayback"
          disablePictureInPicture
          disableRemotePlayback
          playsInline
          preload="metadata"
          aria-label={title}
          onDoubleClick={(e) => {
            e.preventDefault();
            void toggleFullscreen();
          }}
        />
        <Watermark text={watermark} />

        {status === "loading" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/60" role="status">
            <Spinner className="size-8 text-white" />
            <span className="text-sm text-white/80">Préparation de la vidéo…</span>
          </div>
        )}
        {status === "error" && error && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-ink-950/90 p-6" role="alert">
            <div className="max-w-md text-center">
              <AlertTriangle className="mx-auto size-8 text-gold-400" aria-hidden />
              <p className="mt-3 font-semibold">{error.title}</p>
              <p className="mt-1 text-sm text-ink-200">{error.message}</p>
              {error.retry && (
                <Button variant="gold" size="sm" className="mt-4" onClick={() => setAttempt((a) => a + 1)}>
                  <RotateCcw className="size-4" aria-hidden />
                  Réessayer
                </Button>
              )}
            </div>
          </div>
        )}
        {notice && status === "ready" && (
          <div className="absolute top-3 left-1/2 z-20 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-xs" role="status">
            {notice}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 border-t border-white/10 bg-ink-950 px-3 py-2 text-xs text-ink-200">
        <label htmlFor={speedId} className="sr-only">
          Vitesse de lecture
        </label>
        <select
          id={speedId}
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          className="rounded-md border-0 bg-white/10 py-1 pr-7 pl-2 text-xs text-white focus:ring-2 focus:ring-brand-400"
        >
          {SPEEDS.map((s) => (
            <option key={s} value={s} className="text-ink-900">
              {s === 1 ? "Vitesse normale" : `${s.toLocaleString("fr-FR")}×`}
            </option>
          ))}
        </select>
        <span id={hintId} className="hidden flex-1 truncate text-ink-400 sm:block">
          Raccourcis : K lecture/pause · J/L −10 s/+10 s · F plein écran
        </span>
        <span className="flex-1 sm:hidden" />
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-white hover:bg-white/10"
          aria-label={isFs ? "Quitter le plein écran" : "Plein écran"}
          aria-pressed={isFs}
        >
          {isFs ? <Minimize className="size-4" aria-hidden /> : <Maximize className="size-4" aria-hidden />}
          <span className="hidden sm:inline">{isFs ? "Quitter" : "Plein écran"}</span>
        </button>
      </div>
    </div>
  );
}
