/**
 * Phase 7 — Connecteur Claude (MCP) : mode d'emploi, connexions actives et clients enregistrés.
 * Les données (collections mcp*, serveur uniquement) passent par les callables mcpListConnections / mcpRevoke*.
 */
import { Check, Copy, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { FnOutputs } from "@shared/api";
import { MCP_ROUTES, MCP_TTL } from "@shared/mcp";
import { callFn } from "~/lib/api";
import { privateMeta } from "~/lib/seo";
import { Alert, Badge, Button, EmptyState, formatDate, Spinner, timeAgo } from "~/components/ui";
import { PageHeader, Section, table, useAction, useConfirm, useToast } from "~/components/admin/ui";

export const meta = () => privateMeta("Administration");

type Data = FnOutputs["mcpListConnections"];

const REVOKE_REASONS: Record<string, string> = {
  admin: "révoquée par un administrateur",
  admin_client: "client supprimé",
  admin_revoked: "compte n'étant plus administrateur",
  client_revocation: "déconnectée depuis Claude",
  reuse_detected: "réutilisation d'un jeton détectée",
  code_reuse: "code d'autorisation rejoué",
};

const at = (ms: number | null) => (ms ? new Date(ms) : null);

export default function AdminMcp() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<unknown>(null);
  const { run, isPending } = useAction();
  const confirm = useConfirm();
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      setData(await callFn("mcpListConnections", {}));
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (error) toast.error(error);
  }, [error, toast]);

  const endpoint = data?.endpointUrl ?? (typeof window !== "undefined" ? `${window.location.origin}${MCP_ROUTES.endpoint}` : MCP_ROUTES.endpoint);
  const activeGrants = data?.grants.filter((g) => g.active) ?? [];
  const pastGrants = data?.grants.filter((g) => !g.active) ?? [];

  const revokeGrant = async (grantId: string, name: string) => {
    const ok = await confirm({
      title: "Révoquer cette connexion ?",
      message: `« ${name} » perdra immédiatement l'accès. Il faudra reconnecter le connecteur depuis Claude pour l'utiliser à nouveau.`,
      confirmLabel: "Révoquer",
    });
    if (!ok) return;
    await run(() => callFn("mcpRevokeConnection", { grantId }), "Connexion révoquée.", `grant-${grantId}`);
    await load();
  };

  const revokeClient = async (clientId: string, name: string) => {
    const ok = await confirm({
      title: "Supprimer ce client ?",
      message: `Toutes les connexions de « ${name} » seront révoquées et le client devra se réenregistrer.`,
      confirmLabel: "Supprimer",
    });
    if (!ok) return;
    await run(() => callFn("mcpRevokeClient", { clientId }), "Client supprimé.", `client-${clientId}`);
    await load();
  };

  return (
    <div>
      <PageHeader
        title="Connecteur Claude"
        description="Permet à Claude (claude.ai) de transformer un support de cours en brouillons de leçons, scripts, slides et QCM."
        actions={
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw className="size-4" aria-hidden />
            Actualiser
          </Button>
        }
      />

      <div className="space-y-6">
        <Section title="Installation dans Claude" description="Une seule fois, depuis votre compte claude.ai (offre permettant les connecteurs personnalisés).">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-700">
            <li>
              Dans claude.ai, ouvrez <strong>Paramètres → Connecteurs</strong> puis <strong>Ajouter un connecteur personnalisé</strong>.
            </li>
            <li>
              Donnez-lui un nom (ex. « Formations ») et collez l'URL du serveur :
              <CopyField value={endpoint} />
            </li>
            <li>
              Cliquez sur <strong>Se connecter</strong> : Claude ouvre ce site, vous vous connectez (double authentification), vérifiez que l'adresse de retour est
              bien <strong>claude.ai</strong> puis cliquez sur <strong>Autoriser</strong>.
            </li>
            <li>
              Dans une conversation, activez le connecteur, joignez votre PDF et choisissez le prompt <strong>« Créer un cours depuis un document »</strong> (ou
              demandez simplement « transforme ce cours en formation »).
            </li>
            <li>Relisez les brouillons dans l'éditeur de formation, enregistrez la vidéo si besoin, puis publiez vous-même.</li>
          </ol>
          <Alert tone="info" className="mt-4">
            Le connecteur n'écrit que des <strong>brouillons</strong> (formations au statut brouillon, leçons non publiées). Il ne publie jamais, et n'a accès ni
            aux prix, ni aux utilisateurs, ni aux commandes. Chaque action est inscrite au journal (« mcp.… »).
          </Alert>
        </Section>

        <Section
          title="Connexions actives"
          description={`Jeton d'accès valable ${MCP_TTL.accessTokenSec / 60} min, renouvelé automatiquement pendant ${MCP_TTL.refreshTokenSec / 86400} jours d'inactivité maximum.`}
        >
          {!data ? (
            <Spinner />
          ) : activeGrants.length === 0 ? (
            <EmptyState title="Aucune connexion active" description="Ajoutez le connecteur dans claude.ai pour commencer." />
          ) : (
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>Client</th>
                    <th className={table.th}>Autorisé par</th>
                    <th className={table.th}>Créée</th>
                    <th className={table.th}>Dernière utilisation</th>
                    <th className={table.th}>Expire</th>
                    <th className={table.th}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeGrants.map((g) => (
                    <tr key={g.grantId}>
                      <td className={table.td}>
                        <span className="font-medium text-ink-900">{g.clientName}</span>
                        <span className="block text-xs text-ink-500">retour : {g.redirectHost}</span>
                      </td>
                      <td className={table.td}>{g.email ?? g.uid}</td>
                      <td className={table.td}>{formatDate(at(g.createdAt), true)}</td>
                      <td className={table.td}>{timeAgo(at(g.lastUsedAt)) || "—"}</td>
                      <td className={table.td}>{formatDate(at(g.expiresAt))}</td>
                      <td className={`${table.td} text-right`}>
                        <Button variant="secondary" size="sm" loading={isPending(`grant-${g.grantId}`)} onClick={() => void revokeGrant(g.grantId, g.clientName)}>
                          Révoquer
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section title="Clients enregistrés" description="Applications ayant demandé à se connecter (enregistrement dynamique OAuth). Un client jamais autorisé expire au bout de 30 jours.">
          {!data ? (
            <Spinner />
          ) : data.clients.length === 0 ? (
            <EmptyState title="Aucun client enregistré" />
          ) : (
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>Nom déclaré</th>
                    <th className={table.th}>Adresse(s) de retour</th>
                    <th className={table.th}>Enregistré</th>
                    <th className={table.th}>Dernière utilisation</th>
                    <th className={table.th}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.clients.map((c) => (
                    <tr key={c.clientId}>
                      <td className={table.td}>
                        <span className="font-medium text-ink-900">{c.clientName}</span>
                        <span className="block font-mono text-xs text-ink-400">{c.clientId}</span>
                      </td>
                      <td className={table.td}>{c.redirectHosts.join(", ")}</td>
                      <td className={table.td}>{formatDate(at(c.createdAt), true)}</td>
                      <td className={table.td}>{c.lastUsedAt ? timeAgo(at(c.lastUsedAt)) : <Badge>jamais autorisé</Badge>}</td>
                      <td className={`${table.td} text-right`}>
                        <Button variant="ghost" size="sm" loading={isPending(`client-${c.clientId}`)} onClick={() => void revokeClient(c.clientId, c.clientName)}>
                          Supprimer
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {pastGrants.length > 0 && (
          <Section title="Connexions terminées" description="Historique récent (révoquées ou expirées).">
            <ul className="divide-y divide-ink-50 text-sm">
              {pastGrants.map((g) => (
                <li key={g.grantId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="font-medium text-ink-900">{g.clientName}</span> <span className="text-ink-500">({g.redirectHost})</span>
                  </span>
                  <span className="text-xs text-ink-500">
                    {g.revokedAt
                      ? `Révoquée ${timeAgo(at(g.revokedAt))}${g.revokedReason ? ` — ${REVOKE_REASONS[g.revokedReason] ?? g.revokedReason}` : ""}`
                      : `Expirée le ${formatDate(at(g.expiresAt))}`}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
}

function CopyField({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* presse-papiers indisponible : l'URL reste sélectionnable */
    }
  };
  return (
    <span className="mt-2 flex max-w-xl items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-lg bg-ink-50 px-3 py-2 font-mono text-sm text-ink-900 ring-1 ring-inset ring-ink-200 select-all">{value}</code>
      <Button variant="secondary" size="sm" onClick={() => void copy()} aria-label="Copier l'URL du serveur">
        {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        {copied ? "Copié" : "Copier"}
      </Button>
    </span>
  );
}
