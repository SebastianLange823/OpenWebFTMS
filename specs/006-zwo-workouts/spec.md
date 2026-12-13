# Spec 006: Strukturierte `.zwo`-Workouts (Import, Bibliothek, Suche & ERG-Ausführung)

Deckt **FR-13** (*Strukturierte Workouts / Intervalle*), **FR-14** (*Workout-Steuerung*), **FR-15** (*Workout-Import `.zwo`*), **FR-16** (*Lokale Datenhaltung*) sowie **ARCH-01**..**ARCH-10** ab.

---

## 1. Funktionsumfang & Benutzerfluss

1. **Eigener Navigations-Tab (`Workouts`):**
   - Die Hauptnavigation wird um den Bereich **Workouts** erweitert (`AppSection = "training" | "workouts" | "history" | "profile"`).
   - Im Tab **Workouts** werden alle verfügbaren Workouts (importierte `.zwo`-Dateien + aus dem Projektordner `workouts/` mitgelieferte Standard-Workouts) übersichtlich aufgelistet und können über eine Echtzeit-Textsuche gefiltert werden.
   - **Erweiterbarkeit ohne Codeänderungen (`workouts/`):** Alle `.zwo`-Dateien unterhalb von `workouts/` (eigene App-Dateien einheitlich mit dem Dateipräfix **`owf-`**, z. B. `workouts/owf-sweet-spot-2x10.zwo`, `workouts/owf-vo2max-3x3.zwo`, `workouts/owf-ftp-test-*.zwo` sowie strukturierte Unterordner `workouts/z1/<dauer>/owf-*.zwo` bis `workouts/z6/<dauer>/owf-*.zwo`) werden beim Start/Build durch den `BundledZwoWorkoutLoader` automatisch entdeckt, über `parseZwoWorkout` (`source: "builtin"`, deterministische ID `builtin-<slug>`) geparst und über das static-exportierte App-Shell-Payload offline verfügbar gemacht (`NFR-01`). Weitere Standard-Workouts können damit ohne Anpassung von TypeScript- oder Konfigurationsdateien mitgeliefert werden.
    - **Integrierter Zonen- & Dauer-Katalog (120 Einheiten):** Für die Dauern **30 min (`1800 s`)**, **45 min (`2700 s`)**, **60 min (`3600 s`)** und **90 min (`5400 s`)** sowie die **Leistungszonen Z1 bis Z6** sind jeweils **mindestens 5 abwechslungsreiche Standard-Workouts** (insgesamt 120 `.zwo`-Dateien) mit exakter Gesamtdauer, Warm-up/Cool-down sowie passenden Zonen- und Dauer-Tags hinterlegt.
2. **`.zwo`-Workout-Import (`FR-15`):**
   - Nutzer können lokale `.zwo`-Dateien (Zwift Workout XML) einzeln oder als **Massenimport** (`multiple` File-Picker & Multi-File-Drag-and-Drop, siehe [Spec 014](../014-history-tcx-import-bulk-export/spec.md)) importieren.
   - Die XML-Struktur wird an der Systemgrenze im Domain-Parser validiert; ungültige oder leere Dateien liefern eine verständliche Fehlermeldung ohne App-Absturz.
   - Erfolgreich importierte Workouts werden lokal in IndexedDB (`web-ftms-db`) persistiert (`FR-16`) und bleiben offline verfügbar (`NFR-01`).
3. **Workout-Liste, Schnellfilter & Suche:**
   - Suche filtert live (case-insensitive) über `name`, `author`, `description` und `tags`; ergänzend bieten kompakte Filter-Chips in `WorkoutLibraryPanel` eine direkte Eingrenzung nach **Dauer (`Alle`, `30 min`, `45 min`, `60 min`, `90 min`)** sowie **Zone / Fokus (`Alle`, `Z1`..`Z6`, `FTP-Test`)**.
   - Jede Workout-Card zeigt: Titel, Autor/Quelle, Gesamtdauer (`mm:ss` bzw. `hh:mm`), Anzahl der Blöcke/Intervalle, Intensitätsbereich (`min–max % FTP` bzw. geschätzte Ziel-Watt auf Basis der hinterlegten FTP), Mini-Profilvorschau (SVG-Balkenprofil mit denselben Zonenfarben wie im Cockpit-Leistungsgraphen) sowie Aktionen (**„Im Cockpit laden“**, **„Löschen“** für importierte Workouts).
4. **Workout im Cockpit auswählen & abfahren (`FR-13`, `FR-14`):**
   - Klick auf **„Im Cockpit laden“** (oder **„Workout starten“**) lädt das Workout in den Bereich **Training** und wechselt automatisch dorthin.
   - Das Cockpit zeigt eine kompakte **Workout-Steuerungs- & Timeline-Leiste**:
     - Aktiver Intervall-Name / Typ (z. B. *Warm-up*, *Intervall*, *Rampe*, *Erholung*, *Cool-down*), aktuelle Soll-Leistung (Watt & `% FTP`), Restzeit des aktuellen Blocks (Countdown), Gesamt-Restzeit sowie Vorschau auf den nächsten Block.
     - Visuelle Mini-Timeline aller Blöcke mit aktuellem Fortschritts-Cursor; im `PowerChart` wird das gesamte geplante Workout-Profil ab `0 min` (inkl. kommender Intervalle, Rampen und Ziel-Abgleich-Badge *Ist vs. Vorgabe*, siehe [Spec 004 §5](../004-live-power-chart/spec.md#5-integration-strukturierter-workouts-im-leistungsgraphen-spec-006)) direkt mit der live aufgezeichneten Ist-Watt-Kurve überlagert.
   - **Automatisierte ERG-Steuerung:**
     - Sobald die Aufzeichnung im **Training**-Cockpit gestartet wird (bzw. läuft), berechnet die `WorkoutEngine` anhand der aktiven Trainingszeit (`elapsedSeconds` ab `0 min`, pausenbereinigt) den aktuellen Soll-Wattwert (`FTP * factor * biasPercent / 100`) und sendet bei Blockwechseln bzw. Rampen-Änderungen `setTargetPower(watts)` über `ErgControllable` (`0x05`) an den verbundenen FTMS-Trainer (oder `MockTrainerAdapter`).
   - **Workout-Steuerung während der Fahrt (`FR-14`):**
     - **Pause / Fortsetzen & Wiederaufnahme aus der Historie:** Synchron mit der Session-Aufzeichnung (`RecordSessionUseCase`). Wurde ein strukturiertes Workout unterbrochen (`crashDraft` oder pausierte bzw. vorzeitig beendete Einheit in der Historie mit `elapsedSeconds + skipOffset < totalDurationSeconds`), lässt sich das Training aus der **Historie** über **„Fortsetzen“** exakt ab der bisherigen Trainingszeit, mit allen bisherigen Messpunkten, Bias und Skip-Offset wieder im Cockpit aufnehmen.
     - **Intervall überspringen (`Skip`):** Springt unmittelbar zum Beginn des nächsten Blocks und sendet dessen Ziel-Wattzahl an den Trainer.
     - **Intensitäts-Bias (%):** Globale Anpassung der Workout-Zielwerte während der Fahrt (z. B. `-5 %` / `+5 %` oder `-1 %` / `+1 %` im Bereich `50 % – 150 %`, Standard `100 %`).
     - **Workout entladen / beenden:** Löst ein laufendes strukturiertes Workout cleanly aus dem Cockpit, ohne gespeicherte Trainingsdaten zu verlieren.

---

## 2. `.zwo` XML-Format & Domain-Datenmodell (`src/domain/`)

### A. Unterstützte `.zwo`-Elemente (`<workout_file>`)

```xml
<workout_file>
  <author>Trainer Name</author>
  <name>Sweet Spot 2x15</name>
  <description>Aufwärmen, zwei 15-Minuten-Blöcke bei 88-90% FTP, Ausfahren.</description>
  <sportType>bike</sportType>
  <tags>
    <tag name="SweetSpot"/>
    <tag name="FTP"/>
  </tags>
  <workout>
    <Warmup Duration="300" PowerLow="0.45" PowerHigh="0.75" Cadence="85"/>
    <SteadyState Duration="900" Power="0.88" Cadence="90"/>
    <IntervalsT Repeat="4" OnDuration="120" OffDuration="120" OnPower="1.05" OffPower="0.55" Cadence="95" CadenceResting="80"/>
    <Ramp Duration="300" PowerLow="0.60" PowerHigh="1.00"/>
    <FreeRide Duration="300" FlatRoad="1"/>
    <Cooldown Duration="300" PowerLow="0.65" PowerHigh="0.40"/>
  </workout>
</workout_file>
```

**Mapping-Regeln beim Parsing:**
- `<Warmup>` / `<Ramp>` / `<Cooldown>`: `Duration` (Sekunden), `PowerLow` und `PowerHigh` (Faktor der FTP, z. B. `0.75` = 75 % FTP; Fallback auf `Power`, falls nur `Power` gesetzt ist).
- `<SteadyState>`: `Duration` (Sekunden), `Power` (FTP-Faktor; Fallback auf `PowerLow` falls gesetzt), optional `Cadence`.
- `<IntervalsT>`: Wird deterministisch in `Repeat` Paare aus **On-Block** (`OnDuration`, `OnPower` bzw. `PowerOnLow`/`PowerOnHigh`, optional `Cadence`) und **Off-Block** (`OffDuration`, `OffPower` bzw. `PowerOffLow`/`PowerOffHigh`, optional `CadenceResting`) expandiert.
- `<FreeRide>`: `Duration` (Sekunden), `kind: "freeride"` (kein erzwungener ERG-Wert; hält manuelle Steuerung oder zeigt *Freies Fahren* an). Optionale Attribute `Power`/`PowerLow`/`PowerHigh` setzen den rein visuellen Richtwert im Graphen.
- Optionale Standard-/Erweiterungsattribute: `Label` auf einzelnen Schritten, `OnLabel`/`OffLabel` auf `<IntervalsT>`, `FixedPowerWatts` (absolute Ziel-Wattzahl, z. B. für Ramp-Test-Stufen), `FtpTestInterval="1"` sowie `<ftpTestMethod>` in `<workout_file>`. Fehlende Angaben fallen auf die Standard-`.zwo`-Bezeichnungen zurück.
- `<TextEvent timeoffset="..." message="..."/>`: Optionale Coach-Hinweise je Schritt oder Workout-Offset.
- Ungültige/fehlende `<workout>`-Elemente oder leere Schrittlisten werfen einen typisierten `ZwoParseError`.
- **Pure TypeScript (`ARCH-01`):** Der `.zwo`-Parser (`src/domain/protocols/zwo/zwoParser.ts`) arbeitet vollständig ohne Browser-`DOMParser`, sodass 100 % der Parser-Tests direkt in Node (Vitest) laufen.

### B. Domain-Entitäten (`src/domain/entities/Workout.ts`)

```ts
export type WorkoutStepKind =
  | "warmup"
  | "steady"
  | "ramp"
  | "interval_on"
  | "interval_off"
  | "cooldown"
  | "freeride";

export interface WorkoutStep {
  readonly id: string;
  readonly kind: WorkoutStepKind;
  readonly label: string;
  readonly durationSeconds: number;
  readonly startPowerFactorFtp: number; // z.B. 0.45
  readonly endPowerFactorFtp: number;   // bei steady gleich startPowerFactorFtp
  readonly targetCadenceRpm?: number | undefined;
}

export interface Workout {
  readonly id: string;
  readonly name: string;
  readonly author: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly steps: readonly WorkoutStep[];
  readonly totalDurationSeconds: number;
  readonly source: "builtin" | "imported";
  readonly importedAtIso?: string | undefined;
}
```

### C. Pure Workout Engine (`src/domain/services/WorkoutEngine.ts`)

Pure TypeScript-Funktionen ohne Seiteneffekte:

```ts
export interface WorkoutExecutionState {
  readonly workout: Workout;
  readonly activeStepIndex: number;
  readonly activeStep: WorkoutStep;
  readonly nextStep: WorkoutStep | null;
  readonly stepElapsedSeconds: number;
  readonly stepRemainingSeconds: number;
  readonly totalElapsedSeconds: number;
  readonly totalRemainingSeconds: number;
  readonly targetPowerWatts: number | null; // null bei FreeRide
  readonly targetCadenceRpm?: number | undefined;
  readonly biasPercent: number;
  readonly isFinished: boolean;
}
```

**Berechnungsregeln:**
1. **`evaluateWorkoutAtElapsed(workout, elapsedSeconds, ftpWatts, biasPercent)`:**
   - Ermittelt deterministisch den aktiven `WorkoutStep` für `elapsedSeconds` (`>= 0`).
   - Bei Rampen (`startPowerFactorFtp !== endPowerFactorFtp`) wird linear über `stepElapsedSeconds / step.durationSeconds` interpoliert.
   - Bei `kind === "freeride"` ist `targetPowerWatts = null`.
   - Ansonsten: `Math.max(0, Math.round(ftpWatts * interpolatedFactor * (biasPercent / 100)))`.
   - Ist `elapsedSeconds >= workout.totalDurationSeconds`, liefert die Engine `isFinished = true` (letzter Schritt abgeschlossen).
2. **`computeStepStartOffsetSeconds(workout, stepIndex)`:**
   - Berechnet für **Interval Skip** die Startsekunde des gewünschten Folgeschritts, sodass die `WorkoutEngine` den verbleibenden Zeitversatz (`stepSkipOffsetSeconds`) sauber berücksichtigen kann, ohne die X-Achse des `PowerChart` zu verfälschen.
3. **`filterWorkouts(workouts, query)` (`src/domain/services/WorkoutSearch.ts`):**
   - Filtert case-insensitive nach allen Suchtokens (aufgeteilt an Leerzeichen; jeder Token muss in `name`, `author`, `description` oder einem `tag` vorkommen).

---

## 3. Application & Infrastructure (`ARCH-01`, `ARCH-02`, `ARCH-07`)

1. **Port `WorkoutRepository` (`src/application/ports/WorkoutRepository.ts`):**
   - `listWorkouts(): Promise<readonly Workout[]>`
   - `saveWorkout(workout: Workout): Promise<void>`
   - `deleteWorkout(workoutId: string): Promise<void>`
2. **Infrastructure Adapter (`BundledZwoWorkoutLoader.ts` & `IndexedDbWorkoutRepository.ts`):**
   - `BundledZwoWorkoutLoader` (`src/infrastructure/workouts/BundledZwoWorkoutLoader.ts`) liest server-/buildseitig alle `.zwo`-Dateien rekursiv aus `workouts/`, parst sie per `parseZwoWorkout` (`source: "builtin"`) und überspringt fehlerhafte Dateien robust.
   - `IndexedDbWorkoutRepository` erweitert `web-ftms-db` (DB-Version `2`) um den Object Store `workouts` (KeyPath `"id"`), validiert gelesene Datensätze an der Systemgrenze (`ARCH-04`) und kombiniert sie mit den übergebenen mitgelieferten `workouts/*.zwo`-Definitionen (`source: "builtin"`, nicht löschbar, sofort offline verfügbar).
3. **Domain Event (`DomainEvents.ts`):**
   - Optionales Event `WorkoutLoaded` / `WorkoutStepChanged` auf dem `EventBus`.

---

## 4. Presentation Layer (Material UI + Tailwind CSS v4)

1. **`AppNavigation.tsx`:**
   - Vier gleichwertige Material-Navigations-Tabs: **Training**, **Workouts**, **Historie**, **Profil**.
2. **`WorkoutLibraryPanel.tsx` (Tab `Workouts`):**
   - Material-Card oben mit **`.zwo`-Import-Dropzone / Datei-Button** (`accept=".zwo,application/xml,text/xml"`) und **Material-Suchfeld** (mit Clear-Button `✕`).
   - Darunter Liste/Grid der gefundenen Workouts mit SVG-Leistungsprofil-Vorschau, Metadaten-Chips (Dauer, Blöcke, Tags), **„Auswählen & Starten“**-Button (Primary Material Pill) und **„Löschen“**-Button.
3. **`ActiveWorkoutBar.tsx` (im Tab `Training` oberhalb/innerhalb der Cockpit-Steuerung):**
   - Zeigt geladenes Workout, aktuellen Block + Countdown (`mm:ss`), Gesamt-Restzeit, nächsten Block, **Skip-Button**, **Bias `-5 % / +5 %`** (oder `-1 % / +1 %`) sowie **Entladen**-Button.
   - Sendet Ziel-Wattwerte automatisch bei jeder Änderung (`Math.abs(nextWatts - lastSentWatts) >= 1` oder Blockwechsel) an `ErgControllable`.
4. **Dark- & Light-Mode (`Spec 005`):**
   - Alle neuen Komponenten nutzen ausschließlich Tailwind-CSS-v4-Utility-Klassen mit Material-Farbtokens für Hell- und Dunkelmodus.

---

## 5. Akzeptanzkriterien & Testplan (`ARCH-08`, `ARCH-10`)

### Unit-Tests (Vitest in Node, ohne DOM)
- **AC-01 (`zwoParser.test.ts`):** Gültige `.zwo`-XML mit `Warmup`, `SteadyState`, `IntervalsT` (`Repeat="3"`), `Ramp`, `FreeRide` und `Cooldown` wird exakt in `WorkoutSteps` inkl. korrekter Gesamtdauer und Tags geparst.
- **AC-02 (`zwoParser.test.ts`):** XML-Entities (`&amp;`, `&lt;`), optionale Attribute und fehlende Felder werden robust behandelt; ungültiges XML oder leeres `<workout>` wirft `ZwoParseError`.
- **AC-03 (`WorkoutEngine.test.ts`):** `evaluateWorkoutAtElapsed` berechnet für `SteadyState`, lineare `Ramp`/`Warmup`/`Cooldown` (z. B. 50 % auf Rampenmitte) sowie `Bias` (`90 %` / `110 %`) exakte Ziel-Wattwerte und liefert `targetPowerWatts = null` für `FreeRide`.
- **AC-04 (`WorkoutEngine.test.ts`):** Überschreitet die Laufzeit `totalDurationSeconds`, meldet die Engine `isFinished = true`; Skip-Offset springt exakt auf den Start des nächsten Intervalls.
- **AC-05 (`WorkoutSearch.test.ts`):** `filterWorkouts` filtert mehrteilige Suchbegriffe case-insensitive über Name, Autor, Beschreibung und Tags.

### Integrations- & Verifikationskriterien
- **AC-06:** Import einer `.zwo`-Datei im Tab **Workouts** speichert das Workout in IndexedDB, macht es sofort durchsuchbar, lädt es per Klick in den Tab **Training** und steuert den verbundenen Trainer (`MockTrainerAdapter` oder BLE FTMS) automatisch per ERG (`0x05`).
- **AC-07:** `npm run verify` (`tsc --noEmit`, `eslint .` inkl. `eslint-plugin-boundaries`, `vitest run`, `next build`) läuft fehlerfrei durch.
