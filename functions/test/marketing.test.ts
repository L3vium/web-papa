/**
 * Édition marketing : validation des brouillons et plans de publication (adminPublishMarketing).
 */
import { describe, expect, it } from "vitest";
import { schemas } from "@shared/api";
import {
  MARKETING_LIMITS,
  cleanCourseValue,
  draftChangeCount,
  overlayPageFields,
  planCoursePublish,
  planPagePublish,
} from "@shared/marketing";

describe("planPagePublish", () => {
  it("fusionne le brouillon avec les textes publiés", () => {
    const plan = planPagePublish({ heroTitle: "Ancien", heroLead: "Lead" }, { heroTitle: "Nouveau", ctaText: "Appel" });
    expect(plan.errors).toEqual([]);
    expect(plan.fields).toEqual({ heroTitle: "Nouveau", heroLead: "Lead", ctaText: "Appel" });
    expect(plan.changed.sort()).toEqual(["ctaText", "heroTitle"]);
  });

  it("null ou texte vide = retour au texte par défaut (clé supprimée)", () => {
    const plan = planPagePublish({ heroTitle: "Ancien", heroLead: "Lead" }, { heroTitle: null, heroLead: "   ", absent: null });
    expect(plan.fields).toEqual({});
    expect(plan.changed.sort()).toEqual(["heroLead", "heroTitle"]);
  });

  it("ne compte pas une valeur identique comme une modification", () => {
    expect(planPagePublish({ h1: "Titre" }, { h1: "Titre" }).changed).toEqual([]);
  });

  it("ignore les valeurs publiées non textuelles", () => {
    expect(planPagePublish({ h1: 42, h2: "ok" }, {}).fields).toEqual({ h2: "ok" });
  });

  it("refuse les clés invalides, les textes trop longs et les types inattendus", () => {
    expect(planPagePublish({}, { "a.b": "x" }).errors).not.toEqual([]);
    expect(planPagePublish({}, { h1: "x".repeat(MARKETING_LIMITS.pageField + 1) }).errors).not.toEqual([]);
    expect(planPagePublish({}, { h1: 12 }).errors).not.toEqual([]);
    expect(planPagePublish({}, "texte").errors).not.toEqual([]);
  });

  it("refuse une page qui dépasserait le nombre maximal de textes", () => {
    const live = Object.fromEntries(Array.from({ length: MARKETING_LIMITS.pageFields }, (_, i) => [`k${i}`, "v"]));
    expect(planPagePublish(live, { extra: "v" }).errors).toHaveLength(1);
    expect(planPagePublish(live, { k0: "w" }).errors).toEqual([]);
  });
});

describe("planCoursePublish", () => {
  it("applique les champs du brouillon et conserve les autres surcharges", () => {
    const plan = planCoursePublish(
      { promise: "Promesse", metaTitle: "Titre SEO", updatedAt: "ignoré", updatedBy: "x" },
      { outcomes: ["  Calculer le LCR  ", "", "Lire un rapport ICAAP"], metaTitle: "Nouveau titre" },
    );
    expect(plan.errors).toEqual([]);
    expect(plan.doc).toEqual({ promise: "Promesse", metaTitle: "Nouveau titre", outcomes: ["Calculer le LCR", "Lire un rapport ICAAP"] });
    expect(plan.changed.sort()).toEqual(["metaTitle", "outcomes"]);
  });

  it("liste vide, texte vide ou null = suppression de la surcharge", () => {
    const plan = planCoursePublish({ promise: "P", audience: ["A"], faq: [{ q: "Q", a: "R" }] }, { promise: "", audience: [], faq: null });
    expect(plan.doc).toEqual({});
    expect(plan.changed.sort()).toEqual(["audience", "faq", "promise"]);
  });

  it("nettoie la FAQ (questions entièrement vides retirées) mais refuse une question sans réponse", () => {
    expect(planCoursePublish(undefined, { faq: [{ q: "Q ?", a: " R " }, { q: "", a: "" }] }).doc).toEqual({ faq: [{ q: "Q ?", a: "R" }] });
    expect(planCoursePublish(undefined, { faq: [{ q: "Q ?", a: "" }] }).errors).not.toEqual([]);
  });

  it("respecte les limites des règles Firestore", () => {
    expect(planCoursePublish(undefined, { metaTitle: "x".repeat(MARKETING_LIMITS.metaTitle + 1) }).errors).not.toEqual([]);
    expect(planCoursePublish(undefined, { metaDescription: "x".repeat(MARKETING_LIMITS.metaDescription + 1) }).errors).not.toEqual([]);
    expect(planCoursePublish(undefined, { outcomes: Array.from({ length: MARKETING_LIMITS.outcomes + 1 }, (_, i) => `o${i}`) }).errors).not.toEqual([]);
    expect(planCoursePublish(undefined, { audience: ["x".repeat(MARKETING_LIMITS.listItem + 1)] }).errors).not.toEqual([]);
    expect(planCoursePublish(undefined, { price: 1 }).errors).not.toEqual([]);
  });

  it("ne publie rien quand le brouillon reprend la version publiée", () => {
    expect(planCoursePublish({ outcomes: ["A", "B"] }, { outcomes: ["A", "B"] }).changed).toEqual([]);
  });

  it("cleanCourseValue rogne les textes et retire les éléments vides", () => {
    expect(cleanCourseValue("prerequisites", [" a ", "", "  "])).toEqual(["a"]);
    expect(cleanCourseValue("promise", "  texte ")).toBe("texte");
    expect(cleanCourseValue("promise", null)).toBeNull();
  });
});

describe("superposition et contrat des callables", () => {
  it("overlayPageFields applique le brouillon (null = texte par défaut)", () => {
    expect(overlayPageFields({ a: "1", b: "2" }, { a: "un", b: null, c: "trois" })).toEqual({ a: "un", c: "trois" });
    expect(overlayPageFields({ a: "1" }, undefined)).toEqual({ a: "1" });
    expect(draftChangeCount({ a: "1", b: null })).toBe(2);
    expect(draftChangeCount(undefined)).toBe(0);
  });

  it("adminPublishMarketing exige au moins une page valide", () => {
    const s = schemas.adminPublishMarketing;
    expect(s.safeParse({}).success).toBe(false);
    expect(s.safeParse({ pageIds: [] }).success).toBe(false);
    expect(s.safeParse({ pageIds: ["home"] }).success).toBe(true);
    expect(s.safeParse({ courseSlugs: ["risk-management-conformite"] }).success).toBe(true);
    expect(s.safeParse({ pageIds: ["../config"] }).success).toBe(false);
    expect(s.safeParse({ courseSlugs: ["Slug_Invalide"] }).success).toBe(false);
  });
});
