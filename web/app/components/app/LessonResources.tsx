import { getDownloadURL, ref } from "firebase/storage";
import { Download, FileText } from "lucide-react";
import { useState } from "react";
import type { LessonContent } from "@shared/models";
import { Alert, Spinner } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { storage } from "~/lib/firebase";

/** Ressources téléchargeables (Storage resources/{courseId}/…) : URL signée obtenue au clic uniquement. */
export function LessonResources({ courseId, resources }: { courseId: string; resources: LessonContent["resources"] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!resources?.length) return null;

  async function open(path: string) {
    setError(null);
    // Défense : seules les ressources de CETTE formation sont téléchargeables.
    if (!path.startsWith(`resources/${courseId}/`) || path.includes("..")) {
      setError("Ressource invalide.");
      return;
    }
    setBusy(path);
    // Onglet ouvert pendant le clic (sinon bloqué comme pop-up après l'appel asynchrone).
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    try {
      const url = await getDownloadURL(ref(storage(), path));
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch (err) {
      tab?.close();
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="ressources" className="rounded-2xl bg-white p-5 ring-1 ring-ink-100 sm:p-6">
      <h2 id="ressources" className="font-semibold text-ink-900">
        Ressources
      </h2>
      <ul className="mt-3 divide-y divide-ink-100">
        {resources.map((r) => (
          <li key={r.path}>
            <button
              type="button"
              onClick={() => open(r.path)}
              disabled={busy !== null}
              className="flex w-full items-center gap-3 py-3 text-left text-sm hover:text-brand-700 disabled:opacity-60"
            >
              <FileText className="size-5 shrink-0 text-ink-400" aria-hidden />
              <span className="flex-1 font-medium">{r.name}</span>
              {busy === r.path ? <Spinner className="size-4" /> : <Download className="size-4 text-ink-400" aria-hidden />}
              <span className="sr-only">Télécharger</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <Alert tone="error" className="mt-3">{error}</Alert>}
    </section>
  );
}
