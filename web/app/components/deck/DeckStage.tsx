/**
 * Met à l'échelle le canevas virtuel 1920×1080 dans son conteneur (ajusté et centré, lettres noires
 * si le conteneur n'est pas en 16:9, ex. plein écran 16:10).
 *
 *  - fill=false (défaut) : le conteneur prend la largeur disponible au format 16:9 ;
 *  - fill=true : le conteneur remplit son parent (position absolue), utile en plein écran.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { DECK_HEIGHT, DECK_WIDTH } from "@shared/deck";
import { cx } from "~/components/ui";

const useIsoLayoutEffect = typeof window === "undefined" ? () => {} : useLayoutEffect;

export function DeckStage({ children, className, fill = false, letterbox = "transparent" }: { children: ReactNode; className?: string; fill?: boolean; letterbox?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ scale: 0, x: 0, y: 0 });

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (w: number, h: number) => {
      const scale = Math.min(w / DECK_WIDTH, h / DECK_HEIGHT) || 0;
      setBox({ scale, x: (w - DECK_WIDTH * scale) / 2, y: (h - DECK_HEIGHT * scale) / 2 });
    };
    measure(el.clientWidth, el.clientHeight);
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) measure(r.width, r.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cx("relative overflow-hidden", fill ? "absolute inset-0" : "aspect-video w-full", className)}
      style={{ background: letterbox }}
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ width: DECK_WIDTH, height: DECK_HEIGHT, transform: `translate(${box.x}px, ${box.y}px) scale(${box.scale})`, visibility: box.scale ? "visible" : "hidden" }}
      >
        {children}
      </div>
    </div>
  );
}
