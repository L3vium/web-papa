/**
 * Filigrane dynamique (traçabilité des fuites) : texte fourni par le serveur (email + identifiant),
 * déplacé aléatoirement toutes les ~20 s, plus une copie très discrète en diagonale.
 * Interne au lecteur : aucune prop ne permet de le masquer.
 */
import { memo, useEffect, useState } from "react";

const MOVE_EVERY_MS = 20_000;

function randomSpot() {
  return { top: 6 + Math.random() * 74, left: 4 + Math.random() * 56 };
}

export const Watermark = memo(function Watermark({ text }: { text: string }) {
  const [spot, setSpot] = useState({ top: 12, left: 8 });

  useEffect(() => {
    setSpot(randomSpot());
    // Léger aléa sur la période pour éviter un motif prévisible.
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setSpot(randomSpot());
        loop();
      }, MOVE_EVERY_MS + Math.random() * 4000 - 2000);
    };
    loop();
    return () => clearTimeout(t);
  }, []);

  if (!text) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none" data-wm="">
      <span
        className="absolute max-w-[90%] truncate font-mono text-[11px] font-medium whitespace-nowrap text-white/45 transition-[top,left] duration-[2500ms] ease-in-out sm:text-sm"
        style={{ top: `${spot.top}%`, left: `${spot.left}%`, textShadow: "0 1px 2px rgba(0,0,0,0.75)" }}
      >
        {text}
      </span>
      <span
        className="absolute top-1/2 left-1/2 font-mono text-lg whitespace-nowrap text-white/[0.06] sm:text-2xl"
        style={{ transform: "translate(-50%, -50%) rotate(-24deg)", textShadow: "0 0 1px rgba(0,0,0,0.08)" }}
      >
        {text}
      </span>
    </div>
  );
});
