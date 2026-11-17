/**
 * Collecte d'audience côté client : accumule les plages RÉELLEMENT lues (temps média, quelle que soit
 * la vitesse ; un saut ferme la plage en cours) et les envoie à trackWatch toutes les ~15 s,
 * à la pause, en fin de vidéo et quand la page passe en arrière-plan.
 */
import { callFn } from "~/lib/api";

const FLUSH_EVERY_MS = 15_000;
const MIN_RANGE_SEC = 0.25;
const MAX_PENDING = 200;
const MAX_PER_CALL = 50;

type Range = { from: number; to: number };

function randomId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "");
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export class WatchTracker {
  readonly sessionId = randomId();
  private seq = 0;
  private pending: Range[] = [];
  private retry: { seq: number; ranges: Range[] } | null = null;
  private segStart: number | null = null;
  private lastT = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private sending = false;
  private stopped = false;
  private detach: () => void = () => {};

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly target: { courseId: string; lessonId: string },
  ) {
    const v = video;
    const onPlaying = () => this.open(v.currentTime);
    const onTime = () => {
      const t = v.currentTime;
      if (this.segStart === null) {
        if (!v.paused && !v.seeking) this.open(t);
        return;
      }
      const d = t - this.lastT;
      // Saut non signalé par « seeking » (ou horloge incohérente) : on ferme la plage avant le saut.
      if (d < -0.05 || d > 4 * Math.max(1, v.playbackRate)) {
        this.close(this.lastT);
        if (!v.paused) this.open(t);
        return;
      }
      this.lastT = t;
    };
    const onSeeking = () => {
      this.close(this.lastT);
    };
    const onSeeked = () => {
      if (!v.paused) this.open(v.currentTime);
    };
    const onPause = () => {
      this.close(v.currentTime);
      void this.flush();
    };
    const onEnded = () => {
      this.close(v.duration || v.currentTime);
      void this.flush();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void this.flush();
    };
    v.addEventListener("playing", onPlaying);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("seeking", onSeeking);
    v.addEventListener("seeked", onSeeked);
    v.addEventListener("pause", onPause);
    v.addEventListener("ended", onEnded);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onVisibility);
    this.timer = setInterval(() => void this.flush(), FLUSH_EVERY_MS);
    this.detach = () => {
      v.removeEventListener("playing", onPlaying);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("seeking", onSeeking);
      v.removeEventListener("seeked", onSeeked);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("ended", onEnded);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onVisibility);
    };
  }

  private open(t: number) {
    if (this.segStart !== null) this.close(this.lastT);
    this.segStart = t;
    this.lastT = t;
  }

  private close(end: number) {
    const start = this.segStart;
    this.segStart = null;
    if (start === null || !Number.isFinite(end)) return;
    if (end - start >= MIN_RANGE_SEC) {
      this.pending.push({ from: Math.round(start * 100) / 100, to: Math.round(end * 100) / 100 });
      if (this.pending.length > MAX_PENDING) this.pending.splice(0, this.pending.length - MAX_PENDING);
    }
  }

  /** Envoie les plages en attente ; la plage en cours est coupée puis rouverte au même instant (continuité côté serveur). */
  async flush(): Promise<void> {
    if (this.segStart !== null && !this.video.paused) {
      const t = this.video.currentTime;
      if (t - this.segStart >= MIN_RANGE_SEC) {
        this.close(t);
        this.open(t);
      }
    }
    if (this.sending) return;
    // Un envoi en échec est renvoyé tel quel (même seq) : le serveur ignore un doublon déjà enregistré.
    let job = this.retry;
    this.retry = null;
    if (!job) {
      if (this.pending.length === 0) return;
      job = { seq: this.seq++, ranges: this.pending.splice(0, MAX_PER_CALL) };
    }
    this.sending = true;
    let ok = false;
    try {
      await callFn("trackWatch", { ...this.target, sessionId: this.sessionId, seq: job.seq, ranges: job.ranges });
      ok = true;
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      // Erreur passagère : nouvel essai au prochain envoi. Refus (droits, limite) : plages abandonnées.
      if (/unavailable|deadline-exceeded|internal|network/.test(code)) this.retry = job;
    } finally {
      this.sending = false;
    }
    if (ok && this.pending.length > 0 && !this.stopped) void this.flush();
  }

  /** Arrêt (changement de leçon, démontage) : dernier envoi. */
  stop() {
    if (this.stopped) return;
    if (this.segStart !== null) this.close(this.video.currentTime || this.lastT);
    void this.flush();
    this.stopped = true;
    clearInterval(this.timer);
    this.detach();
  }
}
