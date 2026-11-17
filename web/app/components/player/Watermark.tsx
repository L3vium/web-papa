/**
 * Filigrane dynamique (traçabilité des fuites) : texte fourni par le serveur (email + identifiant),
 * déplacé aléatoirement toutes les ~20 s, plus une copie très discrète en diagonale.
 * Interne au lecteur : aucune prop ne permet de le masquer.
 * `variant="deck"` : mélange « différence », lisible aussi sur un support à fond clair.
 */
import { memo, useEffect, useState } from "react";
import { cx } from "~/components/ui";

const MOVE_EVERY_MS = 20_000;

function randomSpot() {
  return { top: 6 + Math.random() * 74, left: 4 + Math.random() * 56 };
}

export const Watermark = memo(function Watermark({ text, variant = "video" }: { text: string; variant?: "video" | "deck" }) {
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
  const deck = variant === "deck";
  return (
    <div aria-hidden className={cx("pointer-events-none absolute inset-0 z-10 overflow-hidden select-none", deck && "mix-blend-difference")} data-wm="">
      <span
        className={cx(
          "absolute max-w-[90%] truncate font-mono text-[11px] font-medium whitespace-nowrap transition-[top,left] duration-[2500ms] ease-in-out sm:text-sm",
          deck ? "text-white/55" : "text-white/45",
        )}
        style={{ top: `${spot.top}%`, left: `${spot.left}%`, textShadow: deck ? undefined : "0 1px 2px rgba(0,0,0,0.75)" }}
      >
        {text}
      </span>
      <span
        className={cx("absolute top-1/2 left-1/2 font-mono text-lg whitespace-nowrap sm:text-2xl", deck ? "text-white/[0.09]" : "text-white/[0.06]")}
        style={{ transform: "translate(-50%, -50%) rotate(-24deg)", textShadow: deck ? undefined : "0 0 1px rgba(0,0,0,0.08)" }}
      >
        {text}
      </span>
    </div>
  );
});
