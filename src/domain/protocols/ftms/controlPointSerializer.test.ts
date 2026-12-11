import { describe, expect, it } from "vitest";
import {
  FTMS_CONTROL_OP_CODES,
  FTMS_CONTROL_RESULT_CODES,
} from "./constants";
import {
  buildRequestControlCommand,
  buildSetSimulationParametersCommand,
  buildSetTargetPowerCommand,
  buildSetTargetResistanceCommand,
  buildStartOrResumeCommand,
  buildStopOrPauseCommand,
  parseControlPointResponse,
} from "./controlPointSerializer";
import { FtmsProtocolError } from "./fitnessMachineFeatureParser";

describe("controlPointSerializer", () => {
  it("builds Request Control and Start/Stop commands", () => {
    expect(Array.from(buildRequestControlCommand())).toEqual([0x00]);
    expect(Array.from(buildStartOrResumeCommand())).toEqual([0x07]);
    expect(Array.from(buildStopOrPauseCommand("stop"))).toEqual([0x08, 0x01]);
    expect(Array.from(buildStopOrPauseCommand("pause"))).toEqual([0x08, 0x02]);
  });

  it("builds Set Target Power command in Little-Endian sint16 and clamps bounds", () => {
    const cmd = buildSetTargetPowerCommand(260);
    const view = new DataView(cmd.buffer);
    expect(view.getUint8(0)).toBe(FTMS_CONTROL_OP_CODES.SET_TARGET_POWER);
    expect(view.getInt16(1, true)).toBe(260);

    const clamped = buildSetTargetPowerCommand(-20);
    const clampedView = new DataView(clamped.buffer);
    expect(clampedView.getInt16(1, true)).toBe(0);
  });

  it("builds Set Target Resistance Level command with 0.1 resolution", () => {
    const cmd = buildSetTargetResistanceCommand(12.5);
    expect(Array.from(cmd)).toEqual([0x04, 125]);
  });

  it("builds Set Indoor Bike Simulation Parameters command (7 bytes)", () => {
    const cmd = buildSetSimulationParametersCommand({
      windSpeedMetersPerSecond: 1.5,
      gradePercent: -2.5,
      rollingResistanceCoefficient: 0.004,
      windResistanceCoefficient: 0.51,
    });
    const view = new DataView(cmd.buffer);
    expect(cmd.byteLength).toBe(7);
    expect(view.getUint8(0)).toBe(FTMS_CONTROL_OP_CODES.SET_INDOOR_BIKE_SIMULATION);
    expect(view.getInt16(1, true)).toBe(1500);
    expect(view.getInt16(3, true)).toBe(-250);
    expect(view.getUint8(5)).toBe(40);
    expect(view.getUint8(6)).toBe(51);
  });

  it("parses Control Point response indications and rejects invalid packets", () => {
    const okBuffer = new Uint8Array([
      FTMS_CONTROL_OP_CODES.RESPONSE_CODE,
      FTMS_CONTROL_OP_CODES.SET_TARGET_POWER,
      FTMS_CONTROL_RESULT_CODES.SUCCESS,
    ]);
    const parsed = parseControlPointResponse(new DataView(okBuffer.buffer));
    expect(parsed).toEqual({
      requestOpCode: FTMS_CONTROL_OP_CODES.SET_TARGET_POWER,
      resultCode: FTMS_CONTROL_RESULT_CODES.SUCCESS,
      isSuccess: true,
      resultLabel: "Success",
    });

    const badOp = new Uint8Array([0x05, 0x00, 0x01]);
    expect(() => parseControlPointResponse(new DataView(badOp.buffer))).toThrow(FtmsProtocolError);
  });
});
