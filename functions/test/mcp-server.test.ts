/**
 * Intégration avec le SDK MCP : transport HTTP « streamable » sans état (corps déjà parsé, comme dans
 * Cloud Functions), liste des outils, prompt, et erreurs métier renvoyées à Claude.
 * Firestore, l'audit et la limitation de débit sont simulés (pas d'émulateur).
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const store = new Map<string, Record<string, unknown>>();
const audits: { action: string; target?: string }[] = [];

vi.mock("../src/lib/admin", () => {
  const doc = (path: string) => ({
    path,
    id: path.split("/").at(-1),
    get: async () => ({ exists: store.has(path), data: () => store.get(path), id: path.split("/").at(-1), ref: doc(path) }),
    update: async () => {
      throw new Error(`écriture inattendue ${path}`);
    },
    set: async () => {
      throw new Error(`écriture inattendue ${path}`);
    },
  });
  return { db: { doc }, bucket: () => ({}), adminAuth: {}, FieldValue: { serverTimestamp: () => null }, Timestamp: {}, IS_EMULATOR: true };
});
vi.mock("../src/lib/audit", () => ({ audit: async (_uid: string, action: string, target?: string) => void audits.push({ action, target }) }));
vi.mock("../src/lib/rateLimit", () => ({ rateLimit: async () => undefined }));

const { handleMcpPost } = await import("../src/lib/mcp/server");

const ctx = {
  uid: "admin1",
  email: "admin@example.com",
  grantId: "grant1",
  clientId: "mcpc_test",
  clientName: "Claude",
  scopes: ["formations:brouillons"],
  token: "mcpat_test",
  expiresAtMs: Date.now() + 3600_000,
};

let http: Server;
let url: string;

beforeAll(async () => {
  http = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = raw ? JSON.parse(raw) : undefined;
      void handleMcpPost(Object.assign(req, { body }) as never, res as never, ctx, {
        siteUrl: "https://site.example",
        resourceUrl: "https://site.example/api/mcp",
      });
    });
  });
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api/mcp`;
});
afterAll(() => new Promise<void>((r) => http.close(() => r())));

async function rpc(method: string, params: Record<string, unknown> = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  expect(res.status).toBe(200);
  return (await res.json()) as { result?: Record<string, unknown>; error?: { message: string } };
}
const call = async (name: string, args: Record<string, unknown>) =>
  (await rpc("tools/call", { name, arguments: args })).result as { content: { text: string }[]; isError?: boolean };

describe("serveur MCP (HTTP streamable, sans état)", () => {
  it("répond à initialize avec les instructions du serveur", async () => {
    const { result } = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    expect(result?.serverInfo).toMatchObject({ name: "formations-brouillons" });
    expect(String(result?.instructions)).toMatch(/brouillons/);
  });

  it("expose les 13 outils, chacun avec un schéma d'entrée", async () => {
    const { result } = await rpc("tools/list");
    const tools = result!.tools as { name: string; inputSchema: { type: string }; annotations?: { readOnlyHint?: boolean } }[];
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        "add_exercise",
        "create_course_draft",
        "create_lesson_draft",
        "get_course",
        "get_deck_schema",
        "get_preview_url",
        "get_transcript",
        "list_courses",
        "replace_slides",
        "set_lesson_text",
        "set_slide_notes",
        "upload_image",
        "upsert_module",
      ].sort(),
    );
    for (const t of tools) expect(t.inputSchema.type).toBe("object");
    expect(tools.find((t) => t.name === "list_courses")!.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((t) => t.name === "replace_slides")!.annotations?.readOnlyHint).toBe(false);
  });

  it("expose le prompt cours_depuis_document", async () => {
    const list = await rpc("prompts/list");
    expect((list.result!.prompts as { name: string }[]).map((p) => p.name)).toContain("cours_depuis_document");
    const got = await rpc("prompts/get", { name: "cours_depuis_document", arguments: { public: "analystes conformité" } });
    const text = (got.result!.messages as { content: { text: string } }[])[0]!.content.text;
    expect(text).toMatch(/analystes conformité/);
    expect(text).toMatch(/PUBLIER LUI-MÊME/);
  });

  it("get_deck_schema passe par l'audit", async () => {
    const res = await call("get_deck_schema", {});
    expect(res.isError).toBeUndefined();
    expect(JSON.parse(res.content[0]!.text).canvas.width).toBe(1920);
    expect(audits.at(-1)?.action).toBe("mcp.get_deck_schema");
  });

  it("refuse d'écrire dans une leçon publiée d'une formation publiée", async () => {
    store.set("courses/pub", { status: "published", title: "Publiée" });
    store.set("courses/pub/lessons/l1", { published: true, type: "text", title: "L1" });
    const res = await call("set_lesson_text", { courseId: "pub", lessonId: "l1", markdown: "# Nouveau" });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toMatch(/ne la modifie pas/);
    expect(audits.at(-1)?.action).toBe("mcp.set_lesson_text.refused");
  });

  it("refuse la création de module hors brouillon", async () => {
    const res = await call("upsert_module", { courseId: "pub", title: "Module 1" });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toMatch(/statut « published »/);
  });

  it("remonte les erreurs de validation des slides sans rien écrire", async () => {
    store.set("courses/draft", { status: "draft", title: "Brouillon" });
    store.set("courses/draft/lessons/s1", { published: false, type: "slides", title: "Slides" });
    const res = await call("replace_slides", {
      courseId: "draft",
      lessonId: "s1",
      slides: [{ elements: [{ id: "t", kind: "text", x: 0, y: 0, w: 100, h: 50, md: "ok", style: { size: 999 } }] }],
    });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toMatch(/rien n'a été écrit/);
    expect(res.content[0]!.text).toMatch(/Slide 1 › elements\[0\] \(text, id "t"\) › style\.size/);
  });

  it("valide les entrées avec zod avant d'exécuter l'outil", async () => {
    const res = await call("create_lesson_draft", { courseId: "draft", moduleId: "m1", title: "X", type: "podcast" });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toMatch(/Input validation error/);
  });

  it("upload_image exige exactement une source", async () => {
    const res = await call("upload_image", { courseId: "draft", lessonId: "s1" });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toMatch(/soit `base64`, soit `url`/);
  });
});
