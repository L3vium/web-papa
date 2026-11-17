import { Award, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Alert, Button, ButtonLink } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { useCertificatePointer } from "./progression";

/**
 * Attestation de fin de formation (Phase 3 — exercices). L'éligibilité affichée est indicative :
 * issueCertificate revérifie côté serveur leçons terminées et quiz réussis.
 */
export function CertificateCard({ courseId, eligible }: { courseId: string; eligible: boolean }) {
  const pointer = useCertificatePointer(courseId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issuedId, setIssuedId] = useState<string | null>(null);
  const certificateId = pointer.data?.certificateId ?? issuedId;

  async function issue() {
    setBusy(true);
    setError(null);
    try {
      const r = await callFn("issueCertificate", { courseId });
      setIssuedId(r.certificateId);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl bg-white p-5 text-sm ring-1 ring-ink-100">
      <div className="flex items-center gap-2">
        <Award className="size-5 text-gold-600" aria-hidden />
        <p className="font-semibold text-ink-900">Attestation de fin de formation</p>
      </div>
      {certificateId ? (
        <>
          <p className="mt-2 text-ink-600">Votre attestation est disponible. Elle comporte une adresse de vérification publique.</p>
          <ButtonLink to={`/attestation/${certificateId}`} target="_blank" rel="noopener" variant="secondary" size="sm" className="mt-3">
            Consulter l'attestation <ExternalLink className="size-3.5" aria-hidden />
          </ButtonLink>
        </>
      ) : eligible ? (
        <>
          <p className="mt-2 text-ink-600">Vous avez terminé l'ensemble des leçons. Vous pouvez obtenir votre attestation nominative.</p>
          <Button size="sm" className="mt-3" onClick={() => void issue()} loading={busy}>
            Obtenir mon attestation
          </Button>
        </>
      ) : (
        <p className="mt-2 text-ink-600">Disponible une fois toutes les leçons terminées et les quiz validés.</p>
      )}
      {error && (
        <Alert tone="error" className="mt-3">
          {error}
        </Alert>
      )}
    </div>
  );
}
