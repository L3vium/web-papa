/**
 * Tests des règles Firestore — prouvent que les données sensibles sont inaccessibles côté client.
 * npm run test:rules
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, Timestamp } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

const VERIFIED = { email_verified: true };
const anon = () => env.unauthenticatedContext().firestore();
const user = (uid: string, claims: Record<string, unknown> = {}) => env.authenticatedContext(uid, { ...VERIFIED, ...claims }).firestore();
const adminDb = () => user("admin", { admin: true, mfaExempt: true });

async function seed(data: Record<string, Record<string, unknown>>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [path, value] of Object.entries(data)) await setDoc(doc(db, path), value);
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-papa",
    firestore: { rules: readFileSync(resolve(process.cwd(), "firestore.rules"), "utf8") },
  });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed({
    "config/site": { forumAccess: "paid", maintenance: false },
    "courses/pub": { slug: "pub", title: "Publié", published: true },
    "courses/draft": { slug: "draft", title: "Brouillon", published: false },
    "courses/pub/lessons/l1": { moduleId: "m1", title: "Leçon 1", order: 1, type: "text", freePreview: false, published: true },
    "courses/pub/lessons/free": { moduleId: "m1", title: "Aperçu", order: 0, type: "text", freePreview: true, published: true },
    "courses/pub/content/l1": { body: "secret", resources: [] },
    "courses/pub/content/free": { body: "gratuit", resources: [] },
    "courses/pub/quizzes/l1": { questions: [], passPercent: 70 },
    "courses/pub/quizAnswers/l1": { answers: { q1: ["a"] }, explanations: {} },
    "videoKeys/v1": { keyB64: "AAAA" },
    "users/buyer/entitlements/pub": { type: "course", courseId: "pub", active: true, source: "stripe" },
    "users/subscriber/entitlements/all": { type: "subscription", active: true, source: "stripe" },
    "users/expired/entitlements/all": { type: "subscription", active: false, source: "stripe" },
    "forumCategories/general": { title: "Général", order: 1, threadCount: 1 },
    "threads/t1": { categoryId: "general", title: "Visible", hidden: false, lastPostAt: Timestamp.now() },
    "threads/t2": { categoryId: "general", title: "Masqué", hidden: true, lastPostAt: Timestamp.now() },
    "threads/t1/posts/p1": { body: "Bonjour", hidden: false, authorId: "member" },
    "profiles/alice": { displayName: "Alice", postCount: 0 },
    "users/alice/notifications/n1": { title: "x", link: "/forum", read: false, kind: "system" },
  });
});

describe("catalogue", () => {
  it("cours publié lisible par tous, brouillon non", async () => {
    await assertSucceeds(getDoc(doc(anon(), "courses/pub")));
    await assertFails(getDoc(doc(anon(), "courses/draft")));
    await assertSucceeds(getDoc(doc(adminDb(), "courses/draft")));
  });

  it("contenu réservé aux ayants droit (achat ou abonnement actif)", async () => {
    await assertFails(getDoc(doc(anon(), "courses/pub/content/l1")));
    await assertFails(getDoc(doc(user("nobody"), "courses/pub/content/l1")));
    await assertFails(getDoc(doc(user("expired"), "courses/pub/content/l1")));
    await assertSucceeds(getDoc(doc(user("buyer"), "courses/pub/content/l1")));
    await assertSucceeds(getDoc(doc(user("subscriber"), "courses/pub/content/l1")));
    await assertSucceeds(getDoc(doc(user("subscriber"), "courses/pub/quizzes/l1")));
  });

  it("aperçu gratuit : compte connecté requis", async () => {
    await assertFails(getDoc(doc(anon(), "courses/pub/content/free")));
    await assertSucceeds(getDoc(doc(user("nobody"), "courses/pub/content/free")));
  });

  it("un compte banni perd l'accès", async () => {
    await assertFails(getDoc(doc(user("buyer", { banned: true }), "courses/pub/content/l1")));
  });

  it("réponses de quiz et clés vidéo jamais lisibles par un élève", async () => {
    await assertFails(getDoc(doc(user("subscriber"), "courses/pub/quizAnswers/l1")));
    await assertFails(getDoc(doc(user("subscriber"), "videoKeys/v1")));
    await assertFails(getDoc(doc(adminDb(), "videoKeys/v1")));
  });

  it("écriture catalogue : admin avec MFA uniquement", async () => {
    const course = { slug: "new", title: "Nouveau", published: false };
    await assertFails(setDoc(doc(user("member", { member: true }), "courses/new"), course));
    await assertFails(setDoc(doc(user("admin", { admin: true }), "courses/new"), course)); // pas de MFA
    await assertSucceeds(setDoc(doc(user("admin", { admin: true, firebase: { sign_in_second_factor: "totp" } }), "courses/new"), course));
    await assertSucceeds(setDoc(doc(adminDb(), "courses/new2"), { ...course, slug: "new2" }));
    await assertFails(setDoc(doc(adminDb(), "courses/new3"), { ...course, slug: "autre" }));
  });
});

describe("utilisateurs", () => {
  it("impossible de s'octroyer un droit d'accès ou un rôle", async () => {
    await assertFails(setDoc(doc(user("hacker"), "users/hacker/entitlements/all"), { type: "subscription", active: true }));
    await assertFails(setDoc(doc(user("hacker"), "users/hacker"), { email: "x", displayName: "x", roles: { admin: true } }));
    await assertFails(setDoc(doc(user("hacker"), "orders/o1"), { uid: "hacker", status: "paid" }));
  });

  it("chacun ne lit que ses propres données", async () => {
    await assertSucceeds(getDoc(doc(user("buyer"), "users/buyer/entitlements/pub")));
    await assertFails(getDoc(doc(user("other"), "users/buyer/entitlements/pub")));
    await assertFails(getDoc(doc(user("other"), "users/buyer")));
  });

  it("progression : schéma strict", async () => {
    const db = user("buyer");
    const ok = { completedLessons: ["l1"], lastLessonId: "l1", positions: { l1: 42 }, updatedAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(db, "users/buyer/progress/pub"), ok));
    await assertFails(setDoc(doc(db, "users/buyer/progress/pub"), { ...ok, score: 100 }));
    await assertFails(setDoc(doc(db, "users/buyer/progress/pub"), { ...ok, updatedAt: Timestamp.fromMillis(0) }));
    await assertFails(setDoc(doc(user("other"), "users/buyer/progress/pub"), ok));
  });

  it("notifications : seul le champ read est modifiable", async () => {
    await assertSucceeds(updateDoc(doc(user("alice"), "users/alice/notifications/n1"), { read: true }));
    await assertFails(updateDoc(doc(user("alice"), "users/alice/notifications/n1"), { link: "https://evil.example" }));
    await assertFails(setDoc(doc(user("alice"), "users/alice/notifications/n2"), { read: false }));
  });

  it("profil public : seul l'avatar (vers son propre fichier) est modifiable", async () => {
    const url = "https://firebasestorage.googleapis.com/v0/b/x/o/avatars%2Falice%2Favatar?alt=media";
    await assertSucceeds(updateDoc(doc(user("alice"), "profiles/alice"), { avatarUrl: url }));
    await assertFails(updateDoc(doc(user("alice"), "profiles/alice"), { avatarUrl: url.replace("alice", "bob") }));
    await assertFails(updateDoc(doc(user("alice"), "profiles/alice"), { displayName: "Admin" }));
    await assertFails(updateDoc(doc(user("bob"), "profiles/alice"), { avatarUrl: url }));
  });
});

describe("forum", () => {
  const visibleThreads = (db: ReturnType<typeof anon>) =>
    getDocs(query(collection(db, "threads"), where("hidden", "==", false)));

  it("accès 'paid' : membres et équipe uniquement", async () => {
    await assertFails(visibleThreads(anon()));
    await assertFails(visibleThreads(user("free")));
    await assertSucceeds(visibleThreads(user("member", { member: true })));
    await assertSucceeds(visibleThreads(user("mod", { moderator: true })));
  });

  it("accès 'registered' : tout compte vérifié", async () => {
    await seed({ "config/site": { forumAccess: "registered", maintenance: false } });
    await assertSucceeds(visibleThreads(user("free")));
    await assertFails(visibleThreads(env.authenticatedContext("unverified", { email_verified: false }).firestore()));
    await assertFails(visibleThreads(anon()));
  });

  it("accès 'public_read' : lecture publique", async () => {
    await seed({ "config/site": { forumAccess: "public_read", maintenance: false } });
    await assertSucceeds(visibleThreads(anon()));
    await assertSucceeds(getDoc(doc(anon(), "threads/t1/posts/p1")));
  });

  it("contenu masqué : modérateurs uniquement", async () => {
    await assertFails(getDoc(doc(user("member", { member: true }), "threads/t2")));
    await assertFails(getDocs(collection(user("member", { member: true }), "threads"))); // requête sans filtre hidden
    await assertSucceeds(getDoc(doc(user("mod", { moderator: true }), "threads/t2")));
  });

  it("aucune écriture directe (Cloud Functions uniquement)", async () => {
    const db = user("member", { member: true });
    await assertFails(setDoc(doc(db, "threads/t3"), { title: "spam", hidden: false }));
    await assertFails(setDoc(doc(db, "threads/t1/posts/p2"), { body: "spam", hidden: false }));
    await assertFails(updateDoc(doc(db, "threads/t1"), { pinned: true }));
  });

  it("config du site : lecture publique, écriture interdite au client", async () => {
    await assertSucceeds(getDoc(doc(anon(), "config/site")));
    await assertFails(setDoc(doc(adminDb(), "config/site"), { forumAccess: "public_read" }));
  });
});
