import type { SimulationParameters } from "../../entities/TelemetrySample";
import {
  FTMS_CONTROL_OP_CODES,
  FTMS_CONTROL_RESULT_CODES,
  FTMS_FIELD_BYTE_SIZES,
  FTMS_POWER_LIMITS,
  FTMS_SCALING,
  FTMS_STOP_PAUSE_PARAMETERS,
} from "./constants";
import { FtmsProtocolError } from "./fitnessMachineFeatureParser";

export interface ControlPointResponse {
  readonly requestOpCode: number;
  readonly resultCode: number;
  readonly isSuccess: boolean;
  readonly resultLabel: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function buildRequestControlCommand(): Uint8Array {
  return new Uint8Array([FTMS_CONTROL_OP_CODES.REQUEST_CONTROL]);
}

export function buildResetCommand(): Uint8Array {
  return new Uint8Array([FTMS_CONTROL_OP_CODES.RESET]);
}

export function buildStartOrResumeCommand(): Uint8Array {
  return new Uint8Array([FTMS_CONTROL_OP_CODES.START_OR_RESUME]);
}

export function buildStopOrPauseCommand(mode: "stop" | "pause"): Uint8Array {
  const param =
    mode === "stop" ? FTMS_STOP_PAUSE_PARAMETERS.STOP : FTMS_STOP_PAUSE_PARAMETERS.PAUSE;
  return new Uint8Array([FTMS_CONTROL_OP_CODES.STOP_OR_PAUSE, param]);
}

export function buildSetTargetPowerCommand(targetPowerWatts: number): Uint8Array {
  const clampedWatts = Math.round(
    clamp(targetPowerWatts, FTMS_POWER_LIMITS.MIN_WATTS, FTMS_POWER_LIMITS.MAX_WATTS),
  );
  const buffer = new ArrayBuffer(3);
  const view = new DataView(buffer);
  view.setUint8(0, FTMS_CONTROL_OP_CODES.SET_TARGET_POWER);
  view.setInt16(1, clampedWatts, true);
  return new Uint8Array(buffer);
}

export function buildSetTargetResistanceCommand(resistanceLevel: number): Uint8Array {
  const scaled = Math.round(
    clamp(
      resistanceLevel * FTMS_SCALING.RESISTANCE_COMMAND_UNITS_PER_LEVEL,
      FTMS_POWER_LIMITS.UINT8_MIN,
      FTMS_POWER_LIMITS.UINT8_MAX,
    ),
  );
  return new Uint8Array([FTMS_CONTROL_OP_CODES.SET_TARGET_RESISTANCE_LEVEL, scaled]);
}

export function buildSetSimulationParametersCommand(params: SimulationParameters): Uint8Array {
  const buffer = new ArrayBuffer(7);
  const view = new DataView(buffer);
  const windSpeedRaw = Math.round(
    clamp(
      params.windSpeedMetersPerSecond * FTMS_SCALING.WIND_SPEED_UNITS_PER_MPS,
      FTMS_POWER_LIMITS.SINT16_MIN,
      FTMS_POWER_LIMITS.SINT16_MAX,
    ),
  );
  const gradeRaw = Math.round(
    clamp(
      params.gradePercent * FTMS_SCALING.GRADE_UNITS_PER_PERCENT,
      FTMS_POWER_LIMITS.SINT16_MIN,
      FTMS_POWER_LIMITS.SINT16_MAX,
    ),
  );
  const crrRaw = Math.round(
    clamp(
      params.rollingResistanceCoefficient * FTMS_SCALING.CRR_UNITS_PER_UNIT,
      FTMS_POWER_LIMITS.UINT8_MIN,
      FTMS_POWER_LIMITS.UINT8_MAX,
    ),
  );
  const cwRaw = Math.round(
    clamp(
      params.windResistanceCoefficient * FTMS_SCALING.CW_UNITS_PER_KG_M,
      FTMS_POWER_LIMITS.UINT8_MIN,
      FTMS_POWER_LIMITS.UINT8_MAX,
    ),
  );

  view.setUint8(0, FTMS_CONTROL_OP_CODES.SET_INDOOR_BIKE_SIMULATION);
  view.setInt16(1, windSpeedRaw, true);
  view.setInt16(3, gradeRaw, true);
  view.setUint8(5, crrRaw);
  view.setUint8(6, cwRaw);
  return new Uint8Array(buffer);
}

export function parseControlPointResponse(view: DataView): ControlPointResponse {
  if (view.byteLength < FTMS_FIELD_BYTE_SIZES.CONTROL_RESPONSE_MIN) {
    throw new FtmsProtocolError(
      `Control Point Response packet too short: expected >= ${FTMS_FIELD_BYTE_SIZES.CONTROL_RESPONSE_MIN} bytes, got ${view.byteLength}`,
    );
  }

  const responseOpCode = view.getUint8(0);
  if (responseOpCode !== FTMS_CONTROL_OP_CODES.RESPONSE_CODE) {
    throw new FtmsProtocolError(
      `Unexpected Control Point response opcode: 0x${responseOpCode.toString(16)}`,
    );
  }

  const requestOpCode = view.getUint8(1);
  const resultCode = view.getUint8(2);

  const labelMap: Record<number, string> = {
    [FTMS_CONTROL_RESULT_CODES.SUCCESS]: "Success",
    [FTMS_CONTROL_RESULT_CODES.OP_CODE_NOT_SUPPORTED]: "Op Code Not Supported",
    [FTMS_CONTROL_RESULT_CODES.INVALID_PARAMETER]: "Invalid Parameter",
    [FTMS_CONTROL_RESULT_CODES.OPERATION_FAILED]: "Operation Failed",
    [FTMS_CONTROL_RESULT_CODES.CONTROL_NOT_PERMITTED]: "Control Not Permitted",
  };

  return {
    requestOpCode,
    resultCode,
    isSuccess: resultCode === FTMS_CONTROL_RESULT_CODES.SUCCESS,
    resultLabel: labelMap[resultCode] ?? `Unknown (0x${resultCode.toString(16)})`,
  };
}
