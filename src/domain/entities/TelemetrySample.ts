export interface TelemetrySample {
  readonly timestampMs: number;
  readonly powerWatts?: number | undefined;
  readonly cadenceRpm?: number | undefined;
  readonly speedKmh?: number | undefined;
  readonly distanceMeters?: number | undefined;
  readonly heartRateBpm?: number | undefined;
  readonly resistanceLevel?: number | undefined;
  readonly elapsedSeconds?: number | undefined;
}

export type ControlMode = "erg" | "resistance" | "slope";

export interface SimulationParameters {
  readonly windSpeedMetersPerSecond: number;
  readonly gradePercent: number;
  readonly rollingResistanceCoefficient: number;
  readonly windResistanceCoefficient: number;
}
