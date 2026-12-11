import type { Workout, WorkoutStep } from "../entities/Workout";

export const WORKOUT_BIAS_MIN_PERCENT = 50;
export const WORKOUT_BIAS_MAX_PERCENT = 150;

export interface WorkoutExecutionState {
  readonly workout: Workout;
  readonly activeStepIndex: number;
  readonly activeStep: WorkoutStep;
  readonly nextStep: WorkoutStep | null;
  readonly stepElapsedSeconds: number;
  readonly stepRemainingSeconds: number;
  readonly totalElapsedSeconds: number;
  readonly totalRemainingSeconds: number;
  readonly targetPowerWatts: number | null;
  readonly targetCadenceRpm?: number | undefined;
  readonly biasPercent: number;
  readonly isFinished: boolean;
}

export function clampWorkoutBiasPercent(biasPercent: number): number {
  return Math.min(
    WORKOUT_BIAS_MAX_PERCENT,
    Math.max(WORKOUT_BIAS_MIN_PERCENT, Math.round(biasPercent)),
  );
}

export function computeStepStartOffsetSeconds(
  workout: Workout,
  targetStepIndex: number,
): number {
  const clampedIdx = Math.max(0, Math.min(targetStepIndex, workout.steps.length - 1));
  let offset = 0;
  for (let i = 0; i < clampedIdx; i += 1) {
    offset += workout.steps[i]?.durationSeconds ?? 0;
  }
  return offset;
}

export function evaluateWorkoutAtElapsed(
  workout: Workout,
  elapsedSeconds: number,
  ftpWatts: number,
  biasPercent: number = 100,
): WorkoutExecutionState {
  const safeFtp = ftpWatts > 0 ? ftpWatts : 200;
  const safeBias = clampWorkoutBiasPercent(biasPercent);
  const safeElapsed = Math.max(0, elapsedSeconds);
  const totalDuration = workout.totalDurationSeconds;
  const isFinished = safeElapsed >= totalDuration;

  let cumulative = 0;
  let activeIndex = workout.steps.length - 1;
  let stepStart = 0;

  for (let i = 0; i < workout.steps.length; i += 1) {
    const step = workout.steps[i]!;
    const stepEnd = cumulative + step.durationSeconds;
    if (safeElapsed < stepEnd || i === workout.steps.length - 1) {
      activeIndex = i;
      stepStart = cumulative;
      break;
    }
    cumulative = stepEnd;
  }

  const activeStep = workout.steps[activeIndex]!;
  const nextStep =
    activeIndex + 1 < workout.steps.length ? (workout.steps[activeIndex + 1] ?? null) : null;

  const stepElapsedSeconds = Math.min(
    activeStep.durationSeconds,
    Math.max(0, safeElapsed - stepStart),
  );
  const stepRemainingSeconds = Math.max(0, activeStep.durationSeconds - stepElapsedSeconds);

  let targetPowerWatts: number | null = null;
  if (activeStep.kind !== "freeride") {
    if (activeStep.fixedPowerWatts !== undefined) {
      targetPowerWatts = Math.max(
        0,
        Math.round(activeStep.fixedPowerWatts * (safeBias / 100)),
      );
    } else {
      const progress =
        activeStep.durationSeconds > 0
          ? Math.min(1, stepElapsedSeconds / activeStep.durationSeconds)
          : 0;
      const interpolatedFactor =
        activeStep.startPowerFactorFtp +
        (activeStep.endPowerFactorFtp - activeStep.startPowerFactorFtp) * progress;
      targetPowerWatts = Math.max(
        0,
        Math.round(safeFtp * interpolatedFactor * (safeBias / 100)),
      );
    }
  }

  return {
    workout,
    activeStepIndex: activeIndex,
    activeStep,
    nextStep,
    stepElapsedSeconds,
    stepRemainingSeconds,
    totalElapsedSeconds: Math.min(totalDuration, safeElapsed),
    totalRemainingSeconds: Math.max(0, totalDuration - safeElapsed),
    targetPowerWatts,
    ...(activeStep.targetCadenceRpm !== undefined
      ? { targetCadenceRpm: activeStep.targetCadenceRpm }
      : {}),
    biasPercent: safeBias,
    isFinished,
  };
}
