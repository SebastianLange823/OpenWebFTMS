import { describe, expect, it } from "vitest";
import type { TrainingSession } from "../entities/TrainingSession";
import {
  buildSessionComparison,
  buildSessionStatistics,
  findComparisonAtMinutes,
  findNearestSampleAtMinutes,
} from "./SessionAnalytics";

const SESSION_A: TrainingSession = {
  id: "s-a",
  trainerName: "Kickr Core",
  startedAtIso: "2026-12-10T10:00:00.000Z",
  endedAtIso: "2026-12-10T10:05:00.000Z",
  elapsedSeconds: 300,
  totalDistanceMeters: 3000,
  averagePowerWatts: 220,
  maxPowerWatts: 280,
  averageCadenceRpm: 92,
  status: "completed",
  syncStatus: "pending",
  samples: [
    {
      timestampMs: Date.parse("2026-12-10T10:00:00.000Z"),
      elapsedSeconds: 0,
      powerWatts: 180,
      cadenceRpm: 88,
      heartRateBpm: 132,
      speedKmh: 31,
      distanceMeters: 0,
    },
    {
      timestampMs: Date.parse("2026-12-10T10:02:30.000Z"),
      elapsedSeconds: 150,
      powerWatts: 240,
      cadenceRpm: 94,
      heartRateBpm: 154,
      speedKmh: 36,
      distanceMeters: 1500,
    },
    {
      timestampMs: Date.parse("2026-12-10T10:05:00.000Z"),
      elapsedSeconds: 300,
      powerWatts: 240,
      cadenceRpm: 94,
      heartRateBpm: 162,
      speedKmh: 36,
      distanceMeters: 3000,
    },
  ],
};

const SESSION_B: TrainingSession = {
  id: "s-b",
  trainerName: "Mock Trainer",
  startedAtIso: "2026-12-09T10:00:00.000Z",
  endedAtIso: "2026-12-09T10:02:00.000Z",
  elapsedSeconds: 120,
  totalDistanceMeters: 1100,
  averagePowerWatts: 190,
  maxPowerWatts: 210,
  averageCadenceRpm: 86,
  averageHeartRateBpm: 140,
  maxHeartRateBpm: 152,
  status: "completed",
  syncStatus: "pending",
  samples: [
    {
      timestampMs: Date.parse("2026-12-09T10:00:00.000Z"),
      elapsedSeconds: 0,
      powerWatts: 170,
      cadenceRpm: 84,
      heartRateBpm: 128,
      speedKmh: 29,
      distanceMeters: 0,
    },
    {
      timestampMs: Date.parse("2026-12-09T10:02:00.000Z"),
      elapsedSeconds: 120,
      powerWatts: 210,
      cadenceRpm: 88,
      heartRateBpm: 152,
      speedKmh: 33,
      distanceMeters: 1100,
    },
  ],
};

describe("SessionAnalytics", () => {
  it("AC-01: builds complete session summary including fallback HR summary from samples", () => {
    const stats = buildSessionStatistics(SESSION_A);

    expect(stats.averagePowerWatts).toBe(220);
    expect(stats.averageCadenceRpm).toBe(92);
    expect(stats.averageHeartRateBpm).toBe(149);
    expect(stats.maxHeartRateBpm).toBe(162);
    expect(stats.chartInputs).toHaveLength(3);
  });

  it("AC-02: finds nearest telemetry sample for a clicked timestamp in minutes", () => {
    const inspected = findNearestSampleAtMinutes(
      SESSION_A.samples,
      2.48, // 148.8s -> nearest is 150s
      SESSION_A.startedAtIso,
    );

    expect(inspected).toEqual({
      elapsedSeconds: 150,
      elapsedMinutes: 2.5,
      powerWatts: 240,
      cadenceRpm: 94,
      heartRateBpm: 154,
      speedKmh: 36,
      distanceMeters: 1500,
    });
  });

  it("AC-03 & AC-04: compares two sessions with KPI deltas, shared bounds, and timestamp inspection", () => {
    const comparison = buildSessionComparison(SESSION_A, SESSION_B);

    expect(comparison.sharedBounds.maxMinutes).toBe(5);
    expect(comparison.sharedBounds.maxWatts).toBe(300);
    expect(comparison.delta.averagePowerDeltaWatts).toBe(30);
    expect(comparison.delta.averageCadenceDeltaRpm).toBe(6);
    expect(comparison.delta.averageHeartRateDeltaBpm).toBe(9);
    expect(comparison.delta.durationDeltaSeconds).toBe(180);

    // At 4 min (240s), Session A has data (nearest 300s) while Session B already finished at 120s
    const atFourMin = findComparisonAtMinutes(SESSION_A, SESSION_B, 4);
    expect(atFourMin.pointA).not.toBeNull();
    expect(atFourMin.pointB).toBeNull();
    expect(atFourMin.powerDeltaWatts).toBeNull();

    // At 2 min (120s), both sessions have data
    const atTwoMin = findComparisonAtMinutes(SESSION_A, SESSION_B, 2);
    expect(atTwoMin.pointA?.powerWatts).toBe(240);
    expect(atTwoMin.pointB?.powerWatts).toBe(210);
    expect(atTwoMin.powerDeltaWatts).toBe(30);
  });
});
