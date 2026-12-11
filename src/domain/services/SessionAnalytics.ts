import type { TelemetrySample } from "../entities/TelemetrySample";
import {
  summarizeSessionSamples,
  type TrainingSession,
} from "../entities/TrainingSession";
import {
  buildPowerChartSeries,
  computeMinuteTicks,
  computeWattTicks,
  type PowerChartBounds,
  type PowerChartInputPoint,
  type PowerChartSeries,
} from "./PowerChartSeries";

export interface InspectedTelemetryPoint {
  readonly elapsedSeconds: number;
  readonly elapsedMinutes: number;
  readonly powerWatts: number | null;
  readonly cadenceRpm: number | null;
  readonly heartRateBpm: number | null;
  readonly speedKmh: number | null;
  readonly distanceMeters: number | null;
}

export interface SessionStatisticsSummary {
  readonly sessionId: string;
  readonly trainerName: string;
  readonly startedAtIso: string;
  readonly elapsedSeconds: number;
  readonly totalDistanceMeters: number;
  readonly averagePowerWatts: number;
  readonly maxPowerWatts: number;
  readonly averageCadenceRpm: number;
  readonly averageHeartRateBpm: number | null;
  readonly maxHeartRateBpm: number | null;
  readonly chartInputs: readonly PowerChartInputPoint[];
}

export interface SessionComparisonDelta {
  readonly averagePowerDeltaWatts: number;
  readonly maxPowerDeltaWatts: number;
  readonly averageCadenceDeltaRpm: number;
  readonly averageHeartRateDeltaBpm: number | null;
  readonly distanceDeltaMeters: number;
  readonly durationDeltaSeconds: number;
}

export interface SessionComparisonModel {
  readonly sessionA: SessionStatisticsSummary;
  readonly sessionB: SessionStatisticsSummary;
  readonly seriesA: PowerChartSeries;
  readonly seriesB: PowerChartSeries;
  readonly sharedBounds: PowerChartBounds;
  readonly sharedXTicksMinutes: readonly number[];
  readonly sharedYTicksWatts: readonly number[];
  readonly delta: SessionComparisonDelta;
}

export interface ComparisonInspectedPoint {
  readonly targetMinutes: number;
  readonly pointA: InspectedTelemetryPoint | null;
  readonly pointB: InspectedTelemetryPoint | null;
  readonly powerDeltaWatts: number | null;
}

function resolveSampleElapsedSeconds(sample: TelemetrySample, startedAtMs: number): number {
  if (sample.elapsedSeconds !== undefined && sample.elapsedSeconds >= 0) {
    return sample.elapsedSeconds;
  }
  if (Number.isFinite(startedAtMs)) {
    return Math.max(0, Math.round((sample.timestampMs - startedAtMs) / 1000));
  }
  return 0;
}

function toInspectedPoint(
  sample: TelemetrySample,
  elapsedSeconds: number,
): InspectedTelemetryPoint {
  return {
    elapsedSeconds,
    elapsedMinutes: elapsedSeconds / 60,
    powerWatts: sample.powerWatts !== undefined ? Math.max(0, Math.round(sample.powerWatts)) : null,
    cadenceRpm: sample.cadenceRpm !== undefined ? Math.round(sample.cadenceRpm) : null,
    heartRateBpm: sample.heartRateBpm !== undefined ? Math.round(sample.heartRateBpm) : null,
    speedKmh: sample.speedKmh !== undefined ? Number(sample.speedKmh.toFixed(1)) : null,
    distanceMeters:
      sample.distanceMeters !== undefined ? Math.round(sample.distanceMeters) : null,
  };
}

export function buildSessionStatistics(session: TrainingSession): SessionStatisticsSummary {
  const startedAtMs = Date.parse(session.startedAtIso);
  const computedSummary = summarizeSessionSamples(session.samples);

  const chartInputs: PowerChartInputPoint[] = [];
  for (const sample of session.samples) {
    const elapsedSec = resolveSampleElapsedSeconds(sample, startedAtMs);
    if (sample.powerWatts !== undefined) {
      chartInputs.push({
        elapsedSeconds: elapsedSec,
        actualPowerWatts: Math.max(0, Math.round(sample.powerWatts)),
        ...(sample.heartRateBpm !== undefined && sample.heartRateBpm > 0
          ? { heartRateBpm: Math.round(sample.heartRateBpm) }
          : {}),
      });
    }
  }

  const avgHr =
    session.averageHeartRateBpm ?? computedSummary.averageHeartRateBpm ?? null;
  const maxHr =
    session.maxHeartRateBpm ?? computedSummary.maxHeartRateBpm ?? null;

  return {
    sessionId: session.id,
    trainerName: session.trainerName,
    startedAtIso: session.startedAtIso,
    elapsedSeconds: session.elapsedSeconds,
    totalDistanceMeters:
      session.totalDistanceMeters > 0
        ? session.totalDistanceMeters
        : computedSummary.totalDistanceMeters,
    averagePowerWatts:
      session.averagePowerWatts > 0
        ? session.averagePowerWatts
        : computedSummary.averagePowerWatts,
    maxPowerWatts:
      session.maxPowerWatts > 0
        ? session.maxPowerWatts
        : computedSummary.maxPowerWatts,
    averageCadenceRpm:
      session.averageCadenceRpm > 0
        ? session.averageCadenceRpm
        : computedSummary.averageCadenceRpm,
    averageHeartRateBpm: avgHr,
    maxHeartRateBpm: maxHr,
    chartInputs,
  };
}

export function findNearestSampleAtMinutes(
  samples: readonly TelemetrySample[],
  targetMinutes: number,
  startedAtIso: string,
): InspectedTelemetryPoint | null {
  if (samples.length === 0) {
    return null;
  }

  const startedAtMs = Date.parse(startedAtIso);
  const targetSeconds = Math.max(0, targetMinutes * 60);

  let bestSample = samples[0]!;
  let bestElapsed = resolveSampleElapsedSeconds(bestSample, startedAtMs);
  let bestDist = Math.abs(bestElapsed - targetSeconds);

  for (let i = 1; i < samples.length; i += 1) {
    const candidate = samples[i]!;
    const elapsed = resolveSampleElapsedSeconds(candidate, startedAtMs);
    const dist = Math.abs(elapsed - targetSeconds);
    if (dist < bestDist) {
      bestDist = dist;
      bestSample = candidate;
      bestElapsed = elapsed;
    }
  }

  return toInspectedPoint(bestSample, bestElapsed);
}

export function buildSessionComparison(
  rawSessionA: TrainingSession,
  rawSessionB: TrainingSession,
): SessionComparisonModel {
  const sessionA = buildSessionStatistics(rawSessionA);
  const sessionB = buildSessionStatistics(rawSessionB);

  const seriesA = buildPowerChartSeries(sessionA.chartInputs);
  const seriesB = buildPowerChartSeries(sessionB.chartInputs);

  const sharedMaxMinutes = Math.max(seriesA.bounds.maxMinutes, seriesB.bounds.maxMinutes);
  const sharedMaxWatts = Math.max(seriesA.bounds.maxWatts, seriesB.bounds.maxWatts);
  const sharedBounds: PowerChartBounds = {
    minMinutes: 0,
    maxMinutes: sharedMaxMinutes,
    minWatts: 0,
    maxWatts: sharedMaxWatts,
  };

  const averageHeartRateDeltaBpm =
    sessionA.averageHeartRateBpm !== null && sessionB.averageHeartRateBpm !== null
      ? sessionA.averageHeartRateBpm - sessionB.averageHeartRateBpm
      : null;

  return {
    sessionA,
    sessionB,
    seriesA,
    seriesB,
    sharedBounds,
    sharedXTicksMinutes: computeMinuteTicks(sharedMaxMinutes),
    sharedYTicksWatts: computeWattTicks(sharedMaxWatts),
    delta: {
      averagePowerDeltaWatts: sessionA.averagePowerWatts - sessionB.averagePowerWatts,
      maxPowerDeltaWatts: sessionA.maxPowerWatts - sessionB.maxPowerWatts,
      averageCadenceDeltaRpm: sessionA.averageCadenceRpm - sessionB.averageCadenceRpm,
      averageHeartRateDeltaBpm,
      distanceDeltaMeters: sessionA.totalDistanceMeters - sessionB.totalDistanceMeters,
      durationDeltaSeconds: sessionA.elapsedSeconds - sessionB.elapsedSeconds,
    },
  };
}

function getMaxRecordedSeconds(session: TrainingSession): number {
  const startedAtMs = Date.parse(session.startedAtIso);
  let maxSec = session.elapsedSeconds;
  for (const sample of session.samples) {
    const sec = resolveSampleElapsedSeconds(sample, startedAtMs);
    if (sec > maxSec) {
      maxSec = sec;
    }
  }
  return maxSec;
}

export function findComparisonAtMinutes(
  rawSessionA: TrainingSession,
  rawSessionB: TrainingSession,
  targetMinutes: number,
): ComparisonInspectedPoint {
  const targetSeconds = Math.max(0, targetMinutes * 60);
  const maxSecA = getMaxRecordedSeconds(rawSessionA);
  const maxSecB = getMaxRecordedSeconds(rawSessionB);

  const pointA =
    targetSeconds <= maxSecA + 2
      ? findNearestSampleAtMinutes(rawSessionA.samples, targetMinutes, rawSessionA.startedAtIso)
      : null;
  const pointB =
    targetSeconds <= maxSecB + 2
      ? findNearestSampleAtMinutes(rawSessionB.samples, targetMinutes, rawSessionB.startedAtIso)
      : null;

  const powerDeltaWatts =
    pointA?.powerWatts !== null &&
    pointA?.powerWatts !== undefined &&
    pointB?.powerWatts !== null &&
    pointB?.powerWatts !== undefined
      ? pointA.powerWatts - pointB.powerWatts
      : null;

  return {
    targetMinutes,
    pointA,
    pointB,
    powerDeltaWatts,
  };
}
