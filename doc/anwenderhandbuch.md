# Anwenderhandbuch — OpenWebFTMS

Dieses Handbuch richtet sich an Athletinnen und Athleten, die **OpenWebFTMS** zum Indoor-Training, für strukturierte Intervall-Workouts, FTP-Tests und zur Auswertung ihrer Einheiten nutzen.

---

## 1. Voraussetzungen & PWA-Installation

### Unterstützte Browser
Für echte Bluetooth-Verbindungen (Web Bluetooth API) wird ein **Chromium-basierter Browser** benötigt:
- **Desktop (Windows / macOS / Linux):** Google Chrome, Microsoft Edge, Brave
- **Android:** Chrome, Samsung Internet, Brave
- **Nicht unterstützte Browser (Safari/iOS, Firefox):** Ein gelbes Hinweisbanner informiert über die fehlende Web-Bluetooth-Unterstützung und verweist z. B. auf alternative iOS-Browser wie *Bluefy* oder auf den eingebauten **Hardware-Simulator**.

> **Hinweis zu HTTPS:** Auf Desktop/Android funktioniert Web Bluetooth unter `http://localhost` sowie über jede gültige `https://`-Adresse. Beim Aufruf über das lokale Netzwerk (z. B. Tablet auf einem Heimserver) ist **HTTPS** zwingend erforderlich.

### Als App installieren (Offline-PWA)
Eine plattformspezifische Schritt-für-Schritt-Übersicht für **Windows, Android, Linux, iOS und macOS** ist direkt in der App über **„Anleitung“** im Footer (oder unter `/anleitung`) abrufbar. Nach dem ersten Laden speichert der Service Worker (`/sw.js`) die App lokal:
1. Im Browser-Menü auf **„App installieren“** / **„Zum Startbildschirm hinzufügen“** klicken.
2. Danach startet **OpenWebFTMS** im Vollbildmodus – auf Smartphones nutzt das **Edge-to-Edge-Layout** die gesamte Bildschirmbreite ohne Außenränder und mit gesperrtem versehentlichem Pinch-/Double-Tap-Zoom – und funktioniert vollständig ohne Internetverbindung.

---

## 2. Navigation & Bereiche

Die obere Navigationsleiste trennt die App in vier Bereiche (aktive BLE-Verbindungen und laufende Aufzeichnungen bleiben beim Bereichswechsel **unterbrochenfrei aktiv**):

1. **Training:** Geräteverbindung, aktive Workout-Leiste, Live-Cockpit (HUD + Leistungsgraph) und Trainer-Steuerung.
2. **Workouts:** Durchsuchbare Workout-Bibliothek, `.zwo`-Import und eingebaute FTP-Tests.
3. **Historie:** Gespeicherte Einheiten, Crash-Recovery-Rettung, Einzelstatistiken, Zwei-Trainings-Vergleich und Exporte (`.tcx`, `.csv`).
4. **Profil:** Athletenwerte (`FTP`, Gewicht, Watt-Glättung), gemessene FTP-Historie sowie Theme-Auswahl (**System / Hell / Dunkel**).

Über den **Footer** am unteren Seitenrand ist zudem jederzeit das **Impressum & Lizenz** (`AGPLv3 + CLA`) aufrufbar, ohne eine Trainingssitzung zu beenden.

---

## 3. Geräte verbinden (`Verbundene Geräte`)

Im Panel **„Verbundene Geräte“** lassen sich Trainer und Pulsgurt koppeln und bei Bedarf **einklappen**, damit während der Fahrt maximaler Platz für Cockpit und Graph entsteht:

- **BLE-Trainer koppeln (`0x1826`):** Öffnet den Browser-Auswahldialog für smarte FTMS-Hometrainer. Unterstützte Modi (ERG, Widerstand, Steigung) werden automatisch über *Fitness Machine Feature* (`0x2ACC`) erkannt.
- **Simulator starten:** Verbindet sofort den virtuellen Hardware-Simulator – ideal zum Testen ohne physischen Trainer.
- **♥ Pulsgurt koppeln (`0x180D`):** Verbindet parallel einen separaten BLE-Herzfrequenzsensor (Brustgurt/Armband). Frische externe Pulswerte haben Vorrang vor fehlenden oder älteren Trainer-Werten.
- **Geräteinformationen (`0x180A` / `0x180F` / `0x2ACC`):** Bei verbundenem Trainer oder Pulsgurt lassen sich über **„Geräteinfo anzeigen“** Hersteller, Modell, Firmware-/Hardware-Version, Seriennummer, Batteriestand sowie erkannte FTMS-Funktionen einsehen.
- **Einklappen / Ausklappen:** Ein Tipp auf die Kopfzeile **„Verbundene Geräte“** reduziert das Panel auf eine kompakte Statuszeile mit Verbindungs-Badges und Live-Puls (`♥ bpm`).
- **Nullsetzung bei Trainingsstart:** Vor dem Start bleiben Trainingszeit (`00:00`) und Distanz (`0.00 km`) bei `0`; beim Start einer neuen Einheit werden alle Cockpit-Werte sowie eventuelle Vor-Kilometerstände des Trainers automatisch auf `0` genullt.

---

## 4. Live-Training im Cockpit

### KPI-Kacheln & Wake Lock (`CockpitHUD`)
- Alle sechs Telemetrie-Werte (**Leistung**, **Trittfrequenz**, **Tempo**, **Distanz**, **Puls**, **Zeit**) werden übersichtlich in **gleich großen Kacheln** (`2×3` auf Mobile, `3×2` auf Tablet, `6×1` auf Desktop) dargestellt; die Leistungskachel zeigt zusätzlich Live-/3s-/10s-Glättung und die **Coggan-Leistungszone (`Z1`–`Z7`)**.
- **Screen Wake Lock & Mobiler Hintergrundschutz:** Sobald **„Aufzeichnung starten“** betätigt wird, verhindert die App automatisch das Abdunkeln/Sperren des Bildschirms und schützt das Training auf Mobilgeräten automatisch im Hintergrund (*Silent Audio / MediaSession* + *Web Lock* + automatische Zwischenspeicherung beim App-Wechsel), ohne zusätzliche Hinweisfelder einzublenden.
- **Steuerung der Aufzeichnung:** *Aufzeichnung starten*, anschließend kompakte Symbol-Buttons für **Pause** (`⏸`), **Fortsetzen** (`▶`), **Später fortsetzen** (Lesezeichen-Symbol) und **Beenden & Speichern** (`✓`).

### Live-Leistungsgraph (`PowerChart`)
- **X-Achse:** Trainingszeit in Minuten ab `0 min`.
- **Y-Achse links:** Leistung in Watt (inkl. gestrichelter FTP-Referenzlinie).
- **Y-Achse rechts (`♥ Puls`):** Optionale Herzfrequenz-Kurve in Rot (über den Chip **„♥ Puls“** im Chart-Header ein-/ausblendbar).
- **Geladenes Workout:** Zeigt das gesamte Trainingsprofil bereits vor dem Start mit Zonenfarben (`Z1`–`Z7`) sowie neutralgrauen Bereichen für freie Belastungsblöcke (`FreeRide` / All-Out FTP-Testblöcke).

### Manuelle Trainer-Steuerung (`TrainerControls`)
Je nach Trainer-Fähigkeiten stehen bis zu drei Modi bereit:
- **ERG (Watt):** Feste Ziel-Wattzahl mit Schnellwahltasten **`-10 W`**, **`-5 W`**, **`+5 W`**, **`+10 W`**.
- **Widerstand:** Stufenweise Widerstandssteuerung über **`-1`** / **`+1`**.
- **Steigung (%):** Steigungssimulation über **`-0,5 %`** / **`+0,5 %`**.

---

## 5. Strukturierte Workouts (`.zwo`) & Suche

Im Tab **Workouts** stehen mitgelieferte Standard-Workouts (inkl. zahlreicher Intervall- und Schwellenprogramme) sowie importierte Dateien bereit:
- **`.zwo`-Import:** Eigene Zwift-Workouts per Klick auf **„.zwo-Datei importieren“** oder per Drag-and-Drop laden. Sie werden lokal in IndexedDB gespeichert.
- **Live-Suche:** Filtert in Echtzeit nach Name, Autor, Beschreibung und Tags (z. B. `SweetSpot`, `VO2max`, `FTP-Test`).
- **Im Cockpit laden:** Lädt das Workout und wechselt in den Tab **Training**.
- **Während der Fahrt:** Die `ActiveWorkoutBar` zeigt Block-Countdown, Gesamt-Restzeit, nächsten Block, **Skip ⏭** sowie die globale Intensitätsanpassung (**Bias `-5 % / +5 %`** im Bereich `50 %–150 %`).

---

## 6. Eingebaute FTP-Tests & automatische Profil-Übernahme

Im Tab **Workouts** (Tag `FTP-Test`) sind drei standardisierte Tests enthalten:
1. **FTP-Test: 20-Minuten-Klassiker (`× 0,95`):** Einrollen, Aktivierungssprints, 5-Minuten-Vorbelastung, Erholung, danach **20 Min All-Out** (im Graph als grauer Bereich ohne ERG-Sperre dargestellt, sodass über Widerstand/Schaltung maximal gleichmäßig gefahren wird) und Ausfahren.
2. **FTP-Test: Stufentest / Ramp (`× 0,75`):** Kurzes Aufwärmen bei `100 W`, anschließend automatische 1-Minuten-Steigerungen im ERG-Modus. Die Stufenhöhe ist direkt auf der Workout-Card zwischen **`+10 W`**, **`+15 W`** und **`+20 W`** umschaltbar. Bei Erschöpfung auf **„Beenden & Speichern“** klicken.
3. **FTP-Test: 2×8 Minuten (`× 0,90`):** Aufwärmen, zwei 8-Minuten-All-Out-Blöcke (ohne ERG-Sperre) mit 10 Minuten aktiver Erholung dazwischen.

Nach Beendigung wertet **OpenWebFTMS** den Test automatisch aus. Bei einem gültigen Ergebnis wird der neue **FTP-Wert** automatisch in dein **Athletenprofil** und die **FTP-Historie** übernommen (über das Ergebnisbanner jederzeit rückgängig machbar).

---

## 7. Trainingshistorie, Statistik & Zwei-Trainings-Vergleich

Im Tab **Historie** findest du alle lokal gespeicherten Einheiten:
- **Crash-Recovery:** Wurde ein Tab während einer Aufzeichnung neu geladen oder geschlossen, erscheint ein Wiederherstellungs-Hinweis zum **„Als Einheit sichern“** oder **„Verwerfen“**.
- **Einzelstatistik („Statistik“):** Öffnet die Detailauswertung mit KPI-Karten (Ø-/Max-Leistung, Ø-Kadenz, Ø-/Max-Puls, Dauer, Distanz) und einem interaktiven Leistungsgraphen. **Klick/Tap auf einen beliebigen Zeitpunkt** im Graphen zeigt exakt für diesen Moment Zeit, Watt + Leistungszone, Kadenz, Puls, Geschwindigkeit und Distanz.
- **Zwei Trainings vergleichen:** Setze bei bis zu zwei Einheiten das Häkchen (**A** und **B**) und klicke auf **„2 Trainings vergleichen“**. Es erscheinen eine Gegenüberstellung mit Delta-Werten ($\Delta = A - B$), ein gemeinsam skaliertes Überlagerungsdiagramm (A in Blau, B in Violett) sowie eine synchronisierte Zeitpunkt-Inspektion per Klick.
- **Wiederaufnahme aus der Historie:** Unvollständige bzw. unterbrochene Einheiten (`Nicht abgeschlossen`) oder Crash-Recovery-Entwürfe lassen sich über **„Fortsetzen“** bzw. **„Training fortsetzen“** direkt wieder ins Cockpit laden (inkl. bisheriger Messpunkte, Zeit, Distanz und geladenem `.zwo`-Workout); laufende oder pausierte Fahrten können zudem über **„Später fortsetzen“** sauber in der Historie geparkt werden.
- **Standard-Export & Sammel-Export:** Jede Einheit lässt sich einzeln als **`.tcx`** (inkl. Leistung, Kadenz, Puls, Distanz) oder **`.csv`** herunterladen. Über **„Alle als .tcx exportieren“** werden alle Einheiten als einzelne `.tcx`-Dateien exportiert (auf unterstützten Desktop-/Android-Browsern direkt in einen gewählten Zielordner, sonst als gestaffelte Einzel-Downloads).
- **`.tcx`-Re-Import (Einzel- & Massenimport):** Vorhandene bzw. exportierte **`.tcx`**-Dateien lassen sich jederzeit einzeln oder als Stapel (**„.tcx importieren“** / Drag & Drop) wieder in die lokale Historie importieren (inkl. Duplikats-Erkennung). Auch der `.zwo`-Workout-Import unterstützt den Massenimport mehrerer Dateien gleichzeitig.

---

## 8. Athletenprofil & Datenschutz

Im Tab **Profil** pflegst du:
- **FTP (Watt)** und **Körpergewicht (kg)** inkl. live berechnetem Leistungsgewicht (**W/kg**)
- **Gemessene FTP-Historie** (frühere Messwerte erneut aktivieren oder löschen)
- **Watt-Glättung:** `Live (1s)`, `3s` oder `10s`
- **Design (Theme):** `System`, `Hell` oder `Dunkel`

Alle Daten verbleiben zu 100 % lokal auf deinem Gerät (kein Konto, kein Tracking, keine Cloud).
