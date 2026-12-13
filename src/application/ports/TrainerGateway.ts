import type { DeviceInformation } from "../../domain/entities/DeviceInformation";
import type { SimulationParameters, TelemetrySample } from "../../domain/entities/TelemetrySample";
import type { TrainerFeatures } from "../../domain/entities/TrainerFeatures";

export type TrainerConnectionState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "error";

export interface TrainerStatusSnapshot {
  readonly state: TrainerConnectionState;
  readonly trainerName: string | null;
  readonly isMock: boolean;
  readonly features: TrainerFeatures | null;
  readonly deviceInfo?: DeviceInformation | undefined;
  readonly errorMessage?: string | undefined;
}

export interface TrainerConnection {
  connect(): Promise<TrainerStatusSnapshot>;
  disconnect(): Promise<void>;
  resetSessionMetrics?(): Promise<void>;
  getStatus(): TrainerStatusSnapshot;
  subscribeStatus(listener: (status: TrainerStatusSnapshot) => void): () => void;
}

export interface TelemetrySource {
  subscribeTelemetry(listener: (sample: TelemetrySample) => void): () => void;
}

export interface ErgControllable {
  setTargetPower(watts: number): Promise<void>;
}

export interface ResistanceControllable {
  setTargetResistance(level: number): Promise<void>;
}

export interface SlopeControllable {
  setSimulationParameters(params: SimulationParameters): Promise<void>;
}

export interface TrainerGateway extends TrainerConnection, TelemetrySource {
  getErgControl(): ErgControllable | null;
  getResistanceControl(): ResistanceControllable | null;
  getSlopeControl(): SlopeControllable | null;
}
