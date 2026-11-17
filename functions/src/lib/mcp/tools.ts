/**
 * Outils MCP exposés à Claude. Chaque appel est :
 *  - validé par zod (schéma d'entrée publié au client, contrôlé par le SDK) ;
 *  - limité en débit par connexion (rateLimits/mcp-tool-*) ;
 *  - inscrit au journal d'audit (auditLogs, action « mcp.<outil> ») ;
 *  - borné aux BROUILLONS (voir guards.ts) : jamais de publication, de prix, d'utilisateurs ni de commandes.
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { logger } from "firebase-functions";
import { HttpsError } from "firebase-functions/v2/https";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { deckThemeSchema, type DeckTheme } from "@shared/deck";
import { METIERS } from "@shared/catalog";
import {
  COURSE_DOMAINS,
  COURSE_STATUSES,
  LESSON_LAYOUTS,
  LESSON_TYPES,
  paths,
  storagePaths,
  type Course,
  type CourseModule,
  type Lesson,
  type LessonContent,
  type Quiz,
  type QuizAnswers,
  type Transcript,
} from "@shared/models";
import { bucket, db, FieldValue } from "../admin";
import { audit } from "../audit";
import { rateLimit } from "../rateLimit";
import { courseFromDocumentPrompt, deckSchemaPayload } from "./content";
import { assertCourseDraft, assertCourseExists, assertLessonType, assertLessonWritable, buildQuiz, ToolError, validateSlides } from "./guards";
import { decodeBase64Image, fetchImage, MAX_IMAGE_BYTES, sniffImage } from "./images";
import type { McpAuthContext } from "./store";

const id = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/, "Identifiant invalide (lettres, chiffres, _ ou -)");
const courseId = id.describe("Identifiant (slug) de la formation, voir list_courses.");
const lessonId = id.describe("Identifiant de la leçon, voir get_course.");

/** « Gestion du risque de liquidité » → « gestion-du-risque-de-liquidite » */
export function slugify(text: string, max = 80): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}
const suffix = () => randomBytes(3).toString("hex");

/* ───────────────────────────── Lecture Firestore ───────────────────────────── */

async function getCourse(c: string) {
  const s = await db.doc(paths.course(c)).get();
  return s.exists ? (s.data() as Course) : null;
}
async function getLesson(c: string, l: string) {
  const s = await db.doc(paths.lesson(c, l)).get();
  return s.exists ? (s.data() as Lesson) : null;
}
/** Charge formation + leçon et vérifie que le contenu de la leçon est modifiable (brouillon). */
async function writableLesson(c: string, l: string) {
  const [course, lesson] = await Promise.all([getCourse(c), getLesson(c, l)]);
  assertLessonWritable(course, lesson, c, l);
  return { course: course!, lesson: lesson! };
}
const iso = (t: { toDate(): Date } | undefined | null) => (t ? t.toDate().toISOString() : null);

/* ───────────────────────────── Enregistrement générique ───────────────────────────── */

type Shape = Record<string, z.ZodType>;
interface ToolOutcome {
  result: unknown;
  target?: string;
  details?: Record<string, unknown>;
}
interface ToolDef<S extends Shape> {
  title: string;
  description: string;
  input: S;
  /** Écrit des données (sinon : lecture seule). */
  write: boolean;
  destructive?: boolean;
  /** Limite supplémentaire (ex. upload) : [max, fenêtre en secondes]. */
  extraLimit?: [number, number];
  run: (args: z.output<z.ZodObject<S>>) => Promise<ToolOutcome>;
}

const text = (value: unknown, isError = false): CallToolResult => ({
  content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
  ...(isError ? { isError: true } : {}),
});

export function registerTools(server: McpServer, ctx: McpAuthContext, opts: { siteUrl: string }) {
  function define<S extends Shape>(name: string, def: ToolDef<S>) {
    const handler = async (args: unknown): Promise<CallToolResult> => {
      try {
        await rateLimit(`mcp-tool-m-${ctx.grantId}`, { max: 60, windowSec: 60 });
        await rateLimit(`mcp-tool-h-${ctx.grantId}`, { max: 900, windowSec: 3600 });
        if (def.extraLimit) await rateLimit(`mcp-${name}-${ctx.grantId}`, { max: def.extraLimit[0], windowSec: def.extraLimit[1] });
        const out = await def.run(args as z.output<z.ZodObject<S>>);
        await audit(ctx.uid, `mcp.${name}`, out.target, {
          clientId: ctx.clientId,
          clientName: ctx.clientName,
          grantId: ctx.grantId,
          ...(out.details ?? {}),
        });
        return text(out.result);
      } catch (err) {
        if (err instanceof ToolError) {
          // Les écritures refusées (garde « brouillon », validation métier) sont aussi tracées.
          if (def.write) {
            await audit(ctx.uid, `mcp.${name}.refused`, undefined, { clientId: ctx.clientId, grantId: ctx.grantId, reason: err.message.slice(0, 300) }).catch(() => undefined);
          }
          return text(err.message, true);
        }
        if (err instanceof HttpsError) return text(err.message, true); // limite de débit, etc.
        logger.error(`[mcp] outil ${name} : erreur inattendue`, { err: err instanceof Error ? err.message : String(err), grantId: ctx.grantId });
        return text("Erreur interne du serveur. Réessayez dans un instant.", true);
      }
    };
    server.registerTool(
      name,
      {
        title: def.title,
        description: def.description,
        inputSchema: def.input,
        annotations: {
          title: def.title,
          readOnlyHint: !def.write,
          destructiveHint: def.write ? (def.destructive ?? false) : false,
          openWorldHint: false,
        },
      },
      handler as never,
    );
  }

  /* ── Lecture ── */

  define("list_courses", {
    title: "Lister les formations",
    description: "Liste les formations du site (identifiant, titre, statut, pôle). Seules celles au statut « draft » sont modifiables en structure.",
    input: { status: z.enum(COURSE_STATUSES).optional().describe("Filtrer par statut.") },
    write: false,
    run: async ({ status }) => {
      const snap = await db.collection(paths.courses()).orderBy("order").get();
      const courses = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Course) }))
        .filter((c) => !status || c.status === status)
        .map((c) => ({
          id: c.id,
          title: c.title,
          status: c.status,
          domain: c.domain ?? null,
          level: c.level,
          publishedLessons: c.lessonCount ?? 0,
          editableStructure: c.status === "draft",
          updatedAt: iso(c.updatedAt),
        }));
      return { result: { count: courses.length, courses }, details: { status: status ?? null } };
    },
  });

  define("get_course", {
    title: "Détail d'une formation",
    description:
      "Fiche d'une formation avec ses modules et leçons (type, mise en page, publication) et ce qui existe déjà : support de slides (hasDeck), QCM, texte, vidéo.",
    input: { courseId },
    write: false,
    run: async ({ courseId: c }) => {
      const course = await getCourse(c);
      assertCourseExists(course, c);
      const [mods, lessons] = await Promise.all([
        db.collection(paths.modules(c)).orderBy("order").get(),
        db.collection(paths.lessons(c)).orderBy("order").get(),
      ]);
      const quizRefs = lessons.docs.map((l) => db.doc(paths.quiz(c, l.id)));
      const contentRefs = lessons.docs.map((l) => db.doc(paths.lessonContent(c, l.id)));
      const extra = lessons.size ? await db.getAll(...quizRefs, ...contentRefs) : [];
      const quizzes = new Map(extra.slice(0, lessons.size).map((s) => [s.ref.id, s.exists ? (s.data() as Quiz) : null]));
      const contents = new Map(extra.slice(lessons.size).map((s) => [s.ref.id, s.exists ? (s.data() as LessonContent) : null]));

      const lessonViews = lessons.docs.map((d) => {
        const l = d.data() as Lesson;
        const quiz = quizzes.get(d.id);
        return {
          id: d.id,
          moduleId: l.moduleId,
          title: l.title,
          order: l.order,
          type: l.type,
          layout: l.layout ?? null,
          published: l.published,
          durationSec: l.durationSec ?? 0,
          videoId: l.videoId ?? null,
          hasDeck: l.hasDeck === true,
          hasExercise: l.hasExercise === true,
          quizQuestions: quiz?.questions?.length ?? 0,
          hasText: Boolean(contents.get(d.id)?.body),
          cueCount: l.cues?.length ?? 0,
          writable: course!.status === "draft" || l.published === false,
        };
      });
      const modules = mods.docs.map((d) => {
        const m = d.data() as CourseModule;
        return { id: d.id, title: m.title, order: m.order, lessons: lessonViews.filter((l) => l.moduleId === d.id).map((l) => l.id) };
      });
      return {
        result: {
          id: c,
          title: course!.title,
          subtitle: course!.subtitle,
          description: course!.description,
          status: course!.status,
          domain: course!.domain ?? null,
          level: course!.level,
          competencies: course!.competencies ?? [],
          editableStructure: course!.status === "draft",
          modules,
          lessons: lessonViews,
          orphanLessons: lessonViews.filter((l) => !mods.docs.some((m) => m.id === l.moduleId)).map((l) => l.id),
        },
        target: paths.course(c),
      };
    },
  });

  define("get_deck_schema", {
    title: "Schéma et charte des slides",
    description:
      "À appeler AVANT replace_slides : JSON Schema d'une slide (généré depuis le modèle du site), canevas 1920×1080, couleurs de marque, règles de rédaction (≤ 40 mots affichés, script dans notes, révélation par étapes) et un exemple valide.",
    input: {},
    write: false,
    run: async () => ({ result: deckSchemaPayload() }),
  });

  define("get_transcript", {
    title: "Retranscription d'une vidéo",
    description: "Retranscription horodatée de la vidéo d'une leçon (si elle existe), utile pour aligner un script ou des slides sur ce qui a été dit.",
    input: {
      courseId,
      lessonId,
      format: z.enum(["text", "segments"]).default("text").describe("text : lignes « [mm:ss] phrase » ; segments : tableau {start, end, text}."),
    },
    write: false,
    run: async ({ courseId: c, lessonId: l, format }) => {
      const lesson = await getLesson(c, l);
      if (!lesson) throw new ToolError(`Leçon « ${l} » introuvable dans « ${c} ».`);
      if (!lesson.videoId) throw new ToolError("Cette leçon n'a pas de vidéo associée : pas de retranscription.");
      const snap = await db.doc(paths.transcript(lesson.videoId)).get();
      if (!snap.exists) return { result: { status: "absent", videoId: lesson.videoId }, target: paths.transcript(lesson.videoId) };
      const t = snap.data() as Transcript;
      const segments = t.segments ?? [];
      const LIMIT = 150_000;
      let body: unknown;
      let truncated = false;
      if (format === "segments") {
        const json = JSON.stringify(segments);
        truncated = json.length > LIMIT;
        body = truncated ? segments.slice(0, Math.floor((segments.length * LIMIT) / json.length)) : segments;
      } else {
        const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
        const full = segments.map((s) => `[${mmss(s.start)}] ${s.text}`).join("\n");
        truncated = full.length > LIMIT;
        body = truncated ? full.slice(0, LIMIT) : full;
      }
      return {
        result: { status: t.status, language: t.language, edited: t.edited === true, segmentCount: segments.length, truncated, transcript: body },
        target: paths.transcript(lesson.videoId),
      };
    },
  });

  define("get_preview_url", {
    title: "Lien d'aperçu",
    description: "Liens pour relire sur le site : page apprenant de la leçon (visible par l'admin même en brouillon) et éditeur de la formation.",
    input: { courseId, lessonId: lessonId.optional() },
    write: false,
    run: async ({ courseId: c, lessonId: l }) => {
      const course = await getCourse(c);
      assertCourseExists(course, c);
      if (l && !(await getLesson(c, l))) throw new ToolError(`Leçon « ${l} » introuvable dans « ${c} ».`);
      const base = opts.siteUrl;
      return {
        result: {
          previewUrl: l ? `${base}/app/formations/${c}/${l}` : `${base}/app/formations/${c}`,
          editorUrl: `${base}/admin/formations/${c}`,
          reminder: "Relisez sur le site, ajustez si besoin, puis publiez vous-même depuis l'administration : le connecteur ne publie jamais.",
        },
        target: l ? paths.lesson(c, l) : paths.course(c),
      };
    },
  });

  /* ── Structure (formation en brouillon) ── */

  define("create_course_draft", {
    title: "Créer une formation (brouillon)",
    description: "Crée une nouvelle formation au statut « draft » (invisible du public). L'identifiant d'URL est dérivé du titre si absent.",
    input: {
      title: z.string().trim().min(3).max(140),
      subtitle: z.string().trim().max(200).default(""),
      description: z.string().trim().max(5000).default("").describe("Présentation (Markdown simple)."),
      domain: z.enum(COURSE_DOMAINS).describe("Pôle : risques, conformite ou rse."),
      level: z.enum(["debutant", "intermediaire", "avance"]),
      competencies: z.array(z.string().trim().min(2).max(60)).max(20).default([]).describe("Compétences évaluées, ex. « LCB-FT », « Bâle III »."),
      slug: z
        .string()
        .min(3)
        .max(80)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "minuscules, chiffres et tirets")
        .optional()
        .describe("Identifiant d'URL (facultatif)."),
    },
    write: true,
    run: async (a) => {
      const slug = a.slug ?? slugify(a.title);
      if (slug.length < 3) throw new ToolError("Impossible de dériver un identifiant d'URL du titre : fournissez `slug`.");
      const last = await db.collection(paths.courses()).orderBy("order", "desc").limit(1).get();
      const order = ((last.docs[0]?.data() as Course | undefined)?.order ?? -1) + 1;
      try {
        await db.doc(paths.course(slug)).create({
          slug,
          title: a.title,
          subtitle: a.subtitle,
          description: a.description,
          metier: METIERS[0]?.slug ?? "",
          domain: a.domain,
          competencies: a.competencies,
          level: a.level,
          status: "draft",
          order,
          lessonCount: 0,
          totalDurationSec: 0,
          updatedAt: FieldValue.serverTimestamp(),
        });
      } catch (err) {
        if ((err as { code?: number }).code === 6) throw new ToolError(`L'identifiant « ${slug} » est déjà utilisé : choisissez un autre \`slug\`.`);
        throw err;
      }
      return { result: { courseId: slug, status: "draft" }, target: paths.course(slug), details: { title: a.title } };
    },
  });

  define("upsert_module", {
    title: "Créer ou renommer un module",
    description: "Crée un module (ou met à jour titre / ordre d'un module existant) dans une formation en brouillon.",
    input: {
      courseId,
      moduleId: id.optional().describe("Module existant à modifier ; absent = création."),
      title: z.string().trim().min(2).max(140),
      order: z.number().int().min(0).max(1000).optional(),
    },
    write: true,
    run: async ({ courseId: c, moduleId, title, order }) => {
      assertCourseDraft(await getCourse(c), c);
      const col = db.collection(paths.modules(c));
      if (moduleId) {
        const ref = col.doc(moduleId);
        const snap = await ref.get();
        if (snap.exists) {
          await ref.update({ title, ...(order !== undefined ? { order } : {}) });
          await db.doc(paths.course(c)).update({ updatedAt: FieldValue.serverTimestamp() });
          return { result: { moduleId, created: false }, target: ref.path, details: { title } };
        }
      }
      const newId = moduleId ?? `${slugify(title, 40) || "module"}-${suffix()}`;
      const ref = col.doc(newId);
      const count = (await col.count().get()).data().count;
      await ref.create({ title, order: order ?? count } satisfies CourseModule);
      await db.doc(paths.course(c)).update({ updatedAt: FieldValue.serverTimestamp() });
      return { result: { moduleId: newId, created: true }, target: ref.path, details: { title } };
    },
  });

  define("create_lesson_draft", {
    title: "Créer une leçon (non publiée)",
    description:
      "Crée une leçon NON publiée dans un module existant. type : video | slides | quiz | text. layout (vidéo uniquement) : talking-head, presenter (slides + vignette formateur) ou voice-slides (voix + slides).",
    input: {
      courseId,
      moduleId: id,
      title: z.string().trim().min(2).max(140),
      type: z.enum(LESSON_TYPES),
      layout: z.enum(LESSON_LAYOUTS).optional(),
      order: z.number().int().min(0).max(1000).optional().describe("Position dans le module (défaut : à la fin)."),
      durationSec: z.number().int().min(0).max(36_000).optional().describe("Durée estimée en secondes."),
    },
    write: true,
    run: async ({ courseId: c, moduleId, title, type, layout, order, durationSec }) => {
      const [course, mod] = await Promise.all([getCourse(c), db.doc(`${paths.modules(c)}/${moduleId}`).get()]);
      assertCourseExists(course, c);
      if (!mod.exists) throw new ToolError(`Module « ${moduleId} » introuvable : créez-le avec upsert_module (formation en brouillon).`);
      if (layout && type !== "video") throw new ToolError("`layout` ne s'applique qu'aux leçons de type video.");
      const siblings = await db.collection(paths.lessons(c)).where("moduleId", "==", moduleId).count().get();
      const lid = `${slugify(title, 50) || "lecon"}-${suffix()}`;
      const lesson: Lesson = {
        moduleId,
        title,
        order: order ?? siblings.data().count,
        type,
        durationSec: durationSec ?? 0,
        freePreview: false,
        published: false,
        ...(type === "video" ? { layout: layout ?? "talking-head" } : {}),
      };
      await db.doc(paths.lesson(c, lid)).create(lesson);
      return { result: { lessonId: lid, ...lesson }, target: paths.lesson(c, lid), details: { title, type } };
    },
  });

  /* ── Contenu de leçon (brouillon) ── */

  define("set_lesson_text", {
    title: "Texte d'une leçon",
    description: "Remplace le corps Markdown d'une leçon (leçons texte surtout ; HTML brut non rendu). Les ressources jointes sont conservées.",
    input: { courseId, lessonId, markdown: z.string().min(1).max(100_000) },
    write: true,
    run: async ({ courseId: c, lessonId: l, markdown }) => {
      const { lesson } = await writableLesson(c, l);
      assertLessonType(lesson, ["text", "video", "slides"], "set_lesson_text");
      const ref = db.doc(paths.lessonContent(c, l));
      const snap = await ref.get();
      if (snap.exists) await ref.update({ body: markdown });
      else await ref.set({ body: markdown, resources: [] } satisfies LessonContent);
      return { result: { ok: true, characters: markdown.length }, target: ref.path };
    },
  });

  define("replace_slides", {
    title: "Remplacer les slides d'une leçon",
    description:
      "Remplace TOUT le support de slides d'une leçon (type slides, ou video en presenter / voice-slides). Chaque slide est validée par le schéma de get_deck_schema ; en cas d'erreur, rien n'est écrit et chaque problème est listé (slide, élément, champ). Mettre le script oral dans `notes`.",
    input: {
      courseId,
      lessonId,
      title: z.string().trim().min(1).max(200).optional().describe("Titre du support (défaut : titre de la leçon)."),
      theme: deckThemeSchema.partial().optional().describe("Couleurs du thème (défaut : charte du site)."),
      slides: z
        .array(z.record(z.string(), z.unknown()))
        .min(1)
        .max(200)
        .describe("Slides dans l'ordre d'affichage, au format de get_deck_schema (order facultatif)."),
    },
    write: true,
    destructive: true,
    run: async ({ courseId: c, lessonId: l, title, theme, slides }) => {
      const { lesson } = await writableLesson(c, l);
      assertLessonType(lesson, ["slides", "video"], "replace_slides");
      const checked = validateSlides(slides);
      if (!checked.ok) {
        throw new ToolError(`Slides refusées (rien n'a été écrit). Corrigez puis renvoyez la liste complète :\n- ${checked.errors.join("\n- ")}`);
      }

      const deckRef = db.doc(paths.deck(c, l));
      const [deckSnap, existing] = await Promise.all([deckRef.get(), db.collection(paths.slides(c, l)).select().get()]);
      const prevTheme = (deckSnap.data()?.theme as DeckTheme | undefined) ?? deckThemeSchema.parse({});
      const ids = checked.slides.map((_, i) => `s${String(i + 1).padStart(3, "0")}`);
      const keep = new Set(ids);

      const writer = db.bulkWriter();
      const failures: string[] = [];
      writer.onWriteError((e) => {
        if (e.failedAttempts < 3) return true;
        failures.push(e.documentRef.id);
        return false;
      });
      checked.slides.forEach((s, i) => void writer.set(db.doc(paths.slide(c, l, ids[i]!)), s).catch(() => undefined));
      for (const d of existing.docs) if (!keep.has(d.id)) void writer.delete(d.ref).catch(() => undefined);
      await writer.close();
      if (failures.length) throw new ToolError(`Écriture incomplète (${failures.length} slide(s)). Relancez replace_slides.`);

      await deckRef.set(
        {
          title: title ?? lesson.title,
          theme: { ...prevTheme, ...(theme ?? {}) },
          slideCount: checked.slides.length,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      await db.doc(paths.lesson(c, l)).update({ hasDeck: true });

      const warnings: string[] = [];
      if (lesson.cues?.length) warnings.push("La leçon possède des repères de synchronisation vidéo (cues) : vérifiez-les, les numéros de slides ont pu changer.");
      if (lesson.type === "video" && (lesson.layout ?? "talking-head") === "talking-head") {
        warnings.push("Leçon vidéo en mise en page talking-head : le support ne sera visible qu'en presenter ou voice-slides.");
      }
      const missingNotes = checked.slides.flatMap((s, i) => (s.notes.trim() ? [] : [i + 1]));
      if (missingNotes.length) warnings.push(`Slides sans script oral (notes) : ${missingNotes.join(", ")}.`);
      return {
        result: { ok: true, slideCount: checked.slides.length, slideIds: ids, warnings },
        target: deckRef.path,
        details: { slideCount: checked.slides.length },
      };
    },
  });

  define("set_slide_notes", {
    title: "Script oral des slides",
    description: "Met à jour le script oral (notes) de slides existantes, repérées par leur position (1 = première slide).",
    input: {
      courseId,
      lessonId,
      notes: z
        .array(z.object({ slide: z.number().int().min(1).max(200), notes: z.string().max(8_000) }))
        .min(1)
        .max(200),
    },
    write: true,
    run: async ({ courseId: c, lessonId: l, notes }) => {
      await writableLesson(c, l);
      const snap = await db.collection(paths.slides(c, l)).orderBy("order").get();
      if (snap.empty) throw new ToolError("Cette leçon n'a pas encore de slides : utilisez replace_slides.");
      const batch = db.batch();
      for (const n of notes) {
        const doc = snap.docs[n.slide - 1];
        if (!doc) throw new ToolError(`Slide ${n.slide} inexistante (le support compte ${snap.size} slide(s)).`);
        batch.update(doc.ref, { notes: n.notes });
      }
      await batch.commit();
      await db.doc(paths.deck(c, l)).set({ updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      return { result: { ok: true, updated: notes.length }, target: paths.deck(c, l), details: { updated: notes.length } };
    },
  });

  define("add_exercise", {
    title: "Ajouter un QCM",
    description:
      "Écrit les questions (choix unique ou multiple) d'une leçon quiz, ou l'exercice de fin d'une leçon vidéo / slides. Les bonnes réponses et explications sont stockées à part (jamais visibles des élèves) ; correction côté serveur.",
    input: {
      courseId,
      lessonId,
      questions: z
        .array(
          z.object({
            prompt: z.string().trim().min(5).max(1_000),
            multiple: z.boolean().optional().describe("Choix multiple (défaut : déduit du nombre de bonnes réponses)."),
            options: z
              .array(z.object({ text: z.string().trim().min(1).max(300), correct: z.boolean() }))
              .min(2)
              .max(8),
            explanation: z.string().trim().max(2_000).optional().describe("Pourquoi la bonne réponse, pourquoi les pièges."),
          }),
        )
        .min(1)
        .max(50),
      passPercent: z.number().int().min(0).max(100).default(70),
      timeLimitSec: z.number().int().min(30).max(7_200).nullable().optional().describe("Minuteur (secondes) ; absent = pas de minuteur."),
      mode: z.enum(["replace", "append"]).default("replace"),
    },
    write: true,
    run: async ({ courseId: c, lessonId: l, questions, passPercent, timeLimitSec, mode }) => {
      const { lesson } = await writableLesson(c, l);
      assertLessonType(lesson, ["quiz", "video", "slides"], "add_exercise");
      const quizRef = db.doc(paths.quiz(c, l));
      const answersRef = db.doc(paths.quizAnswers(c, l));
      let prevQuestions: Quiz["questions"] = [];
      let prevAnswers: QuizAnswers = { answers: {}, explanations: {} };
      if (mode === "append") {
        const [q, a] = await Promise.all([quizRef.get(), answersRef.get()]);
        prevQuestions = (q.data() as Quiz | undefined)?.questions ?? [];
        prevAnswers = { answers: {}, explanations: {}, ...(a.data() as QuizAnswers | undefined) };
      }
      const offset = prevQuestions.reduce((m, q) => Math.max(m, Number(/^q(\d+)$/.exec(q.id)?.[1] ?? 0)), 0);
      const built = buildQuiz(questions, offset);
      if (prevQuestions.length + built.questions.length > 100) throw new ToolError("100 questions maximum par leçon.");

      const quiz: Quiz = { questions: [...prevQuestions, ...built.questions], passPercent, timeLimitSec: timeLimitSec ?? null };
      const answers: QuizAnswers = {
        answers: { ...prevAnswers.answers, ...built.answers.answers },
        explanations: { ...prevAnswers.explanations, ...built.answers.explanations },
      };
      const batch = db.batch();
      batch.set(quizRef, quiz);
      batch.set(answersRef, answers);
      if (lesson.type !== "quiz") batch.update(db.doc(paths.lesson(c, l)), { hasExercise: true });
      await batch.commit();
      return {
        result: { ok: true, questionCount: quiz.questions.length, added: built.questions.map((q) => q.id) },
        target: quizRef.path,
        details: { added: built.questions.length, mode },
      };
    },
  });

  define("upload_image", {
    title: "Déposer une image",
    description:
      "Dépose une image (PNG, JPEG, GIF, WebP ou AVIF, 5 Mo max) pour les slides d'une leçon, en base64 OU depuis une URL https publique. Renvoie le chemin à mettre dans `src` d'un élément image.",
    input: {
      courseId,
      lessonId,
      base64: z.string().max(7_200_000).optional().describe("Contenu de l'image en base64 (préfixe data: accepté)."),
      url: z.url({ protocol: /^https$/ }).max(2048).optional().describe("URL https publique de l'image."),
      filename: z
        .string()
        .max(60)
        .regex(/^[A-Za-z0-9_-]+$/)
        .optional()
        .describe("Nom court sans extension (facultatif)."),
    },
    write: true,
    extraLimit: [40, 3600],
    run: async ({ courseId: c, lessonId: l, base64, url, filename }) => {
      if (!!base64 === !!url) throw new ToolError("Fournissez soit `base64`, soit `url` (un seul des deux).");
      await writableLesson(c, l);
      let buf: Buffer;
      try {
        buf = base64 ? decodeBase64Image(base64) : await fetchImage(url!);
      } catch (err) {
        throw new ToolError(err instanceof Error ? err.message : "Image illisible.");
      }
      if (buf.length > MAX_IMAGE_BYTES) throw new ToolError("Image trop lourde (5 Mo maximum).");
      const type = sniffImage(buf);
      if (!type) throw new ToolError("Format non accepté : PNG, JPEG, GIF, WebP ou AVIF uniquement (SVG refusé).");
      const name = `${filename ?? "image"}-${randomBytes(4).toString("hex")}.${type.ext}`;
      const path = storagePaths.deckAsset(c, l, name);
      await bucket()
        .file(path)
        .save(buf, {
          resumable: false,
          contentType: type.mime,
          metadata: { cacheControl: "private, max-age=31536000", metadata: { source: "mcp", grantId: ctx.grantId } },
        });
      return {
        result: { path, contentType: type.mime, bytes: buf.length, usage: `Dans un élément image : "src": "${path}"` },
        target: path,
        details: { bytes: buf.length, contentType: type.mime, source: base64 ? "base64" : new URL(url!).host },
      };
    },
  });
}

/** Prompt MCP `cours_depuis_document`. */
export function registerPrompts(server: McpServer) {
  server.registerPrompt(
    "cours_depuis_document",
    {
      title: "Créer un cours depuis un document",
      description:
        "Transforme un support écrit (PDF joint) en brouillons : plan modules / leçons, script oral par slide, slides sobres avec étapes, QCM avec explications. Rien n'est publié.",
      argsSchema: {
        formation: z.string().max(200).optional().describe("Formation existante (identifiant ou titre) — vide pour en créer une."),
        public: z.string().max(300).optional().describe("Public visé (ex. analystes conformité débutants)."),
        duree: z.string().max(100).optional().describe("Durée visée (ex. 2 h au total)."),
      },
    },
    (args) => ({
      messages: [{ role: "user", content: { type: "text", text: courseFromDocumentPrompt(args) } }],
    }),
  );
}
