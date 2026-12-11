# Spec 008: Herzfrequenz-Sensoren (BLE HRS `0x180D`) & Puls-Aufzeichnung

Deckt **FR-04** (*Herzfrequenz-Sensor HRS*), **FR-08** (*Herzfrequenz im Live-Verlaufschart*), **FR-18** (*Puls-Export in `.tcx`/`.csv`*) sowie **ARCH-01**..**ARCH-10** ab. Die App bleibt eine reine Browser-PWA (ohne native Android-APK-Verpackung).

---

## 1. Funktionale Anforderungen

1. **Parallele BLE-Sensor-Kopplung (`0x180D`):**
   - Nutzer können zusätzlich zum Smart Trainer (oder unabhängig im Simulator-Modus) einen separaten Bluetooth-Low-Energy-Herzfrequenzsensor (Brustgurt, Armband, Uhr mit BLE Broadcast) über den **Heart Rate Service (`0x180D`)** per `navigator.bluetooth.requestDevice` koppeln.
   - Anzeige des eigenen Verbindungsstatus (*Getrennt*, *Verbinde…*, *Verbunden*, *Reconnect…*, *Fehler*) inklusive Sensor-Name und aktuellem Puls (`bpm`), sowie sauberes Trennen und automatischer Reconnect bei kurzzeitigem Signalabbruch.
2. **Telemetrie-Zusammenführung & Prioritätsregel:**
   - Liefert ein gekoppelter externer HRS-Sensor frische Pulswerte (z. B. innerhalb der letzten 5 Sekunden), hat dieser Vorrang vor eventuell vom Trainer übermittelten (oder fehlenden) `heartRateBpm`-Werten.
   - Sendet der Trainer keinen Puls (`heartRateBpm === undefined`), ergänzt der HRS-Stream jedes aufgezeichnete `TelemetrySample` mit dem aktuellen `heartRateBpm`.
3. **Aufzeichnung, Persistenz & Export (`FR-16`, `FR-17`, `FR-18`):**
   - `RecordSessionUseCase` speichert `heartRateBpm` in jedem aufgezeichneten `TelemetrySample` (inkl. Crash-Recovery-Draft und finaler `TrainingSession` in IndexedDB).
   - `TrainingSession` berechnet zusätzlich `averageHeartRateBpm` und `maxHeartRateBpm` (falls mindestens ein Puls-Sample vorhanden ist) für die Anzeige in `SessionHistoryPanel`.
   - `TcxExporter` (`<HeartRateBpm><Value>...</Value></HeartRateBpm>`) und `CsvExporter` (`heart_rate_bpm`) exportieren die aufgezeichneten Pulswerte vollständig.
4. **Live-Anzeige im Cockpit & Leistungsgraph (`FR-07`, `FR-08`):**
   - `CockpitHUD` zeigt den aktuellen Puls (`bpm`) prominent in der KPI-Leiste an.
   - `PowerChart` unterstützt eine optionale **Herzfrequenz-Kurve (`bpm`)** auf einer zweiten Y-Achse rechts (orientiert am Dual-Achsen-Design aus [Screenshot_20261210-122434_Firefox Beta.png](../../doc/Screenshot_20261210-122434_Firefox%20Beta.png)), ein-/ausblendbar per Toggle-Chip im Chart-Header (Material Red/Rose `#c5221f` / `#f28b82`).

---

## 2. BLE Heart Rate Service (`0x180D`) Byte-Layout & Parser (`src/domain/protocols/hrs/`)

### A. UUIDs & Konstanten (`src/domain/protocols/hrs/constants.ts`)

| Name | 16-bit UUID | Zugriff |
| --- | --- | --- |
| Heart Rate Service | `0x180D` | Primary Service |
| Heart Rate Measurement | `0x2A37` | Notify |
| Body Sensor Location *(optional)* | `0x2A38` | Read |

### B. Heart Rate Measurement (`0x2A37`) Byte-Layout (Little-Endian)

- **Byte 0 (`uint8`): Flags**
  - Bit 0 (`0x01`): **Heart Rate Value Format**
    - `0`: Heart Rate als `uint8` (1 Byte an Offset `1`)
    - `1`: Heart Rate als `uint16` LE (2 Bytes an Offset `1..2`)
  - Bit 1 (`0x02`) & Bit 2 (`0x04`): Sensor Contact Status (Contact Detected / Supported)
  - Bit 3 (`0x08`): Energy Expended Status (`1` -> `uint16` LE 2 Bytes nach HR)
  - Bit 4 (`0x10`): RR-Interval Status (`1` -> ein oder mehrere `uint16` LE 2-Byte-Werte folgen; Auflösung `1 / 1024 s`)

**Domain-Validierung (`heartRateMeasurementParser.ts`):**
- Reine `DataView`-Funktion `parseHeartRateMeasurement(view: DataView, timestampMs: number): HeartRateSample` ohne Browser-Abhängigkeiten.
- Prüft exakte Mindestlängen vor dem Lesen; zu kurze Puffer oder unplausible `0 bpm`-Pakete (falls Sensor noch keinen Kontakt hat oder abgeschnitten ist) werden mit `HrsProtocolError` bzw. sauberer Validierung abgefangen.

```ts
export interface HeartRateSample {
  readonly timestampMs: number;
  readonly heartRateBpm: number;
  readonly sensorContactDetected?: boolean | undefined;
  readonly rrIntervalsMs?: readonly number[] | undefined;
}
```

---

## 3. Clean Architecture & Schichtenaufteilung (`ARCH-01`, `ARCH-02`)

1. **Domain Layer (`src/domain/`):**
   - `entities/TrainingSession.ts`: `summarizeSessionSamples` liefert zusätzlich `averageHeartRateBpm?: number` und `maxHeartRateBpm?: number` (wenn HR-Messpunkte vorliegen).
   - `entities/DomainEvents.ts`: Ereignisse `HeartRateMonitorConnected` und `HeartRateMonitorDisconnected`.
   - `protocols/hrs/constants.ts` & `heartRateMeasurementParser.ts`: Reiner binärer Parser.
   - `services/PowerChartSeries.ts`: Optionales `heartRateBpm` auf `PowerChartInputPoint` / `PowerChartPoint` sowie rechte Y-Achsen-Skalierung (`minBpm`, `maxBpm`, `hrTicksBpm`).
2. **Application Layer (`src/application/ports/HeartRateGateway.ts`):**
   - Kleines ISP-konformes Interface (ohne ERG-/Resistance-/Slope-Methoden):
     - `connect(): Promise<HeartRateStatusSnapshot>`
     - `disconnect(): Promise<void>`
     - `getStatus(): HeartRateStatusSnapshot`
     - `subscribeStatus(listener): () => void`
     - `subscribeHeartRate(listener: (sample: HeartRateSample) => void): () => void`
3. **Infrastructure Layer (`src/infrastructure/ble/WebBluetoothHrsAdapter.ts`):**
   - Implementiert `HeartRateGateway` über `navigator.bluetooth.requestDevice({ filters: [{ services: [HEART_RATE_SERVICE_UUID] }] })`, abonniert `0x2A37`, behandelt unerwartete Verbindungsabbrüche inkl. begrenzter Reconnect-Versuche und publiziert `EventBus`-Events.
4. **Presentation Layer (`src/presentation/` & `src/app/`):**
   - `ConnectionBar.tsx`: Einklappbares Geräte-Panel (**„Verbundene Geräte“**), inkl. zweiter kompakter Steuerzeile / Button **„Pulsgurt koppeln (0x180D)“** bzw. Status-Badge + **„Trennen“** (und Live-BPM-Anzeige, im eingeklappten Zustand als kompakter Status-Chip in der Kopfzeile sichtbar).
   - `useTrainerSession.ts`: Verwaltet optionales `hrsGateway`, führt `heartRateBpm` aus dem aktiven HRS-Stream (mit Timeout z. B. `5000 ms`) in eingehende Trainer-Samples sowie in `chartSamples` zusammen; erlaubt auch eigenständiges Anzeigen von Puls vor Verbindungsaufbau des Trainers.
   - `PowerChart.tsx`: Dual-Achsen-Ansicht (Watt links, optional Puls rechts in Material Red `#c5221f` / `#f28b82` mit Toggle-Chip `♥ Puls`).
   - `SessionHistoryPanel.tsx`: Zeigt `Ø Puls` / `Max Puls` bei Einheiten mit Herzfrequenzdaten.

---

## 4. Akzeptanzkriterien & Testplan (`ARCH-08`, `ARCH-10`)

### Unit-Tests (Vitest in Node, ohne Browser-Mocks)
- **AC-01 (`heartRateMeasurementParser.test.ts`):** Parst 8-Bit-HR (`Flags = 0x00` / `0x06`) sowie 16-Bit-HR (`Flags = 0x01`) korrekt in `heartRateBpm` und Sensor-Contact-Status.
- **AC-02 (`heartRateMeasurementParser.test.ts`):** Parst Energy-Expended (`0x08`) und RR-Intervalle (`0x10`, `1/1024 s` -> ms) an korrekten Byte-Offsets und wirft `HrsProtocolError` bei abgeschnittenen Buffern.
- **AC-03 (`TrainingSession.test.ts` / `RecordSessionUseCase.test.ts`):** `summarizeSessionSamples` berechnet `averageHeartRateBpm` und `maxHeartRateBpm` korrekt aus gemischten Samples (mit/ohne `heartRateBpm`); `TcxExporter` / `CsvExporter` geben `heartRateBpm` sauber aus.
- **AC-04 (`PowerChartSeries.test.ts`):** Berechnet optionale HR-Skalierung (`hrBounds`, `hrTicksBpm`) und projiziert Pulswerte sauber auf die rechte Y-Achse.

### Verifikation
- **AC-05:** `npm run verify` (`tsc --noEmit`, `eslint .` inkl. `eslint-plugin-boundaries`, `vitest run`, `next build`) läuft fehlerfrei durch.
