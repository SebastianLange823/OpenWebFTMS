export function parseUtf8Characteristic(view: DataView): string | undefined {
  if (view.byteLength === 0) {
    return undefined;
  }
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  const decoded = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes)
    .replaceAll("\u0000", "")
    .trim();
  return decoded.length > 0 ? decoded : undefined;
}

export function parseBatteryLevelCharacteristic(view: DataView): number | undefined {
  if (view.byteLength < 1) {
    return undefined;
  }
  const raw = view.getUint8(0);
  if (raw > 100) {
    return 100;
  }
  return raw;
}
