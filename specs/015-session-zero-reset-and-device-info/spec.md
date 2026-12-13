# Spec 015: Nullsetzung beim Trainingsstart & Geräteinformationen im Geräte-Panel

Erweitert **FR-01**, **FR-02**, **FR-06**, **FR-07**, **Spec 002** (*FTMS-Protokoll*) und **Spec 003** (*Cockpit & Geräte-Panel*) um:
1. ein **garantiertes Nullsetzen aller Trainings- und Anzeige-Werte** beim Start einer neuen Trainingseinheit (inkl. Eliminierung mitgeschleppter Trainer-Distanz-/Zeitzähler wie beim Elite XT), sowie
2. das **Auslesen und Anzeigen detaillierter Geräteinformationen** (BLE Device Information Service `0x180A`, optional Battery Service `0x180F` und FTMS-Capabilities `0x2ACC`) im Panel **„Verbundene Geräte“** (`ConnectionBar`).

---

## 1. Nullsetzung beim Start eines Trainings

### A. Problemstellung & Zielverhalten
Einige Smart Trainer (z. B. **Elite XT**) senden im FTMS-Paket *Indoor Bike Data* (`0x2AD2`) unmittelbar nach dem Verbinden bereits einen intern gespeicherten Kilometerstand (`TotalDistance`) bzw. eine interne `ElapsedTime`.
- **Vor Aufzeichnungsstart (`recordingState === "idle"`):** Die Trainings-Summenzähler **Trainingszeit** (`00:00`) und **Distanz** (`0.00 km`) dürfen in der Cockpit-Anzeige nicht durch hardware-interne Vorlaufwerte vorbelegt werden, sondern bleiben vor Start bei `0`.
- **Beim Klick auf „Aufzeichnung starten“ (`startRecording()`):**
  - Alle Cockpit-Werte und Zwischenpuffer werden unmittelbar auf **`0`** zurückgesetzt:
    - **Trainingszeit:** `00:00` (`elapsedSeconds = 0`)
    - **Distanz:** `0.00 km` (`distanceMeters = 0`)
    - **Leistung:** `0 W` (Glättungspuffer `MetricsSmoother.reset()` geleert, `smoothedPowerWatts = 0`)
    - **Trittfrequenz:** `0 RPM` (bzw. neu eingehend ab Start)
    - **Tempo:** `0.0 km/h` (bzw. neu eingehend ab Start)
    - **Puls:** `0` bzw. `--` bis zum nächsten gültigen Herzfrequenz-Paket der laufenden Einheit
    - **Leistungsgraph & Puffer:** `chartSamples = []`, `ftpTestSamples = []`, `workoutSkipOffsetSeconds = 0`, `lastSentWorkoutWatts = null`, `lastFtpEvaluation = null`
- **Aufzeichnung (`RecordSessionUseCase.recordSample()`):**
  - Analog zur bereits bestehenden Zeit-Normierung (`elapsedSeconds` ab `startedAtMs`) erfasst `RecordSessionUseCase` beim **ersten eintreffenden Sample mit `distanceMeters !== undefined`** einer neu gestarteten Session eine `distanceBaselineMeters`.
  - Solange der Rohzähler des Trainers `>= distanceBaselineMeters` ist, wird die aufgezeichnete Distanz als `sample.distanceMeters - distanceBaselineMeters` berechnet, sodass jede neue Trainingseinheit exakt bei **`0.0 m`** startet — auch wenn der Trainer intern weiterhin hochzählt.
  - Kommt es während der laufenden Einheit zu einem Reconnect mit anschließendem Hardware-Reset auf `0` (oder einem Wert kleiner als dem letzten Rohwert), greift nahtlos die bestehende monotone Offset-Logik ab dem bisher erreichten `maxDistanceMeters`, sodass Distanz niemals rückwärts springt.
- **Abgrenzung zu „Pause / Fortsetzen“ und „Aus Historie fortsetzen“:**
  - Bei `resumeRecording()` sowie `resumeSessionFromHistory()` (`restoreFromDraft`) bleiben alle bisherigen Messpunkte, `elapsedSeconds` und die bisherige `totalDistanceMeters` selbstverständlich vollständig erhalten (`distanceBaselineMeters` wird bei `restoreFromDraft` auf `null` gesetzt und re-synchronisiert sauber auf Basis des wiederhergestellten `maxDistanceMeters`).

### B. Optionaler Hardware-Reset (Control Point `0x2AD9`)
- Optional darf `WebBluetoothFtmsAdapter` beim Start einer Session (Best-Effort) den FTMS-Control-Point-Befehl `Reset` (`0x01`) gefolgt von `Start or Resume` (`0x07`) senden, falls vom Trainer unterstützt.
- Da nicht jeder Trainer auf `0x01` seine interne Distanz nullt, ist die **Software-Baseline-Normierung in `RecordSessionUseCase` und `useTrainerSession` verbindlich** und die primäre Garantiemaßnahme.

---

## 2. Geräteinformationen im Panel „Verbundene Geräte“ (`ConnectionBar`)

### A. BLE-GATT-Services & Charakteristiken (`Spec 002`-Erweiterung)
Beim Verbinden mit einem Smart Trainer (`0x1826`) oder Herzfrequenz-Sensor (`0x180D`) fordert `navigator.bluetooth.requestDevice(...)` zusätzlich als `optionalServices` an:
- **Device Information Service (`0x180A`)** (alles optional / best-effort, falls vom Gerät bereitgestellt):
  - `0x2A29` *Manufacturer Name String* (Hersteller, z. B. `"ELITE"`)
  - `0x2A24` *Model Number String* (Modell)
  - `0x2A25` *Serial Number String* (Seriennummer)
  - `0x2A27` *Hardware Revision String* (Hardware-Version)
  - `0x2A26` *Firmware Revision String* (Firmware-Version)
  - `0x2A28` *Software Revision String* (Software-Version)
- **Battery Service (`0x180F`)** (optional, insbesondere für Pulsgurt / akkubetriebene Sensoren):
  - `0x2A19` *Battery Level* (`uint8`, `0–100 %`)

Fehlende oder durch Browser-/Geräte-Security gesperrte Charakteristiken werden fehlertolerant ignoriert (`try/catch`), sodass die Verbindung niemals wegen fehlender `0x180A`/`0x180F`-Daten abbricht.

### B. Domain- & Port-Modell (`ARCH-01`, `ARCH-02`, `ARCH-04`)
- Neues Value-Object in `src/domain/entities/DeviceInformation.ts`:
  ```ts
  export interface DeviceInformation {
    readonly deviceName?: string | undefined;
    readonly manufacturerName?: string | undefined;
    readonly modelNumber?: string | undefined;
    readonly serialNumber?: string | undefined;
    readonly hardwareRevision?: string | undefined;
    readonly firmwareRevision?: string | undefined;
    readonly softwareRevision?: string | undefined;
    readonly batteryLevelPercent?: number | undefined;
  }
  ```
- Reiner UTF-8-/Uint8-Parser in `src/domain/protocols/ble/deviceInformationParser.ts` (`parseUtf8Characteristic`, `parseBatteryLevelCharacteristic`) ohne Browser-Abhängigkeiten, in Node/Vitest testbar.
- `TrainerStatusSnapshot` (`src/application/ports/TrainerGateway.ts`) und `HeartRateStatusSnapshot` (`src/application/ports/HeartRateGateway.ts`) werden jeweils um `readonly deviceInfo?: DeviceInformation | undefined;` erweitert.
- `MockTrainerAdapter` stellt realistische Simulator-Geräteinformationen bereit (z. B. Hersteller `"OpenWebFTMS Virtual Lab"`, Modell `"Mock-FTMS-v1"`, Firmware `"1.0.0-sim"`).

### C. UI im Panel „Verbundene Geräte“ (`ConnectionBar.tsx`)
- Im ausgeklappten Panel **„Verbundene Geräte“** erhält jedes verbundene Gerät (Smart Trainer FTMS `0x1826` sowie optionaler Pulsgurt HRS `0x180D`) eine kompakte Aktion **„Geräteinfo anzeigen“** / **„Geräteinfo ausblenden“** (`aria-expanded`, Touch-Target `>= 40 px`).
- Nach Aufklappen der Geräteinformationen werden übersichtlich im Bento-Stil (`#f7f7f8` / `#1f2128`, Light & Dark Mode) dargestellt:
  - **Geräte-Metadaten (`0x180A` / `0x180F`):** Gerätename, Hersteller, Modellnummer, Firmware-, Hardware- und Software-Version, Seriennummer sowie Akkustand (`%`) — jeweils sofern vom Gerät gemeldet (bzw. klarer Hinweis, falls ein Gerät keinen Device Information Service bereitstellt).
  - **Unterstützte FTMS-Funktionen (`0x2ACC`, beim Trainer):** Lesbare Status-Chips für erkannte Telemetrie-Kanäle (Leistung, Kadenz, Geschwindigkeit, Distanz, Herzfrequenz, Widerstand) und Steuerungsmodi (ERG `0x05`, Widerstand `0x04`, Steigung `0x11`).

---

## 3. Akzeptanzkriterien & Testplan (`ARCH-08`, `ARCH-10`)

- **AC-01 (Nullsetzung in `RecordSessionUseCase`):** Startet eine neue Aufnahme und das erste eingehende Sample meldet `distanceMeters: 4250` sowie `elapsedSeconds: 300`, liefert `recordSample` für dieses erste Sample `distanceMeters: 0` und `elapsedSeconds: 0`; nachfolgende Samples (`4265`, `4300`) ergeben exakt `15` bzw. `50`.
- **AC-02 (Cockpit-Reset bei Start & im `idle`-Zustand):** Im `idle`-Zustand werden Zeit (`00:00`) und Distanz (`0.00 km`) durch Vor-Zähler des Trainers nicht hochgezählt; beim Klick auf „Aufzeichnung starten“ werden alle HUD-Werte (`Leistung`, `Trittfrequenz`, `Tempo`, `Distanz`, `Puls`, `Zeit`) sowie der `MetricsSmoother` und Chart-Puffer sofort auf `0` gesetzt.
- **AC-03 (`Fortsetzen` bleibt unberührt):** Beim Fortsetzen einer pausierten oder aus der Historie geladenen Einheit bleibt die bisherige Distanz und Zeit vollständig erhalten.
- **AC-04 (`0x180A` / `0x180F` Parsing & Web Bluetooth):** `deviceInformationParser.ts` dekodiert UTF-8-Strings (inkl. Trimmen von NUL-Bytes) sowie den Akkustand (`0–100 %`) deterministisch; `WebBluetoothFtmsAdapter` und `WebBluetoothHrsAdapter` fordern `0x180A` und `0x180F` als `optionalServices` an und liefern `deviceInfo` fehlertolerant im Status-Snapshot.
- **AC-05 (UI-Anzeige im Geräte-Panel):** In `ConnectionBar` lassen sich die Geräteinformationen verbundener Trainer- und Herzfrequenz-Geräte (inkl. FTMS-Features aus `0x2ACC`) im Light- und Dark-Mode übersichtlich ein- und ausklappen.
- **AC-06 (`npm run verify`):** Typecheck, ESLint (`boundaries`), Vitest-Unit-Tests und Next.js Static Build laufen fehlerfrei durch.
