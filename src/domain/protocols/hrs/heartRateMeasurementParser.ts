import {
  HRS_FIELD_SIZES,
  HRS_LIMITS,
  HRS_MEASUREMENT_FLAGS,
} from "./constants";

export class HrsProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HrsProtocolError";
  }
}

export interface HeartRateSample {
  readonly timestampMs: number;
  readonly heartRateBpm: number;
  readonly sensorContactDetected?: boolean | undefined;
  readonly rrIntervalsMs?: readonly number[] | undefined;
}

export function parseHeartRateMeasurement(
  view: DataView,
  timestampMs: number,
): HeartRateSample {
  if (view.byteLength < HRS_FIELD_SIZES.FLAGS + HRS_FIELD_SIZES.UINT8) {
    throw new HrsProtocolError(
      `Heart Rate Measurement packet too short: expected >= 2 bytes, got ${view.byteLength}`,
    );
  }

  let offset = 0;
  const flags = view.getUint8(offset);
  offset += HRS_FIELD_SIZES.FLAGS;

  const isUint16 = (flags & HRS_MEASUREMENT_FLAGS.VALUE_FORMAT_UINT16) !== 0;
  let heartRateBpm: number;

  if (isUint16) {
    if (offset + HRS_FIELD_SIZES.UINT16 > view.byteLength) {
      throw new HrsProtocolError(
        `Truncated 16-bit Heart Rate packet at offset ${offset} (length ${view.byteLength})`,
      );
    }
    heartRateBpm = view.getUint16(offset, true);
    offset += HRS_FIELD_SIZES.UINT16;
  } else {
    heartRateBpm = view.getUint8(offset);
    offset += HRS_FIELD_SIZES.UINT8;
  }

  if (
    heartRateBpm < HRS_LIMITS.MIN_VALID_BPM ||
    heartRateBpm > HRS_LIMITS.MAX_VALID_BPM
  ) {
    throw new HrsProtocolError(
      `Implausible heart rate value: ${heartRateBpm} bpm (expected ${HRS_LIMITS.MIN_VALID_BPM}..${HRS_LIMITS.MAX_VALID_BPM})`,
    );
  }

  const contactSupported = (flags & HRS_MEASUREMENT_FLAGS.SENSOR_CONTACT_SUPPORTED) !== 0;
  const contactDetected = (flags & HRS_MEASUREMENT_FLAGS.SENSOR_CONTACT_DETECTED) !== 0;

  if ((flags & HRS_MEASUREMENT_FLAGS.ENERGY_EXPENDED_PRESENT) !== 0) {
    if (offset + HRS_FIELD_SIZES.ENERGY_EXPENDED > view.byteLength) {
      throw new HrsProtocolError(
        `Truncated Energy Expended field in HRS packet at offset ${offset}`,
      );
    }
    offset += HRS_FIELD_SIZES.ENERGY_EXPENDED;
  }

  let rrIntervalsMs: number[] | undefined;
  if ((flags & HRS_MEASUREMENT_FLAGS.RR_INTERVAL_PRESENT) !== 0) {
    if (offset + HRS_FIELD_SIZES.RR_INTERVAL > view.byteLength) {
      throw new HrsProtocolError(
        `Truncated RR-Interval field in HRS packet at offset ${offset}`,
      );
    }
    rrIntervalsMs = [];
    while (offset + HRS_FIELD_SIZES.RR_INTERVAL <= view.byteLength) {
      const rawRr = view.getUint16(offset, true);
      rrIntervalsMs.push(Math.round(rawRr * HRS_LIMITS.RR_MS_PER_UNIT));
      offset += HRS_FIELD_SIZES.RR_INTERVAL;
    }
  }

  return {
    timestampMs,
    heartRateBpm,
    ...(contactSupported ? { sensorContactDetected: contactDetected } : {}),
    ...(rrIntervalsMs ? { rrIntervalsMs } : {}),
  };
}
