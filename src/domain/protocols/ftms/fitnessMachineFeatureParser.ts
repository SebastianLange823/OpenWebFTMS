import type { TrainerFeatures } from "../../entities/TrainerFeatures";
import {
  FTMS_FEATURE_FLAGS,
  FTMS_FIELD_BYTE_SIZES,
  FTMS_TARGET_SETTING_FLAGS,
} from "./constants";

export class FtmsProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FtmsProtocolError";
  }
}

export function parseFitnessMachineFeature(view: DataView): TrainerFeatures {
  if (view.byteLength < FTMS_FIELD_BYTE_SIZES.FEATURE_PACKET_MIN) {
    throw new FtmsProtocolError(
      `Fitness Machine Feature packet too short: expected >= ${FTMS_FIELD_BYTE_SIZES.FEATURE_PACKET_MIN} bytes, got ${view.byteLength}`,
    );
  }

  const machineFeatures = view.getUint32(0, true);
  const targetFeatures = view.getUint32(4, true);

  return {
    supportsSpeed: (machineFeatures & FTMS_FEATURE_FLAGS.AVERAGE_SPEED_SUPPORTED) !== 0 || true,
    supportsCadence: (machineFeatures & FTMS_FEATURE_FLAGS.CADENCE_SUPPORTED) !== 0,
    supportsDistance: (machineFeatures & FTMS_FEATURE_FLAGS.TOTAL_DISTANCE_SUPPORTED) !== 0,
    supportsResistanceTelemetry:
      (machineFeatures & FTMS_FEATURE_FLAGS.RESISTANCE_LEVEL_SUPPORTED) !== 0,
    supportsHeartRate:
      (machineFeatures & FTMS_FEATURE_FLAGS.HEART_RATE_MEASUREMENT_SUPPORTED) !== 0,
    supportsPower: (machineFeatures & FTMS_FEATURE_FLAGS.POWER_MEASUREMENT_SUPPORTED) !== 0,
    supportsResistanceControl:
      (targetFeatures & FTMS_TARGET_SETTING_FLAGS.RESISTANCE_TARGET_SUPPORTED) !== 0,
    supportsErgControl: (targetFeatures & FTMS_TARGET_SETTING_FLAGS.POWER_TARGET_SUPPORTED) !== 0,
    supportsSlopeControl:
      (targetFeatures & FTMS_TARGET_SETTING_FLAGS.INDOOR_BIKE_SIMULATION_SUPPORTED) !== 0,
  };
}
