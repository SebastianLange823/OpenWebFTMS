# Entwicklerhandbuch — OpenWebFTMS

Dieses Handbuch beschreibt Architektur, Datenmodelle, Protokolle, Teststrategie, Erweiterungsmechanismen und Entwicklungs-Workflows von **OpenWebFTMS**. Verbindliche Leitplanken sind ergänzend in [AGENTS.md](../AGENTS.md) festgelegt.

---

## 1. Tech-Stack & Systemüberblick

- **Framework:** Next.js `16` (App Router, statischer Export `output: "export"`, `images: { unoptimized: true }`)
- **UI & Styling:** React `19`, Tailwind CSS v4 (`@tailwindcss/postcss`, class-basierter Dark Mode `@custom-variant dark`), Google Material UI Ästhetik
- **Sprache:** TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, Verbot von `any`)
- **Testing & Linting:** Vitest `5` (`vitest.config.mts`, Node-Testumgebung ohne Browser-Mocks für Core-Logik), ESLint `9` mit Flat Config (`eslint.config.mjs`) und `eslint-plugin-boundaries` v7 (`boundaries/dependencies`)
- **Lizenzmodell:** GNU AGPLv3 (`LICENSE`) + Contributor License Agreement ([CLA.md](../CLA.md))

---

## 2. Clean Architecture & Abhängigkeitsregel (`ARCH-01`, `ARCH-02`, `ARCH-09`)

Alle Abhängigkeiten zeigen strikt nach innen:

```text
app  ──▶  presentation  ──▶  application  ──▶  domain
 │                                ▲
 └──────▶ infrastructure ─────────┘
```

| Schicht | Verzeichnis | Erlaubte Imports | Aufgaben |
| --- | --- | --- | --- |
| **Domain** | `src/domain/` | ausschließlich `domain` | Entities (`Workout`, `TrainingSession`, `TelemetrySample`, `UserProfile`, `TrainerFeatures`, `DomainEvents`), pure Services (`WorkoutEngine`, `FtpTestCalculator`, `PowerChartSeries`, `SessionAnalytics`, `MetricsSmoother`, `PowerZoneCalculator`, `WorkoutSearch`, `EventBus`), binäre Protokoll-Parser (`ftms`, `hrs`) und `.zwo`-XML-Parser (`zwoParser`). **Kein React/Next/DOM/Node-FS.** |
| **Application** | `src/application/` | `domain`, `application` | ISP-konforme Ports (`TrainerGateway`, `HeartRateGateway`, `SessionRepository`, `WorkoutRepository`, `Exporter`, `WakeLockPort`, `SyncProvider`) und Use-Cases (`RecordSessionUseCase`, `ExportSessionUseCase`). |
| **Infrastructure** | `src/infrastructure/` | `domain`, `application`, `infrastructure` | Konkrete Adapter: Web Bluetooth (`WebBluetoothFtmsAdapter`, `WebBluetoothHrsAdapter`), Simulator (`MockTrainerAdapter`), IndexedDB (`IndexedDbSessionRepository`, `IndexedDbWorkoutRepository`, `indexedDbClient`), Build-/Server-Loader (`BundledZwoWorkoutLoader`), Exporter (`TcxExporter`, `CsvExporter`), Browser (`BrowserCompatibility`, `BrowserWakeLockAdapter`). |
| **Presentation** | `src/presentation/` | `domain`, `application`, `presentation` | React-Komponenten, `workoutZoneStyles.ts` sowie Hooks (`useTrainerSession`, `useThemeMode`). **Kein direkter Import aus `infrastructure/`.** |
| **App (Composition Root)** | `src/app/` | alle Schichten | App Router (`page.tsx` als Server Component, `CockpitApp.tsx` als Client Composition Root, `impressum/page.tsx`, `layout.tsx`, `manifest.ts`). |

Die Einhaltung wird in [eslint.config.mjs](../eslint.config.mjs) durch `boundaries/dependencies` und `no-restricted-imports` automatisiert erzwungen.

---

## 3. Protokolle, Parser & Domänen-Services

### Bluetooth FTMS (`0x1826`) & HRS (`0x180D`)
- **Konstanten:** Alle UUIDs, OpCodes, Bitmasken, Skalen und Grenzen sind zentral in [src/domain/protocols/ftms/constants.ts](../src/domain/protocols/ftms/constants.ts) und [src/domain/protocols/hrs/constants.ts](../src/domain/protocols/hrs/constants.ts) definiert (`ARCH-03`).
- **FTMS-Parser & -Serializer:**
  - `fitnessMachineFeatureParser.ts` (`0x2ACC`) bestimmt unterstützte Steuerungs- und Telemetrie-Modi (`TrainerFeatures`).
  - `indoorBikeDataParser.ts` (`0x2AD2`) dekodiert binäre `DataView`-Pakete in `TelemetrySample`.
  - `controlPointSerializer.ts` (`0x2AD9`) serialisiert Control-Point-Befehle (Request Control `0x00`, Resistance `0x04`, ERG Target Power `0x05`, Slope Simulation `0x11`).
- **HRS-Parser (`0x2A37`):** `heartRateMeasurementParser.ts` verarbeitet 8-Bit-/16-Bit-HR, Sensor-Contact-Flags, Energy Expended sowie RR-Intervalle mit Validierung (`HrsProtocolError`).

### `.zwo`-Workouts & automatischer Ordner-Loader (`workouts/`)
- **Reiner XML-Parser:** [zwoParser.ts](../src/domain/protocols/zwo/zwoParser.ts) parst `<workout_file>`-XML ohne Browser-`DOMParser` in Node-Vitest und unterstützt neben Zwift-Standard-Elementen (`Warmup`, `SteadyState`, `IntervalsT`, `Ramp`, `FreeRide`, `Cooldown`) optionale Attribute wie `Label`, `OnLabel`/`OffLabel`, `FixedPowerWatts`, `FtpTestInterval`, `Power` auf `FreeRide` sowie `<ftpTestMethod>`.
- **Build-Time-Bundling ohne Codeänderungen:**
  - [BundledZwoWorkoutLoader.ts](../src/infrastructure/workouts/BundledZwoWorkoutLoader.ts) scannt in der Server Component [src/app/page.tsx](../src/app/page.tsx) rekursiv alle `.zwo`-Dateien im Projektordner `workouts/`, parst sie mit `source: "builtin"` und deterministischer ID `builtin-<slug>` und übergibt sie an `CockpitApp` → `IndexedDbWorkoutRepository` + `useTrainerSession`.
  - Durch `output: "export"` landen alle gebündelten `.zwo`-Workouts direkt im statischen App-Payload und funktionieren offline über den Service Worker (`public/sw.js`).

---

## 4. Lokale Persistenz (`IndexedDB` & `localStorage`)

- **IndexedDB (`web-ftms-db`, Version `2`, [indexedDbClient.ts](../src/infrastructure/persistence/indexedDbClient.ts)):**
  - Store `sessions` (`keyPath: "id"`): Abgeschlossene `TrainingSession`-Objekte inkl. `samples` und HR-Aggregaten.
  - Store `drafts` (Key `"active-session-draft"`): Regelmäßiger Crash-Recovery-Zwischenstand während laufender Aufzeichnungen.
  - Store `workouts` (`keyPath: "id"`): Vom Benutzer importierte `.zwo`-Workouts (kombiniert mit den nicht-löschbaren `bundledWorkouts`).
- **`localStorage`:**
  - `"web-ftms:user-profile"`: `UserProfile` (`ftpWatts`, `weightKg`, `powerSmoothingSeconds`, `ftpHistory` mit Boundary-Validierung).
  - `"web-ftms:theme-mode"`: `"system" | "light" | "dark"`.

### 4.1 UML-/Datenmodell-Diagramm (DBML)

Das vollständige Daten- und Domänenmodell liegt als eigenständige DBML-Datei unter [datenmodell.dbml](./datenmodell.dbml) vor und lässt sich direkt in **dbdiagram.io**, **dbdocs.io** oder passenden IDE-Erweiterungen als UML-/ER-Diagramm rendern. Es gliedert die Strukturen in drei `TableGroup`s:

1. **`indexeddb_web_ftms_db`:** `training_sessions`, `session_drafts`, `workouts` sowie die im JSON eingebetteten Arrays `telemetry_samples` (`samples[]`) und `workout_steps` (`steps[]`) als normalisierte `1:n`-Kindtabellen.
2. **`browser_local_storage`:** `user_profiles` (`web-ftms:user-profile`), eingebettete `ftp_measurements` (`ftpHistory[]`) sowie `app_preferences` (`web-ftms:theme-mode`).
3. **`runtime_ble_and_events`:** Flüchtige Laufzeit-Entitäten für verbundene FTMS-Trainer (`trainer_devices` inkl. `TrainerFeatures` & `SimulationParameters`), Pulsgurte (`heart_rate_monitors` inkl. `HeartRateSample`) und Ereignisse auf dem `EventBus` (`domain_events`).

```dbml
Project OpenWebFTMS {
  database_type: 'IndexedDB (web-ftms-db v2) & localStorage'
  Note: '''
    Local-First Daten- und Domänenmodell von OpenWebFTMS.
    Persistente Daten liegen ausschließlich lokal im Browser
    (IndexedDB "web-ftms-db" Version 2 und localStorage "web-ftms:*").
    Eingebettete Arrays (samples, steps, ftpHistory) sind zur besseren
    UML-/ER-Lesbarkeit als normalisierte Kind-Tabellen mit 1:n-Beziehung modelliert.
  '''
}

Enum session_status {
  recording [note: 'Aktive Aufzeichnung im Cockpit']
  paused [note: 'Pausierte oder zum späteren Fortsetzen geparkte Einheit']
  completed [note: 'Abgeschlossene und gespeicherte Einheit']
}

Enum sync_status {
  pending [note: 'Lokal gespeichert, noch nicht extern synchronisiert']
  synced [note: 'Erfolgreich über SyncProvider übertragen']
  failed [note: 'Synchronisation fehlgeschlagen']
}

Enum workout_source {
  builtin [note: 'Zur Build-Zeit aus workouts/**/*.zwo gebündelt']
  imported [note: 'Vom Nutzer per .zwo-Import in IndexedDB gespeichert']
}

Enum workout_step_kind {
  warmup [note: 'Aufwärmphase (Rampe oder Steady)']
  steady [note: 'Konstante Leistung (% FTP oder FixedPowerWatts)']
  ramp [note: 'Lineare Leistungsrampe (Start -> Ende)']
  interval_on [note: 'Belastungsintervall']
  interval_off [note: 'Erholungsintervall']
  cooldown [note: 'Abwärmphase']
  freeride [note: 'Freies Fahren ohne ERG-Zwang (optional mit FreeRide-Power/FTP-Test)']
}

Enum ftp_test_method {
  twenty_min [note: '20-Minuten-Test (0,95 x Durchschnittsleistung)']
  ramp [note: 'Stufentest / Ramp (0,75 x beste volle Minute)']
  two_by_eight_min [note: '2x8-Minuten-Test (0,90 x Mittelwert beider Intervalle)']
}

Enum theme_mode {
  system [note: 'Folgt prefers-color-scheme des Betriebssystems']
  light [note: 'Heller Material-UI-Modus']
  dark [note: 'Dunkler Material-UI-Modus']
}

Enum control_mode {
  erg [note: 'Ziel-Leistung in Watt (FTMS OpCode 0x05)']
  resistance [note: 'Ziel-Widerstandsstufe (FTMS OpCode 0x04)']
  slope [note: 'Steigungs-/Wind-Simulation (FTMS OpCode 0x11)']
}

Enum connection_state {
  disconnected
  connecting
  connected
  reconnecting
  error
}

Enum domain_event_type {
  TrainerConnected
  TrainerDisconnected
  HeartRateMonitorConnected
  HeartRateMonitorDisconnected
  SessionStarted
  SessionCompleted
}

Table training_sessions {
  id varchar [pk]
  trainer_name varchar [not null]
  started_at_iso varchar [not null]
  ended_at_iso varchar [null]
  elapsed_seconds int [not null]
  total_distance_meters int [not null]
  average_power_watts int [not null]
  max_power_watts int [not null]
  average_cadence_rpm int [not null]
  average_heart_rate_bpm int [null]
  max_heart_rate_bpm int [null]
  status session_status [not null]
  sync_status sync_status [not null, default: 'pending']
  workout_id varchar [null]
  workout_name varchar [null]
  workout_total_duration_seconds int [null]
  workout_skip_offset_seconds int [null]
  workout_bias_percent int [null]
}

Table session_drafts {
  draft_key varchar [pk, default: 'active-session-draft']
  session_id varchar [not null]
  trainer_name varchar [not null]
  started_at_iso varchar [not null]
  ended_at_iso varchar [null]
  elapsed_seconds int [not null]
  total_distance_meters int [not null]
  average_power_watts int [not null]
  max_power_watts int [not null]
  average_cadence_rpm int [not null]
  average_heart_rate_bpm int [null]
  max_heart_rate_bpm int [null]
  status session_status [not null]
  sync_status sync_status [not null]
  workout_id varchar [null]
  workout_name varchar [null]
  workout_total_duration_seconds int [null]
  workout_skip_offset_seconds int [null]
  workout_bias_percent int [null]
}

Table telemetry_samples {
  id int [pk, increment]
  session_id varchar [not null]
  sample_index int [not null]
  timestamp_ms bigint [not null]
  power_watts int [null]
  cadence_rpm float [null]
  speed_kmh float [null]
  distance_meters float [null]
  heart_rate_bpm int [null]
  resistance_level float [null]
  elapsed_seconds int [null]

  indexes {
    (session_id, sample_index) [unique]
  }
}

Table workouts {
  id varchar [pk]
  name varchar [not null]
  author varchar [not null]
  description text [not null]
  tags_json json [not null]
  total_duration_seconds int [not null]
  source workout_source [not null]
  imported_at_iso varchar [null]
  ftp_test_method ftp_test_method [null]
}

Table workout_steps {
  id int [pk, increment]
  workout_id varchar [not null]
  step_id varchar [not null]
  step_order int [not null]
  kind workout_step_kind [not null]
  label varchar [not null]
  duration_seconds int [not null]
  start_power_factor_ftp float [not null]
  end_power_factor_ftp float [not null]
  fixed_power_watts int [null]
  is_ftp_test_interval boolean [null]
  target_cadence_rpm int [null]

  indexes {
    (workout_id, step_order) [unique]
  }
}

Table user_profiles {
  storage_key varchar [pk, default: 'web-ftms:user-profile']
  ftp_watts int [not null, default: 220]
  weight_kg float [not null, default: 75]
  power_smoothing_seconds int [not null, default: 3]
}

Table ftp_measurements {
  id varchar [pk]
  profile_storage_key varchar [not null, default: 'web-ftms:user-profile']
  measured_at_iso varchar [not null]
  method ftp_test_method [not null]
  reference_power_watts int [not null]
  ftp_watts int [not null]
}

Table app_preferences {
  storage_key varchar [pk, default: 'web-ftms:theme-mode']
  theme_mode theme_mode [not null, default: 'system']
}

Table trainer_devices {
  id varchar [pk]
  trainer_name varchar [null]
  is_mock boolean [not null]
  connection_state connection_state [not null]
  active_control_mode control_mode [not null, default: 'erg']
  supports_speed boolean [not null]
  supports_cadence boolean [not null]
  supports_distance boolean [not null]
  supports_resistance_telemetry boolean [not null]
  supports_power boolean [not null]
  supports_heart_rate boolean [not null]
  supports_resistance_control boolean [not null]
  supports_erg_control boolean [not null]
  supports_slope_control boolean [not null]
  sim_wind_speed_mps float [null]
  sim_grade_percent float [null]
  sim_crr float [null]
  sim_cw float [null]
}

Table heart_rate_monitors {
  id varchar [pk]
  device_name varchar [null]
  connection_state connection_state [not null]
  last_sample_timestamp_ms bigint [null]
  last_heart_rate_bpm int [null]
  sensor_contact_detected boolean [null]
  rr_intervals_ms_json json [null]
}

Table domain_events {
  id int [pk, increment]
  event_type domain_event_type [not null]
  timestamp_ms bigint [not null]
  session_id varchar [null]
  trainer_device_id varchar [null]
  heart_rate_monitor_id varchar [null]
  reason varchar [null]
  payload_json json [null]
}

Ref: workouts.id < workout_steps.workout_id
Ref: workouts.id < training_sessions.workout_id
Ref: training_sessions.id < telemetry_samples.session_id
Ref: training_sessions.id - session_drafts.session_id
Ref: workouts.id < session_drafts.workout_id
Ref: user_profiles.storage_key < ftp_measurements.profile_storage_key
Ref: training_sessions.id < domain_events.session_id
Ref: trainer_devices.id < domain_events.trainer_device_id
Ref: heart_rate_monitors.id < domain_events.heart_rate_monitor_id

TableGroup indexeddb_web_ftms_db {
  training_sessions
  session_drafts
  telemetry_samples
  workouts
  workout_steps
}

TableGroup browser_local_storage {
  user_profiles
  ftp_measurements
  app_preferences
}

TableGroup runtime_ble_and_events {
  trainer_devices
  heart_rate_monitors
  domain_events
}
```

---

## 5. Spec-Driven Development & Verifikation (`ARCH-08`, `ARCH-10`)

1. **Spezifikation anlegen/aktualisieren:** Vor jeder Protokoll- oder Feature-Änderung wird die zugehörige Datei unter [specs/](../specs/README.md) aktualisiert (`specs/<feature>/spec.md`).
2. **Domain & Tests zuerst:** Reine TypeScript-Logik + Vitest-Tests in Node schreiben (`src/domain/**/*.test.ts`, `src/application/**/*.test.ts`, `src/infrastructure/**/*.test.ts`).
3. **Verifikationsschleife lokal ausführen:**
   ```bash
   npm run verify   # tsc --noEmit && eslint . && vitest run && next build
   ```
4. **Abhängigkeits- & Sicherheitsprüfung:**
   ```bash
   npm run deps:check   # npm outdated & npm audit
   npm run deps:update  # kompatible Updates + npm audit fix + npm run verify
   ```

---

## 6. Mitwirkung (AGPLv3 + CLA)

- Beiträge stehen unter der **GNU Affero General Public License v3.0 (`AGPL-3.0-or-later`)** ([LICENSE](../LICENSE)) und setzen das Einverständnis mit dem **Contributor License Agreement** ([CLA.md](../CLA.md)) voraus (siehe [CONTRIBUTING.md](../CONTRIBUTING.md)).
- Pull Requests gegen `main` werden automatisch durch `.github/workflows/ci-verify.yml` (`npm ci`, `npm run deps:audit`, `npm run verify`, `docker build`) geprüft.
