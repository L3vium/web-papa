/**
 * Phase 2 — éditeur : brouillons des formations publiées (courses/{c}/drafts/{key}), admin + MFA uniquement.
 * Les lectures apprenant ne changent pas : un brouillon n'est jamais lisible par un élève.
 * npm run test:rules
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

const VERIFIED = { email_verified: true };
const anon = () => env.unauthenticatedContext().firestore();
const user = (uid: string, claims: Record<string, unknown> = {}) => env.authenticatedContext(uid, { ...VERIFIED, ...claims }).firestore();
const adminDb = () => user("admin", { admin: true, mfaExempt: true });
const adminNoMfa = () => user("admin2", { admin: true });
const buyer = () => user("alice");

const draft = (uid: string, extra: Record<string, unknown> = {}) => ({
  target: "lessons/l1",
  op: "set",
  data: { title: "Nouveau titre", moduleId: "m1", order: 0, type: "video", durationSec: 60, freePreview: false, published: true },
  updatedBy: uid,
  updatedAt: serverTimestamp(),
  ...extra,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-papa-phase2",
    firestore: { rules: readFileSync(resolve(process.cwd(), "firestore.rules"), "utf8") },
  });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const data: Record<string, Record<string, unknown>> = {
      "courses/pub": { slug: "pub", title: "Publié", status: "published", order: 0 },
      "courses/pub/lessons/l1": { moduleId: "m1", title: "Leçon", order: 0, type: "video", durationSec: 60, freePreview: true, published: true },
      "courses/pub/drafts/lessons~l1": { target: "lessons/l1", op: "set", data: { title: "Brouillon" }, updatedBy: "admin" },
      "users/alice/entitlements/pub": { type: "course", courseId: "pub", active: true },
    };
    for (const [path, value] of Object.entries(data)) await setDoc(doc(db, path), value);
  });
});

describe("brouillons (courses/{c}/drafts)", () => {
  it("un admin MFA lit, écrit et supprime les brouillons", async () => {
    const db = adminDb();
    await assertSucceeds(getDoc(doc(db, "courses/pub/drafts/lessons~l1")));
    await assertSucceeds(getDocs(collection(db, "courses/pub/drafts")));
    await assertSucceeds(setDoc(doc(db, "courses/pub/drafts/lessons~l1"), draft("admin")));
    await assertSucceeds(setDoc(doc(db, "courses/pub/drafts/decks~l1~slides~s001"), draft("admin", { target: "decks/l1/slides/s001", data: { order: 0, elements: [] } })));
    await assertSucceeds(setDoc(doc(db, "courses/pub/drafts/course"), draft("admin", { target: "course", op: "merge", data: { title: "Nouveau" } })));
    await assertSucceeds(setDoc(doc(db, "courses/pub/drafts/modules~m2"), draft("admin", { target: "modules/m2", op: "delete", data: null })));
    await assertSucceeds(deleteDoc(doc(db, "courses/pub/drafts/lessons~l1")));
  });

  it("aucun élève (même acheteur) ni visiteur ne lit les brouillons", async () => {
    for (const db of [anon(), buyer(), adminNoMfa()]) {
      await assertFails(getDoc(doc(db, "courses/pub/drafts/lessons~l1")));
      await assertFails(getDocs(collection(db, "courses/pub/drafts")));
    }
  });

  it("aucun non-admin n'écrit de brouillon", async () => {
    for (const [uid, db] of [["alice", buyer()], ["admin2", adminNoMfa()]] as const) {
      await assertFails(setDoc(doc(db, "courses/pub/drafts/lessons~l1"), draft(uid)));
      await assertFails(deleteDoc(doc(db, "courses/pub/drafts/lessons~l1")));
    }
  });

  it("clé, opération, champs et auteur sont contrôlés", async () => {
    const db = adminDb();
    await assertFails(setDoc(doc(db, "courses/pub/drafts/users~alice"), draft("admin", { target: "users/alice" })));
    await assertFails(setDoc(doc(db, "courses/pub/drafts/lessons~l1~x"), draft("admin")));
    await assertFails(setDoc(doc(db, "courses/pub/drafts/lessons~l1"), draft("admin", { op: "replace" })));
    await assertFails(setDoc(doc(db, "courses/pub/drafts/lessons~l1"), draft("admin", { extra: true })));
    await assertFails(setDoc(doc(db, "courses/pub/drafts/lessons~l1"), draft("someone-else")));
    await assertFails(setDoc(doc(db, "courses/pub/drafts/lessons~l1"), { ...draft("admin"), updatedAt: new Date(0) }));
  });

  it("le document publié reste celui que lisent les élèves", async () => {
    await assertSucceeds(getDoc(doc(buyer(), "courses/pub/lessons/l1")));
  });
});
