import type { TelemetrySample } from "./TelemetrySample";

export type SessionStatus = "recording" | "paused" | "completed";
export type SyncStatus = "pending" | "synced" | "failed";

export interface TrainingSession {
  readonly id: string;
  readonly trainerName: string;
  readonly startedAtIso: string;
  readonly endedAtIso?: string | undefined;
  readonly elapsedSeconds: number;
  readonly totalDistanceMeters: number;
  readonly averagePowerWatts: number;
  readonly maxPowerWatts: number;
  readonly averageCadenceRpm: number;
  readonly averageHeartRateBpm?: number | undefined;
  readonly maxHeartRateBpm?: number | undefined;
  readonly status: SessionStatus;
  readonly syncStatus: SyncStatus;
  readonly samples: readonly TelemetrySample[];
  readonly workoutId?: string | undefined;
  readonly workoutName?: string | undefined;
  readonly workoutTotalDurationSeconds?: number | undefined;
  readonly workoutSkipOffsetSeconds?: number | undefined;
  readonly workoutBiasPercent?: number | undefined;
}

export function isSessionIncomplete(session: TrainingSession): boolean {
  if (session.status !== "completed") {
    return true;
  }
  if (
    session.workoutTotalDurationSeconds !== undefined &&
    session.workoutTotalDurationSeconds > 0
  ) {
    const effectiveProgress = session.elapsedSeconds + (session.workoutSkipOffsetSeconds ?? 0);
    return effectiveProgress < session.workoutTotalDurationSeconds;
  }
  return false;
}

export function summarizeSessionSamples(samples: readonly TelemetrySample[]): {
  readonly averagePowerWatts: number;
  readonly maxPowerWatts: number;
  readonly averageCadenceRpm: number;
  readonly totalDistanceMeters: number;
  readonly averageHeartRateBpm?: number | undefined;
  readonly maxHeartRateBpm?: number | undefined;
} {
  let powerSum = 0;
  let powerCount = 0;
  let maxPowerWatts = 0;
  let cadenceSum = 0;
  let cadenceCount = 0;
  let hrSum = 0;
  let hrCount = 0;
  let maxHeartRateBpm = 0;
  let totalDistanceMeters = 0;

  for (const sample of samples) {
    if (sample.powerWatts !== undefined) {
      powerSum += sample.powerWatts;
      powerCount += 1;
      if (sample.powerWatts > maxPowerWatts) {
        maxPowerWatts = sample.powerWatts;
      }
    }
    if (sample.cadenceRpm !== undefined && sample.cadenceRpm > 0) {
      cadenceSum += sample.cadenceRpm;
      cadenceCount += 1;
    }
    if (sample.heartRateBpm !== undefined && sample.heartRateBpm > 0) {
      hrSum += sample.heartRateBpm;
      hrCount += 1;
      if (sample.heartRateBpm > maxHeartRateBpm) {
        maxHeartRateBpm = sample.heartRateBpm;
      }
    }
    if (sample.distanceMeters !== undefined && sample.distanceMeters > totalDistanceMeters) {
      totalDistanceMeters = sample.distanceMeters;
    }
  }

  return {
    averagePowerWatts: powerCount > 0 ? Math.round(powerSum / powerCount) : 0,
    maxPowerWatts,
    averageCadenceRpm: cadenceCount > 0 ? Math.round(cadenceSum / cadenceCount) : 0,
    totalDistanceMeters: Math.round(totalDistanceMeters),
    ...(hrCount > 0
      ? {
          averageHeartRateBpm: Math.round(hrSum / hrCount),
          maxHeartRateBpm,
        }
      : {}),
  };
}
