# Spec 003: MVP Cockpit, Recording & Export

Covers **FR-01..FR-03**, **FR-06..FR-12**, **FR-16..FR-18**, **NFR-01..NFR-07**.

## 1. Domain Entities & Services

- **`TelemetrySample`**: `{ timestampMs, powerWatts, cadenceRpm, speedKmh, distanceMeters, heartRateBpm, resistanceLevel, elapsedSeconds }`
- **`TrainerFeatures`**: `{ supportsPower, supportsCadence, supportsSpeed, supportsDistance, supportsHeartRate, supportsResistanceControl, supportsErgControl, supportsSlopeControl }`
- **`UserProfile`**: `{ ftpWatts, weightKg, powerSmoothingSeconds: 1 | 3 | 10, ftpHistory?: FtpMeasurement[] }`
- **`TrainingSession`**: `{ id, startedAtIso, endedAtIso?, trainerName, samples: TelemetrySample[], status: 'recording' | 'paused' | 'completed', workoutId?, workoutName?, workoutTotalDurationSeconds?, workoutSkipOffsetSeconds?, workoutBiasPercent? }` + `isSessionIncomplete(session)` (erkennt abgebrochene/pausierte Fahrten sowie vorzeitig gespeicherte strukturierte Workouts).
- **`PowerZoneCalculator`**: Computes 7 Coggan power zones (`Z1 Active Recovery` .. `Z7 Neuromuscular`) from `ftpWatts`.
- **`MetricsSmoother`**: Computes rolling average power (`1s`, `3s`, `10s`) over incoming telemetry timestamps.

## 2. Application Ports & Use-Cases

- **ISP Ports (`ARCH-02`)**:
  - `TrainerConnection`: `connect()`, `disconnect()`, `getState()`, `subscribeState()`
  - `TelemetrySource`: `subscribeTelemetry()`
  - `ErgControllable`: `setTargetPower(watts)`
  - `ResistanceControllable`: `setTargetResistance(level)`
  - `SlopeControllable`: `setSimulationParameters(params)`
  - `TrainerGateway`: Composes connection, telemetry, and optional capability interfaces queried via `getFeatures()`.
- **Persistence & Export**:
  - `SessionRepository`: Save completed sessions, load history, save/load/clear active crash-recovery snapshot (`FR-17`), save/load `UserProfile`.
  - `WorkoutExporter` + `ExporterRegistry`: `.tcx` (`TcxExporter`, **Strava-kompatibles Garmin TCX v2** mit Root-Namespace `xmlns:ns3=".../ActivityExtension/v2"`, `<ns3:TPX>`/`<ns3:Speed>`/`<ns3:Watts>`, berechnetem `<MaximumSpeed>` in `m/s`, `<Creator>`-Metadaten sowie garantierten kumulierten `<DistanceMeters>` je `<Trackpoint>` – integriert aus `speedKmh * dt`, falls der Trainer keine Distanz meldet) and `.csv` (`CsvExporter`).

## 3. UI (Tailwind CSS / Material UI) & PWA Requirements

- **App-Branding & PWA-Name:** Die Anwendung trägt einheitlich den Namen **OpenWebFTMS** (`manifest.webmanifest`, Browser-Titel, Header, Footer, Impressum und Export-Metadaten; bestehende lokale Speicherkeys `web-ftms-db` / `web-ftms:*` bleiben abwärtskompatibel erhalten).
- **Mobiler Hintergrundschutz während aktivem Training:** Wenn OpenWebFTMS auf Mobilgeräten (Android/iOS) bei laufender Trainingseinheit (`recording` / `paused`) in den Hintergrund verschoben oder das Display gesperrt wird, schützt ein mehrstufiges **`BackgroundKeepalivePort`** (`BrowserBackgroundKeepaliveAdapter`) den Prozess geräuschlos vor Beendigung/Einfrieren:
  1. **Silent-Audio- & MediaSession-Keepalive:** Abspielen einer unhörbaren, im Speicher generierten 16-Bit-PCM-Stille-WAV-Schleife über `<audio loop>` (mit aktiviertem, nicht stummgeschaltetem Medienkanal) sowie Registrierung einer **`MediaSession`** (`"OpenWebFTMS — Training aktiv"` mit Play/Pause-Steuerung), damit mobile OS-Scheduler (insbesondere Android Chrome) den Tab als aktiven Medien-Vordergrunddienst einstufen und BLE-/Timer-Prozesse weiterlaufen.
  2. **Exklusiver Web Lock (`navigator.locks`):** Halten eines exklusiven Locks (`"webftms-active-training"`), um Tab-Discarding und aggressives Einfrieren zu verhindern.
  3. **Sofortiges Lifecycle-Flush:** Bei `visibilitychange` (`hidden`), `pagehide` oder `freeze` sichert `RecordSessionUseCase.flushCrashRecoveryDraft()` den vollständigen Zwischenstand unverzüglich in IndexedDB, ohne auf das reguläre 5-Sample-Intervall zu warten; bei Rückkehr in den Vordergrund (`visible`) werden Wake Lock und Audio-Keepalive automatisch wiederhergestellt (kein unnötiger UI-Badge nötig).
- **Aufgeräumtes Mobile Cockpit (`CockpitHUD`):**
  - Alle 6 Telemetrie-Kacheln (**Leistung**, **Trittfrequenz**, **Tempo**, **Distanz**, **Puls**, **Trainingszeit**) sind **gleich groß** (`grid-cols-2` → `2×3` auf Mobile, `sm:grid-cols-3` → `3×2` auf Tablet, `lg:grid-cols-6` → `6×1` auf Desktop).
  - Die Aktionsbuttons (**Pause**, **Fortsetzen**, **Später fortsetzen**, **Beenden & Speichern**) nutzen kompakte **Symbol-Buttons** (`h-11 w-11` mit `aria-label`/`title`), um die mobile Ansicht übersichtlich zu halten.
- **UI Framework & Design System:** All components in `src/presentation/components/` and layouts in `src/app/` are built exclusively with **Tailwind CSS v4** ([Spec 005](../005-material-ui-theme/spec.md)) with full **Light Mode** and **Dark Mode** support (`system` / `light` / `dark`), an **edge-to-edge full-screen mobile layout** (`< 640px`), and **disabled mobile zoom** (`maximumScale: 1`, `userScalable: false`, `touch-action: pan-x pan-y`).
- High-contrast Bento Cockpit (`#f2f2f3` / `#ffffff` in Light Mode, `#0e0f12` / `#17181d` in Dark Mode, `font-mono` / light tabular numbers, `#f26419` Orange primary waveforms & insights) readable from a handlebar mount (`FR-07`, `NFR-06`).
- Responsive & touch-optimized Material Segmented Controls and KPI tiles (`min-h-12` / `min-h-14` buttons with `touch-manipulation`) for reliable tapping while riding (`NFR-06`).
- Control panel hides or disables unsupported control modes based on `TrainerFeatures` (`FR-02`).
- ERG quick buttons `-10W`, `-5W`, `+5W`, `+10W`; Resistance `±1`; Slope `±0.5%`.
- `MockTrainerAdapter` selectable directly from the connection bar (`FR-06`).
- **Einklappbares Geräte-Panel (`ConnectionBar`):** Das Panel **„Verbundene Geräte“** (Smart Trainer FTMS `0x1826` + optionaler Pulsgurt HRS `0x180D`) lässt sich im Cockpit jederzeit über einen Touch-Toggle (`aria-expanded`, `Einklappen` / `Ausklappen`) auf eine kompakte Statuszeile reduzieren und wieder ausklappen; im eingeklappten Zustand bleiben Verbindungsstatus, Gerätenamen und ggf. Live-Puls (`♥ bpm`) sichtbar, und der Zustand bleibt beim Tab-Wechsel erhalten. Zudem lassen sich pro verbundenem Gerät die ausgelesenen **Geräteinformationen** (`0x180A` / `0x180F` / `0x2ACC`) einblenden (siehe [Spec 015](../015-session-zero-reset-and-device-info/spec.md)).
- **Nullsetzung bei Trainingsstart:** Beim Start einer neuen Einheit werden alle Cockpit-Werte (`Leistung`, `Trittfrequenz`, `Tempo`, `Distanz`, `Puls`, `Zeit`), `MetricsSmoother` sowie die Trainer-Startdistanz (`distanceBaselineMeters`) auf `0` gesetzt (siehe [Spec 015](../015-session-zero-reset-and-device-info/spec.md)).
- Offline-capable Service Worker (`public/sw.js`), PWA manifest (`manifest.webmanifest`), Screen Wake Lock (`NFR-02`), and browser compatibility notice for Safari/iOS/Firefox (`NFR-03`).

## 4. Navigation & Bereichstrennung (Cockpit, Workouts, Trainingshistorie, Profil)

Die Benutzeroberfläche trennt operative Fahrtsteuerung, Workout-Bibliothek, Verlaufsauswertung und Athleten-/App-Einstellungen in **vier klar abgegrenzte Hauptbereiche** über die obere Navigation (`AppSection = "training" | "workouts" | "history" | "profile"`) sowie die über den permanenten **Footer** erreichbaren Ansichten **Anleitung** (`"anleitung"`, siehe [Spec 013](../013-device-guide-anleitung/spec.md)) und **Impressum & Lizenz** (`"impressum"`, siehe [Spec 010](../010-legal-license-impressum/spec.md)):

1. **Training (`training` — Hauptansicht):**
   - Geräteverbindung (`ConnectionBar`), Browser-Kompatibilitätshinweis (`BrowserSupportBanner`), aktive Workout-Leiste (`ActiveWorkoutBar`, falls ein Workout geladen ist), Telemetrie-HUD (`CockpitHUD`) + Live-Leistungsgraph (`PowerChart`) sowie Trainer-Steuerung (`TrainerControls`).
   - Kompaktes Hinweisfeld mit Direkt-Link zur Historie, falls eine Crash-Recovery-Einheit vorliegt.
2. **Workouts (`workouts` — Eigener Bereich, siehe [Spec 006](../006-zwo-workouts/spec.md)):**
   - Import von `.zwo`-Dateien, durchsuchbare Workout-Bibliothek (Name, Autor, Beschreibung, Tags) und Auswahl eines Workouts zum Abfahren im Cockpit.
3. **Trainingshistorie (`history` — Eigener Bereich, siehe [Spec 009](../009-session-statistics-and-comparison/spec.md)):**
   - Abgegrenzter Bereich (`SessionHistoryPanel`) für abgeschlossene und unvollständige Einheiten (IndexedDB), Crash-Recovery-Wiederherstellung, **Wiederaufnahme nicht abgeschlossener Trainings (`Training fortsetzen`)** direkt ins Cockpit (inkl. Übernahme bisheriger Messpunkte, verstrichener Zeit, Distanz und geladenem `.zwo`-Workout), **`.tcx`-Re-Import (inkl. Massenimport)**, `.tcx`/`.csv`-Export sowie **Export aller Einheiten als einzelne `.tcx`-Dateien** (`FR-18`, siehe [Spec 014](../014-history-tcx-import-bulk-export/spec.md)), Löschen von Einheiten, **Einzel-Statistikansicht** (inkl. klickbarer Zeitpunkt-Inspektion im Leistungsgraphen) sowie **Vergleich zweier markierter Trainings**.
   - Während einer laufenden oder pausierten Einheit im Cockpit ermöglicht **„Später fortsetzen“** das saubere Parken der unvollständigen Einheit in der Historie zur späteren Wiederaufnahme.
   - Navigations-Badge zeigt offene Crash-Recovery-Entwürfe bzw. die Anzahl gespeicherter Einheiten an.
4. **Profil (`profile` — Abgegrenzter Einstellungsbereich):**
   - Abgegrenzter Bereich (`ProfileSettingsPanel`) für das **Athletenprofil** (`FTP` in Watt, `Gewicht` in kg, abgeleitetes Leistungsgewicht `W/kg`, `Watt-Glättung` `Live / 3s / 10s`) sowie Darstellungs-Präferenzen (`Hell / System / Dunkel`).
5. **Unterbrechungsfreier Betrieb:**
   - Der Session-, BLE- und Telemetrie-State bleibt in der übergeordneten App-Hülle aktiv: Ein Wechsel zwischen **Training**, **Workouts**, **Historie** und **Profil** unterbricht weder die Bluetooth-Verbindung noch eine laufende Aufzeichnung (`recording`). Ein aktiver Aufzeichnungs-Indikator in der Navigation weist auf die laufende Einheit hin.
