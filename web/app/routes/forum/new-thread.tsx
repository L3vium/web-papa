import { collection, orderBy, query } from "firebase/firestore";
import { Send } from "lucide-react";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { LIMITS } from "@shared/constants";
import type { ForumCategory } from "@shared/models";
import { paths } from "@shared/models";
import { ForumGate, WriteCta } from "~/components/forum/ForumGate";
import { MarkdownEditor } from "~/components/forum/MarkdownEditor";
import { TagInput } from "~/components/forum/TagInput";
import { Breadcrumbs } from "~/components/forum/ThreadList";
import { useForumAccess } from "~/components/forum/access";
import { Alert, Button, Card, Field, Input, Select } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useQuery } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Nouvelle discussion");

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export default function NewThreadPage() {
  return (
    <ForumGate>
      <NewThread />
    </ForumGate>
  );
}

function NewThread() {
  const { canWrite, isStaff } = useForumAccess();
  return (
    <main className="container-page max-w-3xl py-8 sm:py-12">
      <Breadcrumbs items={[{ label: "Forum", to: "/forum" }, { label: "Nouvelle discussion" }]} />
      <h1 className="mt-6 font-display text-3xl font-semibold sm:text-4xl">Nouvelle discussion</h1>
      <p className="mt-2 text-ink-600">Un titre précis et un contexte clair vous apporteront de meilleures réponses.</p>
      {canWrite ? <NewThreadForm isStaff={isStaff} /> : <WriteCta className="mt-8" action="lancer une discussion" />}
    </main>
  );
}

function NewThreadForm({ isStaff }: { isStaff: boolean }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const ids = { category: useId(), title: useId() };
  const courseParam = params.get("courseId");
  const courseId = courseParam && ID_RE.test(courseParam) ? courseParam : undefined;

  const { data: allCategories, loading } = useQuery<ForumCategory>(() => query(collection(db(), paths.forumCategories()), orderBy("order")), []);
  const categories = useMemo(() => allCategories.filter((c) => isStaff || !c.staffOnly), [allCategories, isStaff]);

  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Présélection : ?categorie= si valide, sinon la première catégorie disponible.
  useEffect(() => {
    if (categoryId || !categories.length) return;
    const wanted = params.get("categorie");
    setCategoryId(categories.find((c) => c.id === wanted)?.id ?? categories[0].id);
  }, [categories, categoryId, params]);

  const titleLen = title.trim().length;
  const bodyLen = body.trim().length;

  function validate(): string | null {
    if (!categoryId) return "Choisissez une catégorie.";
    if (titleLen < LIMITS.threadTitle.min) return `Le titre doit contenir au moins ${LIMITS.threadTitle.min} caractères.`;
    if (titleLen > LIMITS.threadTitle.max) return `Le titre ne peut pas dépasser ${LIMITS.threadTitle.max} caractères.`;
    if (bodyLen < LIMITS.postBody.min) return "Votre message est trop court.";
    if (bodyLen > LIMITS.postBody.max) return "Votre message est trop long.";
    return null;
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (pending) return;
    const invalid = validate();
    if (invalid) {
      setError(invalid);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const { threadId } = await callFn("forumCreateThread", { categoryId, title: title.trim(), body, tags, courseId });
      navigate(`/forum/t/${threadId}`);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  if (!loading && categories.length === 0) {
    return (
      <Alert tone="info" className="mt-8">
        Aucune catégorie n'est ouverte à la publication pour le moment.
      </Alert>
    );
  }

  return (
    <Card className="mt-8 p-5 sm:p-8">
      <form onSubmit={submit} className="space-y-6" noValidate>
        <Field label="Catégorie" htmlFor={ids.category}>
          <Select id={ids.category} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} disabled={loading || pending} required>
            {loading && <option value="">Chargement…</option>}
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
                {c.staffOnly ? " (équipe)" : ""}
              </option>
            ))}
          </Select>
        </Field>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <label htmlFor={ids.title} className="block text-sm font-medium text-ink-800">
              Titre
            </label>
            <span className={titleLen > LIMITS.threadTitle.max ? "text-xs font-semibold text-red-600" : "text-xs text-ink-500 tabular-nums"}>
              {titleLen} / {LIMITS.threadTitle.max}
            </span>
          </div>
          <Input
            id={ids.title}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={LIMITS.threadTitle.max + 20}
            placeholder="Ex. Comment structurer un DCF pour un entretien en M&A ?"
            disabled={pending}
            required
            aria-describedby={`${ids.title}-hint`}
          />
          <p id={`${ids.title}-hint`} className="text-xs text-ink-500">
            Entre {LIMITS.threadTitle.min} et {LIMITS.threadTitle.max} caractères. Formulez une question précise.
          </p>
        </div>

        <TagInput value={tags} onChange={setTags} disabled={pending} />

        <MarkdownEditor
          label="Message"
          value={body}
          onChange={setBody}
          rows={12}
          disabled={pending}
          onSubmit={() => void submit()}
          placeholder="Décrivez le contexte, ce que vous avez déjà essayé et ce qui vous bloque…"
        />

        {courseId && (
          <p className="text-sm text-ink-500">
            Cette discussion sera rattachée à la formation <span className="font-medium text-ink-700">{courseId}</span>.
          </p>
        )}

        <div aria-live="assertive">{error && <Alert tone="error">{error}</Alert>}</div>

        <div className="flex flex-col-reverse gap-3 border-t border-ink-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-500">
            En publiant, vous acceptez les règles de la communauté : bienveillance, pas de spam ni de contenu promotionnel.
          </p>
          <div className="flex shrink-0 gap-2">
            <Link to="/forum" className="inline-flex h-11 items-center rounded-lg px-4 text-sm font-semibold text-ink-700 hover:bg-ink-100">
              Annuler
            </Link>
            <Button type="submit" loading={pending}>
              <Send className="size-4" aria-hidden /> Publier
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}
