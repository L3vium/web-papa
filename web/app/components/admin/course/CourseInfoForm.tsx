import { deleteField, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { useState, type FormEvent } from "react";
import { METIERS } from "@shared/catalog";
import { COURSE_DOMAINS, COURSE_STATUSES, paths, type Course, type CourseDomain, type CourseLevel, type CourseStatus } from "@shared/models";
import { db } from "~/lib/firebase";
import type { WithId } from "~/lib/firestore-hooks";
import { Button, Field, Input, Select, Textarea } from "~/components/ui";
import { Section, Toggle, useAction } from "~/components/admin/ui";
import { COURSE_DOMAIN_LABELS, COURSE_STATUS_LABELS, LEVEL_LABELS } from "./labels";

export function CourseInfoForm({ course }: { course: WithId<Course> }) {
  const [form, setForm] = useState({
    title: course.title ?? "",
    subtitle: course.subtitle ?? "",
    description: course.description ?? "",
    metier: course.metier ?? "",
    level: course.level ?? "debutant",
    coverUrl: course.coverUrl ?? "",
    status: (course.status ?? "draft") as CourseStatus,
    domain: (course.domain ?? "") as CourseDomain | "",
    competencies: (course.competencies ?? []).join(", "),
    order: String(course.order ?? 0),
    // Phase 3 — exercices
    sequential: course.sequential === true,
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
    const competencies = [...new Set(form.competencies.split(",").map((c) => c.trim()).filter(Boolean))];
    if (competencies.length > 12 || competencies.some((c) => c.length > 40)) errs.competencies = "12 compétences maximum, 40 caractères chacune.";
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
          status: form.status,
          domain: form.domain || deleteField(),
          competencies,
          order,
          sequential: form.sequential, // Phase 3 — exercices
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
          <Field label="Pôle" htmlFor="c-domain" hint="Rattache la formation à une page pilier du catalogue.">
            <Select id="c-domain" value={form.domain} onChange={(e) => set("domain", e.target.value as CourseDomain | "")}>
              <option value="">—</option>
              {COURSE_DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {COURSE_DOMAIN_LABELS[d]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Compétences évaluées" htmlFor="c-comp" error={errors.competencies} hint="Séparées par des virgules, ex. : LCB-FT, Sanctions, KYC.">
            <Input id="c-comp" value={form.competencies} onChange={(e) => set("competencies", e.target.value)} />
          </Field>
          <Field label="Statut" htmlFor="c-status" hint={`${COURSE_STATUS_LABELS[form.status].hint} Les leçons doivent aussi être publiées individuellement.`}>
            <Select id="c-status" value={form.status} onChange={(e) => set("status", e.target.value as CourseStatus)}>
              {COURSE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {COURSE_STATUS_LABELS[st].label}
                </option>
              ))}
            </Select>
          </Field>
          {/* Phase 3 — exercices */}
          <div className="md:col-span-2">
            <Toggle
              label="Parcours séquentiel"
              description="Chaque module n'est accessible qu'une fois toutes les leçons du module précédent terminées."
              checked={form.sequential}
              onChange={(v) => set("sequential", v)}
            />
          </div>
        </div>
      </Section>
    </form>
  );
}
