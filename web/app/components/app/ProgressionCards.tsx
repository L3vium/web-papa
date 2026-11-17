/**
 * Cartes de progression du tableau de bord (Phase 3 — exercices) : objectif hebdomadaire et maîtrise par compétence.
 * Registre volontairement sobre : pas de points ni de badges, des indicateurs professionnels.
 */
import { CalendarCheck, Target } from "lucide-react";
import { useId, useState } from "react";
import type { CourseProgress } from "@shared/models";
import { Card, cx, Select } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import type { WithId } from "~/lib/firestore-hooks";
import { ProgressBar } from "./ProgressBar";
import { useCompletionTimes, useMastery, useUserDoc, weeklySummary } from "./progression";

const GOALS = [0, 1, 2, 3, 4, 5, 7, 10];
const weekLabel = (ms: number) => new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

export function WeeklyGoalCard({ progress }: { progress: WithId<CourseProgress>[] }) {
  const userDoc = useUserDoc();
  const times = useCompletionTimes(progress);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [optimistic, setOptimistic] = useState<number | null>(null);
  const goal = optimistic ?? userDoc.data?.weeklyGoal ?? 0;
  const s = weeklySummary(times, goal);
  const selectId = useId();
  const max = Math.max(goal, 1, ...s.history.map((h) => h.count));

  async function change(next: number) {
    setOptimistic(next);
    setSaving(true);
    setError(null);
    try {
      await callFn("setWeeklyGoal", { lessonsPerWeek: next });
    } catch (err) {
      setError(errorMessage(err));
      setOptimistic(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="flex flex-col">
      <div className="flex items-center gap-2 text-ink-700">
        <CalendarCheck className="size-5 text-brand-700" aria-hidden />
        <h2 className="text-sm font-semibold">Objectif hebdomadaire</h2>
      </div>
      <div className="mt-3 flex items-center gap-2 text-sm">
        <label htmlFor={selectId} className="text-ink-600">
          Leçons par semaine
        </label>
        <Select id={selectId} value={goal} disabled={saving || userDoc.loading} onChange={(e) => void change(Number(e.target.value))} className="w-auto py-1.5">
          {GOALS.map((g) => (
            <option key={g} value={g}>
              {g === 0 ? "Aucun" : g}
            </option>
          ))}
        </Select>
      </div>

      {goal > 0 ? (
        <>
          <p className="mt-4 text-sm text-ink-700">
            <strong className="font-display text-2xl font-semibold text-ink-900 tabular-nums">{s.thisWeek}</strong>
            <span className="text-ink-500"> / {goal}</span> leçon{goal > 1 ? "s" : ""} cette semaine
          </p>
          <ProgressBar value={(s.thisWeek / goal) * 100} className="mt-2" label="Avancement de l'objectif hebdomadaire" />
          <p className="mt-3 text-sm text-ink-600">
            {s.streak > 0
              ? `${s.streak} semaine${s.streak > 1 ? "s" : ""} d'affilée${s.reached ? "" : " (semaine en cours à compléter)"}`
              : "Atteignez votre objectif cette semaine pour engager une série régulière."}
          </p>
        </>
      ) : (
        <p className="mt-4 text-sm text-ink-600">Fixez un rythme réaliste pour inscrire la formation dans votre agenda professionnel.</p>
      )}

      <div className="mt-auto pt-5">
        <p className="mb-1.5 text-xs text-ink-500">Leçons terminées — 8 dernières semaines</p>
        <ol className="flex h-14 items-end gap-1.5" aria-label="Leçons terminées par semaine">
          {s.history.map((h) => (
            <li key={h.start} className="flex flex-1 flex-col items-center justify-end" title={`Semaine du ${weekLabel(h.start)} : ${h.count}`}>
              <span className="sr-only">
                Semaine du {weekLabel(h.start)} : {h.count} leçon{h.count > 1 ? "s" : ""}
              </span>
              <span
                aria-hidden
                className={cx("w-full rounded-sm", goal > 0 && h.count >= goal ? "bg-brand-600" : h.count > 0 ? "bg-ink-300" : "bg-ink-100")}
                style={{ height: `${Math.max(6, (h.count / max) * 100)}%` }}
              />
            </li>
          ))}
        </ol>
      </div>
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </Card>
  );
}

export function MasteryCard() {
  const mastery = useMastery();
  const rows = Object.entries(mastery.data?.byCompetency ?? {})
    .filter(([, v]) => v.total > 0)
    .map(([name, v]) => ({ name, ...v, pct: Math.round((v.correct / v.total) * 100) }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "fr"))
    .slice(0, 8);

  return (
    <Card className="flex flex-col">
      <div className="flex items-center gap-2 text-ink-700">
        <Target className="size-5 text-brand-700" aria-hidden />
        <h2 className="text-sm font-semibold">Maîtrise par compétence</h2>
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-ink-600">Vos résultats aux quiz alimenteront ce suivi (LCB-FT, Bâle III, CSRD…).</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((r) => (
            <li key={r.name}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium text-ink-800">{r.name}</span>
                <span className="shrink-0 text-xs text-ink-500 tabular-nums">
                  {r.correct}/{r.total} · <strong className="text-ink-800">{r.pct} %</strong>
                </span>
              </div>
              <ProgressBar value={r.pct} label={`Maîtrise : ${r.name}`} className="h-1.5" />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-auto pt-4 text-xs text-ink-500">Taux de bonnes réponses sur l'ensemble de vos tentatives.</p>
    </Card>
  );
}
