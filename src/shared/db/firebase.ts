import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getDatabase, ref, type Database, type DatabaseReference } from "firebase/database";

const DEFAULT_DATABASE_URL = "https://khizarsarai-pmayg-2-default-rtdb.firebaseio.com";
const DEFAULT_API_KEY = "AIzaSyDummyKeyForPublicRTDB";
const APP_NAME = "khizarsarai_pmayg_app";

export const PORTAL_ROOT =
  import.meta.env.VITE_FIREBASE_RTDB_ROOT?.trim() || "khizarsarai_pmayg_portal";

export const RTDB_PATHS = {
  meta: "meta",
  recordsMap: "recordsMap",
  records: "records",
  jobCardDirectory: "jobCardDirectory",
  jcDirectory: "jcDirectory",
  sharedBatches: "sharedBatches",
} as const;

export function normalizeFirebaseUrl(rawUrl: string): string {
  let normalized = rawUrl
    .trim()
    .replace(/^http:\/\//i, "https://")
    .replace(/\/+$/, "");
  if (normalized && !/^https:\/\//i.test(normalized) && normalized.includes("firebase")) {
    normalized = `https://${normalized}`;
  }
  return normalized;
}

function resolveDatabaseUrl(): string {
  const fromEnv = normalizeFirebaseUrl(import.meta.env.VITE_FIREBASE_DATABASE_URL ?? "");
  return fromEnv || DEFAULT_DATABASE_URL;
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || DEFAULT_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || "khizarsarai-pmayg-2",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || undefined,
  databaseURL: resolveDatabaseUrl(),
};

const existingApp = getApps().find((app) => app.name === APP_NAME);

export const firebaseApp: FirebaseApp = existingApp ?? initializeApp(firebaseConfig, APP_NAME);

export const rtdb: Database = getDatabase(firebaseApp);

/** Returns a Firebase RTDB reference scoped under the portal root node. */
export function portalRef(subPath?: string): DatabaseReference {
  const cleanSub = subPath?.replace(/^\/+/, "");
  return ref(rtdb, cleanSub ? `${PORTAL_ROOT}/${cleanSub}` : PORTAL_ROOT);
}

/** Sanitizes a record key for safe use as a Firebase RTDB child key. */
export function sanitizeFirebaseKey(rawKey: string): string {
  return String(rawKey || "")
    .trim()
    .replace(/[.#$[\]/]/g, "_")
    .slice(0, 120);
}
