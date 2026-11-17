import { deleteField, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { useState, type FormEvent } from "react";
import { METIERS } from "@shared/catalog";
import { paths, type Course, type CourseLevel } from "@shared/models";
import { db } from "~/lib/firebase";
import type { WithId } from "~/lib/firestore-hooks";
import { Button, Field, Input, Select, Textarea } from "~/components/ui";
import { Section, Toggle, useAction } from "~/components/admin/ui";
import { LEVEL_LABELS } from "./labels";

export function CourseInfoForm({ course }: { course: WithId<Course> }) {
  const [form, setForm] = useState({
    title: course.title ?? "",
    subtitle: course.subtitle ?? "",
    description: course.description ?? "",
    metier: course.metier ?? "",
    level: course.level ?? "debutant",
    coverUrl: course.coverUrl ?? "",
    published: !!course.published,
    order: String(course.order ?? 0),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, isPending } = useAction();
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const metierOptions = METIERS.some((m) => m.slug === form.metier) || !form.metier ? METIERS : [{ slug: form.metier, name: form.metier }, ...METIERS];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const title = form.title.trim();
    if (title.length < 3 || title.length > 140) errs.title = "Entre 3 et 140 caractères.";
    if (form.subtitle.length > 200) errs.subtitle = "200 caractères maximum.";
    if (form.coverUrl && !/^https:\/\/\S+$/.test(form.coverUrl.trim())) errs.coverUrl = "URL https:// attendue.";
    const order = Number(form.order);
    if (!Number.isInteger(order) || order < 0) errs.order = "Entier positif attendu.";
    setErrors(errs);
    if (Object.keys(errs).length) return;

    void run(
      () =>
        updateDoc(doc(db(), paths.course(course.id)), {
          title,
          subtitle: form.subtitle.trim(),
          description: form.description.trim(),
          metier: form.metier,
          level: form.level,
          coverUrl: form.coverUrl.trim() || deleteField(),
          published: form.published,
          order,
          updatedAt: serverTimestamp(),
        }),
      "Informations enregistrées.",
      "save",
    );
  };

  return (
    <form onSubmit={submit}>
      <Section
        title="Informations"
        description="Affichées sur la fiche de la formation et dans l'espace membre."
        actions={
          <Button type="submit" size="sm" loading={isPending("save")}>
            Enregistrer
          </Button>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field label="Titre" htmlFor="c-title" error={errors.title}>
              <Input id="c-title" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={140} required />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Sous-titre" htmlFor="c-subtitle" error={errors.subtitle}>
              <Input id="c-subtitle" value={form.subtitle} onChange={(e) => set("subtitle", e.target.value)} maxLength={200} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Description" htmlFor="c-desc" hint="Texte de présentation (Markdown accepté).">
              <Textarea id="c-desc" rows={6} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={5000} />
            </Field>
          </div>
          <Field label="Métier" htmlFor="c-metier" hint={METIERS.length ? undefined : "Aucun métier défini dans le catalogue (shared/src/catalog.ts)."}>
            {metierOptions.length ? (
              <Select id="c-metier" value={form.metier} onChange={(e) => set("metier", e.target.value)}>
                <option value="">— Aucun —</option>
                {metierOptions.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.name}
                  </option>
                ))}
              </Select>
            ) : (
              <Input id="c-metier" value={form.metier} onChange={(e) => set("metier", e.target.value)} placeholder="slug-du-metier" />
            )}
          </Field>
          <Field label="Niveau" htmlFor="c-level">
            <Select id="c-level" value={form.level} onChange={(e) => set("level", e.target.value as CourseLevel)}>
              {(Object.keys(LEVEL_LABELS) as CourseLevel[]).map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABELS[l]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Image de couverture (URL)" htmlFor="c-cover" error={errors.coverUrl} hint="Optionnel — format paysage 16:9 recommandé.">
            <Input id="c-cover" type="url" value={form.coverUrl} onChange={(e) => set("coverUrl", e.target.value)} placeholder="https://…" />
          </Field>
          <Field label="Ordre d'affichage" htmlFor="c-order" error={errors.order}>
            <Input id="c-order" type="number" min={0} step={1} value={form.order} onChange={(e) => set("order", e.target.value)} />
          </Field>
          <div className="md:col-span-2">
            <Toggle
              label="Publiée"
              description="Visible dans le catalogue et accessible aux ayants droit. Les leçons doivent aussi être publiées individuellement."
              checked={form.published}
              onChange={(v) => set("published", v)}
            />
          </div>
        </div>
      </Section>
    </form>
  );
}
