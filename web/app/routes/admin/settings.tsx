import { useEffect, useState, type FormEvent } from "react";
import { FORUM_ACCESS_LEVELS, type ForumAccess } from "@shared/constants";
import { callFn } from "~/lib/api";
import { useSiteConfig } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Button, cx, Field, formatDate, Spinner, Textarea } from "~/components/ui";
import { PageHeader, Section, Toggle, useAction } from "~/components/admin/ui";
import { DrmStatusPanel } from "~/components/admin/DrmStatusPanel"; // Phase 6 — DRM

export const meta = () => privateMeta("Administration");

const ACCESS: Record<ForumAccess, { title: string; text: string }> = {
  paid: {
    title: "Membres payants (par défaut)",
    text: "Seuls les élèves ayant acheté une formation ou un abonnement lisent et écrivent. Le forum devient un avantage exclusif qui renforce la valeur de l'offre.",
  },
  registered: {
    title: "Tous les inscrits (email vérifié)",
    text: "Tout compte avec une adresse email vérifiée peut lire et écrire. Utile pour amorcer la communauté et convertir les visiteurs gratuits.",
  },
  public_read: {
    title: "Lecture publique, écriture membres",
    text: "Les discussions sont visibles de tous (et indexables par Google) ; seuls les membres payants peuvent écrire. Maximise le référencement.",
  },
};

const MAX_ANNOUNCEMENT = 280;

export default function AdminSettings() {
  const config = useSiteConfig();
  const [form, setForm] = useState<{ forumAccess: ForumAccess; maintenance: boolean; announcement: string } | null>(null);
  const { run, isPending } = useAction();

  // Initialise le formulaire une fois la configuration chargée (sans écraser une saisie en cours).
  useEffect(() => {
    if (!config.loading && !form) {
      setForm({ forumAccess: config.forumAccess, maintenance: config.maintenance, announcement: config.announcement ?? "" });
    }
  }, [config.loading, config.forumAccess, config.maintenance, config.announcement, form]);

  if (!form) return <Spinner />;

  const dirty =
    form.forumAccess !== config.forumAccess || form.maintenance !== config.maintenance || form.announcement.trim() !== (config.announcement ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(
      () =>
        callFn("adminSetSettings", {
          forumAccess: form.forumAccess,
          maintenance: form.maintenance,
          announcement: form.announcement.trim() || undefined,
        }),
      "Réglages enregistrés.",
    );
  };

  return (
    <form onSubmit={submit}>
      <PageHeader
        title="Réglages"
        description={config.updatedAt ? `Dernière modification le ${formatDate(config.updatedAt, true)}.` : "Configuration générale du site."}
        actions={
          <Button type="submit" size="sm" loading={isPending()} disabled={!dirty}>
            Enregistrer
          </Button>
        }
      />

      <div className="space-y-6">
        <Section title="Accès au forum" description="S'applique immédiatement à tous les visiteurs (règles de sécurité Firestore).">
          <div role="radiogroup" aria-label="Niveau d'accès au forum" className="grid gap-3 lg:grid-cols-3">
            {FORUM_ACCESS_LEVELS.map((level) => {
              const checked = form.forumAccess === level;
              return (
                <label
                  key={level}
                  className={cx(
                    "relative flex cursor-pointer flex-col gap-1 rounded-xl p-4 ring-1 transition",
                    checked ? "bg-brand-50 ring-2 ring-brand-500" : "ring-ink-200 hover:ring-ink-300",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="forumAccess"
                      value={level}
                      checked={checked}
                      onChange={() => setForm({ ...form, forumAccess: level })}
                      className="size-4 text-brand-600 focus:ring-brand-500"
                    />
                    <span className="font-semibold text-ink-900">{ACCESS[level].title}</span>
                  </span>
                  <span className="text-sm text-ink-600">{ACCESS[level].text}</span>
                  {config.forumAccess === level && <span className="mt-1 text-xs font-medium text-brand-700">Réglage actuel</span>}
                </label>
              );
            })}
          </div>
        </Section>

        <Section title="Annonce" description="Bandeau affiché en haut du site (laisser vide pour le masquer).">
          <Field label="Texte de l'annonce" htmlFor="announcement" hint={`${form.announcement.length}/${MAX_ANNOUNCEMENT} caractères`}>
            <Textarea
              id="announcement"
              rows={3}
              className="min-h-0"
              value={form.announcement}
              maxLength={MAX_ANNOUNCEMENT}
              onChange={(e) => setForm({ ...form, announcement: e.target.value })}
              placeholder="ex. Nouvelle formation « Contrôle de gestion » disponible !"
            />
          </Field>
        </Section>

        <Section title="Maintenance">
          <Toggle
            label="Mode maintenance"
            description="Affiche un message de maintenance aux visiteurs. Les administrateurs conservent l'accès."
            checked={form.maintenance}
            onChange={(v) => setForm({ ...form, maintenance: v })}
          />
        </Section>
        {/* Phase 6 — DRM */}
        <DrmStatusPanel />
      </div>
    </form>
  );
}
