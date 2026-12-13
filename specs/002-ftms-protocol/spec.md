# Spec 002: FTMS Protocol Codecs (`0x1826`)

Covers **FR-01**, **FR-02**, **FR-11**, **FR-12**, **NFR-04**, **NFR-07**.

## 1. Service & Characteristic UUIDs

| Name | 16-bit UUID | Full 128-bit UUID | Access |
| --- | --- | --- | --- |
| Fitness Machine Service | `0x1826` | `00001826-0000-1000-8000-00805f9b34fb` | Primary Service |
| Fitness Machine Feature | `0x2ACC` | `00002acc-0000-1000-8000-00805f9b34fb` | Read |
| Indoor Bike Data | `0x2AD2` | `00002ad2-0000-1000-8000-00805f9b34fb` | Notify |
| Fitness Machine Control Point | `0x2AD9` | `00002ad9-0000-1000-8000-00805f9b34fb` | Write, Indicate |
| Fitness Machine Status | `0x2ADA` | `00002ada-0000-1000-8000-00805f9b34fb` | Notify |
| Device Information Service *(optional)* | `0x180A` | `0000180a-0000-1000-8000-00805f9b34fb` | Primary Service (Read `0x2A24`–`0x2A29`, siehe [Spec 015](../015-session-zero-reset-and-device-info/spec.md)) |
| Battery Service *(optional)* | `0x180F` | `0000180f-0000-1000-8000-00805f9b34fb` | Primary Service (Read `0x2A19`, siehe [Spec 015](../015-session-zero-reset-and-device-info/spec.md)) |

## 2. Fitness Machine Feature (`0x2ACC`) Layout

Total: 8 bytes (Little-Endian).

- **Bytes 0..3 (`uint32` LE): Fitness Machine Features**
  - Bit 0 (`0x00000001`): Average Speed Supported
  - Bit 1 (`0x00000002`): Cadence Supported
  - Bit 2 (`0x00000004`): Total Distance Supported
  - Bit 7 (`0x00000080`): Resistance Level Supported
  - Bit 10 (`0x00000400`): Heart Rate Measurement Supported
  - Bit 14 (`0x00004000`): Power Measurement Supported

- **Bytes 4..7 (`uint32` LE): Target Setting Features**
  - Bit 2 (`0x00000004`): Resistance Target Setting Supported
  - Bit 3 (`0x00000008`): Power Target Setting Supported (ERG Mode)
  - Bit 13 (`0x00002000`): Indoor Bike Simulation Parameters Supported (Slope Mode)

## 3. Indoor Bike Data (`0x2AD2`) Layout

All multi-byte values are **Little-Endian**.

- **Bytes 0..1 (`uint16` LE): Flags**
  - Bit 0 (`0x0001`): **More Data** — Note: `0` means Instantaneous Speed IS present; `1` means Instantaneous Speed is NOT present.
  - Bit 1 (`0x0002`): Average Speed present (`uint16`, `0.01 km/h`)
  - Bit 2 (`0x0004`): Instantaneous Cadence present (`uint16`, `0.5 rpm`)
  - Bit 3 (`0x0008`): Average Cadence present (`uint16`, `0.5 rpm`)
  - Bit 4 (`0x0010`): Total Distance present (`uint24` — 3 bytes LE, `1 m`)
  - Bit 5 (`0x0020`): Resistance Level present (`sint16`, unitless resolution `1`)
  - Bit 6 (`0x0040`): Instantaneous Power present (`sint16`, `1 W`)
  - Bit 7 (`0x0080`): Average Power present (`sint16`, `1 W`)
  - Bit 8 (`0x0100`): Expended Energy present (`uint16` total + `uint16`/hr + `uint8`/min = 5 bytes)
  - Bit 9 (`0x0200`): Heart Rate present (`uint8`, `1 bpm`)
  - Bit 10 (`0x0400`): Metabolic Equivalent present (`uint8`, `0.1 MET`)
  - Bit 11 (`0x0800`): Elapsed Time present (`uint16`, `1 s`)
  - Bit 12 (`0x1000`): Remaining Time present (`uint16`, `1 s`)

Parser MUST guard against truncated packets (`RangeError` / explicit validation error) and skip optional intermediate fields sequentially using exact byte offsets.

## 4. Fitness Machine Control Point (`0x2AD9`) Commands

| OpCode | Name | Payload (Little-Endian) | Total Bytes |
| --- | --- | --- | --- |
| `0x00` | Request Control | none | 1 |
| `0x01` | Reset | none | 1 |
| `0x04` | Set Target Resistance Level | `uint8` (resolution `0.1`, e.g. `10.0` -> `100`) | 2 |
| `0x05` | Set Target Power | `sint16` (`1 W`, clamped to device/domain bounds) | 3 |
| `0x07` | Start or Resume | none | 1 |
| `0x08` | Stop or Pause | `uint8` (`0x01` Stop, `0x02` Pause) | 2 |
| `0x11` | Set Indoor Bike Simulation Parameters | `windSpeed: sint16` (`0.001 m/s`), `grade: sint16` (`0.01 %`), `crr: uint8` (`0.0001`), `cw: uint8` (`0.01 kg/m`) | 7 |

### Control Point Response Indication (`0x80`)

- Byte 0: `0x80` (Response OpCode)
- Byte 1: Request OpCode
- Byte 2: Result Code:
  - `0x01` Success
  - `0x02` Op Code Not Supported
  - `0x03` Invalid Parameter
  - `0x04` Operation Failed
  - `0x05` Control Not Permitted

## 5. Acceptance Criteria

- Parsing `0x2ACC` extracts supported telemetry and control flags accurately.
- Parsing `0x2AD2` handles any combination of flags (including `More Data = 0` vs `1`, 24-bit distance, and negative power/resistance values) and rejects malformed/short buffers cleanly.
- Command builders serialize exact Little-Endian byte arrays matching the table above.
- All codecs run in pure TypeScript with `DataView` and are verified by Vitest unit tests.
