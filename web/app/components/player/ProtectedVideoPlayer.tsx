/**
 * Lecteur vidéo protégé — voir docs/VIDEO_PIPELINE.md.
 *
 *  1. `getPlayback` (callable) vérifie l'accès et renvoie : source, jeton court, filigrane, retranscription.
 *  2. Le moteur média (engine.ts — hls.js aujourd'hui, Shaka + DRM en phase 6) charge la source ;
 *     seules les requêtes vers /api/video-key reçoivent `Authorization: Bearer <jeton>`.
 *  3. Le jeton est renouvelé ~60 s avant expiration (et à la volée si une clé est refusée).
 *  4. Filigrane dynamique toujours visible, y compris en plein écran (plein écran sur le conteneur,
 *     jamais sur la balise vidéo) et au-dessus du support de slides.
 *  5. Contrôles personnalisés (pas de contrôles natifs) : pas de téléchargement, pas d'image dans
 *     l'image, pas de menu contextuel.
 *
 * Mises en page : talking-head (la vidéo est la scène), presenter (le support est la scène, la vidéo
 * en vignette inversable/agrandissable), voice-slides (le support est la scène, la vidéo est masquée,
 * seul le son est lu).
 *
 * Sans DRM, une capture d'écran reste possible : ces mesures la compliquent et rendent toute fuite traçable.
 */
import { AlertTriangle, ArrowLeftRight, Maximize2, Minimize2, Play, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { LIMITS } from "@shared/constants";
import type { LessonLayout } from "@shared/models";
import { activeSegmentIndex, segmentsToVtt } from "@shared/transcript";
import type { Chapter } from "~/components/deck/model";
import { Button, cx, Spinner } from "~/components/ui";
import { callFn } from "~/lib/api";
import { getDeviceId } from "~/lib/device";
import { ControlBar } from "./Controls";
import { attachEngine, type MediaEngine } from "./engine";
import { isConnectionError, playbackError, type PlayerError } from "./errors";
import { PlayerStore, readRate, usePlayer } from "./store";
import { Watermark } from "./Watermark";
import { WatchTracker } from "./watchTracker";
// Phase 6 — DRM
import { Shield, ShieldCheck } from "lucide-react";
import type { DrmSecurityInfo, PlaybackDrm } from "@shared/drm";

export { PlayerStore } from "./store";

export interface ProtectedVideoPlayerProps {
  courseId: string;
  lessonId: string;
  title?: string;
  /** Position de reprise (secondes). */
  startAt?: number;
  /** Démarrer exactement à `startAt` (lien `?t=`) plutôt qu'une reprise tolérante. */
  exactStart?: boolean;
  /** Leçon déjà terminée : n'émet plus onComplete. */
  completed?: boolean;
  /** Sauvegarde de la position (throttlée par le lecteur). */
  onPosition?: (seconds: number) => void;
  /** Appelé une fois quand ≥ 90 % de la vidéo a été vue. */
  onComplete?: (seconds: number) => void;
  /** Fin de la vidéo. */
  onEnded?: () => void;
  /** État partagé avec la page (retranscription, slides synchronisées). Créé en interne si absent. */
  store?: PlayerStore;
  layout?: LessonLayout;
  /** Chapitres affichés sur la barre de progression (dérivés des cues). */
  chapters?: Chapter[];
  /** Support de slides synchronisé (mises en page presenter / voice-slides). */
  deck?: ReactNode;
  /** Contenu superposé à la scène (ex. compte à rebours « Leçon suivante »). */
  overlay?: ReactNode;
}

const SAVE_EVERY_MS = 15_000;
const SAVE_MIN_DELTA = 5;
const COMPLETE_RATIO = 0.9;
const REFRESH_BEFORE_MS = 60_000;
const HIDE_CONTROLS_MS = 2600;

type Doc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void; webkitFullscreenEnabled?: boolean };

/** Cible clavier à ignorer (champ de saisie, éditeur, contrôle qui gère lui-même la touche). */
function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (el as HTMLInputElement).type;
    return !["button", "checkbox", "radio", "range", "submit", "reset"].includes(type);
  }
  return false;
}
const ownsArrows = (el: EventTarget | null) =>
  el instanceof HTMLElement && (!!el.closest("[role=slider],[role=tab],[role=tablist],[role=menu],[role=radiogroup],[role=listbox]") || (el as HTMLInputElement).type === "range" || (el as HTMLInputElement).type === "radio");
const ownsSpace = (el: EventTarget | null) =>
  el instanceof HTMLElement && (!!el.closest("button,a,summary,label,[role=button],[role=tab],[role=menuitemradio],[role=link]") || (el as HTMLInputElement).type === "checkbox");

export function ProtectedVideoPlayer({
  courseId,
  lessonId,
  title,
  startAt = 0,
  exactStart = false,
  completed = false,
  onPosition,
  onComplete,
  onEnded,
  store: externalStore,
  layout = "talking-head",
  chapters = [],
  deck,
  overlay,
}: ProtectedVideoPlayerProps) {
  const internalStore = useMemo(() => new PlayerStore(), []);
  const store = externalStore ?? internalStore;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const engineRef = useRef<MediaEngine | null>(null);

  const tokenRef = useRef("");
  const expRef = useRef(0);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const refreshing = useRef<Promise<void> | null>(null);

  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<PlayerError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [watermark, setWatermark] = useState("");
  const [pseudoFs, setPseudoFs] = useState(false);
  const [nativeFs, setNativeFs] = useState(false);
  const [fsSupported, setFsSupported] = useState(false);
  const [swapped, setSwapped] = useState(false);
  const [bigThumb, setBigThumb] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const hintId = useId();
  // Phase 6 — DRM : données de licence courantes + niveau de protection réellement obtenu.
  const drmRef = useRef<PlaybackDrm | null>(null);
  const [security, setSecurity] = useState<DrmSecurityInfo | null>(null);

  const hasDeck = !!deck && layout !== "talking-head";
  const videoMain = !hasDeck || (layout === "presenter" && swapped);
  const audioOnly = hasDeck && layout === "voice-slides";
  const isFs = nativeFs || pseudoFs;

  const paused = usePlayer(store, (s) => s.paused);
  const ended = usePlayer(store, (s) => s.ended);
  const started = usePlayer(store, (s) => s.started);
  const captionsOn = usePlayer(store, (s) => s.captions);
  const transcript = usePlayer(store, (s) => s.transcript);
  const hasCaptions = !!transcript && transcript.length > 0;

  // Callbacks via refs : le lecteur n'est jamais réinitialisé quand le parent se re-rend.
  const cb = useRef({ onPosition, onComplete, onEnded, startAt, exactStart, completed });
  cb.current = { onPosition, onComplete, onEnded, startAt, exactStart, completed };

  useEffect(() => {
    const d = document as Doc;
    setFsSupported(Boolean(d.fullscreenEnabled || d.webkitFullscreenEnabled));
  }, []);

  /* ── Jeton de lecture ── */

  const fail = useCallback(
    (e: PlayerError) => {
      videoRef.current?.pause();
      engineRef.current?.destroy();
      engineRef.current = null;
      clearTimeout(refreshTimer.current);
      setError(e);
      setStatus("error");
      store.set({ ready: false });
    },
    [store],
  );

  const applyPlayback = useCallback(
    (pb: { token: string; expiresAt: number; watermark: string; transcript?: { start: number; end: number; text: string }[] | null; drm?: PlaybackDrm | null }) => {
      tokenRef.current = pb.token;
      drmRef.current = pb.drm ?? null; // Phase 6 — DRM
      const expMs = pb.expiresAt < 1e12 ? pb.expiresAt * 1000 : pb.expiresAt;
      // Tolérance au décalage d'horloge : jamais plus que la durée de vie nominale du jeton.
      expRef.current = Math.min(expMs, Date.now() + LIMITS.playbackTokenTtlSec * 1000);
      setWatermark(pb.watermark);
      if (pb.transcript !== undefined) store.set({ transcript: pb.transcript?.length ? pb.transcript : null });
    },
    [store],
  );

  const scheduleRefreshRef = useRef<() => void>(() => {});
  const refreshToken = useCallback(async (): Promise<void> => {
    if (refreshing.current) return refreshing.current;
    const p = (async () => {
      const pb = await callFn("getPlayback", { courseId, lessonId, deviceId: getDeviceId() });
      applyPlayback(pb);
      scheduleRefreshRef.current();
    })().finally(() => {
      refreshing.current = null;
    });
    refreshing.current = p;
    return p;
  }, [courseId, lessonId, applyPlayback]);

  scheduleRefreshRef.current = () => {
    clearTimeout(refreshTimer.current);
    const delay = Math.max(5_000, expRef.current - Date.now() - REFRESH_BEFORE_MS);
    refreshTimer.current = setTimeout(() => {
      refreshToken().catch((err) => {
        const e = playbackError(err);
        // Limite d'appareils / droit retiré : on coupe la lecture. Erreur réseau : nouvelle tentative à la volée.
        if (!isConnectionError(e)) fail(e);
      });
    }, delay);
  };

  /* ── Initialisation : getPlayback puis moteur média ── */

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    setStatus("loading");
    setError(null);
    setNotice(null);
    store.set({ ready: false });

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
      scheduleRefreshRef.current();

      setSecurity(null); // Phase 6 — DRM
      const engine = await attachEngine(
        video,
        {
          masterUrl: pb.masterUrl,
          token: () => tokenRef.current,
          expiresAt: () => expRef.current,
          refreshToken,
          // Phase 6 — DRM
          protection: pb.protection ?? "aes128",
          drm: () => drmRef.current,
        },
        {
          onSecurity: (info) => !cancelled && setSecurity(info), // Phase 6 — DRM
          onReady: () => {
            if (cancelled) return;
            setStatus("ready");
            store.set({ ready: true });
          },
          onNotice: (msg) => !cancelled && setNotice(msg),
          onFatal: (e) => !cancelled && fail(e),
          onTokenError: (err) => !cancelled && fail(playbackError(err)),
        },
      );
      if (cancelled) engine.destroy();
      else engineRef.current = engine;
    })();

    return () => {
      cancelled = true;
      clearTimeout(refreshTimer.current);
      engineRef.current?.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, lessonId, attempt]);

  /* ── État partagé + statistiques d'audience ── */

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    return store.attach(video);
  }, [store]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const tracker = new WatchTracker(video, { courseId, lessonId });
    return () => tracker.stop();
  }, [courseId, lessonId]);

  /* ── Reprise, sauvegarde de position, complétion, fin ── */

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
      const rate = readRate();
      video.defaultPlaybackRate = rate;
      video.playbackRate = rate;
      const s = cb.current.startAt ?? 0;
      if (!resumed && video.duration) {
        if (cb.current.exactStart && s > 0 && s < video.duration) video.currentTime = s;
        else if (s > 5 && s < video.duration - 10) video.currentTime = s;
      }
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
    const onEnd = () => cb.current.onEnded?.();
    const onFsBegin = () => {
      // iOS : plein écran natif de la balise vidéo (sans filigrane) → refusé.
      (video as HTMLVideoElement & { webkitExitFullscreen?: () => void }).webkitExitFullscreen?.();
    };

    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnd);
    video.addEventListener("webkitbeginfullscreen", onFsBegin);
    return () => {
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnd);
      video.removeEventListener("webkitbeginfullscreen", onFsBegin);
      if (resumed) save(video.currentTime, 1);
    };
  }, [courseId, lessonId]);

  /* ── Sous-titres : WebVTT généré depuis la retranscription ── */

  const vttUrl = useMemo(() => {
    if (!transcript?.length || typeof URL === "undefined") return null;
    return URL.createObjectURL(new Blob([segmentsToVtt(transcript)], { type: "text/vtt" }));
  }, [transcript]);
  useEffect(() => () => void (vttUrl && URL.revokeObjectURL(vttUrl)), [vttUrl]);
  useEffect(() => {
    // Piste chargée mais rendue par nos soins (même rendu dans toutes les mises en page, y compris audio seul).
    const track = videoRef.current?.textTracks?.[0];
    if (track) track.mode = "hidden";
  }, [vttUrl]);

  /* ── Plein écran (sur le conteneur, pour garder le filigrane) ── */

  useEffect(() => {
    const onChange = () => {
      const d = document as Doc;
      const el = document.fullscreenElement ?? d.webkitFullscreenElement ?? null;
      // La vidéo seule ne doit jamais passer en plein écran (le filigrane serait hors cadre).
      if (el && el === videoRef.current) {
        void (document.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
        return;
      }
      setNativeFs(el === wrapperRef.current && el !== null);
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

  useEffect(() => store.set({ fullscreen: isFs }), [isFs, store]);

  const toggleFullscreen = useCallback(async () => {
    const el = wrapperRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null;
    if (!el) return;
    const d = document as Doc;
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

  const exitFullscreen = useCallback(() => {
    const d = document as Doc;
    setPseudoFs(false);
    if (document.fullscreenElement ?? d.webkitFullscreenElement) void (document.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
  }, []);

  useEffect(() => {
    store.fullscreenHandlers = { toggle: () => void toggleFullscreen(), exit: exitFullscreen };
    return () => {
      store.fullscreenHandlers = {};
    };
  }, [store, toggleFullscreen, exitFullscreen]);

  /* ── Raccourcis clavier (page entière, hors champs de saisie et boîtes de dialogue) ── */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target) || document.querySelector("dialog[open]")) return;
      const s = store.getState();
      const handle = (fn: () => void) => {
        e.preventDefault();
        fn();
        setControlsVisible(true);
      };
      switch (e.key) {
        case " ":
          if (!ownsSpace(e.target)) handle(() => store.toggle());
          break;
        case "k":
        case "K":
          handle(() => store.toggle());
          break;
        case "j":
        case "J":
          handle(() => store.skip(-10));
          break;
        case "l":
        case "L":
          handle(() => store.skip(10));
          break;
        case "ArrowLeft":
          if (!ownsArrows(e.target)) handle(() => store.skip(-5));
          break;
        case "ArrowRight":
          if (!ownsArrows(e.target)) handle(() => store.skip(5));
          break;
        case ">":
          handle(() => store.stepRate(1));
          break;
        case "<":
          handle(() => store.stepRate(-1));
          break;
        case "f":
        case "F":
          handle(() => void toggleFullscreen());
          break;
        case "c":
        case "C":
          if (s.transcript?.length) handle(() => store.setCaptions(!s.captions));
          break;
        case "m":
        case "M":
          handle(() => store.toggleMute());
          break;
        case "Escape":
          if (pseudoFs) handle(() => setPseudoFs(false));
          break;
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [store, toggleFullscreen, pseudoFs]);

  /* ── Masquage automatique des contrôles superposés (talking-head) ── */

  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const poke = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      const w = wrapperRef.current;
      if (w && w.contains(document.activeElement) && document.activeElement !== w) return;
      setControlsVisible(false);
    }, HIDE_CONTROLS_MS);
  }, []);
  useEffect(() => {
    if (paused || ended) {
      clearTimeout(hideTimer.current);
      setControlsVisible(true);
    } else poke();
  }, [paused, ended, poke]);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  const overlayControls = !hasDeck;
  const showControls = !overlayControls || controlsVisible || paused || ended || status !== "ready";

  /* ── Rendu ── */

  const thumbPos = cx("absolute right-3 bottom-3 aspect-video transition-[width] duration-300", bigThumb ? "w-[42%]" : "w-[24%] min-w-28");
  const thumbBox = cx(thumbPos, "z-[5] overflow-hidden rounded-lg bg-black shadow-2xl ring-1 ring-white/25");

  return (
    <div
      ref={wrapperRef}
      className={cx(
        "relative flex flex-col overflow-hidden bg-black text-white select-none",
        isFs ? "h-full w-full" : "rounded-xl shadow-lg ring-1 ring-ink-900/10",
        pseudoFs && "fixed inset-0 z-[100] rounded-none",
        overlayControls && !showControls && "cursor-none",
      )}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onPointerMove={overlayControls ? poke : undefined}
      onFocus={overlayControls ? () => setControlsVisible(true) : undefined}
      role="region"
      aria-label={title ? `Lecteur : ${title}` : "Lecteur vidéo"}
      aria-describedby={hintId}
    >
      <p id={hintId} className="sr-only">
        Raccourcis : K ou Espace lecture/pause, J et L reculer/avancer de 10 secondes, flèches gauche/droite 5 secondes, Maj+point et Maj+virgule
        vitesse, F plein écran, C sous-titres, M son.
      </p>
      <div className={cx("relative w-full", isFs ? "min-h-0 flex-1" : "aspect-video")}>
        {/* Support (scène ou vignette) */}
        {hasDeck && (
          <div className={videoMain ? thumbBox : "absolute inset-0"} aria-hidden={videoMain ? true : undefined} inert={videoMain ? true : undefined}>
            {deck}
          </div>
        )}

        {/* Vidéo (scène, vignette ou masquée) */}
        <div className={cx(audioOnly ? "hidden" : videoMain ? "absolute inset-0" : thumbBox)} onClick={videoMain ? () => store.toggle() : undefined}>
          <video
            ref={videoRef}
            className="absolute inset-0 size-full bg-black object-contain"
            controls={false}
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
          >
            {vttUrl && <track kind="subtitles" srcLang="fr" label="Français" src={vttUrl} />}
          </video>
        </div>

        {/* Vignette : inverser / agrandir (presenter) */}
        {layout === "presenter" && hasDeck && (
          <div className={cx(thumbPos, "pointer-events-none z-[11]")}>
            <div className="pointer-events-auto absolute top-1.5 right-1.5 flex gap-1">
              <button
                type="button"
                onClick={() => setSwapped((v) => !v)}
                className="rounded-md bg-black/60 p-1.5 text-white hover:bg-black/80"
                aria-label={swapped ? "Afficher les slides en grand" : "Afficher la vidéo en grand"}
                title="Inverser vidéo et slides"
              >
                <ArrowLeftRight className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setBigThumb((v) => !v)}
                className="rounded-md bg-black/60 p-1.5 text-white hover:bg-black/80"
                aria-label={bigThumb ? "Réduire la vignette" : "Agrandir la vignette"}
                aria-pressed={bigThumb}
              >
                {bigThumb ? <Minimize2 className="size-3.5" aria-hidden /> : <Maximize2 className="size-3.5" aria-hidden />}
              </button>
            </div>
          </div>
        )}

        <Watermark text={watermark} variant={videoMain ? "video" : "deck"} />

        {captionsOn && hasCaptions && <CaptionLine store={store} raised={overlayControls && showControls} />}

        {/* Grand bouton de lecture (avant le premier lancement) */}
        {status === "ready" && !started && (
          <button
            type="button"
            onClick={() => store.play()}
            className="absolute top-1/2 left-1/2 z-20 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-ink-950/75 text-white shadow-xl ring-1 ring-white/30 backdrop-blur transition hover:scale-105 hover:bg-brand-700 sm:size-20"
            aria-label="Lancer la lecture"
          >
            <Play className="size-7 translate-x-0.5 fill-current sm:size-9" aria-hidden />
          </button>
        )}

        {status === "loading" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/60" role="status">
            <Spinner className="size-8 text-white" />
            <span className="text-sm text-white/80">Préparation de la vidéo…</span>
          </div>
        )}
        {status === "error" && error && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-ink-950/90 p-6" role="alert">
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

        {overlay && <div className="absolute inset-0 z-[25]">{overlay}</div>}

        {overlayControls && (
          <div
            className={cx(
              "absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-10 transition-opacity duration-300",
              showControls ? "opacity-100" : "pointer-events-none opacity-0",
            )}
          >
            <ControlBar store={store} chapters={chapters} hasCaptions={hasCaptions} extra={security ? <ProtectionBadge info={security} /> : null} />
          </div>
        )}
      </div>

      {!overlayControls && (
        <div className="border-t border-white/10 bg-ink-950">
          <ControlBar
            store={store}
            chapters={chapters}
            hasCaptions={hasCaptions}
            extra={
              <>
                {audioOnly ? (
                  <span className="mr-1 hidden rounded bg-white/10 px-1.5 py-0.5 text-[11px] font-medium text-white/70 lg:inline" title="Leçon audio accompagnée de slides">
                    Audio + slides
                  </span>
                ) : null}
                {security && <ProtectionBadge info={security} />}
              </>
            }
          />
        </div>
      )}
    </div>
  );
}

/**
 * Phase 6 — DRM : indicateur du niveau de protection RÉELLEMENT obtenu par le moteur (jamais supposé).
 * Matériel (FairPlay, PlayReady SL3000, Widevine L1) → « Protection renforcée active » ; sinon DRM logiciel.
 */
function ProtectionBadge({ info }: { info: DrmSecurityInfo }) {
  const Icon = info.hardware ? ShieldCheck : Shield;
  const text = info.hardware ? "Protection renforcée active" : "Protection standard";
  const detail = info.hardware
    ? `DRM matériel (${info.label}) : la vidéo n'apparaît pas dans les captures et enregistrements d'écran sur cet appareil.`
    : `DRM logiciel (${info.label}) : la vidéo est chiffrée, mais une capture d'écran reste possible sur cet appareil. Le filigrane nominatif reste actif.`;
  return (
    <span
      className={cx("mr-1 inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium", info.hardware ? "bg-brand-500/20 text-brand-200" : "bg-white/10 text-white/70")}
      title={detail}
      aria-label={`${text}. ${detail}`}
      role="img"
    >
      <Icon className="size-3.5" aria-hidden />
      <span className="hidden lg:inline">{text}</span>
    </span>
  );
}

/** Sous-titre courant (calculé depuis la retranscription, identique au fichier WebVTT de la piste). */
function CaptionLine({ store, raised }: { store: PlayerStore; raised: boolean }) {
  const text = usePlayer(store, (s) => {
    const segs = s.transcript;
    if (!segs) return "";
    const i = activeSegmentIndex(segs, s.currentTime);
    const seg = i >= 0 ? segs[i] : undefined;
    return seg && s.currentTime <= seg.end ? seg.text : "";
  });
  if (!text) return null;
  return (
    <div className={cx("pointer-events-none absolute inset-x-0 z-[12] flex justify-center px-4 transition-[bottom]", raised ? "bottom-24" : "bottom-4")} aria-hidden>
      <span className="max-w-[85%] rounded-md bg-black/75 px-3 py-1 text-center text-sm leading-snug text-white sm:text-base lg:text-lg">{text}</span>
    </div>
  );
}
