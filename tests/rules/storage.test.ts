/**
 * Tests des règles Cloud Storage.
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc } from "firebase/firestore";
import { getBytes, ref, uploadBytes } from "firebase/storage";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;
const bytes = new Uint8Array([1, 2, 3]);
const storageOf = (uid: string | null, claims: Record<string, unknown> = {}) =>
  (uid ? env.authenticatedContext(uid, { email_verified: true, ...claims }) : env.unauthenticatedContext()).storage();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-papa",
    firestore: { rules: readFileSync(resolve(process.cwd(), "firestore.rules"), "utf8") },
    storage: { rules: readFileSync(resolve(process.cwd(), "storage.rules"), "utf8") },
  });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearStorage();
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "users/buyer/entitlements/pub"), { type: "course", courseId: "pub", active: true });
    await uploadBytes(ref(ctx.storage(), "resources/pub/guide.pdf"), bytes, { contentType: "application/pdf" });
    const fs = ctx.firestore();
    await setDoc(doc(fs, "courses/pub"), { slug: "pub", title: "Publié", status: "published" });
    await setDoc(doc(fs, "courses/pub/lessons/l1"), { type: "slides", freePreview: false, published: true });
    await setDoc(doc(fs, "courses/pub/lessons/free"), { type: "slides", freePreview: true, published: true });
    await uploadBytes(ref(ctx.storage(), "deck-assets/pub/l1/chart.png"), bytes, { contentType: "image/png" });
    await uploadBytes(ref(ctx.storage(), "deck-assets/pub/free/chart.png"), bytes, { contentType: "image/png" });
  });
});

describe("storage", () => {
  it("avatar : propriétaire uniquement, images uniquement", async () => {
    await assertSucceeds(uploadBytes(ref(storageOf("alice"), "avatars/alice/avatar"), bytes, { contentType: "image/png" }));
    await assertFails(uploadBytes(ref(storageOf("bob"), "avatars/alice/avatar"), bytes, { contentType: "image/png" }));
    await assertFails(uploadBytes(ref(storageOf("alice"), "avatars/alice/avatar"), bytes, { contentType: "text/html" }));
  });

  it("upload vidéo brute : admin avec MFA uniquement", async () => {
    const path = "uploads/raw/v1/source";
    await assertFails(uploadBytes(ref(storageOf("member", { member: true }), path), bytes, { contentType: "video/mp4" }));
    await assertFails(uploadBytes(ref(storageOf("admin", { admin: true }), path), bytes, { contentType: "video/mp4" }));
    await assertSucceeds(uploadBytes(ref(storageOf("admin", { admin: true, mfaExempt: true }), path), bytes, { contentType: "video/mp4" }));
  });

  it("ressources de cours : ayants droit uniquement", async () => {
    await assertFails(getBytes(ref(storageOf(null), "resources/pub/guide.pdf")));
    await assertFails(getBytes(ref(storageOf("nobody"), "resources/pub/guide.pdf")));
    await assertSucceeds(getBytes(ref(storageOf("buyer"), "resources/pub/guide.pdf")));
  });

  it("images des supports : ayants droit, ou aperçu gratuit pour un compte connecté", async () => {
    await assertFails(getBytes(ref(storageOf(null), "deck-assets/pub/free/chart.png")));
    await assertSucceeds(getBytes(ref(storageOf("nobody"), "deck-assets/pub/free/chart.png")));
    await assertFails(getBytes(ref(storageOf("nobody"), "deck-assets/pub/l1/chart.png")));
    await assertSucceeds(getBytes(ref(storageOf("buyer"), "deck-assets/pub/l1/chart.png")));
  });

  it("images des supports : envoi par l'admin, images uniquement", async () => {
    const admin = storageOf("admin", { admin: true, mfaExempt: true });
    await assertSucceeds(uploadBytes(ref(admin, "deck-assets/pub/l1/new.webp"), bytes, { contentType: "image/webp" }));
    await assertFails(uploadBytes(ref(admin, "deck-assets/pub/l1/page.html"), bytes, { contentType: "text/html" }));
    await assertFails(uploadBytes(ref(storageOf("buyer"), "deck-assets/pub/l1/x.png"), bytes, { contentType: "image/png" }));
  });

  it("tout le reste est refusé", async () => {
    await assertFails(uploadBytes(ref(storageOf("alice"), "public/index.html"), bytes, { contentType: "text/html" }));
  });
});
