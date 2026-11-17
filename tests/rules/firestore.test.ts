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
    "courses/pub": { slug: "pub", title: "Publié", status: "published", order: 0 },
    "courses/draft": { slug: "draft", title: "Brouillon", status: "draft", order: 1 },
    "courses/old": { slug: "old", title: "Archivé", status: "archived", order: 2 },
    "courses/legacy": { slug: "legacy", title: "Sans statut", published: true, order: 3 },
    "courses/draft/lessons/d1": { moduleId: "m1", title: "Brouillon", order: 0, type: "text", freePreview: true, published: true },
    "courses/draft/decks/d1": { title: "Deck brouillon", slideCount: 0 },
    "courses/pub/lessons/l1": { moduleId: "m1", title: "Leçon 1", order: 1, type: "text", freePreview: false, published: true },
    "courses/pub/lessons/free": { moduleId: "m1", title: "Aperçu", order: 0, type: "text", freePreview: true, published: true },
    "courses/pub/content/l1": { body: "secret", resources: [] },
    "courses/pub/content/free": { body: "gratuit", resources: [] },
    "courses/pub/quizzes/l1": { questions: [], passPercent: 70 },
    "courses/pub/quizAnswers/l1": { answers: { q1: ["a"] }, explanations: {} },
    "courses/pub/decks/l1": { title: "Support", slideCount: 1 },
    "courses/pub/decks/l1/slides/s1": { order: 0, elements: [], notes: "" },
    "courses/pub/decks/free": { title: "Support gratuit", slideCount: 1 },
    "courses/pub/decks/free/slides/s1": { order: 0, elements: [], notes: "" },
    "transcripts/v1": { status: "ready", language: "fr-FR", segments: [] },
    "videoStats/v1": { courseId: "pub", lessonId: "l1", viewers: {}, rewatches: {} },
    "videoStats/v1/days/2026-11-17": { viewers: {}, rewatches: {} },
    "users/buyer/watch/v1": { courseId: "pub", lessonId: "l1", counts: [1, 2] },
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
  it("cours publié ou archivé lisible par tous, brouillon (ou sans statut) non", async () => {
    await assertSucceeds(getDoc(doc(anon(), "courses/pub")));
    await assertSucceeds(getDoc(doc(anon(), "courses/old")));
    await assertFails(getDoc(doc(anon(), "courses/draft")));
    await assertFails(getDoc(doc(anon(), "courses/legacy")));
    await assertSucceeds(getDoc(doc(adminDb(), "courses/draft")));
  });

  it("liste du catalogue : filtre sur le statut obligatoire", async () => {
    const courses = collection(anon(), "courses");
    await assertSucceeds(getDocs(query(courses, where("status", "==", "published"))));
    await assertSucceeds(getDocs(query(courses, where("status", "in", ["published", "hidden", "archived"]))));
    await assertFails(getDocs(courses));
    await assertFails(getDocs(query(courses, where("status", "in", ["published", "draft"]))));
  });

  it("le contenu d'une formation en brouillon reste fermé, même en aperçu gratuit", async () => {
    await assertFails(getDoc(doc(user("nobody"), "courses/draft/lessons/d1")));
    await assertFails(getDoc(doc(user("nobody"), "courses/draft/decks/d1")));
  });

  it("supports (decks) : mêmes droits que le contenu de la leçon", async () => {
    await assertFails(getDoc(doc(anon(), "courses/pub/decks/l1")));
    await assertFails(getDocs(collection(user("nobody"), "courses/pub/decks/l1/slides")));
    await assertSucceeds(getDocs(collection(user("buyer"), "courses/pub/decks/l1/slides")));
    await assertSucceeds(getDoc(doc(user("subscriber"), "courses/pub/decks/l1")));
    await assertSucceeds(getDocs(collection(user("nobody"), "courses/pub/decks/free/slides")));
    await assertFails(setDoc(doc(user("buyer"), "courses/pub/decks/l1/slides/s2"), { order: 1, elements: [] }));
    await assertSucceeds(setDoc(doc(adminDb(), "courses/pub/decks/l1/slides/s2"), { order: 1, elements: [], notes: "" }));
    await assertFails(setDoc(doc(adminDb(), "courses/pub/decks/l1/slides/s3"), { order: "1", elements: [] }));
  });

  it("retranscriptions et statistiques d'audience : admin uniquement", async () => {
    await assertFails(getDoc(doc(user("buyer"), "transcripts/v1")));
    await assertSucceeds(getDoc(doc(adminDb(), "transcripts/v1")));
    await assertSucceeds(setDoc(doc(adminDb(), "transcripts/v1"), { status: "ready", language: "fr-FR", segments: [], edited: true }));
    await assertFails(getDoc(doc(user("buyer"), "videoStats/v1")));
    await assertFails(getDoc(doc(user("buyer"), "videoStats/v1/days/2026-11-17")));
    await assertSucceeds(getDoc(doc(adminDb(), "videoStats/v1/days/2026-11-17")));
    await assertFails(setDoc(doc(adminDb(), "videoStats/v1"), { viewers: {} }));
  });

  it("suivi de visionnage : lisible par l'élève, jamais écrit par le client", async () => {
    await assertSucceeds(getDoc(doc(user("buyer"), "users/buyer/watch/v1")));
    await assertFails(getDoc(doc(user("other"), "users/buyer/watch/v1")));
    await assertFails(setDoc(doc(user("buyer"), "users/buyer/watch/v1"), { counts: [9, 9, 9] }));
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
    const course = { slug: "new", title: "Nouveau", status: "draft" };
    await assertFails(setDoc(doc(user("member", { member: true }), "courses/new"), course));
    await assertFails(setDoc(doc(user("admin", { admin: true }), "courses/new"), course)); // pas de MFA
    await assertSucceeds(setDoc(doc(user("admin", { admin: true, firebase: { sign_in_second_factor: "totp" } }), "courses/new"), course));
    await assertSucceeds(setDoc(doc(adminDb(), "courses/new2"), { ...course, slug: "new2" }));
    await assertFails(setDoc(doc(adminDb(), "courses/new3"), { ...course, slug: "autre" }));
    await assertFails(setDoc(doc(adminDb(), "courses/new4"), { ...course, slug: "new4", status: "en-ligne" }));
  });
});

// Phase 4 — statistiques
describe("statistiques (tableau de bord admin)", () => {
  beforeEach(async () => {
    await seed({
      "stats/summary": { asOf: "2026-11-16", totals: { users: 1 } },
      "stats/daily/days/2026-11-16": { day: "2026-11-16", newUsers: 1, orders: 0, revenueCents: 0 },
      "quizStats/pub__l1": { courseId: "pub", lessonId: "l1", attempts: 3, passes: 2, byQuestion: {} },
    });
  });

  it("lecture réservée aux admins (MFA)", async () => {
    await assertSucceeds(getDoc(doc(adminDb(), "stats/summary")));
    await assertSucceeds(getDoc(doc(adminDb(), "stats/daily/days/2026-11-16")));
    await assertSucceeds(getDocs(collection(adminDb(), "stats/daily/days")));
    await assertSucceeds(getDoc(doc(adminDb(), "quizStats/pub__l1")));
    await assertSucceeds(getDocs(query(collection(adminDb(), "quizStats"), where("courseId", "==", "pub"))));

    for (const db of [anon(), user("buyer"), user("subscriber"), user("mod", { moderator: true }), user("nomfa", { admin: true })]) {
      await assertFails(getDoc(doc(db, "stats/summary")));
      await assertFails(getDoc(doc(db, "stats/daily/days/2026-11-16")));
      await assertFails(getDoc(doc(db, "quizStats/pub__l1")));
    }
  });

  it("aucune écriture client, même admin", async () => {
    await assertFails(setDoc(doc(adminDb(), "stats/summary"), { asOf: "2026-11-17" }));
    await assertFails(updateDoc(doc(adminDb(), "stats/summary"), { asOf: "2026-11-17" }));
    await assertFails(setDoc(doc(adminDb(), "stats/daily/days/2026-11-17"), { newUsers: 99 }));
    await assertFails(setDoc(doc(adminDb(), "quizStats/pub__l1"), { attempts: 0 }));
    await assertFails(setDoc(doc(user("buyer"), "quizStats/pub__l1"), { attempts: 0 }));
    await assertFails(setDoc(doc(user("buyer"), "stats/daily"), { hacked: true }));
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

// Phase 1 — lecteur
describe("saisies apprenant dans un support (deckData)", () => {
  const path = "users/buyer/deckData/pub__l1";
  const ok = () => ({ values: { note: "Ma réponse" }, changed: ["note"], updatedAt: serverTimestamp() });

  it("le propriétaire écrit et relit ses saisies, personne d'autre", async () => {
    const db = user("buyer");
    await assertSucceeds(setDoc(doc(db, path), ok()));
    await assertSucceeds(getDoc(doc(db, path)));
    await assertSucceeds(getDoc(doc(adminDb(), path)));
    await assertFails(getDoc(doc(user("other"), path)));
    await assertFails(setDoc(doc(user("other"), path), ok()));
    await assertFails(setDoc(doc(anon(), path), ok()));
  });

  it("compte suspendu : écriture refusée", async () => {
    await assertFails(setDoc(doc(user("buyer", { banned: true }), path), ok()));
  });

  it("identifiant de document {courseId}__{lessonId} obligatoire", async () => {
    await assertFails(setDoc(doc(user("buyer"), "users/buyer/deckData/pub"), ok()));
    await assertFails(setDoc(doc(user("buyer"), "users/buyer/deckData/pub__l1__x.y"), ok()));
  });

  it("schéma strict : champs, updatedAt serveur, clés déclarées dans changed", async () => {
    const db = user("buyer");
    await assertFails(setDoc(doc(db, path), { ...ok(), extra: true }));
    await assertFails(setDoc(doc(db, path), { ...ok(), updatedAt: Timestamp.fromMillis(0) }));
    await assertFails(setDoc(doc(db, path), { ...ok(), changed: [] }));
    // Clé écrite mais non déclarée.
    await assertFails(setDoc(doc(db, path), { values: { note: "a", autre: "b" }, changed: ["note"], updatedAt: serverTimestamp() }));
    // Valeur non textuelle.
    await assertFails(setDoc(doc(db, path), { values: { note: 42 }, changed: ["note"], updatedAt: serverTimestamp() }));
  });

  it("valeurs ≤ 5000 caractères", async () => {
    const db = user("buyer");
    await assertSucceeds(setDoc(doc(db, path), { values: { note: "x".repeat(5000) }, changed: ["note"], updatedAt: serverTimestamp() }));
    await assertFails(
      setDoc(doc(db, path), { values: { note: "x".repeat(5001) }, changed: ["note"], updatedAt: serverTimestamp() }, { merge: true }),
    );
  });

  it("mise à jour : seules les clés de changed peuvent bouger, chacune validée", async () => {
    const db = user("buyer");
    await assertSucceeds(setDoc(doc(db, path), ok()));
    await assertSucceeds(setDoc(doc(db, path), { values: { "sh:0:1": "12" }, changed: ["sh:0:1"], updatedAt: serverTimestamp() }, { merge: true }));
    // Modifie « note » sans la déclarer.
    await assertFails(
      setDoc(doc(db, path), { values: { note: "piraté", "sh:0:2": "1" }, changed: ["sh:0:2"], updatedAt: serverTimestamp() }, { merge: true }),
    );
    // Plusieurs clés déclarées, l'une trop longue.
    await assertFails(
      setDoc(
        doc(db, path),
        { values: { a: "1", b: "y".repeat(5001) }, changed: ["a", "b"], updatedAt: serverTimestamp() },
        { merge: true },
      ),
    );
  });

  it("au plus 200 clés et 10 clés modifiées par écriture", async () => {
    const db = user("buyer");
    const many = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`k${i}`, "v"]));
    await assertFails(setDoc(doc(db, path), { values: many, changed: Object.keys(many), updatedAt: serverTimestamp() }));
    const full = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`k${i}`, "v"]));
    await seed({ [path]: { values: full, changed: ["k0"], updatedAt: Timestamp.now() } });
    await assertFails(setDoc(doc(db, path), { values: { extra: "v" }, changed: ["extra"], updatedAt: serverTimestamp() }, { merge: true }));
    await assertSucceeds(setDoc(doc(db, path), { values: { k1: "w" }, changed: ["k1"], updatedAt: serverTimestamp() }, { merge: true }));
  });
});

// Phase 8 — SEO : textes marketing éditables (courseMarketing/{slug}, pages/{pageId}).
describe("pages marketing éditables", () => {
  const adminNoMfa = () => user("admin2", { admin: true });
  const override = {
    promise: "Une promesse claire.",
    outcomes: ["Calculer un LCR"],
    faq: [{ q: "Question ?", a: "Réponse." }],
    metaTitle: "Formation LCB-FT",
    metaDescription: "Description courte.",
    updatedAt: serverTimestamp(),
    updatedBy: "admin",
  };

  it("lecture publique de la partie publiée, brouillons réservés à l'admin", async () => {
    await seed({
      "courseMarketing/pub": { promise: "x" },
      "courseMarketing/pub/drafts/current": { promise: "brouillon" },
      "pages/home": { fields: { heroTitle: "Titre" } },
      "pages/home/drafts/current": { fields: { heroTitle: "Brouillon" } },
    });
    await assertSucceeds(getDoc(doc(anon(), "courseMarketing/pub")));
    await assertSucceeds(getDoc(doc(anon(), "pages/home")));
    await assertFails(getDoc(doc(anon(), "courseMarketing/pub/drafts/current")));
    await assertFails(getDoc(doc(user("member", { member: true }), "pages/home/drafts/current")));
    await assertSucceeds(getDoc(doc(adminDb(), "pages/home/drafts/current")));
  });

  it("courseMarketing : écriture admin + MFA uniquement, schéma strict", async () => {
    await assertFails(setDoc(doc(anon(), "courseMarketing/pub"), override));
    await assertFails(setDoc(doc(user("member", { member: true }), "courseMarketing/pub"), override));
    await assertFails(setDoc(doc(adminNoMfa(), "courseMarketing/pub"), override));
    await assertSucceeds(setDoc(doc(adminDb(), "courseMarketing/pub"), override));
    await assertFails(setDoc(doc(adminDb(), "courseMarketing/pub"), { ...override, price: 1 }));
    await assertFails(setDoc(doc(adminDb(), "courseMarketing/pub"), { ...override, metaTitle: "x".repeat(71) }));
    await assertFails(setDoc(doc(adminDb(), "courseMarketing/pub"), { ...override, outcomes: "pas une liste" }));
    await assertFails(setDoc(doc(adminDb(), "courseMarketing/pub"), { ...override, outcomes: Array.from({ length: 21 }, (_, i) => `o${i}`) }));
    await assertFails(setDoc(doc(adminDb(), "courseMarketing/Slug_Invalide"), override));
  });

  it("pages : écriture admin + MFA uniquement, champs en map bornée", async () => {
    const page = { fields: { heroTitle: "Titre", heroLead: "Chapeau" }, updatedAt: serverTimestamp() };
    await assertFails(setDoc(doc(anon(), "pages/home"), page));
    await assertFails(setDoc(doc(adminNoMfa(), "pages/home"), page));
    await assertSucceeds(setDoc(doc(adminDb(), "pages/home"), page));
    await assertFails(setDoc(doc(adminDb(), "pages/home"), { ...page, html: "<script>" }));
    await assertFails(setDoc(doc(adminDb(), "pages/home"), { fields: "texte" }));
    await assertFails(setDoc(doc(adminDb(), "pages/home"), { fields: Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`k${i}`, "v"])) }));
    await assertFails(setDoc(doc(adminDb(), "pages/Accueil!"), page));
  });
});
