import { describe, expect, it } from "vitest";
import {
  isSessionIncomplete,
  summarizeSessionSamples,
  type TrainingSession,
} from "./TrainingSession";

const BASE_SESSION: TrainingSession = {
  id: "s-1",
  trainerName: "Mock FTMS",
  startedAtIso: "2026-12-11T10:00:00.000Z",
  elapsedSeconds: 600,
  totalDistanceMeters: 5000,
  averagePowerWatts: 200,
  maxPowerWatts: 250,
  averageCadenceRpm: 90,
  status: "completed",
  syncStatus: "pending",
  samples: [],
};

describe("summarizeSessionSamples", () => {
  it("AC-03: summarizes average and max heart rate when present and omits when absent", () => {
    const withoutHr = summarizeSessionSamples([
      { timestampMs: 1000, powerWatts: 200, cadenceRpm: 90, distanceMeters: 10 },
    ]);
    expect(withoutHr.averageHeartRateBpm).toBeUndefined();
    expect(withoutHr.maxHeartRateBpm).toBeUndefined();

    const withHr = summarizeSessionSamples([
      { timestampMs: 1000, powerWatts: 200, heartRateBpm: 140 },
      { timestampMs: 2000, powerWatts: 220, heartRateBpm: 160 },
      { timestampMs: 3000, powerWatts: 210 },
    ]);
    expect(withHr.averageHeartRateBpm).toBe(150);
    expect(withHr.maxHeartRateBpm).toBe(160);
  });

  it("identifies incomplete sessions by status or unfinished structured workout progress", () => {
    expect(isSessionIncomplete(BASE_SESSION)).toBe(false);
    expect(isSessionIncomplete({ ...BASE_SESSION, status: "paused" })).toBe(true);
    expect(isSessionIncomplete({ ...BASE_SESSION, status: "recording" })).toBe(true);
    expect(
      isSessionIncomplete({
        ...BASE_SESSION,
        status: "completed",
        workoutId: "builtin-owf-sweet-spot-2x10",
        workoutTotalDurationSeconds: 1980,
        elapsedSeconds: 600,
      }),
    ).toBe(true);
    expect(
      isSessionIncomplete({
        ...BASE_SESSION,
        status: "completed",
        workoutId: "builtin-owf-sweet-spot-2x10",
        workoutTotalDurationSeconds: 1980,
        elapsedSeconds: 1500,
        workoutSkipOffsetSeconds: 480,
      }),
    ).toBe(false);
  });
});
