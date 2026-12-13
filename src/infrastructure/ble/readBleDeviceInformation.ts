import type { DeviceInformation } from "../../domain/entities/DeviceInformation";
import {
  parseBatteryLevelCharacteristic,
  parseUtf8Characteristic,
} from "../../domain/protocols/ble/deviceInformationParser";
import {
  BATTERY_LEVEL_CHARACTERISTIC_UUID,
  BATTERY_SERVICE_UUID,
  DEVICE_INFORMATION_CHARACTERISTIC_UUIDS,
  DEVICE_INFORMATION_SERVICE_UUID,
} from "../../domain/protocols/ftms/constants";

async function readStringChar(
  service: BluetoothRemoteGATTService,
  uuid: number,
): Promise<string | undefined> {
  try {
    const ch = await service.getCharacteristic(uuid);
    const val = await ch.readValue();
    return parseUtf8Characteristic(val);
  } catch {
    return undefined;
  }
}

export async function readBleDeviceInformation(
  server: BluetoothRemoteGATTServer,
  deviceName?: string,
): Promise<DeviceInformation> {
  let manufacturerName: string | undefined;
  let modelNumber: string | undefined;
  let serialNumber: string | undefined;
  let hardwareRevision: string | undefined;
  let firmwareRevision: string | undefined;
  let softwareRevision: string | undefined;
  let batteryLevelPercent: number | undefined;

  try {
    const dis = await server.getPrimaryService(DEVICE_INFORMATION_SERVICE_UUID);
    [
      manufacturerName,
      modelNumber,
      serialNumber,
      hardwareRevision,
      firmwareRevision,
      softwareRevision,
    ] = await Promise.all([
      readStringChar(dis, DEVICE_INFORMATION_CHARACTERISTIC_UUIDS.MANUFACTURER_NAME_STRING),
      readStringChar(dis, DEVICE_INFORMATION_CHARACTERISTIC_UUIDS.MODEL_NUMBER_STRING),
      readStringChar(dis, DEVICE_INFORMATION_CHARACTERISTIC_UUIDS.SERIAL_NUMBER_STRING),
      readStringChar(dis, DEVICE_INFORMATION_CHARACTERISTIC_UUIDS.HARDWARE_REVISION_STRING),
      readStringChar(dis, DEVICE_INFORMATION_CHARACTERISTIC_UUIDS.FIRMWARE_REVISION_STRING),
      readStringChar(dis, DEVICE_INFORMATION_CHARACTERISTIC_UUIDS.SOFTWARE_REVISION_STRING),
    ]);
  } catch {
    // Device Information Service (0x180A) is optional
  }

  try {
    const bas = await server.getPrimaryService(BATTERY_SERVICE_UUID);
    const levelChar = await bas.getCharacteristic(BATTERY_LEVEL_CHARACTERISTIC_UUID);
    const levelView = await levelChar.readValue();
    batteryLevelPercent = parseBatteryLevelCharacteristic(levelView);
  } catch {
    // Battery Service (0x180F) is optional
  }

  return {
    ...(deviceName !== undefined ? { deviceName } : {}),
    ...(manufacturerName !== undefined ? { manufacturerName } : {}),
    ...(modelNumber !== undefined ? { modelNumber } : {}),
    ...(serialNumber !== undefined ? { serialNumber } : {}),
    ...(hardwareRevision !== undefined ? { hardwareRevision } : {}),
    ...(firmwareRevision !== undefined ? { firmwareRevision } : {}),
    ...(softwareRevision !== undefined ? { softwareRevision } : {}),
    ...(batteryLevelPercent !== undefined ? { batteryLevelPercent } : {}),
  };
}
