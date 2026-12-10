/**
 * Crée dans Firestore (PRODUCTION) les formations du catalogue éditorial (shared/src/catalog.ts), pour qu'elles
 * soient modifiables depuis l'overlay d'administration. Idempotent : une formation déjà présente n'est PAS
 * touchée (les modifications faites sur le site priment).
 *
 *   npm run seed:courses -- --project bank-risk-formation
 *
 * Identifiants : Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS).
 * Rien d'autre n'est créé (ni comptes, ni forum, ni quiz) : contrairement à scripts/seed.ts (émulateur).
 * Les leçons « quiz » sont créées non publiées (la correction des exercices exige les Cloud Functions).
 */
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { COURSES } from "../shared/src/catalog";

const args = process.argv.slice(2);
const pIdx = args.indexOf("--project");
const projectId = pIdx >= 0 ? args[pIdx + 1] : undefined;
if (!projectId) {
  console.error("Usage : npm run seed:courses -- --project <id-du-projet>");
  process.exit(1);
}
if (process.env.FIRESTORE_EMULATOR_HOST) console.warn("⚠ FIRESTORE_EMULATOR_HOST défini : écriture dans l'émulateur.");

initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore();

let created = 0;
for (const [ci, c] of COURSES.entries()) {
  const courseRef = db.doc(`courses/${c.slug}`);
  if ((await courseRef.get()).exists) {
    console.log(`= ${c.slug} existe déjà : inchangée`);
    continue;
  }
  const batch = db.batch();
  let order = 0;
  let lessonCount = 0;
  let totalDurationSec = 0;
  for (const [mi, m] of c.curriculum.entries()) {
    const moduleId = `m${mi + 1}`;
    batch.set(courseRef.collection("modules").doc(moduleId), { title: m.module, order: mi });
    for (const [li, l] of m.lessons.entries()) {
      const lessonId = `${moduleId}-l${li + 1}`;
      const published = l.type !== "quiz";
      batch.set(courseRef.collection("lessons").doc(lessonId), {
        moduleId,
        title: l.title,
        order: order++,
        type: l.type,
        durationSec: l.durationMin * 60,
        freePreview: Boolean(l.freePreview),
        published,
      });
      batch.set(courseRef.collection("content").doc(lessonId), { body: "", resources: [] });
      if (published) {
        lessonCount++;
        totalDurationSec += l.durationMin * 60;
      }
    }
  }
  batch.set(courseRef, {
    slug: c.slug,
    title: c.title,
    subtitle: c.subtitle,
    description: c.promise,
    metier: "",
    domain: c.domain,
    competencies: c.competencies,
    level: c.level,
    status: "published",
    order: ci,
    lessonCount,
    totalDurationSec,
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  created++;
  console.log(`+ ${c.slug} (${order} leçons)`);
}
console.log(`\n✔ ${created} formation(s) créée(s) sur ${projectId}.`);
process.exit(0);
