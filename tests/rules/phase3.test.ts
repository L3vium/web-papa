/**
 * Phase 3 — exercices : règles des avis, attestations, statistiques de quiz, minuteur et progression datée.
 * npm run test:rules
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

const VERIFIED = { email_verified: true };
const anon = () => env.unauthenticatedContext().firestore();
const user = (uid: string, claims: Record<string, unknown> = {}) => env.authenticatedContext(uid, { ...VERIFIED, ...claims }).firestore();
const adminDb = () => user("admin", { admin: true, mfaExempt: true });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-papa-phase3",
    firestore: { rules: readFileSync(resolve(process.cwd(), "firestore.rules"), "utf8") },
  });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const data: Record<string, Record<string, unknown>> = {
      "courses/pub": { slug: "pub", title: "Publié", status: "published", order: 0, ratingAvg: 4.5, ratingCount: 2 },
      "courses/draft": { slug: "draft", title: "Brouillon", status: "draft", order: 1 },
      "courses/pub/reviews/alice": { rating: 5, text: "Très clair.", displayName: "Alice", hidden: false },
      "courses/pub/reviews/bob": { rating: 1, text: "Spam", displayName: "Bob", hidden: true },
      "courses/draft/reviews/alice": { rating: 5, text: "x", displayName: "Alice", hidden: false },
      "certificates/cert123": { uid: "alice", displayName: "Alice", courseId: "pub", courseTitle: "Publié", durationSec: 3600 },
      "users/alice/certificates/pub": { certificateId: "cert123" },
      "quizStats/pub__q1": { courseId: "pub", lessonId: "q1", attempts: 3, passes: 1, byQuestion: {} },
      "users/alice/stats/mastery": { byCompetency: { "LCB-FT": { correct: 3, total: 4 } } },
      "users/alice/quizSessions/s1": { courseId: "pub", lessonId: "q1", expiresAt: null, usedAt: null },
      "users/alice/progress/pub": { completedLessons: ["l1"], lastLessonId: "l1", positions: {}, completedAt: { l1: Timestamp.fromMillis(0) } },
    };
    for (const [path, value] of Object.entries(data)) await setDoc(doc(db, path), value);
  });
});

describe("avis", () => {
  it("avis visibles lisibles par tous quand la formation est lisible", async () => {
    await assertSucceeds(getDoc(doc(anon(), "courses/pub/reviews/alice")));
    await assertSucceeds(getDocs(query(collection(anon(), "courses/pub/reviews"), where("hidden", "==", false))));
  });

  it("avis masqués et formations en brouillon : admin uniquement", async () => {
    await assertFails(getDoc(doc(anon(), "courses/pub/reviews/bob")));
    await assertFails(getDoc(doc(user("bob"), "courses/pub/reviews/bob")));
    await assertFails(getDocs(collection(anon(), "courses/pub/reviews")));
    await assertFails(getDoc(doc(anon(), "courses/draft/reviews/alice")));
    await assertSucceeds(getDoc(doc(adminDb(), "courses/pub/reviews/bob")));
    await assertSucceeds(getDocs(collection(adminDb(), "courses/pub/reviews")));
  });

  it("aucune écriture client, même par l'auteur ou l'admin", async () => {
    const review = { rating: 5, text: "Parfait", displayName: "Carol", hidden: false };
    await assertFails(setDoc(doc(user("carol", { member: true }), "courses/pub/reviews/carol"), review));
    await assertFails(updateDoc(doc(user("alice"), "courses/pub/reviews/alice"), { rating: 1 }));
    await assertFails(updateDoc(doc(user("bob"), "courses/pub/reviews/bob"), { hidden: false }));
    await assertFails(setDoc(doc(adminDb(), "courses/pub/reviews/admin"), review));
  });
});

describe("attestations", () => {
  it("lecture publique unitaire, pas d'énumération", async () => {
    await assertSucceeds(getDoc(doc(anon(), "certificates/cert123")));
    await assertFails(getDocs(collection(anon(), "certificates")));
    await assertFails(getDocs(query(collection(user("alice"), "certificates"), where("uid", "==", "alice"))));
    await assertSucceeds(getDocs(collection(adminDb(), "certificates")));
  });

  it("écriture serveur uniquement", async () => {
    await assertFails(setDoc(doc(user("alice"), "certificates/fake"), { uid: "alice", courseId: "pub" }));
    await assertFails(setDoc(doc(adminDb(), "certificates/fake"), { uid: "alice", courseId: "pub" }));
    await assertFails(setDoc(doc(user("alice"), "users/alice/certificates/pub"), { certificateId: "fake" }));
  });

  it("pointeur lisible par son propriétaire", async () => {
    await assertSucceeds(getDoc(doc(user("alice"), "users/alice/certificates/pub")));
    await assertFails(getDoc(doc(user("bob"), "users/alice/certificates/pub")));
  });
});

describe("statistiques et minuteur", () => {
  it("quizStats : lecture admin uniquement, aucune écriture client", async () => {
    await assertFails(getDoc(doc(user("alice"), "quizStats/pub__q1")));
    await assertFails(getDoc(doc(anon(), "quizStats/pub__q1")));
    await assertSucceeds(getDoc(doc(adminDb(), "quizStats/pub__q1")));
    await assertFails(setDoc(doc(adminDb(), "quizStats/pub__q1"), { attempts: 0 }));
  });

  it("maîtrise et tentatives minutées : lecture propriétaire, écriture serveur", async () => {
    await assertSucceeds(getDoc(doc(user("alice"), "users/alice/stats/mastery")));
    await assertFails(getDoc(doc(user("bob"), "users/alice/stats/mastery")));
    await assertFails(setDoc(doc(user("alice"), "users/alice/stats/mastery"), { byCompetency: { x: { correct: 99, total: 99 } } }));
    await assertSucceeds(getDoc(doc(user("alice"), "users/alice/quizSessions/s1")));
    await assertFails(updateDoc(doc(user("alice"), "users/alice/quizSessions/s1"), { expiresAt: null, usedAt: null }));
    await assertFails(setDoc(doc(user("alice"), "users/alice/quizSessions/s2"), { courseId: "pub", lessonId: "q1", expiresAt: null }));
  });

  it("objectif hebdomadaire : jamais écrit directement sur users/{uid}", async () => {
    await assertFails(updateDoc(doc(user("alice"), "users/alice"), { weeklyGoal: 3 }));
  });
});

describe("progression datée (completedAt)", () => {
  const base = { positions: {}, updatedAt: serverTimestamp() };

  it("ajoute la date de la leçon courante, terminée, à l'heure du serveur", async () => {
    const db = user("alice");
    await assertSucceeds(
      setDoc(doc(db, "users/alice/progress/pub"), { ...base, completedLessons: ["l1", "l2"], lastLessonId: "l2", completedAt: { l1: Timestamp.fromMillis(0), l2: serverTimestamp() } }),
    );
  });

  it("création avec completedAt", async () => {
    await assertSucceeds(
      setDoc(doc(user("carol"), "users/carol/progress/pub"), { ...base, completedLessons: ["l1"], lastLessonId: "l1", completedAt: { l1: serverTimestamp() } }),
    );
  });

  it("sans modification de completedAt : écriture libre (positions)", async () => {
    await assertSucceeds(
      setDoc(doc(user("alice"), "users/alice/progress/pub"), { ...base, completedLessons: ["l1"], lastLessonId: "l1", positions: { l1: 12 }, completedAt: { l1: Timestamp.fromMillis(0) } }),
    );
    await assertSucceeds(setDoc(doc(user("bob"), "users/bob/progress/pub"), { ...base, completedLessons: [], lastLessonId: "l1" }));
  });

  it("refuse une date arbitraire, une autre leçon ou une leçon non terminée", async () => {
    const db = user("alice");
    const path = "users/alice/progress/pub";
    await assertFails(
      setDoc(doc(db, path), { ...base, completedLessons: ["l1", "l2"], lastLessonId: "l2", completedAt: { l1: Timestamp.fromMillis(0), l2: Timestamp.fromMillis(1e12) } }),
    );
    await assertFails(
      setDoc(doc(db, path), { ...base, completedLessons: ["l1", "l2", "l3"], lastLessonId: "l2", completedAt: { l1: Timestamp.fromMillis(0), l3: serverTimestamp() } }),
    );
    await assertFails(setDoc(doc(db, path), { ...base, completedLessons: ["l1"], lastLessonId: "l2", completedAt: { l1: Timestamp.fromMillis(0), l2: serverTimestamp() } }));
    await assertFails(setDoc(doc(db, path), { ...base, completedLessons: ["l1"], lastLessonId: "l1", completedAt: { l1: serverTimestamp() } })); // réécriture d'une date
    await assertFails(setDoc(doc(db, path), { ...base, completedLessons: ["l1"], lastLessonId: "l1", completedAt: "hier" }));
  });
});
