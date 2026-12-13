import type {
  ErgControllable,
  ResistanceControllable,
  SlopeControllable,
  TrainerGateway,
  TrainerStatusSnapshot,
} from "../../application/ports/TrainerGateway";
import type {
  ControlMode,
  SimulationParameters,
  TelemetrySample,
} from "../../domain/entities/TelemetrySample";
import type { TrainerFeatures } from "../../domain/entities/TrainerFeatures";
import type { EventBus } from "../../domain/services/EventBus";

const MOCK_FEATURES: TrainerFeatures = {
  supportsSpeed: true,
  supportsCadence: true,
  supportsDistance: true,
  supportsResistanceTelemetry: true,
  supportsPower: true,
  supportsHeartRate: true,
  supportsResistanceControl: true,
  supportsErgControl: true,
  supportsSlopeControl: true,
};

export class MockTrainerAdapter
  implements TrainerGateway, ErgControllable, ResistanceControllable, SlopeControllable
{
  private status: TrainerStatusSnapshot = {
    state: "disconnected",
    trainerName: null,
    isMock: true,
    features: null,
  };

  private readonly statusListeners = new Set<(status: TrainerStatusSnapshot) => void>();
  private readonly telemetryListeners = new Set<(sample: TelemetrySample) => void>();

  private timerId: ReturnType<typeof setInterval> | null = null;
  private controlMode: ControlMode = "erg";
  private targetPowerWatts = 180;
  private targetResistanceLevel = 5;
  private slopePercent = 0;

  private currentPowerWatts = 120;
  private totalDistanceMeters = 0;
  private elapsedSeconds = 0;
  private tickCount = 0;

  constructor(private readonly eventBus: EventBus) {}

  getStatus(): TrainerStatusSnapshot {
    return this.status;
  }

  subscribeStatus(listener: (status: TrainerStatusSnapshot) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  subscribeTelemetry(listener: (sample: TelemetrySample) => void): () => void {
    this.telemetryListeners.add(listener);
    return () => {
      this.telemetryListeners.delete(listener);
    };
  }

  getErgControl(): ErgControllable {
    return this;
  }

  getResistanceControl(): ResistanceControllable {
    return this;
  }

  getSlopeControl(): SlopeControllable {
    return this;
  }

  async connect(): Promise<TrainerStatusSnapshot> {
    this.updateStatus({
      state: "connecting",
      trainerName: "Virtual FTMS Simulator",
      isMock: true,
      features: null,
    });

    this.elapsedSeconds = 0;
    this.totalDistanceMeters = 0;
    this.tickCount = 0;
    this.currentPowerWatts = this.targetPowerWatts;

    this.updateStatus({
      state: "connected",
      trainerName: "Virtual FTMS Simulator",
      isMock: true,
      features: MOCK_FEATURES,
      deviceInfo: {
        deviceName: "Virtual FTMS Simulator",
        manufacturerName: "OpenWebFTMS Virtual Lab",
        modelNumber: "Mock-FTMS-v1",
        hardwareRevision: "Virtual-Rev-1",
        firmwareRevision: "1.0.0-sim",
        softwareRevision: "OpenWebFTMS Simulator",
        batteryLevelPercent: 100,
      },
    });

    this.eventBus.publish({
      type: "TrainerConnected",
      timestampMs: Date.now(),
      trainerName: "Virtual FTMS Simulator",
      isMock: true,
      features: MOCK_FEATURES,
    });

    this.startTelemetryLoop();
    return this.status;
  }

  async disconnect(): Promise<void> {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }

    const prevName = this.status.trainerName ?? "Virtual FTMS Simulator";
    this.updateStatus({
      state: "disconnected",
      trainerName: null,
      isMock: true,
      features: null,
    });

    this.eventBus.publish({
      type: "TrainerDisconnected",
      timestampMs: Date.now(),
      trainerName: prevName,
      reason: "User disconnected simulator",
    });
  }

  async setTargetPower(watts: number): Promise<void> {
    this.controlMode = "erg";
    this.targetPowerWatts = Math.max(0, Math.min(2000, Math.round(watts)));
  }

  async setTargetResistance(level: number): Promise<void> {
    this.controlMode = "resistance";
    this.targetResistanceLevel = Math.max(0, Math.min(25, Number(level.toFixed(1))));
  }

  async setSimulationParameters(params: SimulationParameters): Promise<void> {
    this.controlMode = "slope";
    this.slopePercent = Math.max(-25, Math.min(25, params.gradePercent));
  }

  async resetSessionMetrics(): Promise<void> {
    this.elapsedSeconds = 0;
    this.totalDistanceMeters = 0;
    this.tickCount = 0;
  }

  private startTelemetryLoop(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
    }
    this.timerId = setInterval(() => {
      this.emitSample();
    }, 1000);
  }

  private emitSample(): void {
    this.tickCount += 1;
    this.elapsedSeconds += 1;

    const naturalOscillation = Math.sin(this.tickCount * 0.45) * 4;
    const cadenceRpm = Math.round(88 + Math.sin(this.tickCount * 0.25) * 4);

    let desiredPower = this.targetPowerWatts;
    if (this.controlMode === "resistance") {
      desiredPower = Math.round(60 + this.targetResistanceLevel * 22 + (cadenceRpm - 85) * 2);
    } else if (this.controlMode === "slope") {
      desiredPower = Math.round(160 + this.slopePercent * 18 + (cadenceRpm - 85) * 2.5);
    }

    this.currentPowerWatts = Math.max(
      0,
      Math.round(this.currentPowerWatts * 0.55 + (desiredPower + naturalOscillation) * 0.45),
    );

    const speedKmh = Number(
      Math.max(5, Math.min(65, 11 + Math.sqrt(this.currentPowerWatts) * 1.45 - this.slopePercent * 0.9)).toFixed(2),
    );
    const metersPerSecond = speedKmh / 3.6;
    this.totalDistanceMeters = Math.round(this.totalDistanceMeters + metersPerSecond);

    const heartRateBpm = Math.round(
      Math.min(188, 102 + this.currentPowerWatts * 0.23 + Math.sin(this.tickCount * 0.1) * 2),
    );

    const sample: TelemetrySample = {
      timestampMs: Date.now(),
      powerWatts: this.currentPowerWatts,
      cadenceRpm,
      speedKmh,
      distanceMeters: this.totalDistanceMeters,
      resistanceLevel: Math.round(this.targetResistanceLevel),
      heartRateBpm,
      elapsedSeconds: this.elapsedSeconds,
    };

    for (const listener of this.telemetryListeners) {
      listener(sample);
    }
  }

  private updateStatus(next: TrainerStatusSnapshot): void {
    this.status = next;
    for (const listener of this.statusListeners) {
      listener(next);
    }
  }
}
