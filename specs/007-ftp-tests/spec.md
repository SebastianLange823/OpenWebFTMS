# Spec 007: Eingebaute FTP-Tests (20-Minuten-Test, Ramp-Test, 2×8-Minuten-Test)

Erweitert **FR-10** (*FTP-Wert*), **FR-13** (*Strukturierte Workouts*) und **Spec 006** (*Workout-Bibliothek & Engine*) um drei standardisierte, direkt mitgelieferte FTP-Test-Protokolle inklusive automatischer FTP-Berechnung und Übernahme ins Athletenprofil.

---

## 1. Mitgelieferte FTP-Test-Protokolle (`source: "builtin"`)

Alle drei Tests stehen ab dem ersten Start im Tab **Workouts** (Tag `"FTP-Test"`, durchsuchbar über Namen, Tags und Beschreibung) als `.zwo`-Dateien mit `owf-`-Präfix im Projektordner `workouts/` (`owf-ftp-test-20min.zwo`, `owf-ftp-test-ramp.zwo`, `owf-ftp-test-2x8min.zwo`) zur Verfügung und können so ohne Codeänderungen gepflegt oder erweitert werden. Für den Stufentest steht zusätzlich in der Workout-Card ein Umschalter (`+10 / +15 / +20 W/min`, `buildRampFtpTestWorkout`) bereit.

### A. Der 20-Minuten-FTP-Test („FTP-Test: 20-Minuten-Klassiker“)
- **Protokoll-Ablauf (`totalDurationSeconds = 3390 s` = 56:30 min):**
  1. **Einrollen (10 Min.):** Lockeres Aufwärmen (`45% -> 65%` FTP, ERG).
  2. **3× Aktivierungssprints:** Je `30 Sek.` bei `115%` FTP gefolgt von `60 Sek.` locker bei `50%` FTP (ERG).
  3. **Vorbelastung (5 Min.):** Gleichmäßige Fahrt bei `100%` der vermuteten FTP zum Abbau anaerober Reserven (ERG).
  4. **Erholung (5 Min.):** Lockeres Ausrollen bei `50%` FTP (ERG).
  5. **Test-Block (20 Min., `isFtpTestInterval = true`, `kind = "freeride"`):**
     - Kein erzwungener ERG-Zielwert (`targetPowerWatts = null`), damit der Fahrer über Widerstand/Steigung/Schaltung 20 Minuten so hart und gleichmäßig wie möglich fahren kann.
  6. **Ausfahren (12 Min.):** Lockeres Abkühlen (`60% -> 40%` FTP, ERG).
- **Berechnungsformel:**
  - $\text{FTP} = \text{round}(\overline{P}_{20\,\text{min}} \times 0{,}95)$
  - Beispiel: $250\,\text{W} \times 0{,}95 = 238\,\text{W}$.

### B. Der Ramp-Test („FTP-Test: Stufentest / Ramp“)
- **Protokoll-Ablauf (Indoor-Standard ohne eigenes Pacing):**
  1. **Kurzes Aufwärmen (5 Min.):** Locker bei `100 W` (oder `45%` FTP).
  2. **1-Minuten-Stufen (`kind = "steady"`, `fixedPowerWatts`):**
     - Start bei `100 W`, jede Minute (`60 s`) automatische Steigerung im ERG-Modus bis zum Abbruch (standardmäßig 21 Stufen bis `500 W`).
     - **Konfigurierbare Stufenhöhe:**
       - **Standard:** `+20 W / min` (`100 W, 120 W, 140 W, …`)
       - **Leicht / Kompakt:** `+15 W / min` oder `+10 W / min` (direkt in der Workout-Card oder vor Teststart wählbar für leichtere Fahrerinnen und Einsteiger).
  3. **Abbruch bei Erschöpfung:** Sobald der Fahrer die Trittfrequenz nicht mehr halten kann, beendet er den Test über **„Beenden & Speichern“** bzw. **„Test auswerten“**.
- **Berechnungsformel:**
  - $\text{FTP} = \text{round}(P_{\text{max, 60s}} \times 0{,}75)$
  - $P_{\text{max, 60s}}$ ist die höchste gleitende 60-Sekunden-Durchschnittsleistung innerhalb der Stufen-Testphase (entspricht der höchsten voll durchgefahrenen 1-Minuten-Stufe bzw. gleitenden letzten vollen Minute bei Abbruch innerhalb einer Stufe; mindestens 60 Sekunden Testdaten erforderlich).
  - **Hinweis im UI:** Hinweis auf mögliche leichte Überschätzung bei stark anaeroben Fahrertypen (Sprinter) bzw. Unterschätzung bei reinen Ausdauer-Typen.

### C. Der 2 × 8-Minuten-FTP-Test („FTP-Test: 2×8 Minuten“)
- **Protokoll-Ablauf (`totalDurationSeconds = 2460 s` = 41 min):**
  1. **Aufwärmen (10 Min.):** Progressiv (`45% -> 70%` FTP, ERG).
  2. **Test-Intervall 1 (8 Min., `isFtpTestInterval = true`, `kind = "freeride"`):** Maximale gleichmäßige Leistung am Limit.
  3. **Aktive Pause (10 Min.):** Lockeres Pedalieren bei `50%` FTP (ERG).
  4. **Test-Intervall 2 (8 Min., `isFtpTestInterval = true`, `kind = "freeride"`):** Zweite 8-Minuten-Belastung am Limit.
  5. **Ausfahren (5 Min.):** Locker (`55% -> 40%` FTP, ERG).
- **Berechnungsformel:**
  - $\text{FTP} = \text{round}\left(\frac{\overline{P}_{\text{Intervall 1}} + \overline{P}_{\text{Intervall 2}}}{2} \times 0{,}90\right)$

---

## 2. Architektur & Datenmodelle (`ARCH-01`, `ARCH-04`)

### A. Domain-Erweiterungen (`src/domain/entities/Workout.ts`)

```ts
export type FtpTestMethod = "twenty_min" | "ramp" | "two_by_eight_min";

export interface WorkoutStep {
  readonly id: string;
  readonly kind: WorkoutStepKind;
  readonly label: string;
  readonly durationSeconds: number;
  readonly startPowerFactorFtp: number;
  readonly endPowerFactorFtp: number;
  readonly fixedPowerWatts?: number | undefined;     // Für absolute Ramp-Test-Stufen (100 W, 120 W, …)
  readonly isFtpTestInterval?: boolean | undefined; // Markiert relevante Messfenster für die FTP-Auswertung
  readonly targetCadenceRpm?: number | undefined;
}

export interface Workout {
  // ... bestehende Felder aus Spec 006
  readonly ftpTestMethod?: FtpTestMethod | undefined;
}
```

### B. Erweiterung `UserProfile` (`src/domain/entities/UserProfile.ts`)

Erfolgreich gemessene FTP-Werte werden automatisch in das Nutzerprofil aufgenommen – sowohl als neuer aktiver `ftpWatts`-Wert als auch chronologisch in einer lokalen Messhistorie (`ftpHistory`):

```ts
export interface FtpMeasurement {
  readonly id: string;
  readonly measuredAtIso: string;
  readonly method: FtpTestMethod;
  readonly referencePowerWatts: number;
  readonly ftpWatts: number;
}

export interface UserProfile {
  readonly ftpWatts: number;
  readonly weightKg: number;
  readonly powerSmoothingSeconds: PowerSmoothingSeconds;
  readonly ftpHistory?: readonly FtpMeasurement[] | undefined;
}
```

**Regeln für die Profil-Aufnahme:**
- Nur bei `evaluation.isValid === true` und `evaluation.estimatedFtpWatts > 0` wird das Profil automatisch aktualisiert (`ftpWatts = evaluation.estimatedFtpWatts`) und ein neuer `FtpMeasurement`-Eintrag an den Anfang von `ftpHistory` angefügt.
- Ungültige oder zu früh abgebrochene Tests (`isValid === false`) verändern `userProfile.ftpWatts` und `ftpHistory` **nicht**.
- `IndexedDbSessionRepository.loadUserProfile()` validiert gespeicherte `ftpHistory`-Einträge an der Systemgrenze (`ARCH-04`).

**Anpassung `WorkoutEngine` & `PowerChartSeries`:**
- Wenn `step.fixedPowerWatts !== undefined`, nutzt `WorkoutEngine.evaluateWorkoutAtElapsed` und `PowerChartSeries.buildWorkoutChartProfile` diesen absoluten Wattwert (multipliziert mit `biasPercent / 100`, falls Bias geändert wird) statt `ftpWatts * factor`.
- Bei `isFtpTestInterval === true` und `kind === "freeride"` sendet das Cockpit keine ERG-Sperre, sondern lässt dem Fahrer die freie Widerstands-/Steigungs-/Gangwahl (inkl. Hinweis in `ActiveWorkoutBar`).

### C. Pure Domain-Service `FtpTestCalculator` (`src/domain/services/FtpTestCalculator.ts`)

Reine TypeScript-Berechnung ohne Browser-/UI-Abhängigkeiten:

```ts
export interface FtpTestEvaluationResult {
  readonly method: FtpTestMethod;
  readonly referencePowerWatts: number; // 20m-Avg, Best-60s-Avg oder 2x8m-Avg
  readonly multiplier: number;          // 0.95 | 0.75 | 0.90
  readonly estimatedFtpWatts: number;
  readonly previousFtpWatts: number;
  readonly deltaWatts: number;
  readonly isValid: boolean;
  readonly validationHint?: string | undefined;
}
```

**Berechnungsregeln:**
1. **`evaluateFtpTest(workout, samples, previousFtpWatts)`:**
   - Ermittelt die Zeitfenster (`[startSec, endSec]`) aller Schritte mit `isFtpTestInterval === true` anhand der akkumulierten Schrittdauern.
   - Filtert `samples` auf gültige Messpunkte (`powerWatts !== undefined && elapsedSeconds >= 0`) innerhalb dieser Zeitfenster.
   - **Für `twenty_min`:** Durchschnitt aller Messpunkte im 20-Minuten-Testfenster $\times 0{,}95$ (Mindestabdeckung z. B. $\ge 60\,\text{s}$ bzw. vollständiges Intervall für finale Auswertung, klarer Hinweis bei zu kurzer Aufzeichnung).
   - **Für `two_by_eight_min`:** Durchschnitt über Test-Intervall 1 und Test-Intervall 2 (Mittelwert beider Intervall-Durchschnitte) $\times 0{,}90$. Beide Test-Intervalle müssen Messpunkte enthalten, sonst `isValid = false` mit verständlichem Hinweis.
   - **Für `ramp`:** Gleitendes 60-Sekunden-Fenster (über 1-Sekunden-Zeitstempel / `elapsedSeconds`) innerhalb der `isFtpTestInterval`-Stufen; wählt das Maximum aller vollständigen $\ge 60\,\text{s}$-Fenster und multipliziert mit `0.75`.

---

## 3. UI & Benutzerfluss (Material UI, Light & Dark Mode)

1. **Tab `Workouts` (`WorkoutLibraryPanel.tsx`):**
   - Die drei FTP-Tests erscheinen mit speziellem **„FTP-Test“**-Badge und kompakter Kurzbeschreibung der Auswertungsformel (`× 0,95`, `× 0,75`, `× 0,90`).
   - Beim **Ramp-Test** kann direkt vor dem Laden die Stufengröße gewählt werden (`20 W Standard`, `15 W`, `10 W Leicht`).
2. **Tab `Training` (`ActiveWorkoutBar.tsx` & Ergebnis-Dialog `FtpTestResultBanner.tsx`):**
   - Während eines aktiven `isFtpTestInterval`-Blocks zeigt `ActiveWorkoutBar` den Modus (z. B. *„All-Out Testblock — Widerstand/Schaltung frei wählen“* beim 20m/2×8m-Test bzw. *„Stufentest bis Abbruch“* beim Ramp-Test).
   - Beim Beenden der Einheit (`finishRecording`) wird, falls ein FTP-Test geladen war, `evaluateFtpTest(...)` ausgeführt:
     - **Automatische Übernahme bei gültiger Messung (`isValid === true`):** Der gemessene FTP-Wert wird sofort als neuer aktiver `ftpWatts`-Wert im `UserProfile` gespeichert und als neuer Eintrag (`FtpMeasurement`) in `userProfile.ftpHistory` aufgenommen (`PowerZoneCalculator` und `PowerChart` aktualisieren sich unmittelbar).
     - **Ergebnis-Banner (`FtpTestResultBanner.tsx`):** Zeigt Referenzleistung, Multiplikator, berechnete neue FTP vs. bisherige FTP ($\Delta\,\text{W}$), ggf. Ramp-Test-Hinweis sowie die Bestätigung *„Automatisch im Profil gespeichert“* (inkl. Option *„Auf vorherige FTP zurücksetzen“*, falls der Nutzer den Wert doch verwerfen möchte).
     - **Bei ungültiger/abgebrochener Messung (`isValid === false`):** Das bestehende Profil bleibt unverändert; das Banner zeigt den Validierungshinweis (z. B. fehlendes 2. 8-Minuten-Intervall).
3. **Tab `Profil` (`ProfileSettingsPanel.tsx`):**
   - Zeigt unterhalb der Athleten-Basisdaten einen eigenen Bereich **„Gemessene FTP-Historie“** mit allen erfolgreich gemessenen FTP-Tests (Datum, Testmethode, Referenzleistung, gemessene FTP in `W` und `W/kg`) sowie Aktionen zum erneuten Aktivieren eines früheren Messwerts oder Entfernen eines Eintrags.

---

## 4. Akzeptanzkriterien & Testplan (`ARCH-08`, `ARCH-10`)

### Unit-Tests (`src/domain/services/FtpTestCalculator.test.ts` & `WorkoutEngine.test.ts`)
- **AC-01 (20-Min-Test):** `250 W` Durchschnitt im 20-Minuten-Testfenster liefert `referencePowerWatts = 250`, `multiplier = 0.95`, `estimatedFtpWatts = 238`, `isValid = true`.
- **AC-02 (Ramp-Test):** Aufsteigende 1-Minuten-Stufen (`100 W`, `120 W`, …, `320 W` für 30s) liefern als bestes 60s-Mittel `310 W` (bzw. bei voller Stufe `300 W` -> `300 * 0.75 = 225 W`), unabhängig von `previousFtpWatts`.
- **AC-03 (2×8-Min-Test):** Intervall 1 (`270 W` Schnitt) + Intervall 2 (`250 W` Schnitt) liefern Gesamtschnitt `260 W` $\times 0{,}90 = 234\,\text{W}$ FTP; fehlt Intervall 2 (zu früher Abbruch), liefert die Funktion `isValid = false` mit Hinweis.
- **AC-04 (`fixedPowerWatts`):** `WorkoutEngine` und `PowerChartSeries` verwenden bei gesetztem `fixedPowerWatts` exakt diese Wattvorgabe statt `ftpWatts * factor`.
- **AC-05 (Ramp-Generator):** Mitgelieferte Ramp-Konfigurationen (`10 W`, `15 W`, `20 W`) erzeugen gültige Stufen beginnend bei `100 W`.
- **AC-06 (Automatische Profil-Aufnahme):** Bei `isValid === true` wird `userProfile.ftpWatts` automatisch aktualisiert und ein `FtpMeasurement`-Eintrag in `ftpHistory` gespeichert; bei `isValid === false` bleibt das Profil unverändert.

### Verifikation
- **AC-07:** `npm run verify` (`tsc --noEmit`, `eslint .` inkl. `eslint-plugin-boundaries`, `vitest run`, `next build`) läuft fehlerfrei durch.
