/**
 * Édition marketing : publication et abandon des brouillons des pages publiques.
 *  - adminPublishMarketing : dans une transaction, lit brouillons et versions publiées, valide (zod, mêmes
 *    limites que les règles), écrit les versions publiées, supprime les brouillons et incrémente
 *    config/marketing.version (le rendu serveur vide alors son cache mémoire) ; journalisé.
 *    Le CDN de Firebase Hosting garde encore les pages jusqu'à 5 minutes (s-maxage=300).
 *  - adminDiscardMarketing : supprime les brouillons.
 * Plans calculés par planPagePublish / planCoursePublish (fonctions pures, shared/src/marketing.ts).
 */
import type { DocumentSnapshot } from "firebase-admin/firestore";
import { marketingPaths, planCoursePublish, planPagePublish } from "@shared/marketing";
import { db, FieldValue } from "./lib/admin";
import { audit } from "./lib/audit";
import { callable } from "./lib/callable";

const uniq = (xs: readonly string[] | undefined) => [...new Set(xs ?? [])];

export const adminPublishMarketing = callable("adminPublishMarketing", { role: "admin" }, async ({ pageIds, courseSlugs }, ctx) => {
  const pages = uniq(pageIds);
  const courses = uniq(courseSlugs);

  const result = await db.runTransaction(async (tx) => {
    const refs = [
      ...pages.flatMap((id) => [db.doc(marketingPaths.pageDraft(id)), db.doc(marketingPaths.page(id))]),
      ...courses.flatMap((slug) => [db.doc(marketingPaths.courseDraft(slug)), db.doc(marketingPaths.course(slug))]),
    ];
    const snaps: DocumentSnapshot[] = refs.length ? await tx.getAll(...refs) : [];
    const errors: { target: string; message: string }[] = [];
    const writes: (() => void)[] = [];
    const meta = { updatedAt: FieldValue.serverTimestamp(), updatedBy: ctx.uid };
    const changed: string[] = [];
    let pageCount = 0;
    let courseCount = 0;

    pages.forEach((id, i) => {
      const [draft, live] = [snaps[2 * i]!, snaps[2 * i + 1]!];
      if (!draft.exists) return;
      const plan = planPagePublish(live.get("fields"), draft.get("fields"));
      for (const message of plan.errors) errors.push({ target: marketingPaths.page(id), message });
      if (plan.errors.length) return;
      if (plan.changed.length) {
        writes.push(() => tx.set(live.ref, { fields: plan.fields, ...meta }));
        changed.push(...plan.changed.map((k) => `${id}.${k}`));
        pageCount++;
      }
      writes.push(() => tx.delete(draft.ref));
    });

    const offset = pages.length * 2;
    courses.forEach((slug, i) => {
      const [draft, live] = [snaps[offset + 2 * i]!, snaps[offset + 2 * i + 1]!];
      if (!draft.exists) return;
      const plan = planCoursePublish(live.exists ? live.data() : undefined, draft.get("fields"));
      for (const message of plan.errors) errors.push({ target: marketingPaths.course(slug), message });
      if (plan.errors.length) return;
      if (plan.changed.length) {
        writes.push(() => tx.set(live.ref, { ...plan.doc, ...meta }));
        changed.push(...plan.changed.map((f) => `${slug}.${f}`));
        courseCount++;
      }
      writes.push(() => tx.delete(draft.ref));
    });

    // Tout ou rien : un brouillon invalide bloque la publication de la page entière.
    if (errors.length) return { published: false, pages: 0, courses: 0, errors: errors.slice(0, 50), changed: [] as string[] };
    for (const w of writes) w();
    if (pageCount + courseCount > 0) tx.set(db.doc(marketingPaths.config), { version: FieldValue.increment(1), ...meta }, { merge: true });
    return { published: true, pages: pageCount, courses: courseCount, errors: [], changed };
  });

  const { changed, ...out } = result;
  if (out.published && changed.length) {
    await audit(ctx.uid, "marketing.publish", [...pages.map(marketingPaths.page), ...courses.map(marketingPaths.course)].join(", ").slice(0, 400), {
      pages: out.pages,
      courses: out.courses,
      fields: changed.slice(0, 60),
    });
  }
  return out;
});

export const adminDiscardMarketing = callable("adminDiscardMarketing", { role: "admin" }, async ({ pageIds, courseSlugs }, ctx) => {
  const refs = [...uniq(pageIds).map((id) => db.doc(marketingPaths.pageDraft(id))), ...uniq(courseSlugs).map((s) => db.doc(marketingPaths.courseDraft(s)))];
  const snaps = (await db.getAll(...refs)).filter((s) => s.exists);
  if (!snaps.length) return { discarded: 0 };
  const batch = db.batch();
  for (const s of snaps) batch.delete(s.ref);
  await batch.commit();
  await audit(ctx.uid, "marketing.discard", snaps.map((s) => s.ref.parent.parent?.path ?? s.ref.path).join(", ").slice(0, 400), { count: snaps.length });
  return { discarded: snaps.length };
});
