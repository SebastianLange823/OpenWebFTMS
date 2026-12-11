import type { HeartRateSample } from "../../domain/protocols/hrs/heartRateMeasurementParser";

export type HeartRateConnectionState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "error";

export interface HeartRateStatusSnapshot {
  readonly state: HeartRateConnectionState;
  readonly deviceName: string | null;
  readonly errorMessage?: string | undefined;
}

export interface HeartRateConnection {
  connect(): Promise<HeartRateStatusSnapshot>;
  disconnect(): Promise<void>;
  getStatus(): HeartRateStatusSnapshot;
  subscribeStatus(listener: (status: HeartRateStatusSnapshot) => void): () => void;
}

export interface HeartRateSource {
  subscribeHeartRate(listener: (sample: HeartRateSample) => void): () => void;
}

export interface HeartRateGateway extends HeartRateConnection, HeartRateSource {}
