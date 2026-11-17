import { collection, deleteDoc, doc, getDoc, orderBy, query, setDoc, updateDoc, where } from "firebase/firestore";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { paths, type ForumCategory, type ForumPost, type ForumReport, type ForumThread } from "@shared/models";
import { callFn, errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useDocument, useQuery, type WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, Badge, Button, EmptyState, Field, Input, Select, Spinner, Textarea, timeAgo } from "~/components/ui";
import { IconButton, Modal, PageHeader, Section, slugify, table, Toggle, useAction, useConfirm, useToast } from "~/components/admin/ui";
import { CategoryIcon } from "~/components/forum/ThreadList";

export const meta = () => privateMeta("Administration");

/** Icônes lucide disponibles pour les catégories (rendues par CategoryIcon côté forum). */
const CATEGORY_ICONS: { value: string; label: string }[] = [
  { value: "messages-square", label: "Discussion" },
  { value: "message-square", label: "Message" },
  { value: "megaphone", label: "Annonces" },
  { value: "graduation-cap", label: "Formation" },
  { value: "book-open", label: "Cours" },
  { value: "briefcase", label: "Carrière" },
  { value: "users", label: "Communauté" },
  { value: "chart-line", label: "Marchés" },
  { value: "trending-up", label: "Performance" },
  { value: "calculator", label: "Calculs" },
  { value: "landmark", label: "Banque" },
  { value: "piggy-bank", label: "Épargne" },
  { value: "scale", label: "Juridique / conformité" },
  { value: "lightbulb", label: "Idées" },
  { value: "award", label: "Réussites" },
  { value: "coffee", label: "Détente" },
];

export default function AdminForum() {
  return (
    <>
      <PageHeader title="Forum" description="Signalements à traiter et organisation des catégories." />
      <div className="space-y-6">
        <ReportsQueue />
        <Categories />
      </div>
    </>
  );
}

/* ───────────────────────────── Signalements ───────────────────────────── */

function ReportsQueue() {
  const reports = useQuery<ForumReport>(
    () => query(collection(db(), paths.reports()), where("status", "==", "open"), orderBy("createdAt", "desc")),
    [],
  );
  return (
    <Section title="Signalements ouverts" description="Mise à jour en temps réel." actions={<Badge tone={reports.data.length ? "red" : "neutral"}>{reports.data.length}</Badge>}>
      {reports.loading ? (
        <Spinner />
      ) : reports.error ? (
        <Alert tone="error">{errorMessage(reports.error)}</Alert>
      ) : reports.data.length === 0 ? (
        <EmptyState title="Aucun signalement en attente" description="Tout est calme." />
      ) : (
        <ul className="-my-2 divide-y divide-ink-100">
          {reports.data.map((r) => (
            <ReportRow key={r.id} report={r} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function ReportRow({ report }: { report: WithId<ForumReport> }) {
  const thread = useDocument<ForumThread>(paths.thread(report.threadId));
  const post = useDocument<ForumPost>(report.postId ? paths.post(report.threadId, report.postId) : null);
  const { run, pending, isPending } = useAction();
  const confirm = useConfirm();
  const link = `/forum/t/${report.threadId}${report.postId ? `#${report.postId}` : ""}`;

  const moderate = async (action: "hidePost" | "hide") => {
    const ok = await confirm({
      title: action === "hide" ? "Masquer toute la discussion ?" : "Masquer ce message ?",
      message: "Le contenu ne sera plus visible des membres (les modérateurs le verront toujours). Action réversible depuis le forum.",
      confirmLabel: "Masquer",
    });
    if (!ok) return;
    await run(
      () => callFn("forumModerate", action === "hide" ? { action, threadId: report.threadId } : { action, threadId: report.threadId, postId: report.postId! }),
      action === "hide" ? "Discussion masquée." : "Message masqué.",
      action,
    );
  };
  const resolve = (status: "resolved" | "dismissed") =>
    run(() => callFn("forumResolveReport", { reportId: report.id, status }), status === "resolved" ? "Signalement résolu." : "Signalement rejeté.", status);

  return (
    <li className="py-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-500">
            <Badge tone="red">{report.postId ? "Message" : "Discussion"}</Badge>
            <span>{timeAgo(report.createdAt)}</span>
            <span>
              par{" "}
              <Link to={`/admin/utilisateurs/${report.reporterId}`} className="text-brand-700 hover:underline">
                ce membre
              </Link>
            </span>
          </div>
          <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-ink-900 hover:text-brand-700">
            {thread.data?.title ?? (thread.loading ? "Chargement…" : "Discussion supprimée")}
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
          {thread.data?.hidden && <Badge>Discussion déjà masquée</Badge>}
          <p className="text-sm text-ink-800">
            <span className="font-semibold">Motif :</span> {report.reason}
          </p>
          {post.data && (
            <blockquote className="line-clamp-3 border-l-2 border-ink-200 pl-3 text-sm text-ink-600">
              <span className="font-medium">
                {post.data.authorName}
                {post.data.hidden && " (déjà masqué)"} :
              </span>{" "}
              {post.data.body}
            </blockquote>
          )}
          {post.data?.authorId && (
            <Link to={`/admin/utilisateurs/${post.data.authorId}`} className="text-xs text-brand-700 hover:underline">
              Voir l'auteur du message
            </Link>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 lg:max-w-xs lg:justify-end">
          {report.postId && (
            <Button size="sm" variant="secondary" onClick={() => moderate("hidePost")} loading={isPending("hidePost")} disabled={!!pending || post.data?.hidden}>
              Masquer le message
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => moderate("hide")} loading={isPending("hide")} disabled={!!pending || thread.data?.hidden}>
            Masquer la discussion
          </Button>
          <Button size="sm" onClick={() => resolve("resolved")} loading={isPending("resolved")} disabled={!!pending}>
            Résoudre
          </Button>
          <Button size="sm" variant="ghost" onClick={() => resolve("dismissed")} loading={isPending("dismissed")} disabled={!!pending}>
            Rejeter
          </Button>
        </div>
      </div>
    </li>
  );
}

/* ───────────────────────────── Catégories ───────────────────────────── */

function Categories() {
  const categories = useQuery<ForumCategory>(() => query(collection(db(), paths.forumCategories()), orderBy("order")), []);
  const [editing, setEditing] = useState<WithId<ForumCategory> | "new" | null>(null);
  const { run } = useAction();
  const confirm = useConfirm();

  const remove = async (c: WithId<ForumCategory>) => {
    if ((c.threadCount ?? 0) > 0) {
      await confirm({
        title: "Catégorie non vide",
        message: `Cette catégorie contient ${c.threadCount} discussion(s). Supprimez-les ou déplacez-les avant de supprimer la catégorie.`,
        confirmLabel: "Compris",
        tone: "primary",
      });
      return;
    }
    if (await confirm({ title: `Supprimer « ${c.title} » ?`, message: "Cette action est définitive.", confirmLabel: "Supprimer" })) {
      await run(() => deleteDoc(doc(db(), paths.forumCategories(), c.id)), "Catégorie supprimée.");
    }
  };

  return (
    <Section
      title="Catégories"
      actions={
        <Button size="sm" variant="secondary" onClick={() => setEditing("new")}>
          <Plus className="size-4" aria-hidden /> Nouvelle catégorie
        </Button>
      }
    >
      {categories.loading ? (
        <Spinner />
      ) : categories.error ? (
        <Alert tone="error">{errorMessage(categories.error)}</Alert>
      ) : categories.data.length === 0 ? (
        <EmptyState title="Aucune catégorie" description="Créez au moins une catégorie pour ouvrir le forum." />
      ) : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Ordre</th>
                <th className={table.th}>Catégorie</th>
                <th className={`${table.th} text-right`}>Discussions</th>
                <th className={table.th}>Accès</th>
                <th className={table.th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {categories.data.map((c) => (
                <tr key={c.id}>
                  <td className={`${table.td} tabular-nums text-ink-500`}>{c.order}</td>
                  <td className={table.td}>
                    <div className="flex items-center gap-3">
                      <CategoryIcon icon={c.icon} className="size-9 rounded-lg" />
                      <div className="min-w-0">
                        <p className="font-medium text-ink-900">{c.title}</p>
                        <p className="line-clamp-1 text-xs text-ink-500">{c.description}</p>
                      </div>
                    </div>
                  </td>
                  <td className={`${table.td} text-right tabular-nums`}>{c.threadCount ?? 0}</td>
                  <td className={table.td}>{c.staffOnly ? <Badge tone="dark">Équipe uniquement</Badge> : <Badge>Tous</Badge>}</td>
                  <td className={`${table.td} text-right`}>
                    <div className="flex justify-end">
                      <IconButton label={`Modifier ${c.title}`} onClick={() => setEditing(c)}>
                        <Pencil className="size-4" />
                      </IconButton>
                      <IconButton label={`Supprimer ${c.title}`} tone="danger" onClick={() => remove(c)}>
                        <Trash2 className="size-4" />
                      </IconButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <CategoryModal
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? null : editing}
          nextOrder={categories.data.length ? Math.max(...categories.data.map((c) => c.order ?? 0)) + 1 : 0}
          onClose={() => setEditing(null)}
        />
      )}
    </Section>
  );
}

function CategoryModal({ category, nextOrder, onClose }: { category: WithId<ForumCategory> | null; nextOrder: number; onClose: () => void }) {
  const [form, setForm] = useState({
    title: category?.title ?? "",
    description: category?.description ?? "",
    order: String(category?.order ?? nextOrder),
    icon: category?.icon ?? "messages-square",
    staffOnly: category?.staffOnly ?? false,
  });
  const [error, setError] = useState<string | null>(null);
  const { run, isPending } = useAction();
  const toast = useToast();
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const iconOptions = CATEGORY_ICONS.some((i) => i.value === form.icon) ? CATEGORY_ICONS : [{ value: form.icon, label: form.icon }, ...CATEGORY_ICONS];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const title = form.title.trim();
    if (title.length < 2 || title.length > 80) return setError("Le titre doit contenir entre 2 et 80 caractères.");
    const order = Number(form.order);
    if (!Number.isInteger(order) || order < 0) return setError("L'ordre doit être un entier positif.");
    const data = { title, description: form.description.trim(), order, icon: form.icon, staffOnly: form.staffOnly };

    void run(async () => {
      if (category) {
        await updateDoc(doc(db(), paths.forumCategories(), category.id), data); // threadCount jamais modifié ici
      } else {
        const id = slugify(title, 60) || "categorie";
        const ref = doc(db(), paths.forumCategories(), id);
        if ((await getDoc(ref)).exists()) {
          setError("Une catégorie porte déjà un titre équivalent.");
          return false;
        }
        await setDoc(ref, { ...data, threadCount: 0 });
      }
      onClose();
      return true;
    }).then((ok) => ok && toast.success(category ? "Catégorie mise à jour." : "Catégorie créée."));
  };

  return (
    <Modal open onClose={onClose} title={category ? "Modifier la catégorie" : "Nouvelle catégorie"}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Titre" htmlFor="cat-title" hint={category ? `Adresse : /forum/c/${category.id}` : `Adresse : /forum/c/${slugify(form.title, 60) || "…"}`}>
          <Input id="cat-title" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={80} required autoFocus />
        </Field>
        <Field label="Description" htmlFor="cat-desc">
          <Textarea id="cat-desc" rows={2} className="min-h-0" value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={300} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Icône" htmlFor="cat-icon">
            <div className="flex items-center gap-2">
              <CategoryIcon icon={form.icon} className="size-10 rounded-lg" />
              <Select id="cat-icon" value={form.icon} onChange={(e) => set("icon", e.target.value)}>
                {iconOptions.map((i) => (
                  <option key={i.value} value={i.value}>
                    {i.label}
                  </option>
                ))}
              </Select>
            </div>
          </Field>
          <Field label="Ordre" htmlFor="cat-order">
            <Input id="cat-order" type="number" min={0} step={1} value={form.order} onChange={(e) => set("order", e.target.value)} />
          </Field>
        </div>
        <Toggle
          label="Réservée à l'équipe"
          description="Seuls les administrateurs et modérateurs peuvent y créer des discussions (ex. annonces)."
          checked={form.staffOnly}
          onChange={(v) => set("staffOnly", v)}
        />
        <div className="flex justify-end gap-2 border-t border-ink-100 pt-4">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={isPending()}>
            {category ? "Enregistrer" : "Créer"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
