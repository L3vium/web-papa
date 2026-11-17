/**
 * Contrôles personnalisés du lecteur : barre de progression (chapitres, survol, tampon), lecture,
 * ±10 s, temps, vitesse, sous-titres, volume, plein écran. Tout est piloté via le PlayerStore.
 */
import { Captions, Gauge, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, Volume1, Volume2, VolumeX } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { Chapter } from "~/components/deck/model";
import { cx } from "~/components/ui";
import { formatClock, PlayerStore, SPEEDS, spokenTime, usePlayer } from "./store";

const iconBtn =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-300 disabled:opacity-40";

const rateLabel = (r: number) => `${r.toLocaleString("fr-FR")}×`;

/* ── Barre de progression ── */

export function SeekBar({ store, chapters }: { store: PlayerStore; chapters: Chapter[] }) {
  const t = usePlayer(store, (s) => s.currentTime);
  const d = usePlayer(store, (s) => s.duration);
  const buffered = usePlayer(store, (s) => s.bufferedEnd);
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const [drag, setDrag] = useState<number | null>(null);

  const timeAt = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !d) return { x: 0, t: 0 };
    const x = Math.max(0, Math.min(r.width, clientX - r.left));
    return { x, t: (x / r.width) * d };
  };
  const shown = drag ?? t;
  const pct = d ? (shown / d) * 100 : 0;
  const bufPct = d ? Math.min(100, (buffered / d) * 100) : 0;
  const chapterAt = (time: number) => {
    let c: Chapter | undefined;
    for (const ch of chapters) if (ch.t <= time + 1e-3) c = ch;
    return c;
  };
  const current = chapterAt(shown);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!d || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag(timeAt(e.clientX).t);
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const p = timeAt(e.clientX);
    setHover(p);
    if (drag !== null) setDrag(p.t);
  }
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (drag === null) return;
    store.seek(timeAt(e.clientX).t);
    setDrag(null);
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const map: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -10, PageUp: 10 };
    if (e.key in map) {
      e.preventDefault();
      e.stopPropagation();
      store.skip(map[e.key]!);
    } else if (e.key === "Home") {
      e.preventDefault();
      store.seek(0);
    } else if (e.key === "End") {
      e.preventDefault();
      store.seek(d);
    }
  }

  const hoverChapter = hover ? chapterAt(hover.t) : undefined;
  return (
    <div className="group/seek relative px-1 pt-2 pb-1">
      {hover && d > 0 && (
        <div
          className="pointer-events-none absolute bottom-full mb-1 -translate-x-1/2 rounded-md bg-ink-950/95 px-2 py-1 text-center text-xs whitespace-nowrap text-white shadow-lg ring-1 ring-white/10"
          style={{ left: Math.max(40, Math.min((ref.current?.clientWidth ?? 0) - 40, hover.x)) + 4 }}
        >
          {hoverChapter && <span className="block max-w-56 truncate font-medium">{hoverChapter.title}</span>}
          <span className="tabular-nums text-white/80">{formatClock(hover.t)}</span>
        </div>
      )}
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label="Position de lecture"
        aria-valuemin={0}
        aria-valuemax={Math.floor(d)}
        aria-valuenow={Math.floor(shown)}
        aria-valuetext={`${spokenTime(shown)} sur ${spokenTime(d)}${current ? ` — ${current.title}` : ""}`}
        data-player-slider=""
        className="relative flex h-4 cursor-pointer touch-none items-center rounded focus-visible:outline-2 focus-visible:outline-brand-300"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDrag(null)}
        onPointerLeave={() => drag === null && setHover(null)}
        onKeyDown={onKeyDown}
      >
        <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25 transition-[height] group-hover/seek:h-1.5">
          <div className="absolute inset-y-0 left-0 bg-white/35" style={{ width: `${bufPct}%` }} />
          <div className="absolute inset-y-0 left-0 bg-brand-400" style={{ width: `${pct}%` }} />
          {/* Chapitres : fines coupures dans la barre (changements de slide). */}
          {d > 0 &&
            chapters
              .filter((c) => c.t > 0 && c.t < d)
              .map((c) => <span key={`${c.t}-${c.slide}`} className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-ink-950/80" style={{ left: `${(c.t / d) * 100}%` }} />)}
        </div>
        <span
          aria-hidden
          className={cx("absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-300 shadow ring-2 ring-white/80 transition-transform", drag !== null ? "scale-110" : "scale-0 group-hover/seek:scale-100 group-focus-within/seek:scale-100")}
          style={{ left: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/* ── Menu des vitesses ── */

export function SpeedMenu({ store }: { store: PlayerStore }) {
  const rate = usePlayer(store, (s) => s.rate);
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]");
    const idx = SPEEDS.indexOf(rate as (typeof SPEEDS)[number]);
    items?.[Math.max(0, idx)]?.focus();
    const onDoc = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !btnRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      const n = (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[n]?.focus();
    } else if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      btnRef.current?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1]?.focus();
    }
  }

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        className={cx(iconBtn, "w-auto gap-1 px-2 text-xs font-semibold tabular-nums")}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Vitesse de lecture : ${rateLabel(rate)}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Gauge className="size-4 sm:hidden" aria-hidden />
        <span className="hidden sm:inline">{rateLabel(rate)}</span>
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Vitesse de lecture"
          onKeyDown={onMenuKey}
          className="absolute right-0 bottom-full z-40 mb-2 w-32 rounded-lg bg-ink-950/95 py-1 text-sm text-white shadow-xl ring-1 ring-white/10 backdrop-blur"
        >
          {[...SPEEDS].reverse().map((s) => (
            <button
              key={s}
              type="button"
              role="menuitemradio"
              aria-checked={s === rate}
              tabIndex={-1}
              onClick={() => {
                store.setRate(s);
                setOpen(false);
                btnRef.current?.focus();
              }}
              className={cx("flex w-full items-center justify-between px-3 py-1.5 text-left tabular-nums hover:bg-white/10 focus:bg-white/15 focus:outline-none", s === rate && "font-semibold text-brand-300")}
            >
              {s === 1 ? "Normale" : rateLabel(s)}
              {s === rate && <span aria-hidden>✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Volume ── */

function VolumeControl({ store }: { store: PlayerStore }) {
  const volume = usePlayer(store, (s) => s.volume);
  const muted = usePlayer(store, (s) => s.muted);
  const level = muted ? 0 : volume;
  const Icon = level === 0 ? VolumeX : level < 0.5 ? Volume1 : Volume2;
  return (
    <div className="group/vol flex items-center">
      <button type="button" className={iconBtn} onClick={() => store.toggleMute()} aria-label={muted ? "Réactiver le son (M)" : "Couper le son (M)"} aria-pressed={muted}>
        <Icon className="size-5" aria-hidden />
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={level}
        onChange={(e) => store.setVolume(Number(e.target.value))}
        aria-label="Volume"
        aria-valuetext={`${Math.round(level * 100)} %`}
        className="hidden h-1 w-0 cursor-pointer accent-brand-400 opacity-0 transition-[width,opacity] group-focus-within/vol:w-20 group-focus-within/vol:opacity-100 group-hover/vol:w-20 group-hover/vol:opacity-100 sm:block"
      />
    </div>
  );
}

/* ── Barre complète ── */

export interface ControlBarProps {
  store: PlayerStore;
  chapters: Chapter[];
  hasCaptions: boolean;
  /** Boutons propres à la mise en page (ex. inverser vidéo et slides). */
  extra?: ReactNode;
  /** Titre du chapitre courant affiché à côté du temps. */
  showChapter?: boolean;
}

export function ControlBar({ store, chapters, hasCaptions, extra, showChapter = true }: ControlBarProps) {
  const ready = usePlayer(store, (s) => s.ready);
  const paused = usePlayer(store, (s) => s.paused);
  const ended = usePlayer(store, (s) => s.ended);
  const t = usePlayer(store, (s) => Math.floor(s.currentTime));
  const d = usePlayer(store, (s) => s.duration);
  const captions = usePlayer(store, (s) => s.captions);
  const fullscreen = usePlayer(store, (s) => s.fullscreen);
  let chapter: Chapter | undefined;
  for (const c of chapters) if (c.t <= t + 1e-3) chapter = c;

  return (
    <div className="text-white">
      <SeekBar store={store} chapters={chapters} />
      <div className="flex items-center gap-0.5 px-1 pb-1 sm:gap-1">
        <button type="button" className={iconBtn} onClick={() => store.toggle()} disabled={!ready} aria-label={paused || ended ? "Lecture (K)" : "Pause (K)"}>
          {paused || ended ? <Play className="size-5 fill-current" aria-hidden /> : <Pause className="size-5 fill-current" aria-hidden />}
        </button>
        <button type="button" className={iconBtn} onClick={() => store.skip(-10)} disabled={!ready} aria-label="Reculer de 10 secondes (J)">
          <RotateCcw className="size-[18px]" aria-hidden />
        </button>
        <button type="button" className={iconBtn} onClick={() => store.skip(10)} disabled={!ready} aria-label="Avancer de 10 secondes (L)">
          <RotateCw className="size-[18px]" aria-hidden />
        </button>
        <VolumeControl store={store} />
        <span className="ml-1 shrink-0 text-xs text-white/85 tabular-nums" aria-hidden>
          {formatClock(t)} <span className="text-white/50">/ {formatClock(d)}</span>
        </span>
        {showChapter && chapter ? (
          <span className="ml-2 hidden min-w-0 flex-1 truncate text-xs text-white/70 md:block" title={chapter.title}>
            · {chapter.title}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        {extra}
        <SpeedMenu store={store} />
        <button
          type="button"
          className={cx(iconBtn, captions && hasCaptions && "text-brand-300")}
          onClick={() => store.setCaptions(!captions)}
          disabled={!hasCaptions}
          aria-pressed={captions && hasCaptions}
          aria-label={hasCaptions ? (captions ? "Masquer les sous-titres (C)" : "Afficher les sous-titres (C)") : "Sous-titres indisponibles"}
          title={hasCaptions ? undefined : "Sous-titres indisponibles"}
        >
          <Captions className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          className={iconBtn}
          onClick={() => store.toggleFullscreen()}
          aria-label={fullscreen ? "Quitter le plein écran (F)" : "Plein écran (F)"}
          aria-pressed={fullscreen}
        >
          {fullscreen ? <Minimize className="size-5" aria-hidden /> : <Maximize className="size-5" aria-hidden />}
        </button>
      </div>
    </div>
  );
}
