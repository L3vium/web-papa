/** Libellés lisibles des actions du journal d'audit (les actions inconnues sont affichées telles quelles). */
const LABELS: Record<string, string> = {
  "settings.update": "Réglages modifiés",
  "user.role.grant": "Rôle attribué",
  "user.role.revoke": "Rôle retiré",
  "access.grant": "Accès accordé",
  "access.revoke": "Accès retiré",
  "user.ban": "Utilisateur banni",
  "user.unban": "Bannissement levé",
  "user.unban.auto": "Bannissement expiré",
  "product.create": "Tarif créé",
  "product.update": "Tarif modifié",
  "video.create": "Vidéo créée",
  "video.delete": "Vidéo supprimée",
  "account.delete": "Compte supprimé (par l'utilisateur)",
  "forum.editPost": "Message modifié (modération)",
  "forum.deletePost": "Message supprimé",
  "forum.resolveReport": "Signalement traité",
  "forum.pin": "Discussion épinglée",
  "forum.unpin": "Discussion désépinglée",
  "forum.lock": "Discussion verrouillée",
  "forum.unlock": "Discussion déverrouillée",
  "forum.hide": "Discussion masquée",
  "forum.unhide": "Discussion réaffichée",
  "forum.hidePost": "Message masqué",
  "forum.unhidePost": "Message réaffiché",
  "forum.deleteThread": "Discussion supprimée",
  "stripe.subscription.sync": "Abonnement synchronisé (Stripe)",
  "stripe.course.grant": "Achat de formation (Stripe)",
  "stripe.course.revoke": "Accès retiré après remboursement",
  "stripe.refund.full": "Remboursement total",
  "stripe.refund.partial": "Remboursement partiel",
  // Phase 5 — retranscription
  "transcript.relaunch": "Retranscription relancée",
  "transcript.edit": "Retranscription corrigée",
  "lesson.cues.propose": "Synchronisation slides appliquée (proposition automatique)",
  // Phase 4 — statistiques
  "stats.refresh": "Statistiques recalculées",
  // Phase 3 — exercices
  "review.hide": "Avis masqué",
  "review.unhide": "Avis réaffiché",
  // Phase 6 — DRM
  "video.reencode": "Remplacement de la source vidéo demandé",
};

// Phase 7 — MCP
const MCP_LABELS: Record<string, string> = {
  "mcp.authorize": "Connecteur Claude autorisé",
  "mcp.deny": "Connecteur Claude refusé",
  "mcp.connect": "Connecteur Claude connecté",
  "mcp.grant.revoke": "Connexion Claude révoquée",
  "mcp.grant.revoke.client": "Connexion Claude fermée par le client",
  "mcp.grant.revoke.reuse": "Connexion Claude révoquée (jeton réutilisé)",
  "mcp.client.revoke": "Client Claude supprimé",
};
const mcpToolLabel = (action: string) => (action.startsWith("mcp.") ? `Claude : ${action.slice(4)}` : undefined);

export const actionLabel = (action: string) => LABELS[action] ?? MCP_LABELS[action] ?? mcpToolLabel(action) ?? action;

/** Auteurs non humains du journal (tâches planifiées, webhooks). */
export const SYSTEM_ACTORS: Record<string, string> = { system: "Système", stripe: "Stripe" };
