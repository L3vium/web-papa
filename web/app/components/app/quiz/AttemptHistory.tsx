import { History } from "lucide-react";
import type { QuizAttempt } from "@shared/models";
import { cx, formatDate } from "~/components/ui";
import type { WithId } from "~/lib/firestore-hooks";
import { bestAttempt } from "../progression";

const pct = (a: QuizAttempt) => (a.total > 0 ? Math.round((a.score / a.total) * 100) : 0);

/** Meilleur score et historique des tentatives d'un quiz. */
export function AttemptHistory({ attempts }: { attempts: WithId<QuizAttempt>[] }) {
  if (attempts.length === 0) return null;
  const best = bestAttempt(attempts)!;
  return (
    <details className="group rounded-xl bg-ink-50/70 px-4 py-3 text-sm ring-1 ring-ink-100">
      <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        <History className="size-4 shrink-0 text-ink-500" aria-hidden />
        <span className="flex-1 text-ink-700">
          Meilleur score :{" "}
          <strong className="text-ink-900 tabular-nums">
            {best.score}/{best.total} ({pct(best)} %)
          </strong>
          {best.passed && <span className="ml-2 text-xs font-semibold text-brand-700">Validé</span>}
        </span>
        <span className="text-xs font-medium text-ink-500 group-open:hidden">
          {attempts.length} tentative{attempts.length > 1 ? "s" : ""} · afficher
        </span>
        <span className="hidden text-xs font-medium text-ink-500 group-open:inline">masquer</span>
      </summary>
      <table className="mt-3 w-full text-left">
        <caption className="sr-only">Historique des tentatives</caption>
        <thead>
          <tr className="text-xs text-ink-500">
            <th scope="col" className="py-1 font-medium">
              Date
            </th>
            <th scope="col" className="py-1 font-medium">
              Score
            </th>
            <th scope="col" className="py-1 font-medium">
              Résultat
            </th>
          </tr>
        </thead>
        <tbody>
          {attempts.map((a) => (
            <tr key={a.id} className="border-t border-ink-100">
              <td className="py-1.5 text-ink-700">{a.createdAt ? formatDate(a.createdAt, true) : "À l'instant"}</td>
              <td className="py-1.5 text-ink-900 tabular-nums">
                {a.score}/{a.total} · {pct(a)} %
              </td>
              <td className={cx("py-1.5 text-xs font-semibold", a.passed ? "text-brand-700" : "text-ink-500")}>{a.passed ? "Validé" : "Non validé"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
