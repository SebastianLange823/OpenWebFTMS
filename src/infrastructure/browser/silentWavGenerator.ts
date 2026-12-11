const WAV_HEADER_SIZE_BYTES = 44;
const PCM_FORMAT_CODE = 1;
const MONO_CHANNEL_COUNT = 1;
const BITS_PER_SAMPLE = 16;
const BYTES_PER_SAMPLE = BITS_PER_SAMPLE / 8;

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Builds an uncompressed 16-bit mono PCM WAV buffer filled with digital silence (0x0000).
 * Playing this through a non-muted <audio loop> element keeps mobile browsers from suspending
 * an active training session without producing audible output.
 */
export function createSilentWavBytes(
  durationSeconds: number = 1,
  sampleRateHz: number = 8000,
): Uint8Array {
  const safeDuration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 1;
  const safeSampleRate =
    Number.isFinite(sampleRateHz) && sampleRateHz >= 1000 ? Math.round(sampleRateHz) : 8000;
  const sampleCount = Math.max(1, Math.round(safeDuration * safeSampleRate));
  const dataSizeBytes = sampleCount * MONO_CHANNEL_COUNT * BYTES_PER_SAMPLE;
  const totalBytes = WAV_HEADER_SIZE_BYTES + dataSizeBytes;

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSizeBytes, true);
  writeAscii(view, 8, "WAVE");

  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, PCM_FORMAT_CODE, true);
  view.setUint16(22, MONO_CHANNEL_COUNT, true);
  view.setUint32(24, safeSampleRate, true);
  view.setUint32(28, safeSampleRate * MONO_CHANNEL_COUNT * BYTES_PER_SAMPLE, true);
  view.setUint16(32, MONO_CHANNEL_COUNT * BYTES_PER_SAMPLE, true);
  view.setUint16(34, BITS_PER_SAMPLE, true);

  writeAscii(view, 36, "data");
  view.setUint32(40, dataSizeBytes, true);

  return new Uint8Array(buffer);
}
