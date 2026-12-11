import { describe, expect, it } from "vitest";
import {
  FTMS_FEATURE_FLAGS,
  FTMS_TARGET_SETTING_FLAGS,
} from "./constants";
import {
  FtmsProtocolError,
  parseFitnessMachineFeature,
} from "./fitnessMachineFeatureParser";

describe("parseFitnessMachineFeature", () => {
  it("extracts machine and target setting capabilities", () => {
    const buffer = new ArrayBuffer(8);
    const view = new DataView(buffer);
    view.setUint32(
      0,
      FTMS_FEATURE_FLAGS.CADENCE_SUPPORTED |
        FTMS_FEATURE_FLAGS.TOTAL_DISTANCE_SUPPORTED |
        FTMS_FEATURE_FLAGS.POWER_MEASUREMENT_SUPPORTED,
      true,
    );
    view.setUint32(
      4,
      FTMS_TARGET_SETTING_FLAGS.POWER_TARGET_SUPPORTED |
        FTMS_TARGET_SETTING_FLAGS.INDOOR_BIKE_SIMULATION_SUPPORTED,
      true,
    );

    const features = parseFitnessMachineFeature(view);

    expect(features.supportsCadence).toBe(true);
    expect(features.supportsDistance).toBe(true);
    expect(features.supportsPower).toBe(true);
    expect(features.supportsHeartRate).toBe(false);
    expect(features.supportsErgControl).toBe(true);
    expect(features.supportsSlopeControl).toBe(true);
    expect(features.supportsResistanceControl).toBe(false);
  });

  it("throws FtmsProtocolError on truncated packet", () => {
    const view = new DataView(new ArrayBuffer(6));
    expect(() => parseFitnessMachineFeature(view)).toThrow(FtmsProtocolError);
  });
});
