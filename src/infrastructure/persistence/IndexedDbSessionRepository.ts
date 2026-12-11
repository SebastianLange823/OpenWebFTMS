import type { SessionRepository } from "../../application/ports/SessionRepository";
import type { TrainingSession } from "../../domain/entities/TrainingSession";
import {
  DEFAULT_USER_PROFILE,
  type FtpMeasurement,
  type FtpTestMethod,
  type PowerSmoothingSeconds,
  type UserProfile,
} from "../../domain/entities/UserProfile";
import { DB_STORES, isRecord, openWebFtmsDb } from "./indexedDbClient";

const ACTIVE_DRAFT_KEY = "active-session-draft";
const PROFILE_STORAGE_KEY = "web-ftms:user-profile";

function isValidSmoothing(val: unknown): val is PowerSmoothingSeconds {
  return val === 1 || val === 3 || val === 10;
}

function isValidFtpMethod(val: unknown): val is FtpTestMethod {
  return val === "twenty_min" || val === "ramp" || val === "two_by_eight_min";
}

function validateFtpHistory(raw: unknown): readonly FtpMeasurement[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const valid: FtpMeasurement[] = [];
  for (const item of raw) {
    if (
      isRecord(item) &&
      typeof item["id"] === "string" &&
      typeof item["measuredAtIso"] === "string" &&
      isValidFtpMethod(item["method"]) &&
      typeof item["referencePowerWatts"] === "number" &&
      typeof item["ftpWatts"] === "number" &&
      item["ftpWatts"] > 0
    ) {
      valid.push({
        id: item["id"],
        measuredAtIso: item["measuredAtIso"],
        method: item["method"],
        referencePowerWatts: Math.round(item["referencePowerWatts"]),
        ftpWatts: Math.round(item["ftpWatts"]),
      });
    }
  }
  return valid;
}

function validateUserProfile(raw: unknown): UserProfile {
  if (!isRecord(raw)) {
    return DEFAULT_USER_PROFILE;
  }
  const ftp =
    typeof raw["ftpWatts"] === "number" && raw["ftpWatts"] > 0
      ? Math.round(raw["ftpWatts"])
      : DEFAULT_USER_PROFILE.ftpWatts;
  const weight =
    typeof raw["weightKg"] === "number" && raw["weightKg"] > 0
      ? Number(raw["weightKg"].toFixed(1))
      : DEFAULT_USER_PROFILE.weightKg;
  const smoothing = isValidSmoothing(raw["powerSmoothingSeconds"])
    ? raw["powerSmoothingSeconds"]
    : DEFAULT_USER_PROFILE.powerSmoothingSeconds;
  const ftpHistory = validateFtpHistory(raw["ftpHistory"]);

  return {
    ftpWatts: ftp,
    weightKg: weight,
    powerSmoothingSeconds: smoothing,
    ftpHistory,
  };
}

function isTrainingSession(raw: unknown): raw is TrainingSession {
  if (!isRecord(raw)) {
    return false;
  }
  return (
    typeof raw["id"] === "string" &&
    typeof raw["trainerName"] === "string" &&
    typeof raw["startedAtIso"] === "string" &&
    typeof raw["elapsedSeconds"] === "number" &&
    Array.isArray(raw["samples"]) &&
    (raw["workoutId"] === undefined || typeof raw["workoutId"] === "string") &&
    (raw["workoutName"] === undefined || typeof raw["workoutName"] === "string") &&
    (raw["workoutTotalDurationSeconds"] === undefined ||
      typeof raw["workoutTotalDurationSeconds"] === "number") &&
    (raw["workoutSkipOffsetSeconds"] === undefined ||
      typeof raw["workoutSkipOffsetSeconds"] === "number") &&
    (raw["workoutBiasPercent"] === undefined || typeof raw["workoutBiasPercent"] === "number")
  );
}

export class IndexedDbSessionRepository implements SessionRepository {
  async saveSession(session: TrainingSession): Promise<void> {
    const db = await openWebFtmsDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(DB_STORES.SESSIONS, "readwrite");
        tx.objectStore(DB_STORES.SESSIONS).put(session);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Failed to save session"));
      });
    } finally {
      db.close();
    }
  }

  async listSessions(): Promise<readonly TrainingSession[]> {
    try {
      const db = await openWebFtmsDb();
      try {
        const rawItems = await new Promise<unknown[]>((resolve, reject) => {
          const tx = db.transaction(DB_STORES.SESSIONS, "readonly");
          const req = tx.objectStore(DB_STORES.SESSIONS).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => reject(req.error ?? new Error("Failed to list sessions"));
        });
        return rawItems
          .filter(isTrainingSession)
          .sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));
      } finally {
        db.close();
      }
    } catch {
      return [];
    }
  }

  async deleteSession(sessionId: string): Promise<void> {
    const db = await openWebFtmsDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(DB_STORES.SESSIONS, "readwrite");
        tx.objectStore(DB_STORES.SESSIONS).delete(sessionId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Failed to delete session"));
      });
    } finally {
      db.close();
    }
  }

  async saveCrashRecoveryDraft(session: TrainingSession): Promise<void> {
    try {
      const db = await openWebFtmsDb();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(DB_STORES.DRAFTS, "readwrite");
          tx.objectStore(DB_STORES.DRAFTS).put(session, ACTIVE_DRAFT_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error("Failed to save draft"));
        });
      } finally {
        db.close();
      }
    } catch {
      // Ignore draft persistence failure when storage is restricted
    }
  }

  async loadCrashRecoveryDraft(): Promise<TrainingSession | null> {
    try {
      const db = await openWebFtmsDb();
      try {
        const raw = await new Promise<unknown>((resolve, reject) => {
          const tx = db.transaction(DB_STORES.DRAFTS, "readonly");
          const req = tx.objectStore(DB_STORES.DRAFTS).get(ACTIVE_DRAFT_KEY);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error ?? new Error("Failed to load draft"));
        });
        return isTrainingSession(raw) ? raw : null;
      } finally {
        db.close();
      }
    } catch {
      return null;
    }
  }

  async clearCrashRecoveryDraft(): Promise<void> {
    try {
      const db = await openWebFtmsDb();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(DB_STORES.DRAFTS, "readwrite");
          tx.objectStore(DB_STORES.DRAFTS).delete(ACTIVE_DRAFT_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error("Failed to clear draft"));
        });
      } finally {
        db.close();
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  async loadUserProfile(): Promise<UserProfile> {
    if (typeof localStorage === "undefined") {
      return DEFAULT_USER_PROFILE;
    }
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) {
        return DEFAULT_USER_PROFILE;
      }
      return validateUserProfile(JSON.parse(raw) as unknown);
    } catch {
      return DEFAULT_USER_PROFILE;
    }
  }

  async saveUserProfile(profile: UserProfile): Promise<void> {
    if (typeof localStorage === "undefined") {
      return;
    }
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  }
}
