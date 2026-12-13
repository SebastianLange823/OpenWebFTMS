# Spec 009: Trainingsstatistiken, Interaktive Zeitpunkt-Inspektion & Trainingsvergleich

Erweitert **FR-16** (*Lokale Datenhaltung*), **Spec 003** (*Trainingshistorie*), **Spec 004** (*Leistungsgraph*) und **Spec 008** (*Herzfrequenz-Auswertung*) um eine detaillierte Einzel-Statistikansicht pro abgeschlossener Einheit, klickbare Zeitpunkt-Inspektion direkt im Leistungsgraphen sowie den direkten Vergleich zweier markierter Einheiten aus der Historie.

---

## 1. Funktionale Anforderungen

### A. Einzel-Trainingsstatistik (`SessionDetailView`, abrufbar über Tab `Historie`)
1. **Aufruf aus der Historie:**
   - Jede abgeschlossene Trainingseinheit in `SessionHistoryPanel` erhält eine Aktion **„Statistik“** (bzw. Klick auf den Eintrag), die in die Detailansicht dieser Einheit wechselt (`← Zurück zur Historie`).
2. **Dargestellte Durchschnitts- & Gesamt-Kennzahlen (Material KPI-Cards):**
   - **Durchschnittliche Leistung (`Ø W`)** sowie Maximalleistung (`Max W`)
   - **Durchschnittliche Kadenz (`Ø RPM`)**
   - **Durchschnittliche Herzfrequenz (`Ø bpm`)** sowie Maximal-Herzfrequenz (`Max bpm`, falls Pulsdaten aufgezeichnet wurden; sonst `–`)
   - **Trainingsdauer (`mm:ss` / `hh:mm:ss`)**, **Gesamtdistanz (`km`)**, Trainername, Datum/Uhrzeit sowie Export-Aktionen (`.tcx`, `.csv`; re-importierte `.tcx`-Einheiten nach [Spec 014](../014-history-tcx-import-bulk-export/spec.md) stehen ebenfalls vollständig für Detailstatistik & Vergleich zur Verfügung).
3. **Leistungsgraph mit interaktiver Zeitpunkt-Inspektion (Klick / Tap):**
   - Zeigt den vollständigen Leistungsgraphen (`PowerChart`) der ausgewählten Einheit ab `0 min` über die Gesamtdauer der Fahrt (Watt auf der linken Y-Achse, optionale Herzfrequenz `bpm` auf der rechten Y-Achse, Zeit in Minuten auf der X-Achse).
   - **Klick / Tap auf einen Zeitpunkt im Graphen:**
     - Ein Klick (oder Touch-Tap) auf beliebiger X-Position im Diagramm berechnet die entsprechende Minute (`targetMinutes`), sucht das zeitlich nächstgelegene `TelemetrySample` und setzt einen vertikalen **Inspektions-Cursor** samt Punktmarker auf die Kurve(n).
     - Ein **Inspektions-Detailpanel** zeigt die exakten Messwerte zu diesem Zeitpunkt:
       - **Zeitpunkt** (`mm:ss` bzw. `min`)
       - **Leistung (`W`)** inkl. Coggan-Leistungszone (`Z1`–`Z7` anhand aktueller FTP)
       - **Trittfrequenz (`RPM`)**
       - **Herzfrequenz (`bpm`)** (falls vorhanden)
       - **Geschwindigkeit (`km/h`)** & **Distanz (`km`)**
     - Über einen *„Auswahl aufheben“*-Button oder erneuten Klick kann der Inspektions-Cursor wieder gelöst werden.

### B. Vergleich zweier Trainingsstatistiken (`SessionComparisonView`)
1. **Markieren & Vergleichen in `SessionHistoryPanel`:**
   - Jede Einheit in der Historie besitzt eine **Auswahl-Checkbox** zum Markieren für den Vergleich.
   - Maximal **2 Trainings** können gleichzeitig markiert werden (`0/2`, `1/2`, `2/2 ausgewählt`).
   - Eine kompakte Auswahl-Aktionsleiste zeigt die markierten Trainings (A und B) und aktiviert bei genau 2 markierten Einheiten den Material-Primary-Button **„2 Trainings vergleichen“** (sowie *„Auswahl zurücksetzen“*).
2. **Vergleichsansicht (`SessionComparisonView`, mit `← Zurück zur Historie`):**
   - **Farbkodierung (Monochrom & Tangerine Bento Style):**
     - **Training A:** Vivid Tangerine Orange (`#f26419` / `#fb923c`)
     - **Training B:** Monochrom Charcoal/Silver (`#141414` / `#a1a1aa`)
   - **KPI-Gegenüberstellung inkl. Delta ($\Delta = \text{A} - \text{B}$ bzw. Differenz zwischen beiden Einheiten):**
     - **Ø Leistung (`W`)** + $\Delta\,\text{W}$ (und $\Delta\,\%$)
     - **Max Leistung (`W`)** + $\Delta\,\text{W}$
     - **Ø Herzfrequenz (`bpm`)** + $\Delta\,\text{bpm}$ (und Max-Puls)
     - **Ø Kadenz (`RPM`)** + $\Delta\,\text{RPM}$
     - **Trainingsdauer** & **Distanz (`km`)** + Differenz
   - **Überlagerter Vergleichs-Leistungsgraph (`ComparisonPowerChart`):**
     - Gemeinsame X-Achse in Minuten ab `0 min` bis `max(Dauer A, Dauer B)` und gemeinsame Y-Achse in Watt (`0 W`..`maxWatts`).
     - Beide Leistungskurven (**A** in Tangerine Orange, **B** in Charcoal/Silver) direkt übereinandergelegt.
     - **Klick / Tap auf einen Zeitpunkt im Vergleichsgraphen:** Zeigt für den gewählten Zeitpunkt `t` die Werte beider Trainings nebeneinander (Leistung A vs. Leistung B inkl. $\Delta\,\text{W}$, Kadenz A vs. B, Herzfrequenz A vs. B).

---

## 2. Architektur & Datenmodelle (`ARCH-01`, `ARCH-04`)

### A. Domain Layer (`src/domain/services/SessionAnalytics.ts`)

Reine TypeScript-Funktionen ohne React-, DOM- oder Browser-Abhängigkeiten:

```ts
export interface InspectedTelemetryPoint {
  readonly elapsedSeconds: number;
  readonly elapsedMinutes: number;
  readonly powerWatts: number | null;
  readonly cadenceRpm: number | null;
  readonly heartRateBpm: number | null;
  readonly speedKmh: number | null;
  readonly distanceMeters: number | null;
}

export interface SessionStatisticsSummary {
  readonly sessionId: string;
  readonly trainerName: string;
  readonly startedAtIso: string;
  readonly elapsedSeconds: number;
  readonly totalDistanceMeters: number;
  readonly averagePowerWatts: number;
  readonly maxPowerWatts: number;
  readonly averageCadenceRpm: number;
  readonly averageHeartRateBpm: number | null;
  readonly maxHeartRateBpm: number | null;
  readonly chartInputs: readonly PowerChartInputPoint[];
}

export interface SessionComparisonDelta {
  readonly averagePowerDeltaWatts: number;
  readonly maxPowerDeltaWatts: number;
  readonly averageCadenceDeltaRpm: number;
  readonly averageHeartRateDeltaBpm: number | null;
  readonly distanceDeltaMeters: number;
  readonly durationDeltaSeconds: number;
}

export interface SessionComparisonModel {
  readonly sessionA: SessionStatisticsSummary;
  readonly sessionB: SessionStatisticsSummary;
  readonly seriesA: PowerChartSeries;
  readonly seriesB: PowerChartSeries;
  readonly sharedBounds: PowerChartBounds;
  readonly sharedXTicksMinutes: readonly number[];
  readonly sharedYTicksWatts: readonly number[];
  readonly delta: SessionComparisonDelta;
}
```

**Domain-Regeln:**
1. **`buildSessionStatistics(session)`:**
   - Normalisiert alle `session.samples` relativ zum Trainingsstart (`elapsedSeconds` aus `sample.elapsedSeconds` oder fallback `(sample.timestampMs - Date.parse(session.startedAtIso)) / 1000`).
   - Berechnet `averagePowerWatts`, `maxPowerWatts`, `averageCadenceRpm`, `averageHeartRateBpm`, `maxHeartRateBpm` konsistent (nutzt gespeicherte Summary-Werte oder berechnet sie aus `samples`, falls ältere Sessions ohne HR-Summary geladen werden).
   - Erstellt `chartInputs` (`PowerChartInputPoint[]`) für `PowerChart` / `buildPowerChartSeries`.
2. **`findNearestSampleAtMinutes(chartInputs, samples, targetMinutes, startedAtIso)`:**
   - Konvertiert `targetMinutes` in `targetSeconds = targetMinutes * 60` und findet per binärer bzw. linearer Abstandssuche (`Math.abs(sampleSec - targetSeconds)`) das zeitlich nächstgelegene `TelemetrySample` -> `InspectedTelemetryPoint`.
3. **`buildSessionComparison(sessionA, sessionB)`:**
   - Berechnet gemeinsame `sharedBounds` (`minMinutes: 0`, `maxMinutes = max(seriesA.bounds.maxMinutes, seriesB.bounds.maxMinutes)`, `minWatts: 0`, `maxWatts = max(seriesA.bounds.maxWatts, seriesB.bounds.maxWatts)`), gemeinsame Ticks (`sharedXTicksMinutes`, `sharedYTicksWatts`) sowie alle KPI-Deltas (`A - B`).
4. **`findComparisonAtMinutes(comparison, rawSessionA, rawSessionB, targetMinutes)`:**
   - Liefert für beide Trainings den nächstgelegenen `InspectedTelemetryPoint` zum gewählten Zeitpunkt `targetMinutes` (sofern das jeweilige Training an diesem Zeitpunkt bereits/noch Daten hat).

---

## 3. Presentation Layer (Google Material UI, Light & Dark Mode)

1. **`SessionHistoryPanel.tsx`:**
   - Zustandslose/kontrollierte Anzeige-Props für Vergleichsauswahl (`selectedCompareIds: readonly string[]`, max. 2), Button **„Statistik“** pro Eintrag, Button **„2 Trainings vergleichen“** in der Auswahlleiste.
   - Historie-View-State (`"list" | { mode: "detail"; sessionId } | { mode: "compare"; idA; idB }`) in `SessionHistoryPanel` oder `CockpitApp`.
2. **`PowerChart.tsx`:**
   - Optionale Props für interaktive Zeitpunkt-Inspektion:
     - `interactive?: boolean`
     - `selectedElapsedSeconds?: number | null`
     - `onSelectTimeMinutes?: (minutes: number) => void`
   - Klick/Pointer-Position auf die Plotfläche rechnet `(clientX - rect.left)` relativ zu `[PAD_LEFT, svgWidth - padRight]` exakt in `minutes` um (`0..bounds.maxMinutes`) und zeichnet den Inspektions-Cursor.
3. **`SessionDetailView.tsx` & `SessionComparisonView.tsx`:**
   - Vollständig mit **Tailwind CSS v4** im Google-Material-UI-Stil (Light & Dark Mode, `tabular-nums`, `touch-manipulation`, große Touch-Buttons).

---

## 4. Akzeptanzkriterien & Testplan (`ARCH-08`, `ARCH-10`)

### Unit-Tests (`src/domain/services/SessionAnalytics.test.ts` — Vitest in Node)
- **AC-01 (`buildSessionStatistics`):** Berechnet `averagePowerWatts`, `averageCadenceRpm`, `averageHeartRateBpm`, `maxHeartRateBpm` und `chartInputs` korrekt ab `0 min` (auch bei älteren Sessions ohne vorab berechnetes HR-Summary).
- **AC-02 (`findNearestSampleAtMinutes`):** Findet bei Klick auf z. B. `2.48 min` (`149 s`) deterministisch das zeitlich nächstgelegene `TelemetrySample` inkl. Watt, Kadenz, Herzfrequenz, Geschwindigkeit und Distanz.
- **AC-03 (`buildSessionComparison`):** Berechnet exakte KPI-Deltas (`averagePowerDeltaWatts`, `averageCadenceDeltaRpm`, `averageHeartRateDeltaBpm`) und gemeinsame `sharedBounds` (`maxMinutes`, `maxWatts` als Maximum beider Fahrten).
- **AC-04 (`findComparisonAtMinutes`):** Liefert für zwei unterschiedlich lange Trainings korrekte Vergleichswerte am gemeinsamen Zeitpunkt und `null` für ein bereits beendetes kürzeres Training jenseits seiner Dauer.

### Verifikation
- **AC-05:** `npm run verify` (`tsc --noEmit`, `eslint .` inkl. `eslint-plugin-boundaries`, `vitest run`, `next build`) läuft fehlerfrei durch.
