/**
 * Progression professionnelle (Phase 3 — exercices) : fonctions PURES partagées par le front et les Functions.
 * Pas d'XP ni de points : avancement, parcours séquentiel, objectif hebdomadaire et régularité.
 * Tests : functions/test/progression.test.ts
 */

export interface OutlineGroup {
  id: string;
  lessons: readonly { id: string }[];
}

type IdSet = ReadonlySet<string> | readonly string[];
const has = (s: IdSet, id: string) => (Array.isArray(s) ? (s as readonly string[]).includes(id) : (s as ReadonlySet<string>).has(id));

/**
 * Parcours séquentiel : une leçon est débloquée si toutes les leçons des modules PRÉCÉDENTS sont terminées
 * (les leçons d'un même module restent libres). Hors parcours séquentiel (ou `bypass`, ex. admin), tout est débloqué.
 * Une leçon absente du plan est considérée comme débloquée (le contrôle d'accès reste celui des règles).
 */
export function isLessonUnlocked(opts: {
  sequential: boolean | undefined;
  groups: readonly OutlineGroup[];
  completed: IdSet;
  lessonId: string;
  bypass?: boolean;
}): boolean {
  const { sequential, groups, completed, lessonId, bypass } = opts;
  if (!sequential || bypass) return true;
  if (!groups.some((g) => g.lessons.some((l) => l.id === lessonId))) return true;
  for (const g of groups) {
    if (g.lessons.some((l) => l.id === lessonId)) return true;
    if (!g.lessons.every((l) => has(completed, l.id))) return false;
  }
  return true;
}

/** Avancement d'un module : leçons terminées / total et pourcentage arrondi. */
export function groupProgress(group: OutlineGroup, completed: IdSet) {
  const total = group.lessons.length;
  const done = group.lessons.filter((l) => has(completed, l.id)).length;
  return { done, total, percent: total > 0 ? Math.round((done / total) * 100) : 0 };
}

/* ───────────── Objectif hebdomadaire ───────────── */

const DAY = 86_400_000;

/** Début (lundi 00:00, heure locale) de la semaine contenant `ms`. */
export function weekStart(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7; // lundi = 0
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

/** Semaine précédente (robuste aux changements d'heure). */
const previousWeek = (start: number) => weekStart(start - 3 * DAY);

/** Nombre de leçons terminées par semaine (clé = début de semaine en ms). */
export function completionsByWeek(timestamps: readonly number[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const t of timestamps) {
    if (!Number.isFinite(t)) continue;
    const w = weekStart(t);
    m.set(w, (m.get(w) ?? 0) + 1);
  }
  return m;
}

/**
 * Régularité : nombre de semaines consécutives où l'objectif a été atteint, en remontant depuis la semaine en cours.
 * La semaine en cours ne compte que si l'objectif y est déjà atteint (sinon la série court jusqu'à la semaine passée).
 */
export function weeklyStreak(timestamps: readonly number[], goal: number, now = Date.now()): number {
  if (!(goal > 0)) return 0;
  const byWeek = completionsByWeek(timestamps);
  let w = weekStart(now);
  if ((byWeek.get(w) ?? 0) < goal) w = previousWeek(w);
  let streak = 0;
  while ((byWeek.get(w) ?? 0) >= goal && streak < 520) {
    streak++;
    w = previousWeek(w);
  }
  return streak;
}

export function weeklySummary(timestamps: readonly number[], goal: number, now = Date.now()) {
  const byWeek = completionsByWeek(timestamps);
  const current = weekStart(now);
  const thisWeek = byWeek.get(current) ?? 0;
  /** 8 dernières semaines, de la plus ancienne à la plus récente. */
  const history: { start: number; count: number }[] = [];
  let w = current;
  for (let i = 0; i < 8; i++) {
    history.unshift({ start: w, count: byWeek.get(w) ?? 0 });
    w = previousWeek(w);
  }
  return { thisWeek, goal, reached: goal > 0 && thisWeek >= goal, streak: weeklyStreak(timestamps, goal, now), history };
}
