import { collection, orderBy, query } from "firebase/firestore";
import { Pencil, Plus, Star } from "lucide-react";
import { useState, type FormEvent } from "react";
import { paths, type Course, type Product, type ProductKind } from "@shared/models";
import { callFn, errorMessage } from "~/lib/api";
import { db } from "~/lib/firebase";
import { useQuery, type WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, Badge, Button, EmptyState, Field, formatEur, Input, Select, Spinner, Textarea } from "~/components/ui";
import { centsToInput, IconButton, Modal, PageHeader, parseEuros, Section, table, Toggle, useAction } from "~/components/admin/ui";

export const meta = () => privateMeta("Administration");

const isPlaceholder = (id?: string) => !id || /_dev_/.test(id);
const kindLabel = (p: Product) =>
  p.kind === "course" ? "Formation" : p.interval === "year" ? "Abonnement annuel" : "Abonnement mensuel";

export default function AdminProducts() {
  const products = useQuery<Product>(() => query(collection(db(), paths.products()), orderBy("order")), []);
  const courses = useQuery<Course>(() => query(collection(db(), paths.courses()), orderBy("order")), []);
  const [editing, setEditing] = useState<WithId<Product> | "new" | null>(null);

  const courseTitle = (id?: string) => courses.data.find((c) => c.id === id)?.title ?? id ?? "";

  return (
    <>
      <PageHeader
        title="Tarifs"
        description="Prix synchronisés avec Stripe : chaque enregistrement met à jour le produit Stripe et le catalogue public."
        actions={
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden /> Nouveau tarif
          </Button>
        }
      />

      <Alert tone="info" className="mb-6">
        Les prix Stripe sont immuables : modifier un montant ou une périodicité crée un <strong>nouveau prix</strong> et archive l'ancien.
        Les nouveaux achats utilisent immédiatement le nouveau prix ; les abonnés existants conservent leur tarif actuel.
        Les montants sont TTC (TVA incluse).
      </Alert>

      <Section title="Catalogue">
        {products.loading ? (
          <Spinner />
        ) : products.error ? (
          <Alert tone="error">{errorMessage(products.error)}</Alert>
        ) : products.data.length === 0 ? (
          <EmptyState title="Aucun tarif" description="Créez un tarif par formation et un ou deux abonnements « Accès total »." />
        ) : (
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>Ordre</th>
                  <th className={table.th}>Libellé</th>
                  <th className={table.th}>Type</th>
                  <th className={`${table.th} text-right`}>Prix TTC</th>
                  <th className={table.th}>Stripe</th>
                  <th className={table.th}>État</th>
                  <th className={table.th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {products.data.map((p) => (
                  <tr key={p.id}>
                    <td className={`${table.td} tabular-nums text-ink-500`}>{p.order}</td>
                    <td className={table.td}>
                      <p className="flex items-center gap-1.5 font-medium text-ink-900">
                        {p.label}
                        {p.highlight && <Star className="size-3.5 fill-gold-400 text-gold-500" aria-label="Mis en avant" />}
                      </p>
                      <p className="font-mono text-xs text-ink-400">{p.id}</p>
                    </td>
                    <td className={`${table.td} text-ink-600`}>
                      {kindLabel(p)}
                      {p.kind === "course" && <span className="block text-xs text-ink-500">{courseTitle(p.courseId)}</span>}
                    </td>
                    <td className={`${table.td} text-right tabular-nums`}>
                      <span className="font-semibold">{formatEur(p.amount)}</span>
                      {p.kind === "subscription" && <span className="text-ink-500">/{p.interval === "year" ? "an" : "mois"}</span>}
                      {p.compareAtAmount ? <span className="block text-xs text-ink-400 line-through">{formatEur(p.compareAtAmount)}</span> : null}
                    </td>
                    <td className={`${table.td} font-mono text-xs`}>
                      {isPlaceholder(p.stripePriceId) ? (
                        <Badge tone="gold">Non synchronisé</Badge>
                      ) : (
                        <>
                          <span className="block text-ink-600">{p.stripeProductId}</span>
                          <span className="block text-ink-400">{p.stripePriceId}</span>
                        </>
                      )}
                    </td>
                    <td className={table.td}>
                      <Badge tone={p.active ? "brand" : "neutral"}>{p.active ? "Actif" : "Inactif"}</Badge>
                    </td>
                    <td className={`${table.td} text-right`}>
                      <IconButton label={`Modifier ${p.label}`} onClick={() => setEditing(p)}>
                        <Pencil className="size-4" />
                      </IconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {editing && (
        <ProductFormModal
          key={editing === "new" ? "new" : editing.id}
          product={editing === "new" ? null : editing}
          products={products.data}
          courses={courses.data}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function ProductFormModal({
  product,
  products,
  courses,
  onClose,
}: {
  product: WithId<Product> | null;
  products: WithId<Product>[];
  courses: WithId<Course>[];
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    kind: (product?.kind ?? "course") as ProductKind,
    courseId: product?.courseId ?? "",
    interval: (product?.interval ?? "month") as "month" | "year",
    label: product?.label ?? "",
    description: product?.description ?? "",
    amount: centsToInput(product?.amount),
    compareAt: centsToInput(product?.compareAtAmount || null),
    order: String(product?.order ?? products.length),
    active: product?.active ?? true,
    highlight: product?.highlight ?? false,
  });
  const [error, setError] = useState<string | null>(null);
  const { run, isPending } = useAction();
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const amount = parseEuros(form.amount);
  const priceChanges = !!product && amount !== null && (amount !== product.amount || (product.kind === "subscription" && form.interval !== product.interval));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.label.trim().length < 2) return setError("Le libellé doit contenir au moins 2 caractères.");
    if (amount === null || amount < 100) return setError("Prix invalide (1 € minimum, ex. 49,90).");
    const compareAt = form.compareAt.trim() ? parseEuros(form.compareAt) : undefined;
    if (compareAt === null) return setError("Prix barré invalide.");
    if (compareAt !== undefined && compareAt <= amount) return setError("Le prix barré doit être supérieur au prix de vente.");
    const order = Number(form.order);
    if (!Number.isInteger(order) || order < 0 || order > 1000) return setError("Ordre invalide (entier entre 0 et 1000).");
    if (form.kind === "course" && !form.courseId) return setError("Choisissez la formation concernée.");

    if (!product) {
      const defaultId = form.kind === "course" ? `course-${form.courseId}` : form.interval === "month" ? "sub-monthly" : "sub-yearly";
      if (products.some((p) => p.id === defaultId)) {
        return setError("Un tarif existe déjà pour cette formation / périodicité : modifiez-le plutôt que d'en créer un nouveau.");
      }
    }

    void run(async () => {
      await callFn("adminUpsertProduct", {
        ...(product ? { productId: product.id } : {}),
        kind: form.kind,
        label: form.label.trim(),
        description: form.description.trim() || undefined,
        courseId: form.kind === "course" ? form.courseId : undefined,
        interval: form.kind === "subscription" ? form.interval : undefined,
        amount,
        compareAtAmount: compareAt,
        active: form.active,
        highlight: form.highlight,
        order,
      });
      onClose();
    }, product ? "Tarif mis à jour et synchronisé avec Stripe." : "Tarif créé dans Stripe.");
  };

  return (
    <Modal open onClose={onClose} title={product ? `Modifier « ${product.label} »` : "Nouveau tarif"} size="lg">
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}

        <fieldset disabled={!!product}>
          <legend className="mb-2 text-sm font-medium text-ink-800">Type</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            {(["course", "subscription"] as const).map((k) => (
              <label key={k} className="flex items-center gap-2">
                <input type="radio" name="kind" checked={form.kind === k} onChange={() => set("kind", k)} className="size-4 text-brand-600" />
                {k === "course" ? "Formation (achat unique)" : "Abonnement « Accès total »"}
              </label>
            ))}
          </div>
          {product && <p className="mt-1 text-xs text-ink-500">Le type et la formation d'un tarif existant ne sont pas modifiables.</p>}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          {form.kind === "course" ? (
            <Field label="Formation" htmlFor="p-course">
              <Select id="p-course" value={form.courseId} onChange={(e) => set("courseId", e.target.value)} disabled={!!product}>
                <option value="">— Choisir —</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                    {c.status === "published" ? "" : ` (${c.status === "draft" ? "brouillon" : c.status === "hidden" ? "masquée" : "archivée"})`}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="Périodicité" htmlFor="p-interval">
              <Select id="p-interval" value={form.interval} onChange={(e) => set("interval", e.target.value as "month" | "year")}>
                <option value="month">Mensuelle</option>
                <option value="year">Annuelle</option>
              </Select>
            </Field>
          )}
          <Field label="Libellé" htmlFor="p-label" hint="Affiché sur la page Tarifs et sur la facture Stripe.">
            <Input
              id="p-label"
              value={form.label}
              onChange={(e) => set("label", e.target.value)}
              maxLength={80}
              required
              placeholder={form.kind === "course" ? courses.find((c) => c.id === form.courseId)?.title : "Accès total — mensuel"}
            />
          </Field>
        </div>

        <Field label="Description (optionnelle)" htmlFor="p-desc">
          <Textarea id="p-desc" rows={2} className="min-h-0" value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={300} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Prix TTC (€)" htmlFor="p-amount">
            <Input id="p-amount" inputMode="decimal" value={form.amount} onChange={(e) => set("amount", e.target.value)} placeholder="49,90" required />
          </Field>
          <Field label="Prix barré (€)" htmlFor="p-compare" hint="Optionnel — ancrage de prix.">
            <Input id="p-compare" inputMode="decimal" value={form.compareAt} onChange={(e) => set("compareAt", e.target.value)} placeholder="79" />
          </Field>
          <Field label="Ordre d'affichage" htmlFor="p-order">
            <Input id="p-order" type="number" min={0} max={1000} step={1} value={form.order} onChange={(e) => set("order", e.target.value)} />
          </Field>
        </div>

        <div className="flex flex-wrap gap-6">
          <Toggle label="Actif" description="Achetable sur le site." checked={form.active} onChange={(v) => set("active", v)} />
          <Toggle label="Mis en avant" description="Badge « Recommandé » sur la page Tarifs." checked={form.highlight} onChange={(v) => set("highlight", v)} />
        </div>

        {priceChanges && (
          <Alert tone="warning">
            Le montant ou la périodicité change : un nouveau prix Stripe sera créé et l'ancien archivé. Les abonnements en cours ne sont pas modifiés.
          </Alert>
        )}

        <div className="flex justify-end gap-2 border-t border-ink-100 pt-4">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" loading={isPending()}>
            {product ? "Enregistrer" : "Créer le tarif"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
