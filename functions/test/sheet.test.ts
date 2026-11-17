import { describe, expect, it } from "vitest";
import { evaluateSheet, formatCellValue, normalizeRef, parseRefList, normalizeText, parseLiteral, parseLocaleNumber, parseRef, toEngineFormula } from "@shared/sheet";

describe("références et littéraux", () => {
  it("analyse les références A1", () => {
    expect(parseRef("C4")).toEqual({ row: 3, col: 2 });
    expect(parseRef("$b$2")).toEqual({ row: 1, col: 1 });
    expect(parseRef("AA1")).toBeNull();
    expect(parseRef("A0")).toBeNull();
    expect(parseRef("A99")).toBeNull();
    expect(normalizeRef(" c4 ")).toBe("C4");
  });

  it("lit les nombres à la française et à l'anglaise", () => {
    expect(parseLocaleNumber("1 234,56")).toBe(1234.56);
    expect(parseLocaleNumber("1234.5")).toBe(1234.5);
    expect(parseLocaleNumber("1,234.5")).toBe(1234.5);
    expect(parseLocaleNumber("5 %")).toBeCloseTo(0.05);
    expect(parseLocaleNumber("-0,5")).toBe(-0.5);
    expect(parseLocaleNumber("abc")).toBeNull();
    expect(parseLocaleNumber("1,2,3")).toBeNull();
    expect(parseLiteral("")).toBeNull();
    expect(parseLiteral("Encours")).toBe("Encours");
    expect(parseLiteral("VRAI")).toBe(true);
  });

  it("traduit la syntaxe française", () => {
    expect(toEngineFormula("SOMME(B2;B3)")).toBe("SUM(B2,B3)");
    expect(toEngineFormula("ARRONDI(B4*0,05;2)")).toBe("ROUND(B4*0.05,2)");
    expect(toEngineFormula('SI(A1>0;"a;b";"c,d")')).toBe('IF(A1>0,"a;b","c,d")');
    expect(toEngineFormula("ROUND(A1,2)")).toBe("ROUND(A1,2)");
    expect(toEngineFormula("arrondi.inf(A1;0)")).toBe("ROUNDDOWN(A1,0)");
  });

  it("normalise le texte (accents, casse, espaces)", () => {
    expect(normalizeText("  Ratio   de LIQUIDITÉ ")).toBe("ratio de liquidite");
    expect(normalizeText("l’encours")).toBe("l'encours");
  });
});

describe("evaluateSheet", () => {
  const grid = [
    ["Poste", "Montant"],
    ["Actifs liquides", "150"],
    ["Sorties nettes", "120"],
    ["LCR", "=B2/B3"],
  ];

  it("calcule les formules, y compris en chaîne", () => {
    const ev = evaluateSheet(grid);
    expect(ev.get("B4")).toBeCloseTo(1.25);
    expect(ev.get("A1")).toBe("Poste");
    const ev2 = evaluateSheet([["1", "=A1*2", "=B1+1", "=SUM(A1:C1)"]]);
    expect(ev2.values[0]).toEqual([1, 2, 3, 6]);
  });

  it("applique les saisies de l'apprenant (valeurs et formules)", () => {
    const ev = evaluateSheet(grid, { B3: "100", C1: "ignored" });
    expect(ev.get("B4")).toBeCloseTo(1.5);
    const ev2 = evaluateSheet([["10", "20", ""]], { C1: "=SOMME(A1;B1)" });
    expect(ev2.get("C1")).toBe(30);
  });

  it("renvoie des erreurs au lieu de lever des exceptions", () => {
    const ev = evaluateSheet([["0", "=1/A1", "=SUM(1))", "=FOO(1)", "=A1:B1", "="]]);
    expect(ev.get("B1")).toEqual({ error: "#DIV/0!" });
    expect(ev.get("C1")).toHaveProperty("error");
    expect(ev.get("D1")).toHaveProperty("error");
    expect(ev.get("E1")).toHaveProperty("error");
    expect(ev.get("F1")).toBeNull();
  });

  it("détecte les références circulaires", () => {
    const ev = evaluateSheet([["=B1+1", "=A1+1", "=C1"]]);
    expect(ev.get("A1")).toHaveProperty("error");
    expect(ev.get("B1")).toHaveProperty("error");
    expect(ev.get("C1")).toHaveProperty("error");
  });

  it("ne boucle pas sur les plages de colonnes entières", () => {
    const ev = evaluateSheet([["1"], ["2"], ["=SUM(A1:A2)"], ["=SUM(A:A)"]]);
    expect(ev.get("A3")).toBe(3);
    expect(ev.get("A4")).toHaveProperty("error"); // circulaire : A4 est dans A:A
    const ev2 = evaluateSheet([["1", "=SUM(A:A)"], ["2", ""]]);
    expect(ev2.get("B1")).toBe(3);
  });

  it("fonctions financières (VPM, VA, VC, VAN, TRI)", () => {
    const ev = evaluateSheet([
      ["=VPM(0,01;12;10000)", "=PV(0.05,10,-1000)", "=FV(0.04,5,0,-1000)", "-1000", "300", "400", "500"],
      ["=VAN(0,1;E1:G1)+D1", "=TRI(D1:G1)", "=PMT(0,12,1200)", "", "", "", ""],
    ]);
    expect(ev.get("A1")).toBeCloseTo(-888.49, 2);
    expect(ev.get("B1")).toBeCloseTo(7721.73, 2);
    expect(ev.get("C1")).toBeCloseTo(1216.65, 2);
    expect(ev.get("A2")).toBeCloseTo(-21.04, 2);
    expect(ev.get("B2")).toBeCloseTo(0.0889633947, 6);
    expect(ev.get("C2")).toBe(-100);
  });

  it("formate les valeurs pour l'affichage", () => {
    expect(formatCellValue(1234.5).replace(/\s/g, " ")).toBe("1 234,5");
    expect(parseRefList("b3, C4;c4 zz9 D5")).toEqual(["B3", "C4", "D5"]);
    expect(formatCellValue(null)).toBe("");
    expect(formatCellValue(true)).toBe("VRAI");
    expect(formatCellValue({ error: "#DIV/0!" })).toBe("#DIV/0!");
  });
});
