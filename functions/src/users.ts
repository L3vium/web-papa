/**
 * Cycle de vie des comptes : création des documents users/{uid} et profiles/{uid}.
 * (Pas de trigger auth en v2 hors fonctions bloquantes Identity Platform → API v1.)
 */
import * as functionsV1 from "firebase-functions/v1";
import { FUNCTIONS_REGION } from "@shared/constants";
import { paths } from "@shared/models";
import { db, FieldValue } from "./lib/admin";

const fallbackName = () => `Membre ${Math.floor(1000 + Math.random() * 9000)}`;

export const onUserCreated = functionsV1
  .region(FUNCTIONS_REGION)
  .auth.user()
  .onCreate(async (user) => {
    // Ne jamais dériver le pseudo de l'email (fuite de donnée personnelle sur le forum).
    const displayName = user.displayName?.trim().slice(0, 40) || fallbackName();
    const userRef = db.doc(paths.user(user.uid));
    const profileRef = db.doc(paths.profile(user.uid));
    await db.runTransaction(async (tx) => {
      const [u, p] = await tx.getAll(userRef, profileRef);
      // updateProfile (callable) a pu s'exécuter avant ce trigger : on ne remplace pas le pseudo choisi.
      tx.set(
        userRef,
        { email: user.email ?? "", displayName: u.data()?.displayName ?? displayName, createdAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
      tx.set(
        profileRef,
        {
          displayName: p.data()?.displayName ?? displayName,
          postCount: p.data()?.postCount ?? 0,
          badge: p.data()?.badge ?? null,
          createdAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });
  });
