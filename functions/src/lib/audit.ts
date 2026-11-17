import { db, FieldValue } from "./admin";

/** Journal d'audit des actions sensibles (admin, modération, paiements). Lisible par les admins uniquement. */
export function audit(actorId: string, action: string, target?: string, details?: Record<string, unknown>) {
  return db.collection("auditLogs").add({
    actorId,
    action,
    target: target ?? null,
    details: details ?? {},
    createdAt: FieldValue.serverTimestamp(),
  });
}
