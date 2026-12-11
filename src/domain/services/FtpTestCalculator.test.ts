import { describe, expect, it } from "vitest";
import type { TelemetrySample } from "../entities/TelemetrySample";
import { recordMeasuredFtpInProfile, DEFAULT_USER_PROFILE } from "../entities/UserProfile";
import { buildRampFtpTestWorkout, type Workout } from "../entities/Workout";
import { evaluateFtpTest } from "./FtpTestCalculator";

const TWENTY_MIN_FTP_WORKOUT: Workout = {
  id: "test-ftp-20min",
  name: "20-Min FTP Test",
  author: "Test",
  description: "",
  tags: ["FTP-Test"],
  source: "builtin",
  ftpTestMethod: "twenty_min",
  totalDurationSeconds: 1470 + 1200 + 720,
  steps: [
    {
      id: "pre",
      kind: "warmup",
      label: "Warmup & Vorbelastung",
      durationSeconds: 1470,
      startPowerFactorFtp: 0.5,
      endPowerFactorFtp: 0.8,
    },
    {
      id: "test-20",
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
      label: "Cooldown",
      durationSeconds: 720,
      startPowerFactorFtp: 0.5,
      endPowerFactorFtp: 0.4,
    },
  ],
};

const TWO_BY_EIGHT_FTP_WORKOUT: Workout = {
  id: "test-ftp-2x8min",
  name: "2x8 FTP Test",
  author: "Test",
  description: "",
  tags: ["FTP-Test"],
  source: "builtin",
  ftpTestMethod: "two_by_eight_min",
  totalDurationSeconds: 600 + 480 + 600 + 480 + 300,
  steps: [
    {
      id: "warm",
      kind: "warmup",
      label: "Aufwärmen",
      durationSeconds: 600,
      startPowerFactorFtp: 0.5,
      endPowerFactorFtp: 0.7,
    },
    {
      id: "int-1",
      kind: "freeride",
      label: "Test 1",
      durationSeconds: 480,
      startPowerFactorFtp: 1.05,
      endPowerFactorFtp: 1.05,
      isFtpTestInterval: true,
    },
    {
      id: "rest",
      kind: "interval_off",
      label: "Pause",
      durationSeconds: 600,
      startPowerFactorFtp: 0.5,
      endPowerFactorFtp: 0.5,
    },
    {
      id: "int-2",
      kind: "freeride",
      label: "Test 2",
      durationSeconds: 480,
      startPowerFactorFtp: 1.05,
      endPowerFactorFtp: 1.05,
      isFtpTestInterval: true,
    },
    {
      id: "cool",
      kind: "cooldown",
      label: "Cooldown",
      durationSeconds: 300,
      startPowerFactorFtp: 0.5,
      endPowerFactorFtp: 0.4,
    },
  ],
};

function makeSamples(
  startSec: number,
  count: number,
  watts: number,
): TelemetrySample[] {
  return Array.from({ length: count }, (_, idx) => ({
    timestampMs: (startSec + idx) * 1000,
    elapsedSeconds: startSec + idx,
    powerWatts: watts,
  }));
}

describe("FtpTestCalculator", () => {
  it("AC-01: evaluates 20-minute FTP test using 0.95 multiplier", () => {
    // Test block starts after: 1470s
    const samples = makeSamples(1470, 1200, 250);

    const result = evaluateFtpTest(TWENTY_MIN_FTP_WORKOUT, samples, 220);

    expect(result).toEqual({
      method: "twenty_min",
      referencePowerWatts: 250,
      multiplier: 0.95,
      estimatedFtpWatts: 238,
      previousFtpWatts: 220,
      deltaWatts: 18,
      isValid: true,
    });
  });

  it("AC-02: evaluates Ramp test using best 60s average * 0.75 regardless of old FTP", () => {
    const rampWorkout = buildRampFtpTestWorkout(20);
    // Warmup is 300s; steps start at 300s (100W..300W)
    const samples = [
      ...makeSamples(300, 60, 100),
      ...makeSamples(360, 60, 260),
      ...makeSamples(420, 60, 300),
    ];

    const result = evaluateFtpTest(rampWorkout, samples, 150);

    expect(result).toMatchObject({
      method: "ramp",
      referencePowerWatts: 300,
      multiplier: 0.75,
      estimatedFtpWatts: 225,
      previousFtpWatts: 150,
      deltaWatts: 75,
      isValid: true,
    });

    const tooShort = evaluateFtpTest(rampWorkout, makeSamples(300, 25, 150), 200);
    expect(tooShort?.isValid).toBe(false);
  });

  it("AC-03: evaluates 2x8-minute test using 0.90 of both intervals and rejects missing 2nd interval", () => {
    // Interval 1: 600..1080s, Rest: 1080..1680s, Interval 2: 1680..2160s
    const samples = [
      ...makeSamples(600, 480, 270),
      ...makeSamples(1680, 480, 250),
    ];

    const result = evaluateFtpTest(TWO_BY_EIGHT_FTP_WORKOUT, samples, 220);
    expect(result).toMatchObject({
      method: "two_by_eight_min",
      referencePowerWatts: 260,
      multiplier: 0.9,
      estimatedFtpWatts: 234,
      isValid: true,
    });

    const missingSecond = evaluateFtpTest(
      TWO_BY_EIGHT_FTP_WORKOUT,
      makeSamples(600, 480, 270),
      220,
    );
    expect(missingSecond?.isValid).toBe(false);
  });

  it("AC-05 & AC-06: builds configurable ramp increments and records valid FTP in user profile", () => {
    const lightRamp = buildRampFtpTestWorkout(10);
    expect(lightRamp.steps[1]?.fixedPowerWatts).toBe(100);
    expect(lightRamp.steps[2]?.fixedPowerWatts).toBe(110);

    const updated = recordMeasuredFtpInProfile(DEFAULT_USER_PROFILE, {
      id: "ftp-1",
      measuredAtIso: "2026-12-10T19:00:00.000Z",
      method: "twenty_min",
      referencePowerWatts: 250,
      ftpWatts: 238,
    });

    expect(updated.ftpWatts).toBe(238);
    expect(updated.ftpHistory).toHaveLength(1);
    expect(updated.ftpHistory?.[0]?.ftpWatts).toBe(238);
  });
});
