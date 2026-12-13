# Spec 014: TCX-Re-Import in die Historie, Massenimport & Sammel-Export aller Trainings als einzelne TCX-Dateien

Erweitert **FR-15** (*Massenimport*), **FR-16** (*Lokale Datenhaltung*), **FR-18** (*Standard-Dateiexport*), **Spec 003** (*Cockpit & Historie*), **Spec 006** (*Workout-Import*) sowie **Spec 009** (*Trainingsstatistiken & Vergleich*) um den Import von `.tcx`-Dateien in die Trainingshistorie (inkl. Massenimport für `.tcx` und `.zwo`) sowie den Einzeldatei-Export aller gespeicherten Einheiten.

> [!NOTE]
> **Begriffsklärung (`TCX` vs. `TSX`):** Die Anforderung *„alle Workouts als TSX in einzelnen Dateien zu exportieren“* bezieht sich im Kontext des Historien-TCX-Imports auf das Trainingsdaten-Standardformat **`.tcx` (*Training Center XML*)**, das in `TcxExporter` verwendet wird (Tippfehler `S`/`C`). Sollte zusätzlich der Export der Workout-Vorlagen als `.zwo`-Einzeldateien gewünscht sein, lässt sich dies analog über dasselbe Batch-Export-Muster ergänzen.

---

## 1. Funktionale Anforderungen

### A. TCX-Import in die Trainingshistorie (`SessionHistoryPanel`)
1. **Einzel- und Massenimport über File-Picker & Drag-&-Drop:**
   - Im Bereich **Trainingshistorie** (`SessionHistoryPanel`) stehen ein Import-Button (**„.tcx importieren“**) sowie eine Drag-&-Drop-Ablagefläche zur Verfügung.
   - Das Datei-Auswahlfeld unterstützt **`multiple`** (`accept=".tcx,application/xml,text/xml"`), sodass beliebig viele `.tcx`-Dateien in einem Vorgang ausgewählt oder per Drag-&-Drop abgelegt werden können (**Massenimport**).
2. **Unterstützte TCX-Struktur & Wiederherstellung:**
   - Importiert sowohl zuvor mit **OpenWebFTMS** / **WebFTMS** exportierte `.tcx`-Dateien als auch standardkonforme Training-Center-XML-Dateien von Drittanbietern (Garmin Connect, Strava, Intervals.icu, GoldenCheetah).
   - Extrahiert je `<Activity>` / `<Lap>` / `<Trackpoint>`:
     - `startedAtIso` / `endedAtIso` aus `<Activity><Id>` bzw. erstem/letztem `<Trackpoint><Time>` (ISO-8601)
     - `elapsedSeconds` aus Trackpoint-Differenz bzw. Summe von `<Lap><TotalTimeSeconds>`
     - `TelemetrySample[]`: `timestampMs`, `elapsedSeconds`, `distanceMeters` (`<DistanceMeters>`), `heartRateBpm` (`<HeartRateBpm><Value>`), `cadenceRpm` (`<Cadence>`), `powerWatts` (`<Extensions><TPX><Watts>` inkl. Namespace-Präfixen wie `ns3:TPX`) sowie `speedKmh` (`<Speed>` in `m/s` × `3.6`)
     - `trainerName` aus `<Notes>` (z. B. `Recorded with OpenWebFTMS (...)` / `Recorded with WebFTMS (...)`) oder Fallback `<Creator><Name>` / `"TCX Import"`
   - Aggregierte Kennzahlen (`averagePowerWatts`, `maxPowerWatts`, `averageCadenceRpm`, `totalDistanceMeters`, `averageHeartRateBpm`, `maxHeartRateBpm`) werden konsistent über `summarizeSessionSamples(samples)` (mit Lap-Fallback) berechnet; Status wird auf `"completed"` gesetzt.
3. **Validierung, Duplikats-Erkennung & Batch-Feedback:**
   - Jede Datei wird an der Systemgrenze im Domain-Parser (`parseTcxSession`) validiert; fehlerhafte XML-Dateien brechen einen Massenimport **nicht** ab, sondern werden einzeln gezählt und mit Dateinamen + Grund gemeldet.
   - Bereits vorhandene Einheiten (gleiche `startedAtIso`, Dauer `±2 s` und identische Distanz) werden beim Import erkannt und wahlweise als Duplikat übersprungen (mit Zähler im Import-Bericht), damit versehentliche Doppel-Imports vermieden werden.
   - Nach Abschluss erscheint ein kompaktes Zusammenfassungsbanner (z. B. *„8 von 10 TCX-Dateien importiert · 1 Duplikat übersprungen · 1 fehlerhafte Datei“*).
   - Importierte Einheiten stehen sofort in der Historie für **Einzelstatistik**, **Zwei-Trainings-Vergleich** und **Re-Export** bereit.

### B. Massenimport für strukturierte Workouts (`.zwo` in `WorkoutLibraryPanel`)
- Erweiterung des bestehenden `.zwo`-Imports (Spec 006) um **`multiple`**-Auswahl im `<input type="file">` sowie Verarbeitung aller gedroppten Dateien in `handleDrop` (`e.dataTransfer.files`) statt nur `files[0]`.
- Pro Batch wird jede Datei einzeln über `parseZwoWorkout` geparst und lokal in IndexedDB gespeichert; ungültige Dateien erzeugen einen präzisen Eintrag in der Batch-Zusammenfassung, ohne valide `.zwo`-Dateien desselben Stapels zu verwerfen.

### C. Export aller Trainings / Einheiten als einzelne TCX-Dateien
1. **Aktion in der Trainingshistorie:**
   - Im Header von `SessionHistoryPanel` (aktiv sobald `sessions.length > 0`) steht der Button **„Alle als .tcx exportieren“** bereit.
2. **Einzeldatei-Strategie (keine kombinierte Sammeldatei):**
   - Jede Einheit wird einzeln durch [`TcxExporter`](../../src/infrastructure/export/TcxExporter.ts) im Format `OpenWebFTMS-YYYY-MM-DD-<sessionId>.tcx` serialisiert.
   - **Strategie 1 — Verzeichnis-Export über File System Access API (`window.showDirectoryPicker`, sofern unterstützt):**
     - Nach einmaliger Ordnerwahl durch den Nutzer schreibt ein Browser-Adapter jede `.tcx`-Datei direkt als eigenständige Datei in das gewählte Verzeichnis (bei Namenskollisionen optional mit Zähl-Suffix `-2`, `-3`), zeigt Live-Fortschritt (`i / N`) an und umgeht Browser-Popup-Limits.
   - **Strategie 2 — Gestaffelter Fallback-Download (`triggerBrowserDownload`):**
     - Auf Browsern ohne `showDirectoryPicker` (z. B. mobile Browser, Safari/Bluefy) werden die Einzel-Downloads sequenziell mit kurzer Verzögerung (z. B. `200 ms` pro Datei) angestoßen, damit automatische Download-Blocker nicht ab der zweiten Datei greifen.

---

## 2. Architektur & Datenmodelle (`ARCH-01`..`ARCH-04`)

### A. Domain Layer (`src/domain/protocols/tcx/tcxParser.ts` — Pure TypeScript)
Keine Abhängigkeiten zu `DOMParser`, `React`, `Next.js` oder Browser-APIs; vollständig in Vitest (Node) testbar:

```ts
export class TcxParseError extends Error {
  constructor(message: string) { ... }
}

export interface ParseTcxOptions {
  readonly id?: string | undefined;
  readonly fallbackTrainerName?: string | undefined;
  readonly filename?: string | undefined;
}

export function parseTcxSession(
  xmlContent: string,
  options?: ParseTcxOptions,
): TrainingSession;

export function findDuplicateSessionId(
  candidate: TrainingSession,
  existingSessions: readonly TrainingSession[],
): string | null;
```

### B. Application Layer (`src/application/`)
- **Use-Case (`ImportTcxSessionsUseCase` oder Methoden in `useTrainerSession` / neuem `src/application/use-cases/ImportTcxSessionsUseCase.ts`):**
  - Nimmt `readonly { filename: string; content: string }[]` entgegen, lädt bestehende Sessions über `SessionRepository.listSessions()`, parst mit `parseTcxSession`, prüft über `findDuplicateSessionId`, persistiert gültige neue Einheiten über `SessionRepository.saveSession(...)` und liefert ein strukturiertes Batch-Ergebnis:
    ```ts
    export interface TcxBatchImportReport {
      readonly totalFiles: number;
      readonly importedCount: number;
      readonly skippedDuplicateCount: number;
      readonly failedFiles: readonly { readonly filename: string; readonly reason: string }[];
    }
    ```
- **Port für Einzeldatei-Ordner-Export (`DirectoryExportPort` in `src/application/ports/DirectoryExportPort.ts`):**
  - `isDirectoryExportSupported(): boolean`
  - `exportFilesToDirectory(files: readonly ExportFile[], onProgress?: (done: number, total: number) => void): Promise<"written" | "cancelled">`

### C. Infrastructure Layer (`src/infrastructure/browser/BrowserDirectoryExportAdapter.ts`)
- Implementiert `DirectoryExportPort` mit `window.showDirectoryPicker({ mode: "readwrite" })` (unter Beachtung strikter TypeScript-Typen ohne `any`).

### D. Presentation Layer (`src/presentation/`)
- **`useTrainerSession`:** Stellt `importTcxFiles(files)`, `importZwoFiles(files)` sowie `exportAllSessionsAsTcx(onProgress)` bereit und aktualisiert anschließend `sessions` / `workouts`.
- **`SessionHistoryPanel.tsx`:** Import-Dropzone + `multiple` File-Picker für `.tcx`, Batch-Import-Statusanzeige sowie Button **„Alle als .tcx exportieren“** inkl. Fortschrittsanzeige.
- **`WorkoutLibraryPanel.tsx`:** Umstellung des bestehenden `.zwo`-Pickers/Drops auf `multiple` inkl. Batch-Ergebnisanzeige.

---

## 3. Akzeptanzkriterien & Testplan (`ARCH-08`, `ARCH-10`)

- **AC-01 (Roundtrip-Treue & Strava-Kompatibilität `TcxExporter` ↔ `parseTcxSession`):** Eine über `TcxExporter` erzeugte `.tcx`-Datei deklariert `xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2"` am `<TrainingCenterDatabase>`-Root, nutzt `<ns3:TPX>`/`<ns3:Speed>`/`<ns3:Watts>`, setzt berechnetes `<MaximumSpeed>` (`m/s`) sowie `<Creator>` und garantiert kumulierte `<DistanceMeters>` an jedem `<Trackpoint>` (ggf. aus `speedKmh` integriert, falls der Trainer keine Distanz liefert), sodass **Strava** die Geschwindigkeit zuverlässig übernimmt; `parseTcxSession` wandelt sie verlustfrei zurück in eine gültige `TrainingSession` (`status: "completed"`).
- **AC-02 (Drittanbieter-TCX & Namespace-Toleranz):** `<ns3:TPX>`, `<Speed>` in `m/s` (Umrechnung `× 3.6`), optionale fehlende Watt-/Pulsfelder sowie Multi-Lap-TCX-Dateien werden korrekt eingelesen; ungültige oder leere TCX-Dateien werfen `TcxParseError`.
- **AC-03 (Massenimport `.tcx`):** Über `ImportTcxSessionsUseCase` (und UI-Picker/Dropzone) werden mehrere `.tcx`-Dateien in einem Vorgang importiert; fehlerhafte Dateien und Duplikate brechen den Stapel nicht ab und werden im `TcxBatchImportReport` präzise ausgewiesen.
- **AC-04 (Massenimport `.zwo`):** Auswahl oder Drag-&-Drop mehrerer `.zwo`-Dateien in `WorkoutLibraryPanel` importiert alle gültigen Workouts lokal in IndexedDB und zeigt eine Stapel-Rückmeldung an.
- **AC-05 (Einzeldatei-Export aller Einheiten als `.tcx`):** Aktion **„Alle als .tcx exportieren“** erzeugt pro Trainingseinheit genau eine eigene `.tcx`-Datei (`OpenWebFTMS-YYYY-MM-DD-<id>.tcx`) – via `DirectoryExportPort` in einen Zielordner bzw. gestaffelt per Einzel-Download-Fallback.
- **AC-06 (`npm run verify`):** TypeScript (`tsc --noEmit`), ESLint (`eslint .` inkl. `eslint-plugin-boundaries`), Vitest-Unit-Tests (u. a. `tcxParser.test.ts`, `ImportTcxSessionsUseCase.test.ts`) und Next.js Static Export (`next build`) laufen fehlerfrei durch.
