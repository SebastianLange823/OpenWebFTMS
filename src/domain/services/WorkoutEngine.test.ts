import { describe, expect, it } from "vitest";
import type { Workout } from "../entities/Workout";
import {
  computeStepStartOffsetSeconds,
  evaluateWorkoutAtElapsed,
} from "./WorkoutEngine";

const TEST_WORKOUT: Workout = {
  id: "w-1",
  name: "Engine Test",
  author: "Test",
  description: "",
  tags: [],
  source: "builtin",
  totalDurationSeconds: 600,
  steps: [
    {
      id: "s1",
      kind: "ramp",
      label: "Warm-up",
      durationSeconds: 100,
      startPowerFactorFtp: 0.5,
      endPowerFactorFtp: 1.0,
    },
    {
      id: "s2",
      kind: "steady",
      label: "Threshold",
      durationSeconds: 300,
      startPowerFactorFtp: 1.0,
      endPowerFactorFtp: 1.0,
      targetCadenceRpm: 90,
    },
    {
      id: "s3",
      kind: "freeride",
      label: "Free",
      durationSeconds: 200,
      startPowerFactorFtp: 0,
      endPowerFactorFtp: 0,
    },
  ],
};

describe("WorkoutEngine", () => {
  it("AC-03: interpolates ramp power, applies bias, and returns null watts for FreeRide", () => {
    // At 50s into 100s ramp from 0.50 to 1.00 => factor 0.75 * 200W = 150W
    const rampMid = evaluateWorkoutAtElapsed(TEST_WORKOUT, 50, 200, 100);
    expect(rampMid.activeStepIndex).toBe(0);
    expect(rampMid.targetPowerWatts).toBe(150);
    expect(rampMid.stepRemainingSeconds).toBe(50);

    // Steady block at 150s with 110% bias => 200W * 1.1 = 220W
    const steadyBiased = evaluateWorkoutAtElapsed(TEST_WORKOUT, 150, 200, 110);
    expect(steadyBiased.activeStepIndex).toBe(1);
    expect(steadyBiased.targetPowerWatts).toBe(220);
    expect(steadyBiased.targetCadenceRpm).toBe(90);

    // FreeRide at 450s => targetPowerWatts null
    const free = evaluateWorkoutAtElapsed(TEST_WORKOUT, 450, 200, 100);
    expect(free.activeStepIndex).toBe(2);
    expect(free.targetPowerWatts).toBeNull();
  });

  it("AC-04: marks workout finished at totalDurationSeconds and computes skip offsets", () => {
    expect(computeStepStartOffsetSeconds(TEST_WORKOUT, 0)).toBe(0);
    expect(computeStepStartOffsetSeconds(TEST_WORKOUT, 1)).toBe(100);
    expect(computeStepStartOffsetSeconds(TEST_WORKOUT, 2)).toBe(400);

    const done = evaluateWorkoutAtElapsed(TEST_WORKOUT, 600, 200, 100);
    expect(done.isFinished).toBe(true);
    expect(done.totalRemainingSeconds).toBe(0);
  });

  it("AC-04: uses fixedPowerWatts directly when defined on a step (e.g. Ramp Test)", () => {
    const fixedWorkout: Workout = {
      ...TEST_WORKOUT,
      steps: [
        {
          id: "r1",
          kind: "steady",
          label: "Step 140W",
          durationSeconds: 60,
          startPowerFactorFtp: 0.5,
          endPowerFactorFtp: 0.5,
          fixedPowerWatts: 140,
        },
      ],
      totalDurationSeconds: 60,
    };

    const evalOldFtp = evaluateWorkoutAtElapsed(fixedWorkout, 15, 100, 100);
    const evalHighFtp = evaluateWorkoutAtElapsed(fixedWorkout, 15, 350, 100);
    expect(evalOldFtp.targetPowerWatts).toBe(140);
    expect(evalHighFtp.targetPowerWatts).toBe(140);
  });
});
