import type { WorkoutRepository } from "../../application/ports/WorkoutRepository";
import type { Workout } from "../../domain/entities/Workout";
import { DB_STORES, isRecord, openWebFtmsDb } from "./indexedDbClient";

function isWorkoutRecord(raw: unknown): raw is Workout {
  if (!isRecord(raw)) {
    return false;
  }
  return (
    typeof raw["id"] === "string" &&
    typeof raw["name"] === "string" &&
    typeof raw["totalDurationSeconds"] === "number" &&
    Array.isArray(raw["steps"]) &&
    raw["steps"].length > 0
  );
}

export class IndexedDbWorkoutRepository implements WorkoutRepository {
  constructor(private readonly bundledWorkouts: readonly Workout[] = []) {}

  async listWorkouts(): Promise<readonly Workout[]> {
    try {
      const db = await openWebFtmsDb();
      try {
        const rawItems = await new Promise<unknown[]>((resolve, reject) => {
          const tx = db.transaction(DB_STORES.WORKOUTS, "readonly");
          const req = tx.objectStore(DB_STORES.WORKOUTS).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => reject(req.error ?? new Error("Failed to list workouts"));
        });

        const imported = rawItems
          .filter(isWorkoutRecord)
          .sort((a, b) => (b.importedAtIso ?? "").localeCompare(a.importedAtIso ?? ""));

        return [...imported, ...this.bundledWorkouts];
      } finally {
        db.close();
      }
    } catch {
      return this.bundledWorkouts;
    }
  }

  async saveWorkout(workout: Workout): Promise<void> {
    const db = await openWebFtmsDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(DB_STORES.WORKOUTS, "readwrite");
        tx.objectStore(DB_STORES.WORKOUTS).put(workout);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Failed to save workout"));
      });
    } finally {
      db.close();
    }
  }

  async deleteWorkout(workoutId: string): Promise<void> {
    const db = await openWebFtmsDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(DB_STORES.WORKOUTS, "readwrite");
        tx.objectStore(DB_STORES.WORKOUTS).delete(workoutId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Failed to delete workout"));
      });
    } finally {
      db.close();
    }
  }
}
