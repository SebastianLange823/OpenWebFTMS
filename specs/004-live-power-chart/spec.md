# Spec 004: Live-Leistungsgraph über die Trainingszeit (`PowerChart`)

Deckt **FR-08** (*Live-Verlaufschart*) ab und knüpft an **FR-07** (*Echtzeit-Anzeige*), **FR-10** (*Zonen-Indikator*) und **FR-12** (*Manueller ERG-Modus*) sowie **NFR-06** (*Tailwind CSS / Dark-Mode-Kontrast*) an.

---

## 1. Funktionale Anforderungen & Darstellungsregeln

1. **Achsen-Definition:**
   - **Y-Achse:** Leistung in **Watt (`W`)**, immer bei `0 W` beginnend. Die obere Skala passt sich dynamisch an den höchsten beobachteten Leistungswert (bzw. optional an Ziel-Watt / FTP) an, mit einem Mindest-Maximum (z. B. `250 W`) und sauberen, runden Teilstrichen (z. B. `50 W`- oder `100 W`-Schritte).
   - **X-Achse:** Verstrichene Trainingszeit in **Minuten (`min`)**, **immer bei `0` beginnend**, sobald das Training gestartet wird (`Start Recording` / `SessionStarted`).
   - **Adaptive Skalierung passend zum Training:**
     - **Mit geladenem Workout:** Die X-Achse passt sich exakt an die Gesamtlaufzeit des Workouts an (`0` bis `totalPlannedMinutes`, z. B. `0–25 min` oder `0–33 min` ohne Leerraum am rechten Rand). Läuft das Training über das Workout-Ende hinaus, wächst die Achse nahtlos mit.
     - **Freies Training (ohne Workout):** Die X-Achse startet kompakt bei `0–1 min` und passt sich minütlich an die bisherige Trainingsdauer an (`0–2 min`, `0–3 min`, `0–8 min` …), sodass die Kurve den verfügbaren Graphen stets optimal ausfüllt.
2. **Live-Aktualisierung & Trainingszustände:**
   - **Vor Trainingsstart (`idle`):** Der Graph zeigt das leere Koordinatensystem ab `0 min` mit einem klaren Hinweis („Aufzeichnung starten, um den Leistungsgraph ab 0 min live aufzuzeichnen“). Vorlauf-Telemetrie vor Klick auf *Aufzeichnung starten* wird **nicht** in den Trainingsgraphen übernommen.
   - **Während aktivem Training (`recording`):** Jedes eingehende `TelemetrySample` (typisch ~1 Hz) aktualisiert den Graphen unmittelbar live.
   - **Während Pause (`paused`):** Die Zeitachse und Kurve frieren am aktuellen Stand ein; es werden während der Pause keine weiteren Messpunkte hinzugefügt.
   - **Nach Beenden (`finish`):** Der aktive Graph wird nach Speicherung der Einheit zurückgesetzt (`idle`) und steht für das nächste Training wieder ab `0 min` bereit.
3. **Referenzlinien & Lesbarkeit:**
   - Primäre Kurve: **Ist-Leistung** (`actualPowerWatts`) als kontraststarke Linie + dezente Flächenfüllung darunter.
   - Optionale Referenzlinien:
     - **FTP-Linie** (`userProfile.ftpWatts`) als dezente horizontale Markierung, sofern im aktuellen Y-Bereich sichtbar.
     - **Ziel-Leistung** (`targetPowerWatts`) im ERG-Modus als gestrichelte Linie.
   - Aktueller Wert (Latest Watt) und Durchschnittswert der laufenden Fahrt (`Ø W`) werden im Chart-Header angezeigt.

---

## 2. Architektur & Schichtenaufteilung (`ARCH-01`, `ARCH-04`)

### A. Domain Layer (`src/domain/services/PowerChartSeries.ts`)

Reine TypeScript-Funktionen ohne React-, DOM- oder Browser-Abhängigkeiten:

```ts
export interface PowerChartInputPoint {
  readonly elapsedSeconds: number;
  readonly actualPowerWatts: number;
  readonly targetPowerWatts?: number | undefined;
}

export interface PowerChartPoint {
  readonly elapsedSeconds: number;
  readonly elapsedMinutes: number;
  readonly actualPowerWatts: number;
  readonly targetPowerWatts?: number | undefined;
}

export interface PowerChartBounds {
  readonly minMinutes: 0;
  readonly maxMinutes: number;
  readonly minWatts: 0;
  readonly maxWatts: number;
}

export interface PowerChartCoordinate {
  readonly xPercent: number; // 0..100
  readonly yPercent: number; // 0..100 (0 = oben, 100 = unten für SVG-Koordinatensystem)
}

export interface PowerChartSeries {
  readonly points: readonly PowerChartPoint[];
  readonly bounds: PowerChartBounds;
  readonly xTicksMinutes: readonly number[];
  readonly yTicksWatts: readonly number[];
  readonly latestPowerWatts: number | null;
  readonly averagePowerWatts: number;
}
```

**Domain-Regeln:**
1. **`elapsedMinutes` Berechnung:** `elapsedSeconds / 60`, auf `>= 0` begrenzt (`Math.max(0, elapsedSeconds)`).
2. **X-Achsen-Skalierung (`maxMinutes` & `xTicksMinutes`):**
   - **Mit Workout (`workoutProfile`):** `maxMinutes = Math.max(1, Math.max(workoutProfile.totalPlannedMinutes, maxObservedMinutes))` (exakte Anpassung an das Workout bzw. die aktive Überlänge).
   - **Ohne Workout:** `maxMinutes = Math.max(1, Math.ceil(maxObservedMinutes))` (initial `1 min`, danach unmittelbare Anpassung an jede begonnene Trainingsminute).
   - `xTicksMinutes` beginnt stets bei `0`, wählt eine passende Schrittweite (`0.5`, `1`, `2`, `5`, `10`, `15` oder `30` min) und schließt mit `maxMinutes` kollisionsfrei am rechten Rand ab.
3. **Y-Achsen-Skalierung (`maxWatts` & `yTicksWatts`):**
   - `minWatts` ist immer `0`.
   - `peakWatts` = Maximum aus allen `actualPowerWatts` (und optional `targetPowerWatts`), mindestens `200 W`.
   - `maxWatts` wird mit ca. 10–15 % Headroom auf ein glattes `50 W`-Vielfaches aufgerundet (mindestens `250 W`).
   - `yTicksWatts` liefert 4–6 gleichmäßige Watt-Markierungen von `0` bis `maxWatts`.
4. **Downsampling / Performance-Schutz:**
   - Bei langen Einheiten (`points.length > MAX_CHART_POINTS`, z. B. `360` Punkte) reduziert eine deterministische Bucket-Aggregation die Punktzahl auf maximal `MAX_CHART_POINTS`, wobei Start- und Endpunkt erhalten bleiben.
5. **Koordinaten-Projektion:**
   - Reine Hilfsfunktion `projectChartPoint(point, bounds): PowerChartCoordinate` berechnet normierte Prozentkoordinaten (`0..100`) unabhängig von konkreten Pixelgrößen.

### B. Application / Hook Layer (`src/application/` & `src/presentation/hooks/useTrainerSession.ts`)

1. **`RecordSessionUseCase` (`src/application/use-cases/RecordSessionUseCase.ts`):**
   - Jedes bei aktiver Aufzeichnung (`status === "recording"`) erfasste `TelemetrySample` besitzt einen Trainings-Zeitstempel relativ zu `startedAtMs`:
     `elapsedSeconds = Math.max(0, Math.round((sample.timestampMs - startedAtMs) / 1000))`
     *(Hinweis: Interne Trainer-Timer-Werte aus `sample.elapsedSeconds` können weiterlaufen oder bei Reconnects abweichen; für den Leistungsgraphen ab Trainingsstart `0 min` ist die verstrichene Trainingszeit seit `SessionStarted` maßgeblich, Pausenzeiten werden nicht als aktive Laufzeit gezählt.)*
   - `RecordSessionUseCase` stellt die aktuell aufgezeichnete Sample-Liste (oder `getCurrentSnapshot()`) für das UI bereit.
2. **`useTrainerSession` Hook (`src/presentation/hooks/useTrainerSession.ts`):**
   - Hält `chartSamples: readonly PowerChartInputPoint[]` im State, aktualisiert diesen live bei jedem während `recording` empfangenen Sample (inkl. aktuellem `targetPowerWatts`, falls `controlMode === "erg"`).
   - Stellt bei `restoreFromDraft` vorhandene Messpunkte in den Chart-State wieder her und leert `chartSamples` bei `finishRecording()`.

### C. Presentation Layer (`src/presentation/components/PowerChart.tsx`)

- **UI Framework:** Ausschließlich **Tailwind CSS v4** Utility-Klassen im Google-Material-UI-Stil mit vollständiger **Light- & Dark-Mode-Unterstützung** ([Spec 005](../005-material-ui-theme/spec.md)): dezente Rasterlinien (`stroke-[#e8eaed] dark:stroke-[#3c4043]`), Google-Blue-Kurve (`stroke-[#1a73e8] dark:stroke-[#8ab4f8]`), Material-Deep-Purple-Sollkurve (`stroke-[#5e35b1] dark:stroke-[#b39ddb]`), nahtlos integriert unterhalb der KPI-Kachel-Leiste.
- **Rendering:** Leichtgewichtiges, responsives SVG (`w-full h-56 sm:h-64`) ohne externe Charting-Bibliothek und ohne Inline-`style`-Attribute. Die Zeichenfläche nutzt via `ResizeObserver`-Breitenanpassung (`viewBox="0 0 <measuredWidth> 250"`) die **gesamte verfügbare horizontale Breite** des Panels auf Desktop, Tablet und Smartphone ohne seitliche Leerräume.
- **Achsenbeschriftung:**
  - Y-Achse links mit Watt-Werten (`0 W` unten bis `maxWatts W` oben) und horizontalen Rasterlinien (`stroke-slate-800`).
  - X-Achse unten mit Minuten-Ticks beginnend bei `0 min` links bis `maxMinutes min` rechts.
- **Zugänglichkeit (`a11y`):** `role="img"` und aussagekräftiges `aria-label` mit aktueller und durchschnittlicher Leistung sowie Laufzeit.

---

## 3. Edge Cases & Fehlerbehandlung

1. **Trainer sendet kein `powerWatts` (`undefined`):** Messpunkt wird im Graphen übersprungen (keine falschen `0 W`-Einbrüche durch Metadaten-Pakete).
2. **Negative Wattwerte in fehlerhaften BLE-Frames:** Werden für die Grafik auf `>= 0 W` geclampt.
3. **Pausenzeit:** Während `recordingState === "paused"` schreitet die `elapsedSeconds`-Zeitachse des Graphen nicht voran; nach `resumeRecording()` wird die Pausezeit herausgerechnet, sodass keine Lücke auf der X-Achse entsteht.
4. **Mehrstündige Fahrten (> 3.600 Messpunkte):** Downsampling hält DOM-/SVG-Knotenzahl konstant (`<= 360` Punkte) für flüssige 60-fps-Darstellung auf Tablets und Smartphones.

---

## 4. Akzeptanzkriterien & Testplan (`ARCH-08`, `ARCH-10`)

### Unit-Tests (`src/domain/services/PowerChartSeries.test.ts` — Vitest, ohne DOM/Browser)
- **AC-01:** Leeres Input-Array ohne Workout liefert `bounds = { minMinutes: 0, maxMinutes: 1, minWatts: 0, maxWatts: 250 }`, `points = []`, `latestPowerWatts = null`.
- **AC-02:** Messpunkte ab `elapsedSeconds = 0` werden exakt in `elapsedMinutes = elapsedSeconds / 60` ab `0` umgerechnet.
- **AC-03:** Im freien Training passt sich `maxMinutes` der Trainingsdauer an (z. B. `420 s` = `7 min` -> `maxMinutes = 7`, `450 s` = `7,5 min` -> `maxMinutes = 8`), bei geladenem Workout exakt an `totalPlannedMinutes` (z. B. `15 min`, `25 min`, `33 min`), und `xTicksMinutes` beginnt stets bei `0`.
- **AC-04:** Bei Leistungsspitzen (z. B. `430 W`) wächst `maxWatts` dynamisch auf ein rundes `50 W`-Vielfaches mit Headroom (`>= 450 W`), während `minWatts` `0` bleibt.
- **AC-05:** Bei `> 360` Messpunkten reduziert das Downsampling die Punktmenge deterministisch auf `<= 360` und bewahrt Anfangs- und Endwert.
- **AC-06:** `projectChartPoint` bildet `(0 min, 0 W)` auf `(xPercent = 0, yPercent = 100)` und `(maxMinutes, maxWatts)` auf `(xPercent = 100, yPercent = 0)` ab.

### Integrations- & Verifikationskriterien
- **AC-07:** Im Live-Betrieb (Simulator oder BLE-Trainer) startet der Graph bei Klick auf *Aufzeichnung starten* bei `0 min` und zeichnet eingehende Wattwerte unmittelbar live mit.
- **AC-08:** `npm run verify` (`tsc --noEmit`, `eslint .` inkl. `eslint-plugin-boundaries`, `vitest run`, `next build`) läuft ohne Fehler durch.

---

## 5. Integration strukturierter Workouts im Leistungsgraphen (`Spec 006`)

Ist ein strukturiertes Workout im Cockpit geladen, zeigt der `PowerChart` **bereits vor dem Start und während der gesamten Fahrt** das vollständige Soll-Profil des Workouts über die Zeit ab `0 min`, sodass der Fahrer jederzeit sieht, ob seine Ist-Leistung den Vorgaben entspricht und welche Intervalle bevorstehen:

1. **Vollständige Workout-Vorschau ab `0 min` (`plannedWorkoutPoints`):**
   - Die Domain-Funktion `buildWorkoutChartProfile(workout, ftpWatts, biasPercent, skipOffsetSeconds, currentElapsedSeconds)` erzeugt aus den Workout-Schritten (`Warmup`, `SteadyState`, `Ramp`, `IntervalsT`, `Cooldown`) ein lückenloses Soll-Watt-Profil in Minuten (`0` bis `totalDurationMinutes` abzüglich evtl. übersprungener Zeit).
   - Bei `FreeRide`-Blöcken (inkl. All-Out-FTP-Testblöcken) wird die ERG-Soll-Linie unterbrochen (keine erzwungene Wattvorgabe); der Block selbst wird jedoch analog zur Workout-Vorschau in neutralem Grau im Graphen dargestellt (bei hinterlegtem FTP-Richtwert in entsprechender Höhe, sonst als dezentes Basisband).
   - Änderungen an **FTP** oder **Intensitäts-Bias (%)** aktualisieren das Soll-Profil im Graphen unmittelbar.
   - Bei **Interval Skip** werden die verbleibenden zukünftigen Blöcke so an die aktuelle `currentElapsedSeconds`-Position herangezogen, dass die Soll-Kurve exakt an der aktuellen Fahrzeit anliegt.
2. **Gemeinsame Achsen-Skalierung:**
   - `maxMinutes` berücksichtigt sowohl die aufgezeichnete Zeit als auch die geplante Restlaufzeit des geladenen Workouts.
   - `maxWatts` berücksichtigt sowohl die maximalen Ist-Wattwerte als auch die höchste geplante Workout-Zielvorgabe (`ftpWatts * maxFactor * biasPercent / 100`).
3. **Visuelle Abgleichs-Hilfen & Workout-Zonen im `PowerChart`:**
   - **Zonen-Färbung der Workout-Blöcke (`Z1`–`Z7`) einheitlich mit der Workout-Auswahl:** Jeder Workout-Block im Graphen wird entsprechend seiner Ziel-Leistungszone (`calculatePowerZone((startWatts + endWatts) / 2, ftpWatts)`) mit denselben Material-Zonenfarben wie in der Workout-Vorschau (`WorkoutLibraryPanel`) dargestellt:
     - `Z1` Active Recovery / `Z2` Endurance: Material Blue (`#64b5f6` / `#4285f4` bzw. `#8ab4f8` im Dark Mode)
     - `Z3` Tempo / Sweet Spot: Material Deep Purple (`#5e35b1` / `#b39ddb`)
     - `Z4` Lactate Threshold: Material Amber (`#f9ab00` / `#fdd663`)
     - `Z5` VO2 Max / `Z6` Anaerobic / `Z7` Neuromuscular: Material Orange-Red / Red / Magenta (`#ea580c`, `#c5221f`, `#d81b60` bzw. helle Dark-Mode-Pendants)
     - `FreeRide`: Neutrales Grau (`#dadce0` / `#5f6368`)
     Breite Blöcke tragen zusätzlich ihr kompaktes Zonen-Label (`Z1`..`Z7`) direkt im Block.
   - **Klare Kontrast-Trennung:** Alle SVG-Linien (`<polyline>`) setzen explizit `fill="none"`, sodass keine schwarzen Flächen entstehen; die Live-Leistungskurve erhält eine dezente Kontrast-Kontur hinter der Linie, damit sie über allen Zonenfarben scharf lesbar bleibt.
   - **Zonen-Legende & aktive Ziel-Zone:** Im Graph-Bereich werden alle im geladenen Workout vorkommenden Zonen als kompakte Farb-Chips (`Z1`..`Z7` + Zonenname) angezeigt; in der Vorgabe-Legende erscheint neben der Ziel-Wattzahl auch die aktive Zone (z. B. `220 W (Z4)`).
   - **Soll-Profilkurve:** Gestrichelte Konturlinie über alle ERG-gesteuerten Blöcke als klare Soll-Linie.
   - **Ist-Leistungskurve & Messpunkt-Ring:** Leuchtende Orange-Linie (`#f26419` / `#fb923c`) mit dezenter Hintergrundkontur und markiertem aktuellem Messpunkt.
   - **Positions-Cursor:** Vertikale Haarlinie an der aktuellen Trainingszeit (`elapsedSeconds`), solange das Training läuft oder pausiert ist.
   - **Ziel-Abgleich-Badge (`Compliance`):** Zeigt im Chart-Header live den direkten Vergleich `Ist vs. Vorgabe` (z. B. `Im Zielbereich` innerhalb `±max(10 W, 5% Ziel)`, `Zu niedrig (-XX W)` oder `Über Vorgabe (+XX W)`).

### Zusätzliche Unit-Tests (`PowerChartSeries.test.ts`)
- **AC-09:** `buildWorkoutChartProfile` erzeugt exakte Start-/Endpunkte pro Block (inkl. Rampen und `FreeRide`-Unterbrechung) und skaliert mit `ftpWatts` sowie `biasPercent`.
- **AC-10:** `buildPowerChartSeries` berücksichtigt `workoutPlan` bei `bounds.maxMinutes` und `bounds.maxWatts`, sodass das komplette Workout bereits vor dem ersten Messpunkt sichtbar in den Graphen passt.
- **AC-11:** `buildWorkoutChartProfile` ordnet jedem Block (`blocks`) die korrekte Coggan-Leistungszone (`Z1`–`Z7`) unter Berücksichtigung von `ftpWatts` und `biasPercent` zu.
- **Erweiterung Herzfrequenz (siehe [Spec 008](../008-heart-rate-sensor/spec.md)):** Optionale zweite Y-Achse rechts für `heartRateBpm` (ein-/ausblendbar im Chart-Header).
