import { describe, expect, it } from "vitest";
import { INDOOR_BIKE_DATA_FLAGS } from "./constants";
import { FtmsProtocolError } from "./fitnessMachineFeatureParser";
import { parseIndoorBikeData } from "./indoorBikeDataParser";

describe("parseIndoorBikeData", () => {
  it("parses speed, cadence, distance, power, heart rate, and elapsed time", () => {
    // Flags: bit 0 = 0 (instant speed present), bit 2 (cadence), bit 4 (distance), bit 6 (power), bit 9 (HR), bit 11 (elapsed)
    const flags =
      INDOOR_BIKE_DATA_FLAGS.INSTANTANEOUS_CADENCE_PRESENT |
      INDOOR_BIKE_DATA_FLAGS.TOTAL_DISTANCE_PRESENT |
      INDOOR_BIKE_DATA_FLAGS.INSTANTANEOUS_POWER_PRESENT |
      INDOOR_BIKE_DATA_FLAGS.HEART_RATE_PRESENT |
      INDOOR_BIKE_DATA_FLAGS.ELAPSED_TIME_PRESENT;

    // 2(flags) + 2(speed) + 2(cadence) + 3(distance) + 2(power) + 1(hr) + 2(elapsed) = 14 bytes
    const buffer = new ArrayBuffer(14);
    const view = new DataView(buffer);
    let offset = 0;

    view.setUint16(offset, flags, true);
    offset += 2;
    view.setUint16(offset, 3250, true); // 32.50 km/h
    offset += 2;
    view.setUint16(offset, 180, true); // 90.0 rpm
    offset += 2;
    // uint24 distance = 70000m (0x011170) -> LE bytes: 0x70, 0x11, 0x01
    view.setUint8(offset, 0x70);
    view.setUint8(offset + 1, 0x11);
    view.setUint8(offset + 2, 0x01);
    offset += 3;
    view.setInt16(offset, 245, true); // 245 W
    offset += 2;
    view.setUint8(offset, 152); // 152 bpm
    offset += 1;
    view.setUint16(offset, 900, true); // 900s

    const sample = parseIndoorBikeData(view, 123456);

    expect(sample).toEqual({
      timestampMs: 123456,
      speedKmh: 32.5,
      cadenceRpm: 90,
      distanceMeters: 70000,
      powerWatts: 245,
      heartRateBpm: 152,
      elapsedSeconds: 900,
    });
  });

  it("handles More Data flag = 1 (instantaneous speed omitted) and skips intermediate optional fields", () => {
    const flags =
      INDOOR_BIKE_DATA_FLAGS.MORE_DATA_NO_INSTANT_SPEED |
      INDOOR_BIKE_DATA_FLAGS.AVERAGE_SPEED_PRESENT |
      INDOOR_BIKE_DATA_FLAGS.EXPENDED_ENERGY_PRESENT |
      INDOOR_BIKE_DATA_FLAGS.INSTANTANEOUS_POWER_PRESENT;

    // 2(flags) + 2(avg speed) + 2(power) + 5(energy) = 11 bytes
    const buffer = new ArrayBuffer(11);
    const view = new DataView(buffer);
    view.setUint16(0, flags, true);
    view.setUint16(2, 2500, true); // avg speed skipped
    view.setInt16(4, 195, true); // instantaneous power
    // 5 bytes expended energy skipped

    const sample = parseIndoorBikeData(view, 5000);

    expect(sample.speedKmh).toBeUndefined();
    expect(sample.powerWatts).toBe(195);
    expect(sample.timestampMs).toBe(5000);
  });

  it("throws FtmsProtocolError when packet is truncated", () => {
    const buffer = new ArrayBuffer(3);
    const view = new DataView(buffer);
    // Bit 0 = 0 implies 2 bytes speed after 2 bytes flags -> needs 4 bytes
    view.setUint16(0, 0x0000, true);

    expect(() => parseIndoorBikeData(view, 1000)).toThrow(FtmsProtocolError);
  });
});
