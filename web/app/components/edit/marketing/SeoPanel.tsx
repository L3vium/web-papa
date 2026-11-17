/**
 * Édition marketing : panneau « SEO » (titre et description de la page) avec compteurs de longueur et aperçu
 * du résultat Google (chargé à la demande, admin uniquement).
 */
import { Check, RotateCcw } from "lucide-react";
import { useId, useState } from "react";
import { BRAND } from "@shared/brand";
import { MARKETING_LIMITS, SEO_RECOMMENDED } from "@shared/marketing";
import { Modal, useToast } from "~/components/admin/ui";
import { Button, cx, Input, Spinner, Textarea } from "~/components/ui";
import { absoluteUrl, seoFullTitle } from "~/lib/seo";

/** État du compteur : ok, au-delà de la longueur conseillée (tronqué par Google), ou à la limite. */
export function lengthTone(n: number, recommended: number, max: number): "ok" | "long" | "max" {
  if (n >= max) return "max";
  return n > recommended ? "long" : "ok";
}

/** Fil d'URL façon Google : « exemple.fr › formations › slug ». */
export function serpBreadcrumb(path: string): string {
  const host = new URL(absoluteUrl("/")).host;
  return [host, ...path.split("/").filter(Boolean)].join(" › ");
}

function Counter({ id, n, recommended, max }: { id: string; n: number; recommended: number; max: number }) {
  const tone = lengthTone(n, recommended, max);
  return (
    <p id={id} aria-live="polite" className={cx("mt-1 text-xs tabular-nums", tone === "ok" ? "text-ink-500" : tone === "long" ? "text-amber-700" : "text-red-700")}>
      {n} caractères · {recommended} conseillés, {max} au maximum
      {tone === "long" && " — risque d'être tronqué dans Google"}
    </p>
  );
}

export function SeoPanel({
  path,
  title: initialTitle,
  description: initialDescription,
  onSave,
  onClose,
}: {
  path: string;
  title: string;
  description: string;
  /** Chaîne vide = version par défaut. */
  onSave: (title: string, description: string) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const id = useId();

  const save = async (t: string, d: string) => {
    setSaving(true);
    try {
      await onSave(t.trim(), d.trim());
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(false);
    }
  };

  const shownTitle = seoFullTitle(title.trim() || initialTitle);
  const shownDescription = description.trim() || initialDescription;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Référencement (SEO)"
      description="Titre et description affichés par Google pour cette page. Le nom du site est ajouté au titre quand la place le permet."
      footer={
        <>
          <Button variant="ghost" size="sm" className="mr-auto" onClick={() => void save("", "")} disabled={saving} title="Supprime la version modifiée : le titre et la description par défaut s'appliquent à nouveau">
            <RotateCcw className="size-4" aria-hidden /> Version par défaut
          </Button>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Annuler
          </Button>
          <Button size="sm" onClick={() => void save(title, description)} disabled={saving || !title.trim() || !description.trim()}>
            {saving ? <Spinner className="size-4" /> : <Check className="size-4" aria-hidden />} Enregistrer le brouillon
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <label htmlFor={`${id}-t`} className="text-sm font-medium text-ink-900">
            Titre de la page
          </label>
          <Input
            id={`${id}-t`}
            className="mt-1"
            value={title}
            maxLength={MARKETING_LIMITS.metaTitle}
            aria-describedby={`${id}-tc`}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Counter id={`${id}-tc`} n={title.length} recommended={SEO_RECOMMENDED.title} max={MARKETING_LIMITS.metaTitle} />
        </div>
        <div>
          <label htmlFor={`${id}-d`} className="text-sm font-medium text-ink-900">
            Description
          </label>
          <Textarea
            id={`${id}-d`}
            className="mt-1"
            rows={3}
            value={description}
            maxLength={MARKETING_LIMITS.metaDescription}
            aria-describedby={`${id}-dc`}
            onChange={(e) => setDescription(e.target.value.replace(/\s*\n\s*/g, " "))}
          />
          <Counter id={`${id}-dc`} n={description.length} recommended={SEO_RECOMMENDED.description} max={MARKETING_LIMITS.metaDescription} />
        </div>

        <figure>
          <figcaption className="text-xs font-semibold uppercase tracking-wide text-ink-500">Aperçu dans Google</figcaption>
          <div className="mt-2 rounded-xl bg-white p-4 [font-family:Arial,sans-serif] ring-1 ring-ink-200">
            <div className="flex items-center gap-3">
              <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink-100 text-xs font-bold text-ink-700">
                {BRAND.name.slice(0, 1)}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm text-[#202124]">{BRAND.name}</span>
                <span className="block truncate text-xs text-[#4d5156]">{serpBreadcrumb(path)}</span>
              </span>
            </div>
            {/* Largeurs proches de celles de Google (≈ 600 px) : la troncature visible est réaliste. */}
            <p className="mt-2 max-w-[600px] truncate text-xl leading-snug text-[#1a0dab]">{shownTitle}</p>
            <p className="mt-1 line-clamp-2 max-w-[600px] text-sm leading-relaxed text-[#4d5156]">{shownDescription}</p>
          </div>
        </figure>
      </div>
    </Modal>
  );
}
