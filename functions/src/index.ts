/**
 * Point d'entrée des Cloud Functions (région europe-west1).
 * Chaque domaine exporte ses fonctions depuis son module.
 */
import { setGlobalOptions } from "firebase-functions/v2";
import { FUNCTIONS_REGION } from "@shared/constants";

setGlobalOptions({ region: FUNCTIONS_REGION, maxInstances: 20 });

export * from "./users";
export * from "./account";
export * from "./payments";
export * from "./video";
export * from "./quiz";
export * from "./forum";
export * from "./admin";

// Phase 3 — exercices (startQuizAttempt est exporté par ./quiz)
export * from "./progression";
export * from "./reviews";
