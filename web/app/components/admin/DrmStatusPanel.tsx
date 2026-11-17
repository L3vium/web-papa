/**
 * Phase 6 — DRM : état de la configuration DRM (lecture seule, via adminDrmStatus).
 * La configuration se fait dans functions/.env + Secret Manager (voir docs/VIDEO_PIPELINE.md « DRM (Phase 6) »).
 */
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { DrmStatus } from "@shared/drm";
import { callFn, errorMessage } from "~/lib/api";
import { Alert, Badge, Button, Spinner } from "~/components/ui";
import { Section } from "./ui";

const yesNo = (v: boolean) => (v ? "Oui" : "Non");

export function DrmStatusPanel() {
  const [status, setStatus] = useState<DrmStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStatus(await callFn("adminDrmStatus", {}));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const off = status?.provider === "none";
  return (
    <Section
      title="DRM (écran noir à l'enregistrement)"
      description="Lecture seule. Se configure dans functions/.env et Secret Manager, puis redéploiement des fonctions."
      actions={
        <Button type="button" size="sm" variant="ghost" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="size-4" aria-hidden /> Actualiser
        </Button>
      }
    >
      {loading && !status ? (
        <Spinner />
      ) : error ? (
        <Alert tone="error">{error}</Alert>
      ) : status ? (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-ink-900">Fournisseur : {status.providerLabel}</span>
            {off ? (
              <Badge>Désactivé — HLS AES-128</Badge>
            ) : status.licensingReady && status.packagingReady ? (
              <Badge tone="brand">Actif</Badge>
            ) : (
              <Badge tone="red">Configuration incomplète</Badge>
            )}
          </div>
          {off ? (
            <p className="text-ink-600">
              Aucun fournisseur choisi (DRM_PROVIDER=none) : les vidéos restent en HLS chiffré AES-128 avec filigrane. Pour activer le DRM,
              suivez la section « DRM (Phase 6) » de docs/VIDEO_PIPELINE.md.
            </p>
          ) : (
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <div>
                <dt className="text-ink-500">Émission des licences</dt>
                <dd className="font-medium">{status.licensingReady ? "Prête" : "Non prête"}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Encodage CMAF chiffré</dt>
                <dd className="font-medium">{status.packagingReady ? "Prêt" : "Non prêt"}</dd>
              </div>
              <div>
                <dt className="text-ink-500">DRM matériel exigé</dt>
                <dd className="font-medium">{yesNo(status.requireHardware)}</dd>
              </div>
              <div>
                <dt className="text-ink-500">HDCP exigé</dt>
                <dd className="font-medium">{yesNo(status.requireHdcp)}</dd>
              </div>
              <div>
                <dt className="text-ink-500">Shaka Packager</dt>
                <dd className="font-medium">
                  {status.packager.found ? `Trouvé (${status.packager.source === "param" ? "SHAKA_PACKAGER_PATH" : "paquet npm"})` : "Introuvable"}
                </dd>
              </div>
              <div>
                <dt className="text-ink-500">Hôtes de licences (CSP connect-src)</dt>
                <dd className="font-mono text-xs">{status.licenseHosts.join(" ") || "—"}</dd>
              </div>
            </dl>
          )}
          {status.missing.length > 0 && (
            <Alert tone="warning">
              <p className="font-medium">À compléter :</p>
              <ul className="mt-1 list-disc pl-5">
                {status.missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </Alert>
          )}
          <p className="text-ink-600">
            Vidéos prêtes : {status.videos.drm} en DRM, {status.videos.aes128} en AES-128.
            {status.videos.aes128 > 0 && !off && " Réencodez-les depuis la page Vidéos (bouton bouclier) pour les passer en DRM."}
          </p>
        </div>
      ) : null}
    </Section>
  );
}
