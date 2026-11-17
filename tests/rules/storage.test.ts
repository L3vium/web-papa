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

  it("tout le reste est refusé", async () => {
    await assertFails(uploadBytes(ref(storageOf("alice"), "public/index.html"), bytes, { contentType: "text/html" }));
  });
});
