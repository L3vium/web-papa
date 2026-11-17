/**
 * Phase 2 — éditeur : prompteur du formateur. Le script (notes de chaque slide) défile à côté de la slide
 * courante ; la slide suit la ligne de lecture. Réglages : vitesse, taille, miroir (vitre de prompteur).
 *
 * Clavier : Espace lecture/pause du défilement · → / ← étape suivante / précédente · ↑ / ↓ vitesse ·
 * + / − taille du texte · M miroir · Échap fermer.
 */
import { FlipHorizontal2, Minus, Pause, Play, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DeckTheme } from "@shared/deck";
import { DeckStage } from "~/components/deck/DeckStage";
import { nextPosition, prevPosition, slideTitle, type DeckPosition, type SlideWithId } from "~/components/deck/model";
import { SlideView } from "~/components/deck/SlideView";
import { markdownPlain } from "~/components/deck/editor/pptx/markdown";
import { cx } from "~/components/ui";

const KEY = "fc.prompter";
const load = (): { speed: number; size: number; mirror: boolean } => {
  try {
    return { speed: 40, size: 34, mirror: false, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { speed: 40, size: 34, mirror: false };
  }
};

export function Teleprompter({ slides, theme, title, onClose }: { slides: SlideWithId[]; theme: DeckTheme; title: string; onClose: () => void }) {
  const [prefs, setPrefs] = useState(load);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState<DeckPosition>({ slide: 0, step: 0 });
  const scroller = useRef<HTMLDivElement>(null);
  const sections = useRef<(HTMLElement | null)[]>([]);
  const programmatic = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      /* préférence non mémorisée */
    }
  }, [prefs]);

  // Défilement automatique (px/s), indépendant de la fréquence d'affichage.
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let acc = 0;
    let raf = requestAnimationFrame(function tick(now) {
      const el = scroller.current;
      if (el) {
        acc += ((now - last) / 1000) * prefs.speed;
        const whole = Math.floor(acc);
        if (whole) {
          el.scrollTop += whole;
          acc -= whole;
        }
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) setPlaying(false);
      }
      last = now;
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing, prefs.speed]);

  // La slide affichée suit la section du script qui passe la ligne de lecture (tiers supérieur).
  const onScroll = () => {
    if (Date.now() < programmatic.current) return;
    const el = scroller.current;
    if (!el) return;
    const line = el.getBoundingClientRect().top + el.clientHeight / 3;
    let current = 0;
    sections.current.forEach((s, i) => {
      if (s && s.getBoundingClientRect().top <= line) current = i;
    });
    setPos((p) => (p.slide === current ? p : { slide: current, step: 0 }));
  };

  const goto = (next: DeckPosition | null) => {
    if (!next) return;
    if (next.slide !== pos.slide) {
      programmatic.current = Date.now() + 700;
      const s = sections.current[next.slide];
      const el = scroller.current;
      if (s && el) el.scrollTo({ top: s.offsetTop - el.clientHeight / 3 + 8, behavior: "smooth" });
    }
    setPos(next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Le prompteur couvre la page : les raccourcis du lecteur vidéo (qui ignore les touches déjà traitées) sont neutralisés.
      if (/^[kjlfc<>]$/i.test(e.key)) e.preventDefault();
      const k = e.key;
      const handled = () => {
        e.preventDefault();
        e.stopPropagation();
      };
      if (k === "Escape") return handled(), onClose();
      if (k === " ") return handled(), setPlaying((p) => !p);
      if (k === "ArrowRight" || k === "PageDown") return handled(), goto(nextPosition(slides, pos));
      if (k === "ArrowLeft" || k === "PageUp") return handled(), goto(prevPosition(slides, pos));
      if (k === "ArrowUp") return handled(), setPrefs((p) => ({ ...p, speed: Math.min(300, p.speed + 10) }));
      if (k === "ArrowDown") return handled(), setPrefs((p) => ({ ...p, speed: Math.max(5, p.speed - 10) }));
      if (k === "+" || k === "=") return handled(), setPrefs((p) => ({ ...p, size: Math.min(96, p.size + 4) }));
      if (k === "-") return handled(), setPrefs((p) => ({ ...p, size: Math.max(16, p.size - 4) }));
      if (k.toLowerCase() === "m") return handled(), setPrefs((p) => ({ ...p, mirror: !p.mirror }));
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const slide = slides[pos.slide];
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink-950 text-white" role="dialog" aria-modal aria-label={`Prompteur — ${title}`}>
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2 text-sm">
        <span className="mr-auto font-semibold">Prompteur · {title}</span>
        <button type="button" onClick={() => setPlaying((p) => !p)} className="inline-flex items-center gap-1.5 rounded-full bg-gold-400 px-3 py-1.5 font-semibold text-ink-950" aria-pressed={playing}>
          {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />} {playing ? "Pause" : "Défiler"} <kbd className="text-xs opacity-70">Espace</kbd>
        </button>
        <label className="inline-flex items-center gap-2 text-xs text-ink-300">
          Vitesse
          <input type="range" min={5} max={300} step={5} value={prefs.speed} onChange={(e) => setPrefs((p) => ({ ...p, speed: Number(e.target.value) }))} className="w-28 accent-gold-400" />
          <span className="w-12 tabular-nums">{prefs.speed} px/s</span>
        </label>
        <span className="inline-flex items-center gap-1 text-xs text-ink-300">
          Taille
          <button type="button" onClick={() => setPrefs((p) => ({ ...p, size: Math.max(16, p.size - 4) }))} className="rounded p-1 hover:bg-white/10" aria-label="Réduire le texte">
            <Minus className="size-4" aria-hidden />
          </button>
          <span className="w-6 text-center tabular-nums">{prefs.size}</span>
          <button type="button" onClick={() => setPrefs((p) => ({ ...p, size: Math.min(96, p.size + 4) }))} className="rounded p-1 hover:bg-white/10" aria-label="Agrandir le texte">
            <Plus className="size-4" aria-hidden />
          </button>
        </span>
        <button type="button" onClick={() => setPrefs((p) => ({ ...p, mirror: !p.mirror }))} aria-pressed={prefs.mirror} className={cx("rounded-md p-1.5", prefs.mirror ? "bg-white/20" : "hover:bg-white/10")} title="Miroir (M)" aria-label="Texte en miroir">
          <FlipHorizontal2 className="size-4" aria-hidden />
        </button>
        <button type="button" onClick={onClose} className="rounded-md p-1.5 hover:bg-white/10" aria-label="Fermer le prompteur">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="grid min-h-0 flex-1 grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-1">
        <div className="flex flex-col justify-center gap-3 p-4 lg:p-8">
          {slide && (
            <div className="overflow-hidden rounded-lg ring-1 ring-white/10">
              <DeckStage>
                <SlideView key={slide.id} slide={slide} theme={theme} step={pos.step} mode="present" label={`Slide ${pos.slide + 1}`} />
              </DeckStage>
            </div>
          )}
          <p className="text-center text-sm text-ink-300" aria-live="polite">
            Slide {pos.slide + 1} / {slides.length}
            {pos.step ? ` · étape ${pos.step}` : ""} — → étape suivante, ← précédente
          </p>
          {slides[pos.slide + 1] && (
            <div className="hidden items-center gap-3 rounded-lg bg-white/5 p-2 lg:flex">
              <div className="w-32 shrink-0 overflow-hidden rounded">
                <DeckStage>
                  <SlideView slide={slides[pos.slide + 1]!} theme={theme} mode="thumb" />
                </DeckStage>
              </div>
              <span className="text-xs text-ink-300">Ensuite : {slideTitle(slides[pos.slide + 1], pos.slide + 1)}</span>
            </div>
          )}
        </div>
        <div className="relative min-h-0">
          <div className="pointer-events-none absolute inset-x-0 top-1/3 z-10 h-0.5 bg-gold-400/50" aria-hidden />
          <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto px-6 pb-[60vh] lg:px-10" style={{ transform: prefs.mirror ? "scaleX(-1)" : undefined }}>
            <div className="h-[33vh]" aria-hidden />
            {slides.map((s, i) => (
              <section key={s.id} ref={(el) => void (sections.current[i] = el)} className={cx("mb-12 transition-opacity", i === pos.slide ? "opacity-100" : "opacity-45")}>
                <h2 className="mb-3 text-sm font-semibold tracking-wider text-gold-300 uppercase">
                  {i + 1}. {slideTitle(s, i)}
                </h2>
                <p className="whitespace-pre-line font-medium" style={{ fontSize: prefs.size, lineHeight: 1.45 }}>
                  {s.notes?.trim() ? markdownPlain(s.notes) : <span className="text-ink-400 italic">(pas de script pour cette slide)</span>}
                </p>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
