import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { Ban, ExternalLink, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { ALL_ACCESS_ENTITLEMENT } from "@shared/constants";
import { paths, type Course, type Entitlement, type ForumThread, type Order, type PublicProfile, type UserDoc } from "@shared/models";
import { callFn, errorMessage } from "~/lib/api";
import { useAuth } from "~/lib/auth";
import { db } from "~/lib/firebase";
import { useDocument, useQuery, type WithId } from "~/lib/firestore-hooks";
import { privateMeta } from "~/lib/seo";
import { Alert, Badge, Button, ButtonLink, EmptyState, Field, formatDate, formatEur, Input, Select, Spinner, timeAgo } from "~/components/ui";
import { PageHeader, Section, table, Toggle, useAction, useConfirm } from "~/components/admin/ui";
import { UserBadges } from "~/components/admin/UserBadges";

export const meta = () => privateMeta("Administration");

export default function AdminUser() {
  const { uid = "" } = useParams();
  const { user: me } = useAuth();
  const user = useDocument<UserDoc>(paths.user(uid));
  const profile = useDocument<PublicProfile>(paths.profile(uid));

  if (user.loading) return <Spinner />;
  if (user.error) return <Alert tone="error">{errorMessage(user.error)}</Alert>;
  if (!user.data)
    return <EmptyState title="Utilisateur introuvable" action={<ButtonLink to="/admin/utilisateurs" variant="secondary">Retour à la liste</ButtonLink>} />;

  const u = user.data;
  const isSelf = me?.uid === uid;

  return (
    <>
      <PageHeader
        back={{ to: "/admin/utilisateurs", label: "Utilisateurs" }}
        title={u.displayName || u.email}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{u.email}</span>
            <span className="font-mono text-xs text-ink-400">{uid}</span>
            <span>Inscrit le {formatDate(u.createdAt)}</span>
            <UserBadges user={u} />
          </span>
        }
      />

      {isSelf && <Alert tone="info" className="mb-6">C'est votre propre compte : certaines actions (retrait du rôle admin, bannissement) sont désactivées.</Alert>}

      <div className="grid gap-6 xl:grid-cols-2">
        <AccessSection uid={uid} />
        <div className="space-y-6">
          <RolesSection uid={uid} user={u} isSelf={isSelf} />
          <BanSection uid={uid} user={u} isSelf={isSelf} />
        </div>
        <OrdersSection uid={uid} />
        <ForumSection uid={uid} profile={profile.data} />
      </div>
    </>
  );
}

/* ───────────── Accès ───────────── */

function AccessSection({ uid }: { uid: string }) {
  const entitlements = useQuery<Entitlement>(() => collection(db(), paths.entitlements(uid)), [uid]);
  const courses = useQuery<Course>(() => query(collection(db(), paths.courses()), orderBy("order")), []);
  const [grantId, setGrantId] = useState("");
  const { run, isPending } = useAction();
  const confirm = useConfirm();

  const label = (id: string) => (id === ALL_ACCESS_ENTITLEMENT ? "Accès total" : courses.data.find((c) => c.id === id)?.title ?? id);
  const activeIds = new Set(entitlements.data.filter((e) => e.active).map((e) => e.id));

  const setAccess = async (entitlementId: string, active: boolean) => {
    if (!active) {
      const ok = await confirm({
        title: `Retirer « ${label(entitlementId)} » ?`,
        message: "L'utilisateur perdra immédiatement l'accès à ce contenu. Aucun remboursement n'est effectué automatiquement.",
        confirmLabel: "Retirer l'accès",
      });
      if (!ok) return;
    }
    await run(
      () => callFn("adminGrantAccess", { uid, entitlementId, active }),
      active ? "Accès accordé." : "Accès retiré.",
      `${entitlementId}-${active}`,
    );
    if (active) setGrantId("");
  };

  return (
    <Section title="Accès aux formations" description="Achats Stripe et accès offerts manuellement.">
      {entitlements.loading ? (
        <Spinner />
      ) : entitlements.data.length === 0 ? (
        <p className="text-sm text-ink-500">Aucun accès.</p>
      ) : (
        <ul className="-my-2 divide-y divide-ink-50">
          {entitlements.data.map((e) => {
            const stripeManagedAll = e.id === ALL_ACCESS_ENTITLEMENT && e.source === "stripe" && e.active;
            return (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-medium text-ink-900">{label(e.id)}</p>
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
                    <Badge tone={e.active ? "brand" : "neutral"}>{e.active ? "Actif" : "Inactif"}</Badge>
                    <span>{e.source === "stripe" ? "Stripe" : "Offert (admin)"}</span>
                    {e.status && <span>· {e.status}</span>}
                    {e.currentPeriodEnd && <span>· jusqu'au {formatDate(e.currentPeriodEnd)}</span>}
                    {e.cancelAtPeriodEnd && <span>· résiliation programmée</span>}
                  </p>
                </div>
                {stripeManagedAll ? (
                  <span className="text-xs text-ink-500">Géré par Stripe</span>
                ) : e.active ? (
                  <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" loading={isPending(`${e.id}-false`)} onClick={() => setAccess(e.id, false)}>
                    Retirer
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" loading={isPending(`${e.id}-true`)} onClick={() => setAccess(e.id, true)}>
                    Réactiver
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <form
        className="mt-5 flex flex-col gap-2 border-t border-ink-100 pt-4 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (grantId) void setAccess(grantId, true);
        }}
      >
        <div className="flex-1">
          <Field label="Offrir un accès" htmlFor="grant-select">
            <Select id="grant-select" value={grantId} onChange={(e) => setGrantId(e.target.value)}>
              <option value="">— Choisir —</option>
              {!activeIds.has(ALL_ACCESS_ENTITLEMENT) && <option value={ALL_ACCESS_ENTITLEMENT}>Accès total (toutes les formations)</option>}
              {courses.data
                .filter((c) => !activeIds.has(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" disabled={!grantId} loading={isPending(`${grantId}-true`)}>
          Accorder
        </Button>
      </form>
    </Section>
  );
}

/* ───────────── Rôles ───────────── */

function RolesSection({ uid, user, isSelf }: { uid: string; user: UserDoc; isSelf: boolean }) {
  const { run, pending } = useAction();
  const confirm = useConfirm();

  const setRole = async (role: "admin" | "moderator", enabled: boolean) => {
    const names = { admin: "administrateur", moderator: "modérateur" };
    const ok = await confirm({
      title: enabled ? `Nommer ${names[role]} ?` : `Retirer le rôle ${names[role]} ?`,
      message:
        role === "admin" && enabled
          ? "Un administrateur a un contrôle total sur la plateforme (contenus, tarifs, utilisateurs). La double authentification lui sera demandée."
          : enabled
            ? "Le modérateur pourra masquer des messages, verrouiller des discussions et traiter les signalements."
            : "Ses sessions seront révoquées : le changement prend effet immédiatement.",
      confirmLabel: enabled ? "Confirmer" : "Retirer le rôle",
      tone: enabled ? "primary" : "danger",
    });
    if (ok) await run(() => callFn("adminSetRole", { uid, role, enabled }), "Rôle mis à jour.", role);
  };

  return (
    <Section title="Rôles" description={<span className="inline-flex items-center gap-1"><ShieldCheck className="size-3.5" aria-hidden /> Appliqués via les droits du compte (custom claims).</span>}>
      <div className="space-y-4">
        <Toggle
          label="Administrateur"
          description={isSelf ? "Vous ne pouvez pas retirer votre propre rôle." : "Accès complet à l'administration (MFA obligatoire)."}
          checked={!!user.roles?.admin}
          disabled={(isSelf && !!user.roles?.admin) || !!pending}
          onChange={(v) => setRole("admin", v)}
        />
        <Toggle
          label="Modérateur"
          description="Modération du forum et traitement des signalements."
          checked={!!user.roles?.moderator}
          disabled={!!pending}
          onChange={(v) => setRole("moderator", v)}
        />
      </div>
    </Section>
  );
}

/* ───────────── Bannissement ───────────── */

function BanSection({ uid, user, isSelf }: { uid: string; user: UserDoc; isSelf: boolean }) {
  const [days, setDays] = useState("");
  const { run, isPending } = useAction();
  const confirm = useConfirm();
  const isAdmin = !!user.roles?.admin;

  const ban = async () => {
    const n = days.trim() ? Number(days) : undefined;
    if (n !== undefined && (!Number.isInteger(n) || n < 1 || n > 3650)) {
      await confirm({ title: "Durée invalide", message: "Indiquez un nombre de jours entre 1 et 3650, ou laissez vide pour un bannissement définitif.", confirmLabel: "Compris", tone: "primary" });
      return;
    }
    const ok = await confirm({
      title: n ? `Bannir pendant ${n} jour${n > 1 ? "s" : ""} ?` : "Bannir définitivement ?",
      message: "L'utilisateur sera déconnecté de tous ses appareils et ne pourra plus accéder aux formations ni au forum.",
      confirmLabel: "Bannir",
    });
    if (ok) {
      await run(() => callFn("adminBanUser", { uid, banned: true, ...(n ? { days: n } : {}) }), "Utilisateur banni.", "ban");
      setDays("");
    }
  };

  const unban = async () => {
    if (await confirm({ title: "Lever le bannissement ?", confirmLabel: "Lever le bannissement", tone: "primary" })) {
      await run(() => callFn("adminBanUser", { uid, banned: false }), "Bannissement levé.", "unban");
    }
  };

  return (
    <Section title="Bannissement">
      {user.banned ? (
        <div className="space-y-3">
          <Alert tone="error">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Ban className="size-4" aria-hidden /> Compte suspendu
            </span>{" "}
            {user.bannedUntil ? `jusqu'au ${formatDate(user.bannedUntil, true)} (levée automatique).` : "définitivement."}
          </Alert>
          <Button variant="secondary" size="sm" onClick={unban} loading={isPending("unban")}>
            Lever le bannissement
          </Button>
        </div>
      ) : isSelf || isAdmin ? (
        <p className="text-sm text-ink-500">{isSelf ? "Vous ne pouvez pas vous bannir vous-même." : "Un administrateur ne peut pas être banni : retirez-lui d'abord ce rôle."}</p>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="sm:w-48">
            <Field label="Durée (jours)" htmlFor="ban-days" hint="Vide = définitif.">
              <Input id="ban-days" type="number" min={1} max={3650} step={1} value={days} onChange={(e) => setDays(e.target.value)} placeholder="ex. 7" />
            </Field>
          </div>
          <Button variant="danger" onClick={ban} loading={isPending("ban")} className="sm:mb-5">
            Bannir
          </Button>
        </div>
      )}
    </Section>
  );
}

/* ───────────── Commandes ───────────── */

function OrdersSection({ uid }: { uid: string }) {
  const orders = useQuery<Order>(() => query(collection(db(), paths.orders()), where("uid", "==", uid), orderBy("createdAt", "desc"), limit(50)), [uid]);
  return (
    <Section title="Commandes">
      {orders.loading ? (
        <Spinner />
      ) : orders.error ? (
        <Alert tone="error">{errorMessage(orders.error)}</Alert>
      ) : orders.data.length === 0 ? (
        <p className="text-sm text-ink-500">Aucune commande.</p>
      ) : (
        <div className={table.wrap}>
          <table className={`${table.table} min-w-0`}>
            <thead>
              <tr>
                <th className={table.th}>Date</th>
                <th className={table.th}>Produit</th>
                <th className={`${table.th} text-right`}>Montant</th>
                <th className={table.th}>Statut</th>
              </tr>
            </thead>
            <tbody>
              {orders.data.map((o) => (
                <tr key={o.id}>
                  <td className={`${table.td} whitespace-nowrap`}>{formatDate(o.createdAt, true)}</td>
                  <td className={table.td}>{o.productId}</td>
                  <td className={`${table.td} text-right tabular-nums`}>{formatEur(o.amount)}</td>
                  <td className={table.td}>
                    <Badge tone={o.status === "paid" ? "brand" : "red"}>{o.status === "paid" ? "Payée" : "Remboursée"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

/* ───────────── Forum ───────────── */

function ForumSection({ uid, profile }: { uid: string; profile: WithId<PublicProfile> | null }) {
  const threads = useQuery<ForumThread>(() => query(collection(db(), paths.threads()), where("authorId", "==", uid), limit(20)), [uid]);
  const sorted = [...threads.data].sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)).slice(0, 10);
  return (
    <Section title="Forum" description={profile ? `${profile.postCount ?? 0} message(s) publié(s)` : undefined}>
      {profile?.bio && <p className="mb-3 text-sm text-ink-600">« {profile.bio} »</p>}
      {threads.loading ? (
        <Spinner />
      ) : sorted.length === 0 ? (
        <p className="text-sm text-ink-500">Aucune discussion ouverte par cet utilisateur.</p>
      ) : (
        <ul className="-my-2 divide-y divide-ink-50">
          {sorted.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <Link to={`/forum/t/${t.id}`} target="_blank" className="inline-flex min-w-0 items-center gap-1.5 font-medium text-ink-900 hover:text-brand-700">
                <span className="truncate">{t.title}</span>
                <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              </Link>
              <span className="flex shrink-0 items-center gap-2 text-xs text-ink-500">
                {t.hidden && <Badge tone="red">Masquée</Badge>}
                {timeAgo(t.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
