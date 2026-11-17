/**
 * Phase 7 — MCP : les collections du serveur d'autorisation (jetons hachés, codes, connexions, clients)
 * sont SERVEUR UNIQUEMENT, y compris pour un administrateur (accès via callables mcp*).
 * npm run test:rules
 */
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;
const anon = () => env.unauthenticatedContext().firestore();
const admin = () => env.authenticatedContext("admin", { email_verified: true, admin: true, mfaExempt: true }).firestore();
const member = () => env.authenticatedContext("member", { email_verified: true, member: true }).firestore();

const DOCS = {
  "mcpTokens/0123abcd": { kind: "access", uid: "admin", grantId: "g1", clientId: "mcpc_x" },
  "mcpGrants/g1": { uid: "admin", clientId: "mcpc_x", clientName: "Claude" },
  "mcpCodes/4567efab": { uid: "admin", clientId: "mcpc_x" },
  "mcpClients/mcpc_x": { clientName: "Claude", redirectUris: ["https://claude.ai/api/mcp/auth_callback"] },
  "mcpAuthRequests/r1": { clientId: "mcpc_x", status: "pending" },
};

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-papa",
    firestore: { rules: readFileSync(resolve(process.cwd(), "firestore.rules"), "utf8") },
  });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const [path, value] of Object.entries(DOCS)) await setDoc(doc(ctx.firestore(), path), value);
  });
});

describe("collections MCP (serveur uniquement)", () => {
  it("aucun client ne lit les jetons, même un admin MFA", async () => {
    for (const db of [anon(), member(), admin()]) {
      await assertFails(getDoc(doc(db, "mcpTokens/0123abcd")));
      await assertFails(getDocs(collection(db, "mcpTokens")));
    }
  });

  it("aucun client ne lit ni n'écrit connexions, codes, clients et demandes", async () => {
    for (const db of [anon(), member(), admin()]) {
      for (const path of Object.keys(DOCS)) {
        await assertFails(getDoc(doc(db, path)));
        await assertFails(setDoc(doc(db, path), { forged: true }));
      }
    }
  });
});
