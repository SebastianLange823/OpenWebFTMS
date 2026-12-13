import { describe, expect, it } from "vitest";
import {
  parseBatteryLevelCharacteristic,
  parseUtf8Characteristic,
} from "./deviceInformationParser";

function stringToView(text: string): DataView {
  const encoded = new TextEncoder().encode(text);
  return new DataView(encoded.buffer, encoded.byteOffset, encoded.byteLength);
}

describe("deviceInformationParser", () => {
  it("AC-04: decodes UTF-8 characteristic strings and strips trailing NUL bytes", () => {
    expect(parseUtf8Characteristic(stringToView("ELITE\u0000\u0000"))).toBe("ELITE");
    expect(parseUtf8Characteristic(stringToView("  Direto XR-T  "))).toBe("Direto XR-T");
    expect(parseUtf8Characteristic(stringToView("\u0000  "))).toBeUndefined();
    expect(parseUtf8Characteristic(new DataView(new ArrayBuffer(0)))).toBeUndefined();
  });

  it("AC-04: decodes battery level percentage safely within 0..100", () => {
    expect(parseBatteryLevelCharacteristic(new DataView(new Uint8Array([87]).buffer))).toBe(87);
    expect(parseBatteryLevelCharacteristic(new DataView(new Uint8Array([0]).buffer))).toBe(0);
    expect(parseBatteryLevelCharacteristic(new DataView(new Uint8Array([120]).buffer))).toBe(100);
    expect(parseBatteryLevelCharacteristic(new DataView(new ArrayBuffer(0)))).toBeUndefined();
  });
});
