/**
 * Édition marketing : HTML visiteur inchangé, superposition des brouillons, éditeurs de listes et panneau SEO.
 */
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { getCourse } from "@shared/catalog";
import { CourseText, EditableBlock, MarketingEditable, MarketingEditorHost, PageText, useMarketingCourse } from "~/components/edit/marketing";
import { listValue, ListEditorModal, moveRow } from "~/components/edit/marketing/ListEditor";
import { MarketingEditController } from "~/components/edit/marketing/MarketingEditor";
import { defaultCourseValue, overlayCourse, pageFieldsOf, sameValue } from "~/components/edit/marketing/overlay";
import { lengthTone, SeoPanel, serpBreadcrumb } from "~/components/edit/marketing/SeoPanel";
import type { PublicCourse } from "~/lib/marketing-data";

const SEO = { title: "Titre", description: "Description", path: "/" };
const catalog = getCourse("risk-management-conformite")!;
const course: PublicCourse = { ...catalog, status: "published" };

describe("rendu visiteur (serveur) identique", () => {
  it("PageText rend le texte publié, ou le texte par défaut, sans balise supplémentaire", () => {
    const edited = renderToString(
      <MarketingEditable pageId="home" fields={{ heroTitle: "Titre publié", ctaText: "  " }} seo={SEO}>
        <main>
          <h1>
            <PageText k="heroTitle" fallback="Titre par défaut" />
          </h1>
          <p>
            Avant <PageText k="ctaText" fallback="Texte par défaut" long /> après
          </p>
        </main>
      </MarketingEditable>,
    );
    const plain = renderToString(
      <main>
        <h1>{"Titre publié"}</h1>
        <p>
          Avant {"Texte par défaut"} après
        </p>
      </main>,
    );
    expect(edited).toBe(plain);
  });

  it("fiche formation : CourseText et EditableBlock rendent le contenu tel quel", () => {
    function View() {
      const c = useMarketingCourse(course);
      return (
        <section>
          <p>
            <CourseText field="promise" />
          </p>
          <EditableBlock field="outcomes" label="Objectifs">
            <ul>
              {c.outcomes.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          </EditableBlock>
        </section>
      );
    }
    const edited = renderToString(
      <MarketingEditable course={course} seo={SEO}>
        <View />
      </MarketingEditable>,
    );
    const plain = renderToString(
      <section>
        <p>{course.promise}</p>
        <ul>
          {course.outcomes.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      </section>,
    );
    expect(edited).toBe(plain);
  });

  it("l'hôte de l'éditeur ne rend rien pour un visiteur", () => {
    expect(renderToString(<MarketingEditorHost />)).toBe("");
  });
});

describe("superposition des brouillons", () => {
  it("le brouillon remplace la version publiée ; vide ou null = version du catalogue", () => {
    const shown = overlayCourse(course, catalog, { promise: "Publiée", outcomes: ["Publié"] }, { outcomes: ["  Brouillon  ", ""], promise: null });
    expect(shown.outcomes).toEqual(["Brouillon"]);
    expect(shown.promise).toBe(catalog.promise);
  });

  it("version publiée lue en direct : un champ absent revient au catalogue ; non chargée = rendu serveur", () => {
    const stale = { ...course, metaTitle: "Ancienne surcharge" };
    expect(overlayCourse(stale, catalog, null, undefined).metaTitle).toBe(catalog.metaTitle);
    expect(overlayCourse(stale, catalog, undefined, undefined).metaTitle).toBe("Ancienne surcharge");
    expect(overlayCourse(stale, catalog, { metaTitle: "x".repeat(200) }, undefined).metaTitle).toBe(catalog.metaTitle);
  });

  it("formation hors catalogue : même repli que le rendu serveur", () => {
    const c = { ...course, slug: "hors-catalogue" };
    expect(defaultCourseValue(c, undefined, "metaTitle")).toBe(c.title);
    expect(defaultCourseValue(c, undefined, "faq")).toEqual([]);
  });

  it("helpers", () => {
    expect(pageFieldsOf({ a: "1", b: 2 })).toEqual({ a: "1" });
    expect(pageFieldsOf(null)).toEqual({});
    expect(sameValue(["a"], ["a"])).toBe(true);
    expect(sameValue(undefined, null)).toBe(true);
    expect(sameValue("a", "b")).toBe(false);
  });
});

describe("éditeur de listes", () => {
  it("moveRow déplace d'un cran et ignore les bords", () => {
    const l = [{ id: 1 }, { id: 2 }, { id: 3 }];
    expect(moveRow(l, 3, -1).map((r) => r.id)).toEqual([1, 3, 2]);
    expect(moveRow(l, 1, -1).map((r) => r.id)).toEqual([1, 2, 3]);
    expect(moveRow(l, 3, 1).map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it("listValue nettoie, valide et traduit les erreurs", () => {
    expect(listValue("outcomes", [" A ", "", "B"])).toEqual({ value: ["A", "B"] });
    expect(listValue("audience", ["", " "])).toEqual({ value: null });
    expect(listValue("faq", [{ q: "Q ?", a: "" }])).toEqual({ error: "Chaque question doit avoir une réponse." });
    expect(listValue("faq", [{ q: "", a: "R" }])).toEqual({ error: "Chaque réponse doit avoir une question." });
    expect(listValue("prerequisites", Array.from({ length: 13 }, (_, i) => `p${i}`))).toHaveProperty("error");
  });

  it("se rend sans erreur (liste et FAQ)", () => {
    const html = renderToString(<ListEditorModal field="outcomes" label="Objectifs" initial={["A", "B"]} onSave={async () => {}} onClose={() => {}} />);
    expect(html).toContain("Ajouter un élément");
    expect(html).toContain("Monter l&#x27;élément 2");
    const faq = renderToString(<ListEditorModal field="faq" label="FAQ" initial={[{ q: "Q", a: "R" }]} onSave={async () => {}} onClose={() => {}} />);
    expect(faq).toContain("Réponse 1");
  });
});

describe("panneau SEO et barre", () => {
  it("compteurs et fil d'URL", () => {
    expect(lengthTone(50, 60, 70)).toBe("ok");
    expect(lengthTone(65, 60, 70)).toBe("long");
    expect(lengthTone(70, 60, 70)).toBe("max");
    expect(serpBreadcrumb("/formations/risk-management-conformite")).toMatch(/ › formations › risk-management-conformite$/);
  });

  it("le panneau SEO et la barre d'édition se rendent sans erreur", () => {
    const html = renderToString(<SeoPanel path="/" title="Titre" description="Description" onSave={async () => {}} onClose={() => {}} />);
    expect(html).toContain("Aperçu dans Google");
    const bar = renderToString(
      <MemoryRouter>
        <MarketingEditController pageId="home" fields={{}} seo={SEO} onChange={() => {}} />
      </MemoryRouter>,
    );
    expect(bar).toContain("Mode édition");
    expect(bar).toContain("Voir comme visiteur");
  });
});
