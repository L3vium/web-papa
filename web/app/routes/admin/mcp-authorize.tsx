/**
 * Phase 7 — Page de consentement OAuth du connecteur Claude.
 * Atteinte via /oauth/authorize → /admin/connecteur-mcp/autoriser?req=… ; le layout admin impose
 * la connexion administrateur + double authentification avant d'afficher quoi que ce soit.
 */
import { ShieldCheck, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { FnOutputs } from "@shared/api";
import { BRAND } from "@shared/brand";
import { callFn, errorMessage } from "~/lib/api";
import { privateMeta } from "~/lib/seo";
import { Alert, Button, Card, Spinner } from "~/components/ui";

export const meta = () => privateMeta("Autoriser le connecteur Claude");

type View = FnOutputs["mcpGetAuthorizationRequest"];

const TRUSTED_HOSTS = new Set(["claude.ai", "claude.com"]);
const isLoopback = (host: string) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

export default function AdminMcpAuthorize() {
  const [params] = useSearchParams();
  const requestId = params.get("req") ?? "";
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"approve" | "deny" | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(requestId)) {
      setError("Lien d'autorisation invalide. Relancez la connexion depuis Claude.");
      return;
    }
    callFn("mcpGetAuthorizationRequest", { requestId })
      .then(setView)
      .catch((err) => setError(errorMessage(err)));
  }, [requestId]);

  const decide = async (kind: "approve" | "deny") => {
    setPending(kind);
    setError(null);
    try {
      const { redirectUrl } = await callFn(kind === "approve" ? "mcpApproveAuthorization" : "mcpDenyAuthorization", { requestId });
      setDone(true);
      window.location.assign(redirectUrl);
    } catch (err) {
      setError(errorMessage(err));
      setPending(null);
    }
  };

  const expired = view ? view.expiresAt < Date.now() : false;
  const host = view?.redirectHost ?? "";
  const trusted = TRUSTED_HOSTS.has(host);

  return (
    <div className="mx-auto max-w-xl py-6">
      <Card>
        <div className="flex items-center gap-3">
          <span className="inline-flex size-10 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="font-display text-xl font-semibold text-ink-900">Autoriser le connecteur Claude</h1>
            <p className="text-sm text-ink-500">{BRAND.name} — administration</p>
          </div>
        </div>

        {error && (
          <Alert tone="error" className="mt-5">
            {error}
          </Alert>
        )}
        {!view && !error && (
          <div className="mt-6 flex justify-center">
            <Spinner />
          </div>
        )}

        {view && (
          <div className="mt-5 space-y-4 text-sm text-ink-700">
            <dl className="divide-y divide-ink-100 rounded-xl ring-1 ring-ink-100">
              <div className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-ink-500">Application (nom déclaré)</dt>
                <dd className="text-right font-medium text-ink-900">{view.clientName}</dd>
              </div>
              <div className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-ink-500">Adresse de retour</dt>
                <dd className="text-right">
                  <span className="font-mono font-semibold text-ink-900">{host}</span>
                  {trusted && <span className="block text-xs text-brand-700">Claude (Anthropic)</span>}
                  {isLoopback(host) && <span className="block text-xs text-amber-700">Votre ordinateur (MCP Inspector, Claude Code…)</span>}
                </dd>
              </div>
              <div className="flex justify-between gap-4 px-4 py-3">
                <dt className="text-ink-500">Accès demandé</dt>
                <dd className="text-right text-ink-900">Lire le catalogue et créer / modifier des brouillons</dd>
              </div>
            </dl>

            <div>
              <p className="font-medium text-ink-900">Cette application pourra :</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                <li>lister les formations et lire leur plan, leurs slides et retranscriptions ;</li>
                <li>créer des formations en brouillon, des modules et des leçons non publiées ;</li>
                <li>écrire textes, slides, scripts oraux, QCM et images de ces brouillons.</li>
              </ul>
              <p className="mt-2 font-medium text-ink-900">Elle ne pourra pas :</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                <li>publier ou dépublier quoi que ce soit, modifier une leçon publiée ;</li>
                <li>voir ou modifier les prix, les utilisateurs, les commandes ou les paiements.</li>
              </ul>
            </div>

            {!trusted && !isLoopback(host) && (
              <Alert tone="warning">
                <TriangleAlert className="mr-1 inline size-4" aria-hidden />
                L'adresse de retour n'est pas claude.ai. N'autorisez que si vous êtes à l'origine de cette connexion.
              </Alert>
            )}
            {view.firstConnection && <Alert tone="info">Première connexion de ce client. Vous pourrez la révoquer à tout moment depuis « Connecteur Claude ».</Alert>}

            {view.status !== "pending" ? (
              <Alert tone="info">Cette demande a déjà été traitée. Relancez la connexion depuis Claude si nécessaire.</Alert>
            ) : expired ? (
              <Alert tone="warning">Cette demande a expiré (10 minutes). Relancez la connexion depuis Claude.</Alert>
            ) : (
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button variant="secondary" loading={pending === "deny"} disabled={!!pending || done} onClick={() => void decide("deny")}>
                  Refuser
                </Button>
                <Button loading={pending === "approve"} disabled={!!pending || done} onClick={() => void decide("approve")}>
                  Autoriser
                </Button>
              </div>
            )}
            {done && <p className="text-center text-xs text-ink-500">Redirection vers {host}…</p>}
          </div>
        )}

        <p className="mt-6 border-t border-ink-100 pt-4 text-xs text-ink-500">
          Gérer ou révoquer les connexions : <Link to="/admin/connecteur-mcp" className="font-medium text-brand-700 hover:underline">Connecteur Claude</Link>.
        </p>
      </Card>
    </div>
  );
}
