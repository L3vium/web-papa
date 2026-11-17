import type { UserDoc } from "@shared/models";
import { Badge, formatDate } from "~/components/ui";

export function UserBadges({ user }: { user: UserDoc }) {
  const banned = user.banned === true;
  return (
    <div className="flex flex-wrap gap-1">
      {user.roles?.admin && <Badge tone="dark">Admin</Badge>}
      {user.roles?.moderator && <Badge tone="gold">Modérateur</Badge>}
      {user.member && <Badge tone="brand">Membre</Badge>}
      {banned && <Badge tone="red">{user.bannedUntil ? `Banni jusqu'au ${formatDate(user.bannedUntil)}` : "Banni"}</Badge>}
      {!user.roles?.admin && !user.roles?.moderator && !user.member && !banned && <Badge>Inscrit</Badge>}
    </div>
  );
}
