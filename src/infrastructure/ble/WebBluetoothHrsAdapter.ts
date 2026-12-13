import type {
  HeartRateGateway,
  HeartRateStatusSnapshot,
} from "../../application/ports/HeartRateGateway";
import {
  BATTERY_SERVICE_UUID,
  DEVICE_INFORMATION_SERVICE_UUID,
} from "../../domain/protocols/ftms/constants";
import {
  HRS_CHARACTERISTIC_UUIDS,
  HRS_SERVICE_UUID,
} from "../../domain/protocols/hrs/constants";
import {
  parseHeartRateMeasurement,
  type HeartRateSample,
} from "../../domain/protocols/hrs/heartRateMeasurementParser";
import type { EventBus } from "../../domain/services/EventBus";
import { readBleDeviceInformation } from "./readBleDeviceInformation";

const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_DELAY_MS = 1500;

export class WebBluetoothHrsAdapter implements HeartRateGateway {
  private status: HeartRateStatusSnapshot = {
    state: "disconnected",
    deviceName: null,
  };

  private readonly statusListeners = new Set<(status: HeartRateStatusSnapshot) => void>();
  private readonly hrListeners = new Set<(sample: HeartRateSample) => void>();

  private device: BluetoothDevice | null = null;
  private measurementChar: BluetoothRemoteGATTCharacteristic | null = null;
  private manualDisconnect = false;

  constructor(private readonly eventBus: EventBus) {}

  getStatus(): HeartRateStatusSnapshot {
    return this.status;
  }

  subscribeStatus(listener: (status: HeartRateStatusSnapshot) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  subscribeHeartRate(listener: (sample: HeartRateSample) => void): () => void {
    this.hrListeners.add(listener);
    return () => {
      this.hrListeners.delete(listener);
    };
  }

  async connect(): Promise<HeartRateStatusSnapshot> {
    if (typeof navigator === "undefined" || !navigator.bluetooth) {
      this.updateStatus({
        state: "error",
        deviceName: null,
        errorMessage: "Web Bluetooth ist in diesem Browser nicht verfügbar.",
      });
      return this.status;
    }

    this.manualDisconnect = false;
    this.updateStatus({
      state: "connecting",
      deviceName: null,
    });

    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [HRS_SERVICE_UUID] }],
        optionalServices: [DEVICE_INFORMATION_SERVICE_UUID, BATTERY_SERVICE_UUID],
      });

      this.device = device;
      device.addEventListener("gattserverdisconnected", this.handleUnexpectedDisconnect);

      await this.establishGattSession(device);
      return this.status;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Kopplung mit Herzfrequenz-Sensor fehlgeschlagen.";
      this.updateStatus({
        state: "error",
        deviceName: null,
        errorMessage: message,
      });
      return this.status;
    }
  }

  async disconnect(): Promise<void> {
    this.manualDisconnect = true;
    const deviceName = this.status.deviceName ?? "Herzfrequenz-Sensor";

    if (this.measurementChar) {
      this.measurementChar.removeEventListener(
        "characteristicvaluechanged",
        this.handleHeartRateNotification,
      );
      try {
        await this.measurementChar.stopNotifications();
      } catch {
        // Ignore cleanup errors if GATT already disconnected
      }
    }

    if (this.device) {
      this.device.removeEventListener(
        "gattserverdisconnected",
        this.handleUnexpectedDisconnect,
      );
      if (this.device.gatt?.connected) {
        this.device.gatt.disconnect();
      }
    }

    this.device = null;
    this.measurementChar = null;

    this.updateStatus({
      state: "disconnected",
      deviceName: null,
    });

    this.eventBus.publish({
      type: "HeartRateMonitorDisconnected",
      timestampMs: Date.now(),
      deviceName,
      reason: "User disconnected",
    });
  }

  private async establishGattSession(device: BluetoothDevice): Promise<void> {
    if (!device.gatt) {
      throw new Error("Ausgewähltes BLE-Gerät bietet keinen GATT-Server.");
    }

    const server = await device.gatt.connect();
    const hrsService = await server.getPrimaryService(HRS_SERVICE_UUID);
    const hrChar = await hrsService.getCharacteristic(
      HRS_CHARACTERISTIC_UUIDS.HEART_RATE_MEASUREMENT,
    );
    hrChar.addEventListener("characteristicvaluechanged", this.handleHeartRateNotification);
    await hrChar.startNotifications();
    this.measurementChar = hrChar;

    const deviceName = device.name ?? "BLE Herzfrequenz-Sensor";
    const deviceInfo = await readBleDeviceInformation(server, deviceName);
    this.updateStatus({
      state: "connected",
      deviceName,
      deviceInfo,
    });

    this.eventBus.publish({
      type: "HeartRateMonitorConnected",
      timestampMs: Date.now(),
      deviceName,
    });
  }

  private readonly handleHeartRateNotification = (event: Event): void => {
    const target = event.target as BluetoothRemoteGATTCharacteristic | null;
    if (!target?.value) {
      return;
    }
    try {
      const sample = parseHeartRateMeasurement(target.value, Date.now());
      for (const listener of this.hrListeners) {
        listener(sample);
      }
    } catch {
      // Ignore invalid or transient 0-bpm frames safely
    }
  };

  private readonly handleUnexpectedDisconnect = async (): Promise<void> => {
    if (this.manualDisconnect || !this.device) {
      return;
    }

    const deviceName = this.status.deviceName ?? "BLE Herzfrequenz-Sensor";

    for (let attempt = 1; attempt <= MAX_RECONNECT_ATTEMPTS; attempt += 1) {
      this.updateStatus({
        state: "reconnecting",
        deviceName,
        errorMessage: `Signal verloren. Reconnect (${attempt}/${MAX_RECONNECT_ATTEMPTS})…`,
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
      deviceName,
      errorMessage: "Verbindung zum Herzfrequenz-Sensor verloren.",
    });

    this.eventBus.publish({
      type: "HeartRateMonitorDisconnected",
      timestampMs: Date.now(),
      deviceName,
      reason: "Connection lost",
    });
  };

  private updateStatus(next: HeartRateStatusSnapshot): void {
    this.status = next;
    for (const listener of this.statusListeners) {
      listener(next);
    }
  }
}
