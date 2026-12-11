import type { FtpTestMethod } from "./UserProfile";

export type WorkoutStepKind =
  | "warmup"
  | "steady"
  | "ramp"
  | "interval_on"
  | "interval_off"
  | "cooldown"
  | "freeride";

export type RampStepIncrementWatts = 10 | 15 | 20;

export interface WorkoutStep {
  readonly id: string;
  readonly kind: WorkoutStepKind;
  readonly label: string;
  readonly durationSeconds: number;
  readonly startPowerFactorFtp: number;
  readonly endPowerFactorFtp: number;
  readonly fixedPowerWatts?: number | undefined;
  readonly isFtpTestInterval?: boolean | undefined;
  readonly targetCadenceRpm?: number | undefined;
}

export type WorkoutSource = "builtin" | "imported";

export interface Workout {
  readonly id: string;
  readonly name: string;
  readonly author: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly steps: readonly WorkoutStep[];
  readonly totalDurationSeconds: number;
  readonly source: WorkoutSource;
  readonly importedAtIso?: string | undefined;
  readonly ftpTestMethod?: FtpTestMethod | undefined;
}

export function computeWorkoutDurationSeconds(steps: readonly WorkoutStep[]): number {
  let total = 0;
  for (const step of steps) {
    total += step.durationSeconds;
  }
  return total;
}

export const RAMP_TEST_WORKOUT_ID = "builtin-owf-ftp-test-ramp";
const RAMP_START_WATTS = 100;
const RAMP_STEP_COUNT = 21;
const RAMP_REFERENCE_FTP = 220;

export function buildRampFtpTestWorkout(
  stepIncrementWatts: RampStepIncrementWatts = 20,
): Workout {
  const steps: WorkoutStep[] = [
    {
      id: "ramp-warm",
      kind: "warmup",
      label: "Aufwärmen (100 W)",
      durationSeconds: 300,
      startPowerFactorFtp: RAMP_START_WATTS / RAMP_REFERENCE_FTP,
      endPowerFactorFtp: RAMP_START_WATTS / RAMP_REFERENCE_FTP,
      fixedPowerWatts: RAMP_START_WATTS,
      targetCadenceRpm: 85,
    },
  ];

  for (let idx = 0; idx < RAMP_STEP_COUNT; idx += 1) {
    const watts = RAMP_START_WATTS + idx * stepIncrementWatts;
    const factor = Number((watts / RAMP_REFERENCE_FTP).toFixed(3));
    steps.push({
      id: `ramp-step-${idx + 1}`,
      kind: idx < 4 ? "steady" : idx < 10 ? "interval_on" : "ramp",
      label: `Stufe ${idx + 1} (${watts} W)`,
      durationSeconds: 60,
      startPowerFactorFtp: factor,
      endPowerFactorFtp: factor,
      fixedPowerWatts: watts,
      isFtpTestInterval: true,
    });
  }

  return {
    id: RAMP_TEST_WORKOUT_ID,
    name: `FTP-Test: Stufentest / Ramp (+${stepIncrementWatts} W/min)`,
    author: "web-ftms",
    description: `Kurzes Aufwärmen bei 100 W, danach jede Minute +${stepIncrementWatts} W bis zur Erschöpfung. Berechnung: Beste volle Minute × 0,75.`,
    tags: ["FTP-Test", "Ramp", "Indoor"],
    steps,
    totalDurationSeconds: computeWorkoutDurationSeconds(steps),
    source: "builtin",
    ftpTestMethod: "ramp",
  };
}
