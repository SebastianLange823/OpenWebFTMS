import type { TelemetrySample } from "../../entities/TelemetrySample";
import {
  FTMS_FIELD_BYTE_SIZES,
  FTMS_SCALING,
  INDOOR_BIKE_DATA_FLAGS,
} from "./constants";
import { FtmsProtocolError } from "./fitnessMachineFeatureParser";

interface MutableTelemetryFields {
  speedKmh?: number;
  cadenceRpm?: number;
  distanceMeters?: number;
  resistanceLevel?: number;
  powerWatts?: number;
  heartRateBpm?: number;
  elapsedSeconds?: number;
}

class BinaryCursor {
  private offset = 0;

  constructor(private readonly view: DataView) {}

  private ensureAvailable(bytes: number, fieldName: string): void {
    if (this.offset + bytes > this.view.byteLength) {
      throw new FtmsProtocolError(
        `Truncated Indoor Bike Data packet while reading ${fieldName} at offset ${this.offset} (need ${bytes} bytes, length ${this.view.byteLength})`,
      );
    }
  }

  readUint8(fieldName: string): number {
    this.ensureAvailable(FTMS_FIELD_BYTE_SIZES.UINT8, fieldName);
    const val = this.view.getUint8(this.offset);
    this.offset += FTMS_FIELD_BYTE_SIZES.UINT8;
    return val;
  }

  readUint16(fieldName: string): number {
    this.ensureAvailable(FTMS_FIELD_BYTE_SIZES.UINT16, fieldName);
    const val = this.view.getUint16(this.offset, true);
    this.offset += FTMS_FIELD_BYTE_SIZES.UINT16;
    return val;
  }

  readSint16(fieldName: string): number {
    this.ensureAvailable(FTMS_FIELD_BYTE_SIZES.SINT16, fieldName);
    const val = this.view.getInt16(this.offset, true);
    this.offset += FTMS_FIELD_BYTE_SIZES.SINT16;
    return val;
  }

  readUint24(fieldName: string): number {
    this.ensureAvailable(FTMS_FIELD_BYTE_SIZES.UINT24, fieldName);
    const b0 = this.view.getUint8(this.offset);
    const b1 = this.view.getUint8(this.offset + 1);
    const b2 = this.view.getUint8(this.offset + 2);
    this.offset += FTMS_FIELD_BYTE_SIZES.UINT24;
    return b0 | (b1 << 8) | (b2 << 16);
  }

  skip(bytes: number, fieldName: string): void {
    this.ensureAvailable(bytes, fieldName);
    this.offset += bytes;
  }
}

export function parseIndoorBikeData(view: DataView, timestampMs: number): TelemetrySample {
  const cursor = new BinaryCursor(view);
  const flags = cursor.readUint16("Flags");
  const fields: MutableTelemetryFields = {};

  if ((flags & INDOOR_BIKE_DATA_FLAGS.MORE_DATA_NO_INSTANT_SPEED) === 0) {
    fields.speedKmh = Number(
      (cursor.readUint16("InstantaneousSpeed") * FTMS_SCALING.SPEED_KMH_PER_UNIT).toFixed(2),
    );
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.AVERAGE_SPEED_PRESENT) !== 0) {
    cursor.skip(FTMS_FIELD_BYTE_SIZES.UINT16, "AverageSpeed");
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.INSTANTANEOUS_CADENCE_PRESENT) !== 0) {
    fields.cadenceRpm = Math.round(
      cursor.readUint16("InstantaneousCadence") * FTMS_SCALING.CADENCE_RPM_PER_UNIT,
    );
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.AVERAGE_CADENCE_PRESENT) !== 0) {
    cursor.skip(FTMS_FIELD_BYTE_SIZES.UINT16, "AverageCadence");
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.TOTAL_DISTANCE_PRESENT) !== 0) {
    fields.distanceMeters = cursor.readUint24("TotalDistance");
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.RESISTANCE_LEVEL_PRESENT) !== 0) {
    fields.resistanceLevel = cursor.readSint16("ResistanceLevel");
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.INSTANTANEOUS_POWER_PRESENT) !== 0) {
    fields.powerWatts = cursor.readSint16("InstantaneousPower");
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.AVERAGE_POWER_PRESENT) !== 0) {
    cursor.skip(FTMS_FIELD_BYTE_SIZES.SINT16, "AveragePower");
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.EXPENDED_ENERGY_PRESENT) !== 0) {
    cursor.skip(FTMS_FIELD_BYTE_SIZES.EXPENDED_ENERGY, "ExpendedEnergy");
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.HEART_RATE_PRESENT) !== 0) {
    fields.heartRateBpm = cursor.readUint8("HeartRate");
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.METABOLIC_EQUIVALENT_PRESENT) !== 0) {
    cursor.skip(FTMS_FIELD_BYTE_SIZES.UINT8, "MetabolicEquivalent");
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.ELAPSED_TIME_PRESENT) !== 0) {
    fields.elapsedSeconds = cursor.readUint16("ElapsedTime");
  }

  if ((flags & INDOOR_BIKE_DATA_FLAGS.REMAINING_TIME_PRESENT) !== 0) {
    cursor.skip(FTMS_FIELD_BYTE_SIZES.UINT16, "RemainingTime");
  }

  return {
    timestampMs,
    ...fields,
  };
}
