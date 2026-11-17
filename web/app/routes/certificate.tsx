/**
 * Attestation de fin de formation — page publique de vérification (Phase 3 — exercices).
 * /attestation/:id — non indexée ; mise en page A4 paysage pour « Imprimer / Enregistrer en PDF ».
 * Le document certificates/{id} est lisible unitairement par tous (règles : get public, pas de list).
 */
import { BadgeCheck, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { BRAND } from "@shared/brand";
import { phase3Paths, type Certificate } from "@shared/models";
import { isValidId } from "~/components/app/data";
import { LogoMark } from "~/components/marketing/Logo";
import { Button, Spinner } from "~/components/ui";
import { useDocument } from "~/lib/firestore-hooks";
import { absoluteUrl, privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Attestation de formation");

const PRINT_CSS = `@page { size: A4 landscape; margin: 0; }
@media print { html, body { background: #fff !important; } }`;

function formatHours(sec: number) {
  const m = Math.round(sec / 60);
  const h = Math.floor(m / 60);
  return h ? `${h} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}` : `${m} min`;
}

export default function CertificatePage() {
  const params = useParams();
  const id = isValidId(params.id) ? params.id : null;
  const cert = useDocument<Certificate>(id ? phase3Paths.certificate(id) : null);
  const verifyUrl = id ? absoluteUrl(`/attestation/${id}`) : "";
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (!cert.data || !verifyUrl) return;
    let cancelled = false;
    void import("qrcode").then(({ default: QRCode }) =>
      QRCode.toDataURL(verifyUrl, { margin: 0, width: 240, errorCorrectionLevel: "M", color: { dark: "#0d1e31", light: "#ffffff" } }).then((u) => !cancelled && setQr(u)),
    );
    return () => {
      cancelled = true;
    };
  }, [cert.data, verifyUrl]);

  if (cert.loading)
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Spinner />
      </main>
    );

  if (!id || !cert.data)
    return (
      <main className="container-page flex min-h-[70vh] flex-col items-center justify-center gap-3 py-24 text-center">
        <h1 className="font-display text-3xl font-semibold text-ink-900">Attestation introuvable</h1>
        <p className="max-w-md text-ink-600">Ce numéro ne correspond à aucune attestation délivrée par {BRAND.name}. Vérifiez l'adresse saisie.</p>
        <Link to="/" className="mt-2 font-semibold text-brand-700 hover:underline">
          Retour à l'accueil
        </Link>
      </main>
    );

  const c = cert.data;
  const issued = c.issuedAt?.toDate?.();
  const issuedLabel = issued ? issued.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "—";

  return (
    <main className="min-h-screen bg-ink-50 py-8 print:bg-white print:py-0">
      <style>{PRINT_CSS}</style>
      <div className="container-page max-w-5xl space-y-5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-2 text-ink-900">
            <LogoMark className="size-7" />
            <span className="font-display font-semibold">{BRAND.name}</span>
          </Link>
          <Button variant="dark" size="sm" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden /> Imprimer / Enregistrer en PDF
          </Button>
        </div>
        <div role="status" className="flex items-start gap-3 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900 ring-1 ring-brand-200">
          <BadgeCheck className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
          <p>
            <strong>Attestation authentique.</strong> Délivrée par {BRAND.name} le {issuedLabel} à {c.displayName}, sous le numéro <span className="font-mono">{id}</span>.
          </p>
        </div>
      </div>

      <article
        aria-label="Attestation de fin de formation"
        className="mx-auto mt-6 aspect-[297/210] w-full max-w-5xl bg-white p-[3%] shadow-lg ring-1 ring-ink-100 print:mt-0 print:h-[210mm] print:w-[297mm] print:max-w-none print:p-[10mm] print:shadow-none print:ring-0"
      >
        <div className="flex h-full flex-col border-[3px] border-double border-ink-800 px-[6%] py-[4%] text-center">
          <div className="flex items-center justify-center gap-2 text-ink-900">
            <LogoMark className="size-8" />
            <span className="font-display text-lg font-semibold tracking-tight">{BRAND.name}</span>
          </div>
          <p className="mt-[3%] text-xs font-semibold tracking-[0.3em] text-gold-600 uppercase">Attestation de fin de formation</p>
          <p className="mt-[3%] text-sm text-ink-600 sm:text-base">Nous attestons que</p>
          <p className="mt-2 font-display text-3xl font-semibold text-ink-950 sm:text-5xl">{c.displayName}</p>
          <p className="mt-[2.5%] text-sm text-ink-600 sm:text-base">a suivi l'intégralité de la formation et validé ses évaluations :</p>
          <p className="mx-auto mt-2 max-w-3xl font-display text-xl font-semibold text-ink-900 sm:text-3xl">{c.courseTitle}</p>
          {c.durationSec > 0 && <p className="mt-2 text-sm text-ink-600">Durée de la formation : {formatHours(c.durationSec)}</p>}

          <div className="mt-auto flex items-end justify-between gap-6 pt-6 text-left text-[11px] text-ink-600 sm:text-xs">
            <div className="space-y-1">
              <p>
                Délivrée le <strong className="text-ink-900">{issuedLabel}</strong>
              </p>
              <p>
                N° d'attestation : <span className="font-mono text-ink-900">{id}</span>
              </p>
              <p>
                Vérification : <span className="font-mono break-all text-ink-900">{verifyUrl}</span>
              </p>
            </div>
            <div className="text-right">
              {qr && <img src={qr} alt={`Code QR de vérification : ${verifyUrl}`} className="ml-auto size-20 sm:size-24" />}
              <p className="mt-1 font-display text-sm font-semibold text-ink-900">{BRAND.legalName}</p>
            </div>
          </div>
        </div>
      </article>
    </main>
  );
}
