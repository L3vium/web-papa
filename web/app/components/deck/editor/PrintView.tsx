/**
 * Phase 2 — éditeur : « Exporter en PDF » — feuille d'impression de toutes les slides (une page 16:9 par slide),
 * puis boîte d'impression du navigateur (« Enregistrer au format PDF »). Les graphiques et images sont rendus
 * comme à l'écran ; les éléments interactifs apparaissent dans leur état initial.
 */
import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { DeckTheme } from "@shared/deck";
import { SlideView } from "../SlideView";
import type { SlideWithId } from "../model";

const CSS = `
@page { size: 13.333in 7.5in; margin: 0; }
#deck-print-root { position: fixed; left: -20000px; top: 0; width: 1280px; pointer-events: none; }
.deck-print-page { position: relative; width: 1280px; height: 720px; overflow: hidden; break-after: page; page-break-after: always; }
.deck-print-page > div { width: 1920px; height: 1080px; transform: scale(0.666667); transform-origin: top left; }
@media print {
  html, body { background: #fff !important; }
  body > *:not(#deck-print-root) { display: none !important; }
  #deck-print-root { position: static; left: auto; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;

export function PrintView({ slides, theme, title, onDone }: { slides: SlideWithId[]; theme: DeckTheme; title: string; onDone: () => void }) {
  useEffect(() => {
    let cancelled = false;
    const previous = document.title;
    const done = () => {
      document.title = previous;
      onDone();
    };
    const run = async () => {
      // Laisse le temps aux images (URL Storage) et aux graphiques de se dessiner.
      await document.fonts?.ready;
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>("#deck-print-root img"));
      const loaded = (img: HTMLImageElement) =>
        img.complete
          ? null
          : new Promise((resolve) => {
              img.addEventListener("load", resolve, { once: true });
              img.addEventListener("error", resolve, { once: true });
            });
      await Promise.race([Promise.all(imgs.map(loaded)), new Promise((r) => setTimeout(r, 4000))]);
      await new Promise((r) => setTimeout(r, 600));
      if (cancelled) return;
      document.title = title || "Support";
      window.addEventListener("afterprint", done, { once: true });
      window.print();
      // Certains navigateurs n'émettent pas afterprint : on démonte quand même.
      setTimeout(done, 1500);
    };
    void run();
    return () => {
      cancelled = true;
      window.removeEventListener("afterprint", done);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return createPortal(
    <div id="deck-print-root" aria-hidden>
      <style>{CSS}</style>
      {slides.map((s, i) => (
        <section key={s.id} className="deck-print-page">
          <div>
            <SlideView slide={s} theme={theme} mode="edit" label={`Slide ${i + 1}`} />
          </div>
        </section>
      ))}
    </div>,
    document.body,
  );
}
