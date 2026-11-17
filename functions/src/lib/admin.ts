import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

if (!getApps().length) initializeApp();

export const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });
export const adminAuth = getAuth();
export const bucket = () => getStorage().bucket();
export { FieldValue, Timestamp };

export const IS_EMULATOR = process.env.FUNCTIONS_EMULATOR === "true";
