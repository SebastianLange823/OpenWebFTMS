import { describe, expect, it } from "vitest";
import { createSilentWavBytes } from "./silentWavGenerator";

describe("createSilentWavBytes", () => {
  it("builds a valid 16-bit mono RIFF/WAVE buffer filled with digital silence", () => {
    const wav = createSilentWavBytes(1, 8000);
    expect(wav.byteLength).toBe(44 + 8000 * 2);

    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const riff = String.fromCharCode(
      view.getUint8(0),
      view.getUint8(1),
      view.getUint8(2),
      view.getUint8(3),
    );
    const wave = String.fromCharCode(
      view.getUint8(8),
      view.getUint8(9),
      view.getUint8(10),
      view.getUint8(11),
    );
    expect(riff).toBe("RIFF");
    expect(wave).toBe("WAVE");
    expect(view.getUint32(4, true)).toBe(36 + 16000);
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(8000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(16000);

    for (let i = 44; i < wav.byteLength; i += 1) {
      expect(wav[i]).toBe(0);
    }
  });
});
