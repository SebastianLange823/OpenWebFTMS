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
