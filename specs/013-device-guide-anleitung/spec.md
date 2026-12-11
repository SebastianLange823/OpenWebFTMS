# Spec 013: Geräte- & Installationsanleitung (`/anleitung` & Footer-Navigation)

Definiert die strukturierte Seite **„Anleitung“** für **OpenWebFTMS**, erreichbar über den permanenten Footer (`AppFooter`) sowohl innerhalb der Haupt-App (ohne Unterbrechung einer laufenden Trainingseinheit) als auch über die statisch exportierbare Route `/anleitung`.

---

## 1. Informationsarchitektur & Inhalte (`GuideView`)

Die Seite **`GuideView`** (`src/presentation/components/GuideView.tsx`) gliedert sich im Clean-Monochrome-&-Tangerine-Bento-Design (`Spec 005`) in folgende Blöcke:

1. **Allgemeine Checkliste vor dem Start:**
   - **FTMS (`0x1826`) & HRS (`0x180D`):** Smart Trainer und optionaler Herzfrequenzgurt dürfen nicht gleichzeitig von einer anderen App (z. B. Hersteller-App, Zwift, Garmin/Wahoo-App) exklusiv per Bluetooth belegt sein.
   - **Sicherer Kontext (`HTTPS`):** Web Bluetooth funktioniert ausschließlich über `https://` oder `http://localhost` (wichtig bei Self-Hosting im Heimnetzwerk).
   - **Hardware-Simulator:** Zum Testen ohne Trainer steht jederzeit der eingebaute Simulator (*Mock Trainer*) zur Verfügung.
2. **Plattformspezifische Anleitungen (Windows, Android, Linux, iOS, macOS):**
   Jede Plattform-Karte beschreibt strukturiert drei Bereiche:
   - **Voraussetzungen** (Betriebssystem, Bluetooth-Stack/Berechtigungen, unterstützte Browser)
   - **Inbetriebnahme der App** (Trainer & Pulsgurt koppeln, Hinweise zu Hintergrundbetrieb/Display)
   - **PWA-Installation** (Installation als eigenständige Offline-App)
   - Abgedeckte Plattformen:
     1. **Windows (Desktop 10 / 11):** Chrome, Edge, Brave; Bluetooth 4.0+/BLE aktiv & Windows-Datenschutzfreigabe; Installation über das Adressleisten-Install-Symbol.
     2. **Android (Smartphone / Tablet):** Android 8+, Bluetooth + Standort-/„Geräte in der Nähe“-Freigabe für den Browser (Chrome, Samsung Internet, Brave); `https://`-Aufruf; Installation via Browser-Menü → *App installieren* / *Zum Startbildschirm hinzufügen*.
     3. **Linux (Desktop):** Aktives BlueZ (`bluetoothd`), Nutzer-/D-Bus-Zugriff (ggf. Snap/Flatpak-Bluetooth-Permission); Chrome/Chromium/Brave (Firefox ohne Web Bluetooth); Installation über Browser-Adressleiste/Menü.
     4. **iOS / iPadOS (iPhone & iPad):** Klarer Hinweis auf fehlendes Web Bluetooth in Apple Safari / Standard-WebKit; für echte BLE-Trainer Installation von **Bluefy – Web BLE Browser** (oder vergleichbarem BLE-Browser) inkl. Bluetooth-Berechtigung erforderlich; PWA-Installation via Safari *Teilen* → *Zum Home-Bildschirm* (mit Offline-Funktion, Workouts, Historie & Simulator).
     5. **macOS (MacBook / iMac / Mac mini):** Google Chrome, Microsoft Edge oder Brave (Safari unterstützt kein Web Bluetooth); macOS *Datenschutz & Sicherheit → Bluetooth*-Freigabe für den Browser; PWA-Installation via Adressleiste / Menü ins Dock/Launchpad.

---

## 2. Navigation, Routing & Offline-Verfügbarkeit

- **In-App-Ansicht (`AppSection = "anleitung"`):** Klick auf **„Anleitung“** im [`AppFooter`](../../src/presentation/components/AppFooter.tsx) wechselt nahtlos in die `GuideView`, während eine laufende BLE-Verbindung und Aufzeichnung aktiv bleiben; ein Zurück-Button führt direkt zurück zum Training.
- **Statische Route (`/anleitung`):** [`src/app/anleitung/page.tsx`](../../src/app/anleitung/page.tsx) liefert die Anleitung auch direkt als statische Export-Seite (mit eigenem Header, `AppFooter` und Verlinkung zu `/` sowie `/impressum`).
- **Service Worker (`public/sw.js`):** `/anleitung` wird in `APP_SHELL_URLS` vorab zwischengespeichert (`CACHE_NAME`), sodass die Anleitung vollständig offline verfügbar ist.

---

## 3. Akzeptanzkriterien

- **AC-01:** Im permanenten Footer der App sowie auf `/impressum` und `/anleitung` existiert neben **„Impressum & Lizenz“** der Button bzw. Link **„Anleitung“**.
- **AC-02:** `GuideView` enthält für alle fünf geforderten Systeme (**Windows**, **Android**, **Linux**, **iOS**, **macOS**) klar getrennte Abschnitte für *Voraussetzungen*, *Inbetriebnahme* und *PWA-Installation*.
- **AC-03:** `npm run build` exportiert `/anleitung` erfolgreich als statische Seite ohne Build-Fehler (`npm run verify` grün).
