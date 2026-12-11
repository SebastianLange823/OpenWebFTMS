import type { Workout } from "../entities/Workout";
import { calculatePowerZone, type PowerZoneId } from "./PowerZoneCalculator";

export type WorkoutDurationFilter = "all" | "30" | "45" | "60" | "90";
export type WorkoutZoneFilter = "all" | "z1" | "z2" | "z3" | "z4" | "z5" | "z6" | "ftp_test";

export interface WorkoutFilterOptions {
  readonly durationFilter?: WorkoutDurationFilter | undefined;
  readonly zoneFilter?: WorkoutZoneFilter | undefined;
}

const REFERENCE_FTP_WATTS = 200;
const DURATION_TOLERANCE_SECONDS = 30;

export function inferWorkoutPeakZone(workout: Workout): PowerZoneId {
  let maxFactor = 0;
  for (const step of workout.steps) {
    if (step.kind === "freeride") {
      continue;
    }
    const stepPeak = Math.max(step.startPowerFactorFtp, step.endPowerFactorFtp);
    if (stepPeak > maxFactor) {
      maxFactor = stepPeak;
    }
  }
  return calculatePowerZone(maxFactor * REFERENCE_FTP_WATTS, REFERENCE_FTP_WATTS).zone;
}

function matchesDuration(workout: Workout, filter: WorkoutDurationFilter): boolean {
  if (filter === "all") {
    return true;
  }
  const targetSeconds = Number(filter) * 60;
  return Math.abs(workout.totalDurationSeconds - targetSeconds) <= DURATION_TOLERANCE_SECONDS;
}

function matchesZone(workout: Workout, filter: WorkoutZoneFilter): boolean {
  if (filter === "all") {
    return true;
  }
  if (filter === "ftp_test") {
    return (
      workout.ftpTestMethod !== undefined ||
      workout.tags.some((t) => t.toLowerCase() === "ftp-test")
    );
  }
  const targetTag = filter.toLowerCase();
  if (workout.tags.some((t) => t.toLowerCase() === targetTag)) {
    return true;
  }
  const targetZoneNum = Number(filter.slice(1));
  return inferWorkoutPeakZone(workout) === targetZoneNum;
}

export function filterWorkouts(
  workouts: readonly Workout[],
  searchQuery: string,
  options: WorkoutFilterOptions = {},
): readonly Workout[] {
  const durationFilter = options.durationFilter ?? "all";
  const zoneFilter = options.zoneFilter ?? "all";
  const normalized = searchQuery.trim().toLowerCase();
  const tokens = normalized
    ? normalized.split(/\s+/).filter((t) => t.length > 0)
    : [];

  return workouts.filter((workout) => {
    if (!matchesDuration(workout, durationFilter) || !matchesZone(workout, zoneFilter)) {
      return false;
    }
    if (tokens.length === 0) {
      return true;
    }

    const haystack = [
      workout.name,
      workout.author,
      workout.description,
      ...workout.tags,
    ]
      .join(" ")
      .toLowerCase();

    return tokens.every((token) => haystack.includes(token));
  });
}
