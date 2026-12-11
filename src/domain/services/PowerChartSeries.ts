import type { Workout, WorkoutStep } from "../entities/Workout";
import { calculatePowerZone, type PowerZoneInfo } from "./PowerZoneCalculator";

export const MAX_CHART_POINTS = 360;
const MIN_CHART_MINUTES = 1;
const MIN_CHART_MAX_WATTS = 250;
const Y_HEADROOM_FACTOR = 1.15;
const Y_STEP_ROUNDING_WATTS = 50;

export interface PowerChartInputPoint {
  readonly elapsedSeconds: number;
  readonly actualPowerWatts: number;
  readonly targetPowerWatts?: number | undefined;
  readonly heartRateBpm?: number | undefined;
}

export interface PowerChartPoint {
  readonly elapsedSeconds: number;
  readonly elapsedMinutes: number;
  readonly actualPowerWatts: number;
  readonly targetPowerWatts?: number | undefined;
  readonly heartRateBpm?: number | undefined;
}

export interface HeartRateBounds {
  readonly minBpm: number;
  readonly maxBpm: number;
}

export interface PowerChartBounds {
  readonly minMinutes: 0;
  readonly maxMinutes: number;
  readonly minWatts: 0;
  readonly maxWatts: number;
}

export interface PowerChartCoordinate {
  readonly xPercent: number;
  readonly yPercent: number;
}

export interface WorkoutProfilePoint {
  readonly elapsedMinutes: number;
  readonly watts: number;
}

export interface WorkoutProfileSegment {
  readonly points: readonly WorkoutProfilePoint[];
}

export interface WorkoutZoneBlock {
  readonly id: string;
  readonly label: string;
  readonly startMinutes: number;
  readonly endMinutes: number;
  readonly startWatts: number;
  readonly endWatts: number;
  readonly zone: PowerZoneInfo;
  readonly isFreeRide: boolean;
  readonly isFtpTestInterval: boolean;
}

export interface WorkoutChartProfile {
  readonly segments: readonly WorkoutProfileSegment[];
  readonly blocks: readonly WorkoutZoneBlock[];
  readonly totalPlannedMinutes: number;
  readonly maxPlannedWatts: number;
}

export interface TargetComplianceStatus {
  readonly status: "on_target" | "below" | "above";
  readonly deltaWatts: number;
  readonly toleranceWatts: number;
}

export interface PowerChartSeries {
  readonly points: readonly PowerChartPoint[];
  readonly bounds: PowerChartBounds;
  readonly hrBounds: HeartRateBounds | null;
  readonly xTicksMinutes: readonly number[];
  readonly yTicksWatts: readonly number[];
  readonly hrTicksBpm: readonly number[];
  readonly latestPowerWatts: number | null;
  readonly latestHeartRateBpm: number | null;
  readonly averagePowerWatts: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function computeAdaptiveMaxMinutes(
  maxObservedMinutes: number,
  workoutPlannedMinutes: number,
): number {
  if (workoutPlannedMinutes > 0) {
    return Number(
      Math.max(MIN_CHART_MINUTES, workoutPlannedMinutes, maxObservedMinutes).toFixed(2),
    );
  }
  if (maxObservedMinutes <= MIN_CHART_MINUTES) {
    return MIN_CHART_MINUTES;
  }
  return Math.ceil(maxObservedMinutes);
}

function selectMinuteTickStep(maxMinutes: number): number {
  if (maxMinutes <= 2) return 0.5;
  if (maxMinutes <= 6) return 1;
  if (maxMinutes <= 14) return 2;
  if (maxMinutes <= 35) return 5;
  if (maxMinutes <= 70) return 10;
  if (maxMinutes <= 120) return 15;
  return 30;
}

export function computeMinuteTicks(maxMinutes: number): readonly number[] {
  const step = selectMinuteTickStep(maxMinutes);
  const ticks: number[] = [];
  for (let m = 0; m < maxMinutes; m += step) {
    ticks.push(Number(m.toFixed(2)));
  }
  const roundedMax = Number(maxMinutes.toFixed(2));
  const lastTick = ticks[ticks.length - 1];
  if (lastTick !== undefined && roundedMax - lastTick < step * 0.4 && ticks.length > 1) {
    ticks[ticks.length - 1] = roundedMax;
  } else if (lastTick !== roundedMax) {
    ticks.push(roundedMax);
  }
  return ticks;
}

function computeNiceMaxWatts(peakWatts: number): number {
  if (peakWatts <= 0) {
    return MIN_CHART_MAX_WATTS;
  }
  const withHeadroom = peakWatts * Y_HEADROOM_FACTOR;
  const rounded = Math.ceil(withHeadroom / Y_STEP_ROUNDING_WATTS) * Y_STEP_ROUNDING_WATTS;
  return Math.max(MIN_CHART_MAX_WATTS, rounded);
}

export function computeWattTicks(maxWatts: number): readonly number[] {
  const intervalCount = 5;
  const rawStep = maxWatts / intervalCount;
  const step = Math.max(50, Math.ceil(rawStep / 50) * 50);
  const ticks: number[] = [];
  for (let w = 0; w <= maxWatts; w += step) {
    ticks.push(w);
  }
  if (ticks[ticks.length - 1] !== maxWatts) {
    ticks.push(maxWatts);
  }
  return ticks;
}

function interpolateStepWatts(
  step: WorkoutStep,
  offsetIntoStepSec: number,
  safeFtp: number,
  biasMultiplier: number,
): number {
  if (step.fixedPowerWatts !== undefined) {
    return Math.max(0, Math.round(step.fixedPowerWatts * biasMultiplier));
  }
  const ratio =
    step.durationSeconds > 0
      ? clamp(offsetIntoStepSec / step.durationSeconds, 0, 1)
      : 0;
  const factor =
    step.startPowerFactorFtp + (step.endPowerFactorFtp - step.startPowerFactorFtp) * ratio;
  return Math.max(0, Math.round(safeFtp * factor * biasMultiplier));
}

function appendWorkoutSliceSegments(
  workout: Workout,
  sliceStartWorkoutSec: number,
  sliceEndWorkoutSec: number,
  chartShiftSec: number,
  safeFtp: number,
  biasMultiplier: number,
  segments: WorkoutProfileSegment[],
  blocks: WorkoutZoneBlock[],
  slicePrefix: string,
): number {
  if (sliceEndWorkoutSec <= sliceStartWorkoutSec) {
    return 0;
  }

  let currentPoints: WorkoutProfilePoint[] = [];
  let maxWatts = 0;
  let stepStartW = 0;

  const flushCurrent = () => {
    if (currentPoints.length >= 2) {
      segments.push({ points: currentPoints });
    }
    currentPoints = [];
  };

  for (const step of workout.steps) {
    const stepEndW = stepStartW + step.durationSeconds;
    const overlapStartW = Math.max(sliceStartWorkoutSec, stepStartW);
    const overlapEndW = Math.min(sliceEndWorkoutSec, stepEndW);

    if (overlapEndW > overlapStartW) {
      const startMinutes = Math.max(0, overlapStartW - chartShiftSec) / 60;
      const endMinutes = Math.max(0, overlapEndW - chartShiftSec) / 60;
      const isFreeRide = step.kind === "freeride";
      const effectiveBias = isFreeRide ? 1 : biasMultiplier;
      const startWatts = interpolateStepWatts(
        step,
        overlapStartW - stepStartW,
        safeFtp,
        effectiveBias,
      );
      const endWatts = interpolateStepWatts(
        step,
        overlapEndW - stepStartW,
        safeFtp,
        effectiveBias,
      );
      maxWatts = Math.max(maxWatts, startWatts, endWatts);
      const midWatts = Math.round((startWatts + endWatts) / 2);

      blocks.push({
        id: `${slicePrefix}-${step.id}`,
        label: step.label,
        startMinutes,
        endMinutes,
        startWatts,
        endWatts,
        zone: calculatePowerZone(midWatts, safeFtp),
        isFreeRide,
        isFtpTestInterval: Boolean(step.isFtpTestInterval),
      });

      if (isFreeRide) {
        // FreeRide / All-Out FTP test intervals have no forced ERG target line.
        flushCurrent();
      } else {
        currentPoints.push({
          elapsedMinutes: startMinutes,
          watts: startWatts,
        });
        currentPoints.push({
          elapsedMinutes: endMinutes,
          watts: endWatts,
        });
      }
    }

    stepStartW = stepEndW;
  }

  flushCurrent();
  return maxWatts;
}

export function buildWorkoutChartProfile(
  workout: Workout,
  ftpWatts: number,
  biasPercent: number = 100,
  skipOffsetSeconds: number = 0,
  currentElapsedSeconds: number = 0,
): WorkoutChartProfile {
  const safeFtp = ftpWatts > 0 ? ftpWatts : 200;
  const safeBias = clamp(Math.round(biasPercent), 50, 150);
  const biasMultiplier = safeBias / 100;
  const safeSkip = Math.max(0, skipOffsetSeconds);
  const safeCurrent = Math.max(0, currentElapsedSeconds);

  const segments: WorkoutProfileSegment[] = [];
  const blocks: WorkoutZoneBlock[] = [];
  let maxPlannedWatts = 0;

  if (safeSkip === 0) {
    maxPlannedWatts = appendWorkoutSliceSegments(
      workout,
      0,
      workout.totalDurationSeconds,
      0,
      safeFtp,
      biasMultiplier,
      segments,
      blocks,
      "full",
    );
    return {
      segments,
      blocks,
      totalPlannedMinutes: workout.totalDurationSeconds / 60,
      maxPlannedWatts,
    };
  }

  const pastMax = appendWorkoutSliceSegments(
    workout,
    0,
    Math.min(safeCurrent, workout.totalDurationSeconds),
    0,
    safeFtp,
    biasMultiplier,
    segments,
    blocks,
    "past",
  );
  const futureStartWorkoutSec = Math.min(
    workout.totalDurationSeconds,
    safeCurrent + safeSkip,
  );
  const futureMax = appendWorkoutSliceSegments(
    workout,
    futureStartWorkoutSec,
    workout.totalDurationSeconds,
    safeSkip,
    safeFtp,
    biasMultiplier,
    segments,
    blocks,
    "future",
  );

  const totalPlannedSeconds = Math.max(
    safeCurrent,
    workout.totalDurationSeconds - safeSkip,
  );

  return {
    segments,
    blocks,
    totalPlannedMinutes: totalPlannedSeconds / 60,
    maxPlannedWatts: Math.max(pastMax, futureMax),
  };
}

export function evaluateTargetCompliance(
  actualPowerWatts: number,
  targetPowerWatts: number,
): TargetComplianceStatus {
  const deltaWatts = Math.round(actualPowerWatts - targetPowerWatts);
  const toleranceWatts = Math.max(10, Math.round(targetPowerWatts * 0.05));

  if (Math.abs(deltaWatts) <= toleranceWatts) {
    return { status: "on_target", deltaWatts, toleranceWatts };
  }
  return {
    status: deltaWatts < 0 ? "below" : "above",
    deltaWatts,
    toleranceWatts,
  };
}

function downsamplePoints(points: readonly PowerChartPoint[]): readonly PowerChartPoint[] {
  if (points.length <= MAX_CHART_POINTS) {
    return points;
  }

  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) {
    return points;
  }

  const middleBuckets = MAX_CHART_POINTS - 2;
  const middleCount = points.length - 2;
  const bucketSize = middleCount / middleBuckets;
  const result: PowerChartPoint[] = [first];

  for (let bucketIdx = 0; bucketIdx < middleBuckets; bucketIdx += 1) {
    const startIdx = 1 + Math.floor(bucketIdx * bucketSize);
    const endIdx = Math.min(points.length - 1, 1 + Math.floor((bucketIdx + 1) * bucketSize));
    const slice = points.slice(startIdx, Math.max(startIdx + 1, endIdx));

    let secSum = 0;
    let powerSum = 0;
    let targetSum = 0;
    let targetCount = 0;
    let hrSum = 0;
    let hrCount = 0;

    for (const pt of slice) {
      secSum += pt.elapsedSeconds;
      powerSum += pt.actualPowerWatts;
      if (pt.targetPowerWatts !== undefined) {
        targetSum += pt.targetPowerWatts;
        targetCount += 1;
      }
      if (pt.heartRateBpm !== undefined) {
        hrSum += pt.heartRateBpm;
        hrCount += 1;
      }
    }

    const avgSeconds = secSum / slice.length;
    const basePoint: PowerChartPoint = {
      elapsedSeconds: Math.round(avgSeconds),
      elapsedMinutes: avgSeconds / 60,
      actualPowerWatts: Math.round(powerSum / slice.length),
      ...(targetCount > 0 ? { targetPowerWatts: Math.round(targetSum / targetCount) } : {}),
      ...(hrCount > 0 ? { heartRateBpm: Math.round(hrSum / hrCount) } : {}),
    };
    result.push(basePoint);
  }

  result.push(last);
  return result;
}

function computeHeartRateScale(
  minObservedBpm: number,
  maxObservedBpm: number,
): { readonly bounds: HeartRateBounds; readonly ticks: readonly number[] } {
  const minBpm = Math.max(40, Math.min(80, Math.floor((minObservedBpm - 10) / 20) * 20));
  const maxBpm = Math.min(220, Math.max(180, Math.ceil((maxObservedBpm + 10) / 20) * 20));
  const span = maxBpm - minBpm;
  const step = span > 100 ? 40 : 20;
  const ticks: number[] = [];
  for (let b = minBpm; b <= maxBpm; b += step) {
    ticks.push(b);
  }
  if (ticks[ticks.length - 1] !== maxBpm) {
    ticks.push(maxBpm);
  }
  return { bounds: { minBpm, maxBpm }, ticks };
}

export function buildPowerChartSeries(
  inputPoints: readonly PowerChartInputPoint[],
  workoutProfile?: WorkoutChartProfile | null,
): PowerChartSeries {
  const plannedMaxMinutes = workoutProfile?.totalPlannedMinutes ?? 0;
  const plannedMaxWatts = workoutProfile?.maxPlannedWatts ?? 0;

  if (inputPoints.length === 0) {
    const maxMinutes = computeAdaptiveMaxMinutes(0, plannedMaxMinutes);
    const maxWatts = computeNiceMaxWatts(plannedMaxWatts);
    const bounds: PowerChartBounds = {
      minMinutes: 0,
      maxMinutes,
      minWatts: 0,
      maxWatts,
    };
    return {
      points: [],
      bounds,
      hrBounds: null,
      xTicksMinutes: computeMinuteTicks(bounds.maxMinutes),
      yTicksWatts: computeWattTicks(bounds.maxWatts),
      hrTicksBpm: [],
      latestPowerWatts: null,
      latestHeartRateBpm: null,
      averagePowerWatts: 0,
    };
  }

  let peakWatts = plannedMaxWatts;
  let powerSum = 0;
  let maxSeconds = 0;
  let minObservedBpm = Infinity;
  let maxObservedBpm = 0;
  let latestHeartRateBpm: number | null = null;

  const normalized: PowerChartPoint[] = inputPoints.map((pt) => {
    const safeSeconds = Math.max(0, pt.elapsedSeconds);
    const safePower = Math.max(0, Math.round(pt.actualPowerWatts));
    const safeTarget =
      pt.targetPowerWatts !== undefined ? Math.max(0, Math.round(pt.targetPowerWatts)) : undefined;
    const safeHr =
      pt.heartRateBpm !== undefined && pt.heartRateBpm > 0
        ? Math.round(pt.heartRateBpm)
        : undefined;

    if (safeSeconds > maxSeconds) {
      maxSeconds = safeSeconds;
    }
    if (safePower > peakWatts) {
      peakWatts = safePower;
    }
    if (safeTarget !== undefined && safeTarget > peakWatts) {
      peakWatts = safeTarget;
    }
    if (safeHr !== undefined) {
      if (safeHr < minObservedBpm) {
        minObservedBpm = safeHr;
      }
      if (safeHr > maxObservedBpm) {
        maxObservedBpm = safeHr;
      }
      latestHeartRateBpm = safeHr;
    }
    powerSum += safePower;

    return {
      elapsedSeconds: safeSeconds,
      elapsedMinutes: safeSeconds / 60,
      actualPowerWatts: safePower,
      ...(safeTarget !== undefined ? { targetPowerWatts: safeTarget } : {}),
      ...(safeHr !== undefined ? { heartRateBpm: safeHr } : {}),
    };
  });

  const maxMinutes = computeAdaptiveMaxMinutes(maxSeconds / 60, plannedMaxMinutes);
  const maxWatts = computeNiceMaxWatts(peakWatts);
  const bounds: PowerChartBounds = {
    minMinutes: 0,
    maxMinutes,
    minWatts: 0,
    maxWatts,
  };
  const hrScale =
    maxObservedBpm > 0 ? computeHeartRateScale(minObservedBpm, maxObservedBpm) : null;

  const downsampled = downsamplePoints(normalized);
  const lastPoint = normalized[normalized.length - 1];

  return {
    points: downsampled,
    bounds,
    hrBounds: hrScale?.bounds ?? null,
    xTicksMinutes: computeMinuteTicks(maxMinutes),
    yTicksWatts: computeWattTicks(maxWatts),
    hrTicksBpm: hrScale?.ticks ?? [],
    latestPowerWatts: lastPoint ? lastPoint.actualPowerWatts : null,
    latestHeartRateBpm,
    averagePowerWatts: Math.round(powerSum / normalized.length),
  };
}

export function projectHeartRateToYPercent(bpm: number, hrBounds: HeartRateBounds): number {
  const span = hrBounds.maxBpm - hrBounds.minBpm;
  if (span <= 0) {
    return 100;
  }
  return clamp(100 - ((bpm - hrBounds.minBpm) / span) * 100, 0, 100);
}

export function projectWattToYPercent(watts: number, bounds: PowerChartBounds): number {
  if (bounds.maxWatts <= 0) {
    return 100;
  }
  return clamp(100 - (watts / bounds.maxWatts) * 100, 0, 100);
}

export function projectMinutesToXPercent(minutes: number, bounds: PowerChartBounds): number {
  if (bounds.maxMinutes <= 0) {
    return 0;
  }
  return clamp((minutes / bounds.maxMinutes) * 100, 0, 100);
}

export function projectChartPoint(
  point: PowerChartPoint,
  bounds: PowerChartBounds,
): PowerChartCoordinate {
  return {
    xPercent: projectMinutesToXPercent(point.elapsedMinutes, bounds),
    yPercent: projectWattToYPercent(point.actualPowerWatts, bounds),
  };
}
