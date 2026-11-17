/**
 * Initialisation Firebase côté navigateur — paresseuse, pour que le pré-rendu (Node) n'exécute rien.
 * Toujours passer par ces getters, jamais par initializeApp ailleurs.
 */
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, initializeFirestore, type Firestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, type Functions } from "firebase/functions";
import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";
import { FUNCTIONS_REGION } from "@shared/constants";

const env = import.meta.env;
export const USE_EMULATORS = env.VITE_USE_EMULATORS === "true";

interface Services {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  functions: Functions;
  storage: FirebaseStorage;
}

let services: Services | null = null;

/** Faux si le build n'a pas reçu la configuration Web Firebase (web/.env.production.local). */
export const isFirebaseConfigured = () => Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID);

function init(): Services {
  if (typeof window === "undefined") {
    throw new Error("Firebase n'est disponible que dans le navigateur (useEffect / handlers).");
  }
  const app =
    getApps()[0] ??
    initializeApp({
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      appId: env.VITE_FIREBASE_APP_ID,
    });

  // App Check : prouve que les requêtes viennent de NOTRE site (anti-bot, anti-scraping d'API).
  if (env.VITE_RECAPTCHA_ENTERPRISE_KEY) {
    if (env.DEV) (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(env.VITE_RECAPTCHA_ENTERPRISE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  }

  const auth = getAuth(app);
  auth.languageCode = "fr";
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  const functions = getFunctions(app, FUNCTIONS_REGION);
  const storage = getStorage(app);

  if (USE_EMULATORS) {
    const host = window.location.hostname;
    // Ports surchargeables (web/.env.development.local) quand plusieurs projets tournent sur la même machine.
    const port = (name: string, fallback: number) => Number(import.meta.env[`VITE_EMULATOR_PORT_${name}`]) || fallback;
    connectAuthEmulator(auth, `http://${host}:${port("AUTH", 9099)}`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, port("FIRESTORE", 8080));
    connectFunctionsEmulator(functions, host, port("FUNCTIONS", 5001));
    connectStorageEmulator(storage, host, port("STORAGE", 9199));
  }
  return { app, auth, db, functions, storage };
}

export function fb(): Services {
  return (services ??= init());
}
export const auth = () => fb().auth;
export const db = () => fb().db;
export const storage = () => fb().storage;
export const functions = () => fb().functions;
