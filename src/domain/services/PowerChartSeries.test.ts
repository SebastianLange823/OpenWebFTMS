import { describe, expect, it } from "vitest";
import type { Workout } from "../entities/Workout";
import {
  MAX_CHART_POINTS,
  buildPowerChartSeries,
  buildWorkoutChartProfile,
  evaluateTargetCompliance,
  projectChartPoint,
  projectHeartRateToYPercent,
} from "./PowerChartSeries";

const SAMPLE_WORKOUT: Workout = {
  id: "w-chart-1",
  name: "Chart Profile Workout",
  author: "Test",
  description: "",
  tags: [],
  source: "builtin",
  totalDurationSeconds: 900, // 15 min
  steps: [
    {
      id: "s1",
      kind: "warmup",
      label: "Warm-up",
      durationSeconds: 300,
      startPowerFactorFtp: 0.5,
      endPowerFactorFtp: 0.75,
    },
    {
      id: "s2",
      kind: "steady",
      label: "Threshold",
      durationSeconds: 300,
      startPowerFactorFtp: 1.2,
      endPowerFactorFtp: 1.2,
    },
    {
      id: "s3",
      kind: "freeride",
      label: "Free",
      durationSeconds: 180,
      startPowerFactorFtp: 0,
      endPowerFactorFtp: 0,
    },
    {
      id: "s4",
      kind: "cooldown",
      label: "Cool-down",
      durationSeconds: 120,
      startPowerFactorFtp: 0.6,
      endPowerFactorFtp: 0.4,
    },
  ],
};

describe("PowerChartSeries", () => {
  it("AC-01: returns clean empty bounds starting at 0 min and 0..1 min without workout", () => {
    const series = buildPowerChartSeries([]);

    expect(series.bounds).toEqual({
      minMinutes: 0,
      maxMinutes: 1,
      minWatts: 0,
      maxWatts: 250,
    });
    expect(series.points).toEqual([]);
    expect(series.xTicksMinutes).toEqual([0, 0.5, 1]);
    expect(series.latestPowerWatts).toBeNull();
    expect(series.averagePowerWatts).toBe(0);
  });

  it("AC-02: converts elapsed seconds into minutes starting from 0", () => {
    const series = buildPowerChartSeries([
      { elapsedSeconds: 0, actualPowerWatts: 150, targetPowerWatts: 180 },
      { elapsedSeconds: 60, actualPowerWatts: 180, targetPowerWatts: 180 },
      { elapsedSeconds: 150, actualPowerWatts: 210, targetPowerWatts: 180 },
    ]);

    expect(series.points.map((p) => p.elapsedMinutes)).toEqual([0, 1, 2.5]);
    expect(series.latestPowerWatts).toBe(210);
    expect(series.averagePowerWatts).toBe(180);
  });

  it("AC-03: adapts X-axis bounds tightly to free-ride duration and exact workout length", () => {
    const exactSevenMin = buildPowerChartSeries([
      { elapsedSeconds: 0, actualPowerWatts: 180 },
      { elapsedSeconds: 420, actualPowerWatts: 200 },
    ]);

    expect(exactSevenMin.bounds.minMinutes).toBe(0);
    expect(exactSevenMin.bounds.maxMinutes).toBe(7);
    expect(exactSevenMin.xTicksMinutes[0]).toBe(0);
    expect(exactSevenMin.xTicksMinutes[exactSevenMin.xTicksMinutes.length - 1]).toBe(7);

    const fractionalFreeRide = buildPowerChartSeries([
      { elapsedSeconds: 0, actualPowerWatts: 180 },
      { elapsedSeconds: 450, actualPowerWatts: 200 }, // 7.5 min -> 8 min
    ]);
    expect(fractionalFreeRide.bounds.maxMinutes).toBe(8);

    const thirtyThreeMinProfile = buildWorkoutChartProfile(
      { ...SAMPLE_WORKOUT, totalDurationSeconds: 1980 },
      250,
      100,
    );
    const thirtyThreeMinSeries = buildPowerChartSeries([], thirtyThreeMinProfile);
    expect(thirtyThreeMinSeries.bounds.maxMinutes).toBe(33);
    expect(thirtyThreeMinSeries.xTicksMinutes).toEqual([0, 5, 10, 15, 20, 25, 30, 33]);
  });

  it("AC-04: dynamically scales Y-axis with headroom on high power peaks", () => {
    const series = buildPowerChartSeries([
      { elapsedSeconds: 0, actualPowerWatts: 180 },
      { elapsedSeconds: 30, actualPowerWatts: 430 },
    ]);

    expect(series.bounds.minWatts).toBe(0);
    expect(series.bounds.maxWatts).toBe(500);
  });

  it("AC-05: downsamples long rides to at most MAX_CHART_POINTS while preserving endpoints", () => {
    const longInputs = Array.from({ length: 1200 }, (_, i) => ({
      elapsedSeconds: i,
      actualPowerWatts: 150 + (i % 100),
    }));

    const series = buildPowerChartSeries(longInputs);

    expect(series.points.length).toBeLessThanOrEqual(MAX_CHART_POINTS);
    expect(series.points[0]?.elapsedSeconds).toBe(0);
    expect(series.points[series.points.length - 1]?.elapsedSeconds).toBe(1199);
  });

  it("AC-06: projects (0 min, 0 W) and (maxMinutes, maxWatts) to exact percentage corners", () => {
    const bounds = {
      minMinutes: 0 as const,
      maxMinutes: 10,
      minWatts: 0 as const,
      maxWatts: 400,
    };

    expect(
      projectChartPoint(
        { elapsedSeconds: 0, elapsedMinutes: 0, actualPowerWatts: 0 },
        bounds,
      ),
    ).toEqual({ xPercent: 0, yPercent: 100 });

    expect(
      projectChartPoint(
        { elapsedSeconds: 600, elapsedMinutes: 10, actualPowerWatts: 400 },
        bounds,
      ),
    ).toEqual({ xPercent: 100, yPercent: 0 });
  });

  it("AC-09 & AC-10: builds segmented workout chart profile with FreeRide break and scales empty chart bounds", () => {
    // 250W FTP * 1.2 * 110% bias = 330W peak
    const profile = buildWorkoutChartProfile(SAMPLE_WORKOUT, 250, 110, 0, 0);

    expect(profile.totalPlannedMinutes).toBe(15);
    expect(profile.maxPlannedWatts).toBe(330);
    // Split into 2 segments around FreeRide: [Warmup+Steady] and [Cooldown]
    expect(profile.segments).toHaveLength(2);
    expect(profile.segments[0]?.points[0]).toEqual({ elapsedMinutes: 0, watts: 138 });

    const seriesWithWorkout = buildPowerChartSeries([], profile);
    expect(seriesWithWorkout.bounds.maxMinutes).toBe(15);
    expect(seriesWithWorkout.bounds.maxWatts).toBe(400);

    // AC-11: blocks carry Coggan power zones scaled by FTP & bias
    expect(profile.blocks).toHaveLength(4);
    expect(profile.blocks[0]?.zone.shortLabel).toBe("Z2"); // ~68.75% biased -> Z2
    expect(profile.blocks[1]?.zone.shortLabel).toBe("Z6"); // 120% * 1.1 = 132% -> Z6
    expect(profile.blocks[2]?.isFreeRide).toBe(true);
    expect(profile.blocks[3]?.zone.shortLabel).toBe("Z2"); // (165+110)/2 = 138W / 250W = 55.2% -> Z2

    const unbiasedProfile = buildWorkoutChartProfile(SAMPLE_WORKOUT, 250, 100, 0, 0);
    expect(unbiasedProfile.blocks[3]?.zone.shortLabel).toBe("Z1"); // 50% -> Z1
  });

  it("preserves orientation watts on FTP-test FreeRide blocks while still splitting ERG segments", () => {
    const twentyMinTest: Workout = {
      id: "ftp20",
      name: "FTP 20",
      author: "web-ftms",
      description: "",
      tags: ["FTP-Test"],
      source: "builtin",
      ftpTestMethod: "twenty_min",
      totalDurationSeconds: 2100,
      steps: [
        {
          id: "warm",
          kind: "warmup",
          label: "Warm",
          durationSeconds: 300,
          startPowerFactorFtp: 0.5,
          endPowerFactorFtp: 0.7,
        },
        {
          id: "ftp20-test",
          kind: "freeride",
          label: "20-Min FTP-Test",
          durationSeconds: 1200,
          startPowerFactorFtp: 1.0,
          endPowerFactorFtp: 1.0,
          isFtpTestInterval: true,
        },
        {
          id: "cool",
          kind: "cooldown",
          label: "Cool",
          durationSeconds: 600,
          startPowerFactorFtp: 0.6,
          endPowerFactorFtp: 0.4,
        },
      ],
    };

    const profile = buildWorkoutChartProfile(twentyMinTest, 250, 100, 0, 0);
    const ftpBlock = profile.blocks.find((b) => b.id.endsWith("ftp20-test"));

    expect(ftpBlock).toMatchObject({
      isFreeRide: true,
      isFtpTestInterval: true,
      startWatts: 250,
      endWatts: 250,
    });
    // Pre-test ERG steps and post-test cooldown remain separated around the FreeRide block
    expect(profile.segments).toHaveLength(2);
  });

  it("evaluates target compliance within +/- max(10W, 5% target)", () => {
    expect(evaluateTargetCompliance(205, 200).status).toBe("on_target");
    expect(evaluateTargetCompliance(170, 200)).toMatchObject({
      status: "below",
      deltaWatts: -30,
    });
    expect(evaluateTargetCompliance(225, 200)).toMatchObject({
      status: "above",
      deltaWatts: 25,
    });
  });

  it("computes right-axis heart rate bounds and projects HR values cleanly", () => {
    const series = buildPowerChartSeries([
      { elapsedSeconds: 0, actualPowerWatts: 180, heartRateBpm: 120 },
      { elapsedSeconds: 60, actualPowerWatts: 220, heartRateBpm: 165 },
    ]);

    expect(series.hrBounds).toEqual({ minBpm: 80, maxBpm: 180 });
    expect(series.hrTicksBpm).toEqual([80, 100, 120, 140, 160, 180]);
    expect(series.latestHeartRateBpm).toBe(165);
    expect(projectHeartRateToYPercent(130, series.hrBounds!)).toBe(50);
  });
});
