/**
 * Politique de mot de passe (miroir de la politique configurée dans Firebase Auth) + jauge de robustesse.
 */
import { Check, X } from "lucide-react";
import { cx } from "~/components/ui";

export const PASSWORD_MIN_LENGTH = 12;

export const PASSWORD_RULES: { id: string; label: string; test: (pw: string) => boolean }[] = [
  { id: "length", label: `Au moins ${PASSWORD_MIN_LENGTH} caractères`, test: (pw) => pw.length >= PASSWORD_MIN_LENGTH },
  { id: "upper", label: "Une lettre majuscule", test: (pw) => /\p{Lu}/u.test(pw) },
  { id: "lower", label: "Une lettre minuscule", test: (pw) => /\p{Ll}/u.test(pw) },
  { id: "digit", label: "Un chiffre", test: (pw) => /\d/.test(pw) },
  { id: "special", label: "Un caractère spécial (!, ?, #, @…)", test: (pw) => /[^\p{L}\p{N}\s]/u.test(pw) },
];

export const passwordMeetsPolicy = (pw: string) => PASSWORD_RULES.every((r) => r.test(pw));

/** Score 0..4 : respect de la politique, longueur et variété. */
export function passwordScore(pw: string): number {
  if (!pw) return 0;
  const passed = PASSWORD_RULES.filter((r) => r.test(pw)).length;
  let score = passed <= 2 ? 0 : passed === 3 ? 1 : passed === 4 ? 2 : 3;
  if (passed === PASSWORD_RULES.length && pw.length >= 16 && new Set(pw).size >= 10) score = 4;
  // Pénalise les répétitions évidentes (aaaa, 1111) et les suites courantes.
  if (/(.)\1{3,}/.test(pw) || /(?:0123|1234|2345|3456|4567|5678|6789|azerty|qwerty|password|motdepasse)/i.test(pw)) {
    score = Math.min(score, 1);
  }
  return score;
}

const LEVELS = [
  { label: "Très faible", bar: "bg-red-500", text: "text-red-700" },
  { label: "Faible", bar: "bg-orange-500", text: "text-orange-700" },
  { label: "Moyen", bar: "bg-amber-400", text: "text-amber-800" },
  { label: "Bon", bar: "bg-brand-500", text: "text-brand-700" },
  { label: "Excellent", bar: "bg-brand-600", text: "text-brand-800" },
];

export function PasswordStrength({ password, id }: { password: string; id?: string }) {
  const score = passwordScore(password);
  const level = LEVELS[score];
  return (
    <div id={id} className="space-y-2.5">
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={cx("h-1.5 flex-1 rounded-full transition-colors", password && i < Math.max(1, score) ? level.bar : "bg-ink-100")} />
          ))}
        </div>
        <span className={cx("min-w-20 text-right text-xs font-semibold", password ? level.text : "text-ink-400")} aria-live="polite">
          {password ? level.label : "Robustesse"}
        </span>
      </div>
      <ul className="grid gap-1 text-xs sm:grid-cols-2">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(password);
          return (
            <li key={r.id} className={cx("flex items-center gap-1.5", ok ? "text-brand-700" : "text-ink-500")}>
              {ok ? <Check className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}
              <span>
                {r.label}
                <span className="sr-only">{ok ? " : respecté" : " : manquant"}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
