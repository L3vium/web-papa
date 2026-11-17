/**
 * Suivi d'audience (Phase 1 — lecteur) : le lecteur envoie toutes les ~15 s, à la pause et en fin de vidéo
 * les plages réellement lues. Le serveur fusionne (lib/watchMerge.ts) dans users/{uid}/watch/{videoId}
 * et incrémente videoStats/{videoId} + videoStats/{videoId}/days/{yyyy-mm-dd} (Europe/Paris).
 *
 * Les comptes admin ne sont pas comptabilisés (le formateur qui relit ses vidéos fausserait les statistiques).
 */
import { isReadableCourse, paths, type Course, type Lesson, type Video } from "@shared/models";
import { callable, HttpsError } from "./lib/callable";
import { db, FieldValue } from "./lib/admin";
import { hasCourseAccess } from "./lib/access";
import { rateLimit } from "./lib/rateLimit";
import { mergeWatch, parisDay, tally, type WatchState } from "./lib/watchMerge";

export const trackWatch = callable("trackWatch", {}, async ({ courseId, lessonId, sessionId, seq, ranges }, ctx) => {
  await rateLimit(`watch_${ctx.uid}`, { max: 400, windowSec: 3600 });

  const [courseSnap, lessonSnap] = await db.getAll(db.doc(paths.course(courseId)), db.doc(paths.lesson(courseId, lessonId)));
  const course = courseSnap.data() as Course | undefined;
  const lesson = lessonSnap.data() as Lesson | undefined;
  if (!course || !lesson || ((!isReadableCourse(course) || !lesson.published) && !ctx.isAdmin)) {
    throw new HttpsError("not-found", "Leçon introuvable.");
  }
  if (lesson.type !== "video" || !lesson.videoId) throw new HttpsError("failed-precondition", "Cette leçon ne contient pas de vidéo.");
  const allowed = ctx.isAdmin || lesson.freePreview === true || (await hasCourseAccess(ctx.uid, courseId));
  if (!allowed) throw new HttpsError("permission-denied", "Cette leçon est réservée aux élèves de la formation.");
  if (ctx.isAdmin) return { ok: true, recorded: false };

  const videoId = lesson.videoId;
  const video = (await db.doc(paths.video(videoId)).get()).data() as Video | undefined;
  const durationSec = Math.round(video?.durationSec || lesson.durationSec || 0);
  if (!(durationSec > 0)) return { ok: true, recorded: false };

  const watchRef = db.doc(paths.userWatch(ctx.uid, videoId));
  const statsRef = db.doc(paths.videoStats(videoId));
  const day = parisDay(new Date());
  const dayRef = db.doc(paths.videoStatsDay(videoId, day));

  const recorded = await db.runTransaction(async (tx) => {
    const snap = await tx.get(watchRef);
    const prev = snap.exists ? (snap.data() as WatchState) : null;
    const res = mergeWatch({ prev, ranges, durationSec, sessionId, seq });
    if (!res.changed) return false;

    const now = FieldValue.serverTimestamp();
    tx.set(watchRef, {
      videoId,
      courseId,
      lessonId,
      counts: res.next.counts,
      watchedSec: res.next.watchedSec,
      completed: res.next.completed,
      sessionId: res.next.sessionId,
      segStart: res.next.segStart,
      lastEnd: res.next.lastEnd,
      ...(res.next.lastSeq !== undefined ? { lastSeq: res.next.lastSeq } : {}),
      updatedAt: now,
    });

    const inc = (n: number) => FieldValue.increment(n);
    const incMap = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, inc(v)]));
    const delta: Record<string, unknown> = {
      courseId,
      lessonId,
      durationSec,
      watchedSec: inc(res.watchedSec),
      updatedAt: now,
    };
    if (res.firstViews.length) delta.viewers = incMap(tally(res.firstViews));
    if (res.rewatches.length) delta.rewatches = incMap(tally(res.rewatches));
    if (res.newViewer) delta.uniqueViewers = inc(1);
    if (res.newCompletion) delta.completions = inc(1);
    if (res.newSession) delta.plays = inc(1);

    tx.set(statsRef, delta, { merge: true });
    tx.set(dayRef, { ...delta, day }, { merge: true });
    return true;
  });

  return { ok: true, recorded };
});
