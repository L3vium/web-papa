/**
 * Édition marketing : brouillons des pages publiques (pages/{id}/drafts/current, courseMarketing/{slug}/drafts/current).
 * Admin + MFA uniquement ; un seul document « current » { fields, updatedAt, updatedBy } ; les visiteurs ne lisent
 * que la version publiée.
 * npm run test:rules
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

const VERIFIED = { email_verified: true };
const anon = () => env.unauthenticatedContext().firestore();
const user = (uid: string, claims: Record<string, unknown> = {}) => env.authenticatedContext(uid, { ...VERIFIED, ...claims }).firestore();
const adminDb = () => user("admin", { admin: true, mfaExempt: true });
const adminNoMfa = () => user("admin2", { admin: true });
const member = () => user("alice", { member: true });

const draft = (fields: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ fields, updatedBy: "admin", updatedAt: serverTimestamp(), ...extra });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-papa-marketing",
    firestore: { rules: readFileSync(resolve(process.cwd(), "firestore.rules"), "utf8") },
  });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "pages/home"), { fields: { heroTitle: "Publié" } });
    await setDoc(doc(db, "pages/home/drafts/current"), { fields: { heroTitle: "Brouillon" }, updatedBy: "admin" });
    await setDoc(doc(db, "courseMarketing/pub"), { promise: "Publiée" });
    await setDoc(doc(db, "courseMarketing/pub/drafts/current"), { fields: { promise: "Brouillon" }, updatedBy: "admin" });
  });
});

describe("brouillons marketing", () => {
  it("un admin MFA lit, écrit, met à jour et supprime le brouillon « current »", async () => {
    const db = adminDb();
    await assertSucceeds(getDoc(doc(db, "pages/home/drafts/current")));
    await assertSucceeds(setDoc(doc(db, "pages/home/drafts/current"), draft({ heroTitle: "Nouveau", heroLead: null }), { merge: true }));
    await assertSucceeds(updateDoc(doc(db, "pages/home/drafts/current"), { "fields.heroLead": deleteField(), updatedBy: "admin", updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(db, "courseMarketing/pub/drafts/current"), draft({ outcomes: ["A", "B"], faq: [{ q: "Q", a: "R" }] }), { merge: true }));
    await assertSucceeds(setDoc(doc(db, "pages/a-propos/drafts/current"), draft({ h1: "Titre" })));
    await assertSucceeds(deleteDoc(doc(db, "pages/home/drafts/current")));
    await assertSucceeds(deleteDoc(doc(db, "courseMarketing/pub/drafts/current")));
  });

  it("aucun visiteur, membre ou admin sans MFA ne lit ni n'écrit les brouillons", async () => {
    for (const [uid, db] of [["anon", anon()], ["alice", member()], ["admin2", adminNoMfa()]] as const) {
      await assertFails(getDoc(doc(db, "pages/home/drafts/current")));
      await assertFails(getDoc(doc(db, "courseMarketing/pub/drafts/current")));
      await assertFails(setDoc(doc(db, "pages/home/drafts/current"), draft({ heroTitle: "x" }, { updatedBy: uid })));
      await assertFails(deleteDoc(doc(db, "courseMarketing/pub/drafts/current")));
    }
  });

  it("identifiant, forme, auteur et date du brouillon sont contrôlés", async () => {
    const db = adminDb();
    await assertFails(setDoc(doc(db, "pages/home/drafts/autre"), draft({ heroTitle: "x" })));
    await assertFails(setDoc(doc(db, "courseMarketing/pub/drafts/v2"), draft({ promise: "x" })));
    await assertFails(setDoc(doc(db, "pages/home/drafts/current"), draft("pas une map" as unknown as Record<string, unknown>)));
    await assertFails(setDoc(doc(db, "pages/home/drafts/current"), draft({ heroTitle: "x" }, { html: "<script>" })));
    await assertFails(setDoc(doc(db, "pages/home/drafts/current"), draft({ heroTitle: "x" }, { updatedBy: "quelqu-un" })));
    await assertFails(setDoc(doc(db, "pages/home/drafts/current"), draft({ heroTitle: "x" }, { updatedAt: new Date(0) })));
    await assertFails(setDoc(doc(db, "pages/home/drafts/current"), { fields: { heroTitle: "x" } }));
    await assertFails(
      setDoc(doc(db, "pages/home/drafts/current"), draft(Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`k${i}`, "v"])))),
    );
  });

  it("les visiteurs lisent toujours la version publiée", async () => {
    await assertSucceeds(getDoc(doc(anon(), "pages/home")));
    await assertSucceeds(getDoc(doc(anon(), "courseMarketing/pub")));
  });
});
