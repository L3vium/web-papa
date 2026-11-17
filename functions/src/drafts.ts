/**
 * Phase 2 — éditeur : publication et abandon des brouillons d'une formation (courses/{c}/drafts/*).
 *  - adminPublishDrafts : valide (schémas, slides, cues) puis applique tout côté serveur par lots,
 *    recalcule les compteurs, supprime les brouillons appliqués et journalise ;
 *  - adminDiscardDrafts : supprime tout ou partie des brouillons.
 * Le plan est calculé par buildPublishPlan (fonction pure, functions/src/lib/drafts.ts).
 */
import type { DocumentReference, DocumentSnapshot, WriteBatch } from "firebase-admin/firestore";
import { draftsCollection, isDraftKey, type DraftOp } from "@shared/drafts";
import { paths, type Lesson } from "@shared/models";
import { db, FieldValue } from "./lib/admin";
import { audit } from "./lib/audit";
import { callable, HttpsError } from "./lib/callable";
import { buildPublishPlan, lessonsNeedingSlides, type DraftEntry } from "./lib/drafts";

const BATCH_SIZE = 400;

async function inBatches<T>(items: readonly T[], write: (batch: WriteBatch, item: T) => void) {
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const item of items.slice(i, i + BATCH_SIZE)) write(batch, item);
    await batch.commit();
  }
}

/**
 * Supprime les brouillons lus, sauf ceux modifiés depuis (précondition sur la date de mise à jour) :
 * une modification faite pendant la publication n'est jamais perdue.
 */
async function deleteDrafts(snaps: readonly DocumentSnapshot[]): Promise<number> {
  let deleted = 0;
  try {
    await inBatches(snaps, (batch, s) => batch.delete(s.ref, { lastUpdateTime: s.updateTime! }));
    return snaps.length;
  } catch {
    // Un lot a échoué (brouillon modifié entre-temps) : suppression unitaire, en ignorant les conflits.
    for (const s of snaps) {
      try {
        await s.ref.delete({ lastUpdateTime: s.updateTime! });
        deleted++;
      } catch {
        /* modifié depuis la lecture : conservé */
      }
    }
    return deleted;
  }
}

export const adminPublishDrafts = callable("adminPublishDrafts", { role: "admin", fn: { timeoutSeconds: 120, memory: "512MiB" } }, async ({ courseId }, ctx) => {
  const courseSnap = await db.doc(paths.course(courseId)).get();
  if (!courseSnap.exists) throw new HttpsError("not-found", "Formation introuvable.");

  const draftSnap = await db.collection(draftsCollection(courseId)).get();
  if (draftSnap.empty) return { published: true, applied: 0, errors: [] };

  const drafts: DraftEntry[] = draftSnap.docs.map((d) => ({
    key: d.id,
    target: String(d.get("target") ?? ""),
    op: d.get("op") as DraftOp,
    data: (d.get("data") as Record<string, unknown> | null | undefined) ?? null,
  }));

  const lessonsSnap = await db.collection(paths.lessons(courseId)).get();
  const liveLessons = new Map(lessonsSnap.docs.map((d) => [d.id, d.data() as Lesson]));
  const need = lessonsNeedingSlides(drafts);
  const loaded = await Promise.all(
    need.map(async (lessonId) => {
      const [slides, deck] = await Promise.all([db.collection(paths.slides(courseId, lessonId)).get(), db.doc(paths.deck(courseId, lessonId)).get()]);
      return { lessonId, slides: new Map(slides.docs.map((s) => [s.id, s.data()])), hasDeck: deck.exists };
    }),
  );

  const plan = buildPublishPlan({
    courseId,
    drafts,
    liveLessons,
    liveSlides: new Map(loaded.map((l) => [l.lessonId, l.slides])),
    liveDecks: new Set(loaded.filter((l) => l.hasDeck).map((l) => l.lessonId)),
  });
  if (plan.errors.length) return { published: false, applied: 0, errors: plan.errors.slice(0, 50) };

  await inBatches(plan.ops, (batch, op) => {
    const ref: DocumentReference = db.doc(op.path);
    const data = { ...(op.data ?? {}), ...(op.touch ? { updatedAt: FieldValue.serverTimestamp() } : {}) };
    if (op.op === "delete") batch.delete(ref);
    else if (op.op === "merge") batch.set(ref, data, { merge: true });
    else batch.set(ref, data);
  });
  const cleared = await deleteDrafts(draftSnap.docs);

  await audit(ctx.uid, "course.drafts.publish", paths.course(courseId), {
    drafts: drafts.length,
    writes: plan.ops.length,
    kept: drafts.length - cleared,
    targets: drafts.slice(0, 40).map((d) => `${d.op}:${d.target}`),
  });
  return { published: true, applied: drafts.length, errors: [] };
});

export const adminDiscardDrafts = callable("adminDiscardDrafts", { role: "admin" }, async ({ courseId, keys }, ctx) => {
  const col = db.collection(draftsCollection(courseId));
  let snaps: DocumentSnapshot[];
  if (keys?.length) {
    const valid = keys.filter(isDraftKey);
    snaps = valid.length ? (await db.getAll(...valid.map((k) => col.doc(k)))).filter((s) => s.exists) : [];
  } else snaps = (await col.get()).docs;
  await inBatches(snaps, (batch, s) => batch.delete(s.ref));
  await audit(ctx.uid, "course.drafts.discard", paths.course(courseId), { count: snaps.length, partial: !!keys?.length });
  return { discarded: snaps.length };
});
