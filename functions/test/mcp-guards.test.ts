import { describe, expect, it } from "vitest";
import { COURSE_STATUSES } from "@shared/models";
import { EXAMPLE_SLIDE, deckSchemaPayload } from "../src/lib/mcp/content";
import { assertCourseDraft, assertLessonWritable, buildQuiz, ToolError, validateSlides } from "../src/lib/mcp/guards";
import { decodeBase64Image, isForbiddenAddress, MAX_IMAGE_BYTES, sniffImage } from "../src/lib/mcp/images";

describe("garde « brouillon uniquement »", () => {
  it("la structure n'est modifiable que sur une formation draft", () => {
    expect(() => assertCourseDraft({ status: "draft" }, "c")).not.toThrow();
    for (const status of COURSE_STATUSES.filter((s) => s !== "draft")) {
      expect(() => assertCourseDraft({ status }, "c"), status).toThrow(ToolError);
    }
    expect(() => assertCourseDraft(undefined, "c")).toThrow(/introuvable/);
  });

  it("le contenu d'une leçon : formation draft OU leçon non publiée", () => {
    expect(() => assertLessonWritable({ status: "draft" }, { published: true }, "c", "l")).not.toThrow();
    expect(() => assertLessonWritable({ status: "published" }, { published: false }, "c", "l")).not.toThrow();
    expect(() => assertLessonWritable({ status: "published" }, { published: true }, "c", "l")).toThrow(/publiée/);
    expect(() => assertLessonWritable({ status: "hidden" }, { published: true }, "c", "l")).toThrow(ToolError);
    expect(() => assertLessonWritable({ status: "archived" }, { published: true }, "c", "l")).toThrow(ToolError);
    expect(() => assertLessonWritable({ status: "draft" }, null, "c", "l")).toThrow(/Leçon « l » introuvable/);
    expect(() => assertLessonWritable(null, { published: false }, "c", "l")).toThrow(/Formation « c » introuvable/);
  });
});

const text = (id: string, extra: Record<string, unknown> = {}) => ({ id, kind: "text", x: 100, y: 100, w: 800, h: 120, md: "Titre", ...extra });

describe("validation des slides (replace_slides)", () => {
  it("accepte l'exemple de get_deck_schema et applique les valeurs par défaut", () => {
    const res = validateSlides([EXAMPLE_SLIDE, { elements: [text("t")] }]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.slides.map((s) => s.order)).toEqual([0, 1]);
    expect(res.slides[1]!.notes).toBe("");
    expect(res.slides[1]!.elements[0]).toMatchObject({ step: 0, anim: "none", style: { font: "body" } });
  });

  it("signale clairement la slide, l'élément et le champ fautifs", () => {
    const res = validateSlides([
      { elements: [text("ok")] },
      { elements: [text("titre", { style: { color: "bleu" } })] },
    ]);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]).toMatch(/^Slide 2 › elements\[0\] \(text, id "titre"\) › style\.color : Couleur hexadécimale #RRGGBB attendue$/);
  });

  it("signale un type d'élément inconnu, un champ manquant et un id dupliqué", () => {
    const res = validateSlides([
      { elements: [{ id: "x", kind: "video3d", x: 0, y: 0, w: 1, h: 1 }] },
      { elements: [{ id: "y", kind: "text", x: 0, y: 0, w: 10, h: 10 }] },
      { elements: [text("dup"), text("dup")] },
      "pas un objet",
    ]);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.errors.some((e) => e.startsWith("Slide 1 › elements[0] (video3d, id \"x\")"))).toBe(true);
    expect(res.errors.some((e) => e.startsWith("Slide 2 › elements[0] (text, id \"y\") › md"))).toBe(true);
    expect(res.errors).toContain("Slide 3 › elements : identifiant « dup » utilisé plusieurs fois (doit être unique dans la slide).");
    expect(res.errors).toContain("Slide 4 : objet attendu.");
  });

  it("refuse une liste vide ou trop longue et borne le nombre d'erreurs", () => {
    expect(validateSlides([])).toEqual({ ok: false, errors: ["Au moins une slide est requise."] });
    expect(validateSlides(Array.from({ length: 201 }, () => ({ elements: [] }))).ok).toBe(false);
    const many = validateSlides(Array.from({ length: 40 }, () => ({ elements: "x" })));
    expect(many.ok).toBe(false);
    if (!many.ok) {
      expect(many.errors).toHaveLength(26);
      expect(many.errors.at(-1)).toMatch(/et 15 autre\(s\) erreur/);
    }
  });

  it("get_deck_schema publie un JSON Schema dérivé de shared/src/deck.ts", () => {
    const p = deckSchemaPayload();
    expect(p.canvas).toMatchObject({ width: 1920, height: 1080 });
    expect(p.defaultTheme).toEqual({ primary: "#0b1f3a", accent: "#0f9d75", background: "#ffffff", text: "#14213d" });
    const schema = (p.jsonSchema as { slide: { properties: Record<string, unknown>; required?: string[] } }).slide;
    expect(Object.keys(schema.properties)).toEqual(expect.arrayContaining(["elements", "notes", "background", "order"]));
    expect(schema.required ?? []).not.toContain("notes"); // schéma d'entrée : les valeurs par défaut sont facultatives
    expect(JSON.stringify(schema)).toContain("callout");
    expect(p.guidelines.join(" ")).toMatch(/40 mots/);
  });
});

describe("QCM (add_exercise)", () => {
  it("sépare questions publiques et corrigé", () => {
    const { questions, answers } = buildQuiz([
      { prompt: "Le LCR couvre combien de jours ?", options: [{ text: "30", correct: true }, { text: "90", correct: false }], explanation: "Horizon de stress de 30 jours." },
      { prompt: "Ratios de liquidité Bâle III ?", options: [{ text: "LCR", correct: true }, { text: "NSFR", correct: true }, { text: "ROE", correct: false }] },
    ]);
    expect(questions[0]).toEqual({ id: "q1", prompt: "Le LCR couvre combien de jours ?", multiple: false, options: [{ id: "a", text: "30" }, { id: "b", text: "90" }] });
    expect(JSON.stringify(questions)).not.toContain("correct");
    expect(questions[1]!.multiple).toBe(true);
    expect(answers.answers).toEqual({ q1: ["a"], q2: ["a", "b"] });
    expect(answers.explanations).toEqual({ q1: "Horizon de stress de 30 jours." });
  });

  it("refuse une question sans bonne réponse ou un choix unique à plusieurs réponses", () => {
    expect(() => buildQuiz([{ prompt: "Question ?", options: [{ text: "a", correct: false }, { text: "b", correct: false }] }])).toThrow(/aucune option/);
    expect(() => buildQuiz([{ prompt: "Question ?", multiple: false, options: [{ text: "a", correct: true }, { text: "b", correct: true }] }])).toThrow(/choix unique/);
    expect(() => buildQuiz([{ prompt: "Question ?", options: [{ text: "Oui", correct: true }, { text: "oui ", correct: false }] }])).toThrow(/même texte/);
  });

  it("numérote à la suite en mode ajout", () => {
    const { questions } = buildQuiz([{ prompt: "Question ?", options: [{ text: "a", correct: true }, { text: "b", correct: false }] }], 4);
    expect(questions[0]!.id).toBe("q5");
  });
});

describe("images (upload_image)", () => {
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

  it("détermine le type par la signature, refuse SVG et inconnus", () => {
    expect(sniffImage(png)).toEqual({ mime: "image/png", ext: "png" });
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe("image/jpeg");
    expect(sniffImage(Buffer.from("GIF89a....", "latin1"))?.mime).toBe("image/gif");
    expect(sniffImage(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1"))?.mime).toBe("image/webp");
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(sniffImage(Buffer.from("%PDF-1.7"))).toBeNull();
  });

  it("décode le base64 (avec préfixe data:) et borne la taille", () => {
    expect(decodeBase64Image(`data:image/png;base64,${png.toString("base64")}`).equals(png)).toBe(true);
    expect(() => decodeBase64Image("@@@")).toThrow(/Base64/);
    expect(() => decodeBase64Image("A".repeat(Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 100))).toThrow(/5 Mo/);
  });

  it("anti-SSRF : refuse les adresses internes", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "100.64.0.1"]) {
      expect(isForbiddenAddress(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "142.250.74.110", "2a00:1450:4007:80e::200e"]) expect(isForbiddenAddress(ip), ip).toBe(false);
    expect(isForbiddenAddress("metadata.google.internal")).toBe(true); // pas une IP : refusée par défaut
  });
});
