/**
 * Fin de vidéo : compte à rebours « Leçon suivante » (5 s, annulable), ou message de fin de formation.
 * L'exercice de fin de vidéo (lesson.hasExercise) est géré par la page (boîte de dialogue + QuizRunner).
 */
import { ArrowRight, CheckCircle2, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button, ButtonLink } from "~/components/ui";

const COUNTDOWN_SEC = 5;

export function NextLessonCountdown({ href, title, onCancel, onReplay }: { href: string; title: string; onCancel: () => void; onReplay: () => void }) {
  const navigate = useNavigate();
  const [left, setLeft] = useState(COUNTDOWN_SEC);
  const playNow = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (left <= 0) {
      navigate(href);
      return;
    }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left, href, navigate]);

  useEffect(() => {
    // Focus sans défilement : clavier → Entrée lance, Échap/Annuler arrête.
    playNow.current?.focus({ preventScroll: true });
  }, []);

  const r = 22;
  const circ = 2 * Math.PI * r;
  return (
    <div
      className="flex size-full items-center justify-center bg-ink-950/80 p-4 backdrop-blur-sm"
      role="group"
      aria-label="Leçon suivante"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-sm text-center text-white">
        <div className="relative mx-auto size-14">
          <svg viewBox="0 0 52 52" className="size-14 -rotate-90" aria-hidden>
            <circle cx="26" cy="26" r={r} fill="none" stroke="rgb(255 255 255 / 0.2)" strokeWidth="3" />
            <circle
              cx="26"
              cy="26"
              r={r}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              className="text-brand-400 transition-[stroke-dashoffset] duration-1000 ease-linear"
              strokeDasharray={circ}
              strokeDashoffset={circ * (left / COUNTDOWN_SEC)}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums">{left}</span>
        </div>
        <p className="mt-3 text-xs font-semibold tracking-wide text-white/60 uppercase">Leçon suivante</p>
        <p className="mt-1 line-clamp-2 font-display text-lg leading-snug font-semibold sm:text-xl" aria-live="polite">
          {title}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            <X className="size-4" aria-hidden />
            Annuler
          </Button>
          <Button ref={playNow} size="sm" onClick={() => navigate(href)}>
            Lire maintenant
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
        <button type="button" onClick={onReplay} className="mt-3 inline-flex items-center gap-1 text-xs text-white/70 hover:text-white">
          <RotateCcw className="size-3" aria-hidden />
          Revoir la vidéo
        </button>
      </div>
    </div>
  );
}

export function CourseFinished({ courseHref, onClose }: { courseHref: string; onClose: () => void }) {
  return (
    <div className="flex size-full items-center justify-center bg-ink-950/80 p-4 backdrop-blur-sm">
      <div className="max-w-sm text-center text-white">
        <CheckCircle2 className="mx-auto size-10 text-brand-400" aria-hidden />
        <p className="mt-3 font-display text-xl font-semibold">Dernière leçon terminée</p>
        <p className="mt-1 text-sm text-white/75">Vous êtes arrivé au bout du programme. Retrouvez votre progression sur la page de la formation.</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Fermer
          </Button>
          <ButtonLink to={courseHref} size="sm">
            Voir la formation
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

