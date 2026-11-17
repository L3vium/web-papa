import { describe, expect, it } from "vitest";
import { LIMITS } from "@shared/constants";
import {
  canReadForum,
  canWriteForum,
  countLinks,
  exceedsNewAccountLinks,
  isNewAccount,
  normalizeBody,
  normalizeTags,
  normalizeTitle,
  parseForumAccess,
  threadKeywords,
  truncate,
} from "../src/lib/forumUtils";

const DAY = 86_400_000;
const visitor = { isStaff: false, isMember: false, emailVerified: true };
const unverified = { isStaff: false, isMember: false, emailVerified: false };
const member = { isStaff: false, isMember: true, emailVerified: true };
const staff = { isStaff: true, isMember: false, emailVerified: true };

describe("politique d'écriture", () => {
  it("staff : toujours autorisé", () => {
    for (const access of ["paid", "registered", "public_read"] as const) expect(canWriteForum(access, staff)).toBe(true);
  });
  it("paid : membres uniquement", () => {
    expect(canWriteForum("paid", member)).toBe(true);
    expect(canWriteForum("paid", visitor)).toBe(false);
  });
  it("registered : email vérifié", () => {
    expect(canWriteForum("registered", visitor)).toBe(true);
    expect(canWriteForum("registered", unverified)).toBe(false);
  });
  it("public_read : tout le monde lit, seuls les membres écrivent", () => {
    expect(canWriteForum("public_read", visitor)).toBe(false);
    expect(canWriteForum("public_read", member)).toBe(true);
    expect(canReadForum("public_read", unverified)).toBe(true);
  });
  it("lecture : miroir des règles Firestore", () => {
    expect(canReadForum("paid", visitor)).toBe(false);
    expect(canReadForum("paid", member)).toBe(true);
    expect(canReadForum("registered", visitor)).toBe(true);
    expect(canReadForum("registered", unverified)).toBe(false);
    expect(canReadForum("paid", staff)).toBe(true);
  });
  it("valeur de configuration inconnue → paid", () => {
    expect(parseForumAccess(undefined)).toBe("paid");
    expect(parseForumAccess("n'importe quoi")).toBe("paid");
    expect(parseForumAccess("public_read")).toBe("public_read");
  });
});

describe("normalisation", () => {
  it("supprime les caractères de contrôle et unifie les fins de ligne", () => {
    expect(normalizeBody("a\u0000b\r\nc​d‮")).toBe("ab\ncd");
  });
  it("conserve tabulations et retours à la ligne simples", () => {
    expect(normalizeBody("a\n\tb")).toBe("a\n\tb");
  });
  it("limite à deux lignes vides consécutives", () => {
    expect(normalizeBody("a\n\n\n\n\n\nb")).toBe("a\n\n\nb");
    expect(normalizeBody("a\n  \n \t\n\n\nb")).toBe("a\n\n\nb");
    expect(normalizeBody("a\n\nb")).toBe("a\n\nb");
  });
  it("trim global", () => {
    expect(normalizeBody("\n\n  bonjour  \n\n")).toBe("bonjour");
  });
  it("titre sur une ligne", () => {
    expect(normalizeTitle("  Mon\n  titre\t\u0007 ici ")).toBe("Mon titre ici");
  });
  it("tags : minuscules, dédoublonnés, bornés", () => {
    expect(normalizeTags(["CFA", "cfa", " M&A ", "a", "b", "c", "d", "e"])).toHaveLength(LIMITS.tagsPerThread);
    expect(normalizeTags(["CFA", "cfa", "Excel"])).toEqual(["cfa", "excel"]);
  });
  it("mots-clés du fil : titre + tags, sans accents", () => {
    expect(threadKeywords("Préparer l'entretien en banque d'affaires", ["m-and-a"])).toEqual(
      expect.arrayContaining(["preparer", "entretien", "banque", "affaires", "and"]),
    );
  });
  it("tronque proprement", () => {
    expect(truncate("abc", 10)).toBe("abc");
    expect(truncate("abcdefghijkl", 5)).toBe("abcd…");
  });
});

describe("anti-spam : liens", () => {
  it("compte http(s):// et www.", () => {
    expect(countLinks("aucun lien ici")).toBe(0);
    expect(countLinks("voir http://a.fr et HTTPS://b.com")).toBe(2);
    expect(countLinks("allez sur www.exemple.fr")).toBe(1);
    expect(countLinks("[lien](https://www.exemple.fr)")).toBe(1);
    expect(countLinks("https://www.a.fr www.b.fr http://c.fr")).toBe(3);
  });
  it("n'invente pas de lien dans un mot contenant www", () => {
    expect(countLinks("awww.")).toBe(0);
  });
  it("compte récent : moins de newAccountDays jours", () => {
    const now = Date.now();
    expect(isNewAccount(now - DAY, now)).toBe(true);
    expect(isNewAccount(now - (LIMITS.newAccountDays + 1) * DAY, now)).toBe(false);
    expect(isNewAccount(Number.NaN, now)).toBe(true);
  });
  it("limite les liens des nouveaux comptes uniquement", () => {
    const now = Date.now();
    const body = "regardez https://spam.example";
    expect(exceedsNewAccountLinks(body, now - DAY, now)).toBe(LIMITS.newAccountMaxLinks < 1);
    expect(exceedsNewAccountLinks(body, now - 30 * DAY, now)).toBe(false);
    expect(exceedsNewAccountLinks("pas de lien", now - DAY, now)).toBe(false);
  });
});
