import type { PowerSmoothingSeconds } from "../entities/UserProfile";

interface TimestampedPower {
  readonly timestampMs: number;
  readonly powerWatts: number;
}

export class MetricsSmoother {
  private buffer: TimestampedPower[] = [];

  pushPower(timestampMs: number, powerWatts: number, windowSeconds: PowerSmoothingSeconds): number {
    this.buffer.push({ timestampMs, powerWatts });

    if (windowSeconds <= 1) {
      this.buffer = [{ timestampMs, powerWatts }];
      return Math.round(powerWatts);
    }

    const cutoffMs = timestampMs - windowSeconds * 1000;
    this.buffer = this.buffer.filter((entry) => entry.timestampMs >= cutoffMs);

    if (this.buffer.length === 0) {
      return Math.round(powerWatts);
    }

    let sum = 0;
    for (const entry of this.buffer) {
      sum += entry.powerWatts;
    }
    return Math.round(sum / this.buffer.length);
  }

  reset(): void {
    this.buffer = [];
  }
}
