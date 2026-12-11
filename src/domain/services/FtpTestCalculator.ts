import type { TelemetrySample } from "../entities/TelemetrySample";
import type { FtpTestMethod } from "../entities/UserProfile";
import type { Workout } from "../entities/Workout";

export interface FtpTestEvaluationResult {
  readonly method: FtpTestMethod;
  readonly referencePowerWatts: number;
  readonly multiplier: number;
  readonly estimatedFtpWatts: number;
  readonly previousFtpWatts: number;
  readonly deltaWatts: number;
  readonly isValid: boolean;
  readonly validationHint?: string | undefined;
}

interface TimeWindow {
  readonly startSec: number;
  readonly endSec: number;
}

interface TimedPowerSample {
  readonly elapsedSeconds: number;
  readonly powerWatts: number;
}

const MULTIPLIER_BY_METHOD: Record<FtpTestMethod, number> = {
  twenty_min: 0.95,
  ramp: 0.75,
  two_by_eight_min: 0.9,
};

function extractTestWindows(workout: Workout): readonly TimeWindow[] {
  const windows: TimeWindow[] = [];
  let cursor = 0;

  for (const step of workout.steps) {
    const startSec = cursor;
    const endSec = cursor + step.durationSeconds;
    if (step.isFtpTestInterval) {
      windows.push({ startSec, endSec });
    }
    cursor = endSec;
  }

  return windows;
}

function mergeContiguousWindows(windows: readonly TimeWindow[]): readonly TimeWindow[] {
  if (windows.length === 0) {
    return [];
  }
  const merged: TimeWindow[] = [];
  let current = windows[0]!;

  for (let i = 1; i < windows.length; i += 1) {
    const next = windows[i]!;
    if (next.startSec <= current.endSec) {
      current = { startSec: current.startSec, endSec: Math.max(current.endSec, next.endSec) };
    } else {
      merged.push(current);
      current = next;
    }
  }
  merged.push(current);
  return merged;
}

function collectValidSamples(samples: readonly TelemetrySample[]): readonly TimedPowerSample[] {
  return samples
    .filter(
      (s): s is TelemetrySample & { readonly powerWatts: number; readonly elapsedSeconds: number } =>
        s.powerWatts !== undefined &&
        s.elapsedSeconds !== undefined &&
        s.elapsedSeconds >= 0,
    )
    .map((s) => ({
      elapsedSeconds: s.elapsedSeconds,
      powerWatts: Math.max(0, s.powerWatts),
    }))
    .sort((a, b) => a.elapsedSeconds - b.elapsedSeconds);
}

function samplesInWindow(
  samples: readonly TimedPowerSample[],
  window: TimeWindow,
): readonly TimedPowerSample[] {
  return samples.filter(
    (s) => s.elapsedSeconds >= window.startSec && s.elapsedSeconds < window.endSec,
  );
}

function meanWatts(samples: readonly TimedPowerSample[]): number {
  if (samples.length === 0) {
    return 0;
  }
  let sum = 0;
  for (const s of samples) {
    sum += s.powerWatts;
  }
  return sum / samples.length;
}

function computeBestRolling60sAverage(samples: readonly TimedPowerSample[]): number | null {
  if (samples.length < 30) {
    return null;
  }
  const first = samples[0]!;
  const last = samples[samples.length - 1]!;
  if (last.elapsedSeconds - first.elapsedSeconds < 59) {
    return null;
  }

  let bestAvg = 0;
  let left = 0;
  let runningSum = 0;

  for (let right = 0; right < samples.length; right += 1) {
    const rightSample = samples[right]!;
    runningSum += rightSample.powerWatts;

    while (
      left < right &&
      rightSample.elapsedSeconds - samples[left]!.elapsedSeconds > 59
    ) {
      runningSum -= samples[left]!.powerWatts;
      left += 1;
    }

    const windowSpan = rightSample.elapsedSeconds - samples[left]!.elapsedSeconds;
    const count = right - left + 1;
    if (windowSpan >= 59 && count >= 30) {
      const avg = runningSum / count;
      if (avg > bestAvg) {
        bestAvg = avg;
      }
    }
  }

  return bestAvg > 0 ? bestAvg : null;
}

function buildInvalidResult(
  method: FtpTestMethod,
  previousFtpWatts: number,
  hint: string,
): FtpTestEvaluationResult {
  return {
    method,
    referencePowerWatts: 0,
    multiplier: MULTIPLIER_BY_METHOD[method],
    estimatedFtpWatts: previousFtpWatts,
    previousFtpWatts,
    deltaWatts: 0,
    isValid: false,
    validationHint: hint,
  };
}

export function evaluateFtpTest(
  workout: Workout,
  samples: readonly TelemetrySample[],
  previousFtpWatts: number,
): FtpTestEvaluationResult | null {
  if (!workout.ftpTestMethod) {
    return null;
  }

  const method = workout.ftpTestMethod;
  const multiplier = MULTIPLIER_BY_METHOD[method];
  const rawWindows = extractTestWindows(workout);
  const windows = mergeContiguousWindows(rawWindows);
  const validSamples = collectValidSamples(samples);

  if (method === "twenty_min") {
    const testWindow = windows[0];
    if (!testWindow) {
      return buildInvalidResult(method, previousFtpWatts, "Kein 20-Minuten-Testblock gefunden.");
    }
    const intervalSamples = samplesInWindow(validSamples, testWindow);
    if (intervalSamples.length < 5) {
      return buildInvalidResult(
        method,
        previousFtpWatts,
        "Für die Auswertung des 20-Minuten-Tests liegen zu wenige Messpunkte im Testblock vor.",
      );
    }
    const avg = meanWatts(intervalSamples);
    const referencePowerWatts = Math.round(avg);
    const estimatedFtpWatts = Math.round(avg * multiplier);
    return {
      method,
      referencePowerWatts,
      multiplier,
      estimatedFtpWatts,
      previousFtpWatts,
      deltaWatts: estimatedFtpWatts - previousFtpWatts,
      isValid: true,
    };
  }

  if (method === "two_by_eight_min") {
    const w1 = windows[0];
    const w2 = windows[1];
    if (!w1 || !w2) {
      return buildInvalidResult(method, previousFtpWatts, "Test-Intervalle unvollständig.");
    }
    const s1 = samplesInWindow(validSamples, w1);
    const s2 = samplesInWindow(validSamples, w2);
    if (s1.length < 5 || s2.length < 5) {
      return buildInvalidResult(
        method,
        previousFtpWatts,
        "Beide 8-Minuten-Testintervalle müssen Messpunkte enthalten, um die FTP zu berechnen.",
      );
    }
    const avg1 = meanWatts(s1);
    const avg2 = meanWatts(s2);
    const combinedAvg = (avg1 + avg2) / 2;
    const referencePowerWatts = Math.round(combinedAvg);
    const estimatedFtpWatts = Math.round(combinedAvg * multiplier);
    return {
      method,
      referencePowerWatts,
      multiplier,
      estimatedFtpWatts,
      previousFtpWatts,
      deltaWatts: estimatedFtpWatts - previousFtpWatts,
      isValid: true,
    };
  }

  // Ramp test: find best 60-second rolling average across all ramp test steps
  const rampWindow = windows[0];
  if (!rampWindow) {
    return buildInvalidResult(method, previousFtpWatts, "Keine Stufenblöcke im Ramp-Test gefunden.");
  }
  const rampSamples = samplesInWindow(validSamples, rampWindow);
  const best60s = computeBestRolling60sAverage(rampSamples);
  if (best60s === null) {
    return buildInvalidResult(
      method,
      previousFtpWatts,
      "Für den Ramp-Test wird mindestens 1 volle Minute (60 Sekunden) in den Belastungsstufen benötigt.",
    );
  }

  const referencePowerWatts = Math.round(best60s);
  const estimatedFtpWatts = Math.round(best60s * multiplier);
  return {
    method,
    referencePowerWatts,
    multiplier,
    estimatedFtpWatts,
    previousFtpWatts,
    deltaWatts: estimatedFtpWatts - previousFtpWatts,
    isValid: true,
  };
}
