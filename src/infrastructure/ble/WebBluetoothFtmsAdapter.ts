import type {
  ErgControllable,
  ResistanceControllable,
  SlopeControllable,
  TrainerGateway,
  TrainerStatusSnapshot,
} from "../../application/ports/TrainerGateway";
import type { SimulationParameters, TelemetrySample } from "../../domain/entities/TelemetrySample";
import {
  DEFAULT_TRAINER_FEATURES,
  type TrainerFeatures,
} from "../../domain/entities/TrainerFeatures";
import {
  BATTERY_SERVICE_UUID,
  DEVICE_INFORMATION_SERVICE_UUID,
  FTMS_CHARACTERISTIC_UUIDS,
  FTMS_SERVICE_UUID,
} from "../../domain/protocols/ftms/constants";
import {
  buildRequestControlCommand,
  buildResetCommand,
  buildSetSimulationParametersCommand,
  buildSetTargetPowerCommand,
  buildSetTargetResistanceCommand,
  buildStartOrResumeCommand,
  parseControlPointResponse,
} from "../../domain/protocols/ftms/controlPointSerializer";
import { parseFitnessMachineFeature } from "../../domain/protocols/ftms/fitnessMachineFeatureParser";
import { parseIndoorBikeData } from "../../domain/protocols/ftms/indoorBikeDataParser";
import type { EventBus } from "../../domain/services/EventBus";
import { readBleDeviceInformation } from "./readBleDeviceInformation";

const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_DELAY_MS = 1500;

export class WebBluetoothFtmsAdapter
  implements TrainerGateway, ErgControllable, ResistanceControllable, SlopeControllable
{
  private status: TrainerStatusSnapshot = {
    state: "disconnected",
    trainerName: null,
    isMock: false,
    features: null,
  };

  private readonly statusListeners = new Set<(status: TrainerStatusSnapshot) => void>();
  private readonly telemetryListeners = new Set<(sample: TelemetrySample) => void>();

  private device: BluetoothDevice | null = null;
  private indoorBikeDataChar: BluetoothRemoteGATTCharacteristic | null = null;
  private controlPointChar: BluetoothRemoteGATTCharacteristic | null = null;
  private hasControl = false;
  private manualDisconnect = false;
  private commandQueue: Promise<void> = Promise.resolve();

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

  getErgControl(): ErgControllable | null {
    return this.status.features?.supportsErgControl ? this : null;
  }

  getResistanceControl(): ResistanceControllable | null {
    return this.status.features?.supportsResistanceControl ? this : null;
  }

  getSlopeControl(): SlopeControllable | null {
    return this.status.features?.supportsSlopeControl ? this : null;
  }

  async connect(): Promise<TrainerStatusSnapshot> {
    if (typeof navigator === "undefined" || !navigator.bluetooth) {
      this.updateStatus({
        state: "error",
        trainerName: null,
        isMock: false,
        features: null,
        errorMessage: "Web Bluetooth is not available in this browser.",
      });
      return this.status;
    }

    this.manualDisconnect = false;
    this.updateStatus({
      state: "connecting",
      trainerName: null,
      isMock: false,
      features: null,
    });

    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [FTMS_SERVICE_UUID] }],
        optionalServices: [DEVICE_INFORMATION_SERVICE_UUID, BATTERY_SERVICE_UUID],
      });

      this.device = device;
      device.addEventListener("gattserverdisconnected", this.handleUnexpectedDisconnect);

      await this.establishGattSession(device);
      return this.status;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to connect to FTMS trainer";
      this.updateStatus({
        state: "error",
        trainerName: null,
        isMock: false,
        features: null,
        errorMessage: message,
      });
      return this.status;
    }
  }

  async disconnect(): Promise<void> {
    this.manualDisconnect = true;
    const trainerName = this.status.trainerName ?? "FTMS Trainer";

    if (this.indoorBikeDataChar) {
      this.indoorBikeDataChar.removeEventListener(
        "characteristicvaluechanged",
        this.handleIndoorBikeData,
      );
      try {
        await this.indoorBikeDataChar.stopNotifications();
      } catch {
        // Ignore cleanup errors if GATT already disconnected
      }
    }

    if (this.controlPointChar) {
      this.controlPointChar.removeEventListener(
        "characteristicvaluechanged",
        this.handleControlPointIndication,
      );
    }

    if (this.device) {
      this.device.removeEventListener("gattserverdisconnected", this.handleUnexpectedDisconnect);
      if (this.device.gatt?.connected) {
        this.device.gatt.disconnect();
      }
    }

    this.device = null;
    this.indoorBikeDataChar = null;
    this.controlPointChar = null;
    this.hasControl = false;

    this.updateStatus({
      state: "disconnected",
      trainerName: null,
      isMock: false,
      features: null,
    });

    this.eventBus.publish({
      type: "TrainerDisconnected",
      timestampMs: Date.now(),
      trainerName,
      reason: "User disconnected",
    });
  }

  async setTargetPower(watts: number): Promise<void> {
    await this.enqueueControlCommand(buildSetTargetPowerCommand(watts));
  }

  async setTargetResistance(level: number): Promise<void> {
    await this.enqueueControlCommand(buildSetTargetResistanceCommand(level));
  }

  async setSimulationParameters(params: SimulationParameters): Promise<void> {
    await this.enqueueControlCommand(buildSetSimulationParametersCommand(params));
  }

  async resetSessionMetrics(): Promise<void> {
    if (!this.controlPointChar) {
      return;
    }
    try {
      await this.enqueueControlCommand(buildResetCommand());
      await this.writeControlPoint(buildStartOrResumeCommand());
    } catch {
      // Some trainers do not support Reset (0x01); software baseline handles zeroing reliably
    }
  }

  private async establishGattSession(device: BluetoothDevice): Promise<void> {
    if (!device.gatt) {
      throw new Error("Selected Bluetooth device does not expose a GATT server.");
    }

    const server = await device.gatt.connect();
    const ftmsService = await server.getPrimaryService(FTMS_SERVICE_UUID);
    const features = await this.readTrainerFeatures(ftmsService);

    const bikeDataChar = await ftmsService.getCharacteristic(
      FTMS_CHARACTERISTIC_UUIDS.INDOOR_BIKE_DATA,
    );
    bikeDataChar.addEventListener("characteristicvaluechanged", this.handleIndoorBikeData);
    await bikeDataChar.startNotifications();
    this.indoorBikeDataChar = bikeDataChar;

    try {
      const cpChar = await ftmsService.getCharacteristic(
        FTMS_CHARACTERISTIC_UUIDS.FITNESS_MACHINE_CONTROL_POINT,
      );
      cpChar.addEventListener("characteristicvaluechanged", this.handleControlPointIndication);
      await cpChar.startNotifications();
      this.controlPointChar = cpChar;
      this.hasControl = false;
    } catch {
      this.controlPointChar = null;
    }

    const trainerName = device.name ?? "FTMS Smart Trainer";
    const deviceInfo = await readBleDeviceInformation(server, trainerName);
    this.updateStatus({
      state: "connected",
      trainerName,
      isMock: false,
      features,
      deviceInfo,
    });

    this.eventBus.publish({
      type: "TrainerConnected",
      timestampMs: Date.now(),
      trainerName,
      isMock: false,
      features,
    });
  }

  private async readTrainerFeatures(
    service: BluetoothRemoteGATTService,
  ): Promise<TrainerFeatures> {
    try {
      const featureChar = await service.getCharacteristic(
        FTMS_CHARACTERISTIC_UUIDS.FITNESS_MACHINE_FEATURE,
      );
      const dataView = await featureChar.readValue();
      return parseFitnessMachineFeature(dataView);
    } catch {
      return DEFAULT_TRAINER_FEATURES;
    }
  }

  private enqueueControlCommand(payload: Uint8Array): Promise<void> {
    const next = this.commandQueue.then(async () => {
      if (!this.controlPointChar) {
        throw new Error("Trainer does not expose Fitness Machine Control Point (0x2AD9).");
      }
      if (!this.hasControl) {
        await this.writeControlPoint(buildRequestControlCommand());
        await this.writeControlPoint(buildStartOrResumeCommand());
        this.hasControl = true;
      }
      await this.writeControlPoint(payload);
    });

    this.commandQueue = next.catch(() => undefined);
    return next;
  }

  private async writeControlPoint(payload: Uint8Array): Promise<void> {
    if (!this.controlPointChar) {
      return;
    }
    const copy = new Uint8Array(payload.byteLength);
    copy.set(payload);
    if (typeof this.controlPointChar.writeValueWithResponse === "function") {
      await this.controlPointChar.writeValueWithResponse(copy.buffer);
    } else {
      await this.controlPointChar.writeValue(copy.buffer);
    }
  }

  private readonly handleIndoorBikeData = (event: Event): void => {
    const target = event.target as BluetoothRemoteGATTCharacteristic | null;
    if (!target?.value) {
      return;
    }
    try {
      const sample = parseIndoorBikeData(target.value, Date.now());
      for (const listener of this.telemetryListeners) {
        listener(sample);
      }
    } catch {
      // Ignore malformed notification frames safely without crashing telemetry stream
    }
  };

  private readonly handleControlPointIndication = (event: Event): void => {
    const target = event.target as BluetoothRemoteGATTCharacteristic | null;
    if (!target?.value) {
      return;
    }
    try {
      parseControlPointResponse(target.value);
    } catch {
      // Ignore malformed indication frames
    }
  };

  private readonly handleUnexpectedDisconnect = async (): Promise<void> => {
    if (this.manualDisconnect || !this.device) {
      return;
    }

    const trainerName = this.status.trainerName ?? "FTMS Smart Trainer";
    this.hasControl = false;

    for (let attempt = 1; attempt <= MAX_RECONNECT_ATTEMPTS; attempt += 1) {
      this.updateStatus({
        state: "reconnecting",
        trainerName,
        isMock: false,
        features: this.status.features,
        errorMessage: `Signal lost. Reconnecting (${attempt}/${MAX_RECONNECT_ATTEMPTS})...`,
      });

      await new Promise<void>((resolve) => {
        setTimeout(resolve, RECONNECT_DELAY_MS);
      });

      if (this.manualDisconnect || !this.device) {
        return;
      }

      try {
        await this.establishGattSession(this.device);
        return;
      } catch {
        // Retry next attempt
      }
    }

    this.updateStatus({
      state: "error",
      trainerName,
      isMock: false,
      features: null,
      errorMessage: "Connection lost after reconnect attempts.",
    });

    this.eventBus.publish({
      type: "TrainerDisconnected",
      timestampMs: Date.now(),
      trainerName,
      reason: "Connection lost",
    });
  };

  private updateStatus(next: TrainerStatusSnapshot): void {
    this.status = next;
    for (const listener of this.statusListeners) {
      listener(next);
    }
  }
}
