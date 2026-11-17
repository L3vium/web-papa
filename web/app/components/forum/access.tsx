/**
 * Accès au forum côté client — miroir de canReadForum() (firestore.rules) et de la politique d'écriture
 * des callables (functions/src/lib/forumUtils.ts). Simple confort d'affichage : la sécurité réelle est serveur.
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { ForumAccess } from "@shared/constants";
import { useAuth } from "~/lib/auth";
import { useSiteConfig } from "~/lib/firestore-hooks";

/** Raison pour laquelle l'utilisateur ne peut pas lire / écrire. */
export type ForumDenial = "logged_out" | "unverified" | "not_member" | "banned";

export interface ForumAccessState {
  loading: boolean;
  access: ForumAccess;
  uid: string | null;
  isStaff: boolean;
  canRead: boolean;
  canWrite: boolean;
  readDenial: ForumDenial | null;
  writeDenial: ForumDenial | null;
}

export function useComputeForumAccess(): ForumAccessState {
  const { user, claims, loading: authLoading } = useAuth();
  const config = useSiteConfig();
  return useMemo(() => {
    const access = config.forumAccess;
    const signedIn = !!user;
    const verified = !!user?.emailVerified;
    const isStaff = signedIn && !claims.banned && (claims.moderator || (claims.admin && claims.mfa));
    const isMember = signedIn && claims.member;

    let readDenial: ForumDenial | null = null;
    if (access !== "public_read") {
      if (!signedIn) readDenial = "logged_out";
      else if (claims.banned) readDenial = "banned";
      else if (isStaff || isMember) readDenial = null;
      else if (access === "registered") readDenial = verified ? null : "unverified";
      else readDenial = "not_member";
    }

    let writeDenial: ForumDenial | null = null;
    if (!signedIn) writeDenial = "logged_out";
    else if (claims.banned) writeDenial = "banned";
    else if (isStaff) writeDenial = null;
    else if (!verified) writeDenial = "unverified";
    else if (access !== "registered" && !isMember) writeDenial = "not_member";

    return {
      loading: authLoading || config.loading,
      access,
      uid: user?.uid ?? null,
      isStaff,
      canRead: readDenial === null,
      canWrite: readDenial === null && writeDenial === null,
      readDenial,
      writeDenial,
    };
  }, [user, claims, authLoading, config.forumAccess, config.loading]);
}

const ForumAccessContext = createContext<ForumAccessState | null>(null);

export function ForumAccessProvider({ value, children }: { value: ForumAccessState; children: ReactNode }) {
  return <ForumAccessContext.Provider value={value}>{children}</ForumAccessContext.Provider>;
}

/** À utiliser sous <ForumGate> : état d'accès déjà calculé. */
export function useForumAccess(): ForumAccessState {
  const ctx = useContext(ForumAccessContext);
  if (!ctx) throw new Error("useForumAccess doit être utilisé sous <ForumGate>.");
  return ctx;
}
