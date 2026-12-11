import { describe, expect, it } from "vitest";
import { HRS_MEASUREMENT_FLAGS } from "./constants";
import {
  HrsProtocolError,
  parseHeartRateMeasurement,
} from "./heartRateMeasurementParser";

describe("parseHeartRateMeasurement", () => {
  it("AC-01: parses 8-bit and 16-bit heart rate values and sensor contact flags", () => {
    const flags8 =
      HRS_MEASUREMENT_FLAGS.SENSOR_CONTACT_SUPPORTED |
      HRS_MEASUREMENT_FLAGS.SENSOR_CONTACT_DETECTED;
    const buf8 = new Uint8Array([flags8, 148]);
    expect(parseHeartRateMeasurement(new DataView(buf8.buffer), 1000)).toEqual({
      timestampMs: 1000,
      heartRateBpm: 148,
      sensorContactDetected: true,
    });

    const buf16 = new ArrayBuffer(3);
    const view16 = new DataView(buf16);
    view16.setUint8(0, HRS_MEASUREMENT_FLAGS.VALUE_FORMAT_UINT16);
    view16.setUint16(1, 182, true);
    expect(parseHeartRateMeasurement(view16, 2000)).toEqual({
      timestampMs: 2000,
      heartRateBpm: 182,
    });
  });

  it("AC-02: skips Energy Expended, parses RR intervals, and rejects truncated/invalid frames", () => {
    const flags =
      HRS_MEASUREMENT_FLAGS.ENERGY_EXPENDED_PRESENT |
      HRS_MEASUREMENT_FLAGS.RR_INTERVAL_PRESENT;
    // 1(flags) + 1(hr=150) + 2(energy=120) + 4(2x RR: 1024 -> 1000ms, 512 -> 500ms) = 8 bytes
    const buf = new ArrayBuffer(8);
    const view = new DataView(buf);
    view.setUint8(0, flags);
    view.setUint8(1, 150);
    view.setUint16(2, 120, true);
    view.setUint16(4, 1024, true);
    view.setUint16(6, 512, true);

    const parsed = parseHeartRateMeasurement(view, 3000);
    expect(parsed).toEqual({
      timestampMs: 3000,
      heartRateBpm: 150,
      rrIntervalsMs: [1000, 500],
    });

    // Truncated 16-bit packet
    expect(() =>
      parseHeartRateMeasurement(
        new DataView(new Uint8Array([HRS_MEASUREMENT_FLAGS.VALUE_FORMAT_UINT16, 120]).buffer),
        4000,
      ),
    ).toThrow(HrsProtocolError);

    // Zero heart rate (no skin contact)
    expect(() =>
      parseHeartRateMeasurement(new DataView(new Uint8Array([0x00, 0]).buffer), 5000),
    ).toThrow(HrsProtocolError);
  });
});
