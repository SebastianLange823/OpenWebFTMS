export const WEB_FTMS_DB_NAME = "web-ftms-db";
export const WEB_FTMS_DB_VERSION = 2;

export const DB_STORES = {
  SESSIONS: "sessions",
  DRAFTS: "drafts",
  WORKOUTS: "workouts",
} as const;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function openWebFtmsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }

    const request = indexedDB.open(WEB_FTMS_DB_NAME, WEB_FTMS_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DB_STORES.SESSIONS)) {
        db.createObjectStore(DB_STORES.SESSIONS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(DB_STORES.DRAFTS)) {
        db.createObjectStore(DB_STORES.DRAFTS);
      }
      if (!db.objectStoreNames.contains(DB_STORES.WORKOUTS)) {
        db.createObjectStore(DB_STORES.WORKOUTS, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
  });
}
