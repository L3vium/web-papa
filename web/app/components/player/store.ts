/**
 * État partagé du lecteur (temps, lecture, vitesse, sous-titres, retranscription) et commandes.
 * La page de leçon crée un PlayerStore et le passe au lecteur ; la retranscription, les slides
 * synchronisées et la barre de contrôle s'y abonnent via usePlayer(store, sélecteur).
 */
import { useSyncExternalStore } from "react";
import type { TranscriptSegment } from "@shared/models";

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const;
const RATE_KEY = "fc.playbackRate";
const VOLUME_KEY = "fc.volume";
const CAPTIONS_KEY = "fc.captions";

export interface PlayerState {
  ready: boolean;
  currentTime: number;
  duration: number;
  paused: boolean;
  ended: boolean;
  /** Plage tamponnée devant la tête de lecture (secondes, fin). */
  bufferedEnd: number;
  rate: number;
  volume: number;
  muted: boolean;
  captions: boolean;
  fullscreen: boolean;
  transcript: TranscriptSegment[] | null;
  /** Lecture démarrée au moins une fois (masque le grand bouton lecture). */
  started: boolean;
}

function read<T>(key: string, parse: (s: string) => T | undefined, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* préférence non mémorisée */
  }
}

export const readRate = () => read(RATE_KEY, (s) => ((SPEEDS as readonly number[]).includes(Number(s)) ? Number(s) : undefined), 1);

export class PlayerStore {
  private listeners = new Set<() => void>();
  private state: PlayerState = {
    ready: false,
    currentTime: 0,
    duration: 0,
    paused: true,
    ended: false,
    bufferedEnd: 0,
    rate: 1,
    volume: 1,
    muted: false,
    captions: false,
    fullscreen: false,
    transcript: null,
    started: false,
  };
  video: HTMLVideoElement | null = null;
  /** Fournies par le lecteur (plein écran sur le conteneur). */
  fullscreenHandlers: { toggle?: () => void; exit?: () => void } = {};

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = () => this.state;

  set(patch: Partial<PlayerState>) {
    let changed = false;
    for (const k in patch) {
      if (this.state[k as keyof PlayerState] !== patch[k as keyof PlayerState]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  /** Branche l'élément vidéo : l'état suit ses événements. Renvoie la fonction de débranchement. */
  attach(video: HTMLVideoElement): () => void {
    this.video = video;
    const rate = readRate();
    const volume = read(VOLUME_KEY, (s) => (Number(s) >= 0 && Number(s) <= 1 ? Number(s) : undefined), 1);
    const captions = read(CAPTIONS_KEY, (s) => s === "1", false);
    video.volume = volume;
    video.defaultPlaybackRate = rate;
    video.playbackRate = rate;
    this.set({ rate, volume, captions, muted: video.muted });

    const sync = () => {
      const b = video.buffered;
      let bufferedEnd = 0;
      for (let i = 0; i < b.length; i++) if (b.start(i) <= video.currentTime + 0.5) bufferedEnd = Math.max(bufferedEnd, b.end(i));
      this.set({
        currentTime: video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        paused: video.paused,
        ended: video.ended,
        bufferedEnd,
      });
    };
    const onPlay = () => {
      this.set({ started: true });
      sync();
    };
    const onRate = () => {
      // Certains navigateurs réinitialisent la vitesse au chargement : on réapplique la préférence.
      this.set({ rate: video.playbackRate });
    };
    const onVolume = () => this.set({ volume: video.volume, muted: video.muted });
    const events = ["timeupdate", "durationchange", "loadedmetadata", "pause", "seeked", "seeking", "ended", "progress", "emptied"] as const;
    for (const e of events) video.addEventListener(e, sync);
    video.addEventListener("play", onPlay);
    video.addEventListener("ratechange", onRate);
    video.addEventListener("volumechange", onVolume);
    return () => {
      for (const e of events) video.removeEventListener(e, sync);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("ratechange", onRate);
      video.removeEventListener("volumechange", onVolume);
      if (this.video === video) this.video = null;
    };
  }

  play() {
    void this.video?.play().catch(() => {});
  }
  pause() {
    this.video?.pause();
  }
  toggle() {
    const v = this.video;
    if (!v || !this.state.ready) return;
    if (v.paused || v.ended) this.play();
    else v.pause();
  }
  seek(t: number, opts: { play?: boolean } = {}) {
    const v = this.video;
    if (!v) return;
    const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Number.POSITIVE_INFINITY;
    v.currentTime = Math.max(0, Math.min(d - 0.05, t));
    this.set({ currentTime: v.currentTime, ended: false });
    if (opts.play) this.play();
  }
  skip(delta: number) {
    if (this.video) this.seek(this.video.currentTime + delta);
  }
  setRate(r: number) {
    const v = this.video;
    if (!(SPEEDS as readonly number[]).includes(r)) return;
    if (v) {
      v.defaultPlaybackRate = r;
      v.playbackRate = r;
    }
    write(RATE_KEY, String(r));
    this.set({ rate: r });
  }
  stepRate(dir: 1 | -1) {
    const i = SPEEDS.indexOf(this.state.rate as (typeof SPEEDS)[number]);
    const next = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, (i < 0 ? 2 : i) + dir))]!;
    this.setRate(next);
  }
  setVolume(vol: number) {
    const v = this.video;
    const x = Math.max(0, Math.min(1, vol));
    if (v) {
      v.volume = x;
      v.muted = x === 0;
    }
    write(VOLUME_KEY, String(x));
  }
  toggleMute() {
    const v = this.video;
    if (!v) return;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.6;
  }
  setCaptions(on: boolean) {
    write(CAPTIONS_KEY, on ? "1" : "0");
    this.set({ captions: on });
  }
  toggleFullscreen() {
    this.fullscreenHandlers.toggle?.();
  }
  exitFullscreen() {
    this.fullscreenHandlers.exit?.();
  }
}

/** Abonnement à une partie de l'état (le sélecteur doit renvoyer une valeur stable : primitive ou référence de l'état). */
export function usePlayer<T>(store: PlayerStore, selector: (s: PlayerState) => T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getState()),
    () => selector(store.getState()),
  );
}

/** 83 → "1:23", 3725 → "1:02:05". */
export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** Texte accessible : 83 → "1 minute 23 secondes". */
export function spokenTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} heure${h > 1 ? "s" : ""}`);
  if (m) parts.push(`${m} minute${m > 1 ? "s" : ""}`);
  if (r || !parts.length) parts.push(`${r} seconde${r > 1 ? "s" : ""}`);
  return parts.join(" ");
}
