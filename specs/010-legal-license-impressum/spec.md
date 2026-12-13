# Spec 010: Veröffentlichung, Lizenzierung (AGPLv3 + CLA) & Impressum

Regelt die Open-Source-Lizenzierung, Contributor Governance sowie die Bereitstellung eines rechtlichen Impressums für die Veröffentlichung von **OpenWebFTMS**.

---

## 1. Lizenzmodell (GNU AGPLv3 + CLA)

1. **Hauptlizenz (`LICENSE` & `package.json`):**
   - Das Gesamtprojekt steht unter der **GNU Affero General Public License v3.0 (`AGPL-3.0-or-later`)**.
   - Alle Verweise in `LICENSE`, `package.json` (`"license": "AGPL-3.0-or-later"`), `README.md`, `CONTRIBUTING.md` und der App-UI verweisen einheitlich auf **AGPLv3**.
2. **Contributor License Agreement (`CLA.md`):**
   - Beiträge Dritter (Pull Requests / Patches) werden ausschließlich in Kombination mit dem **Contributor License Agreement (`CLA.md`)** angenommen.
   - Das CLA regelt das nicht-exklusive, unbefristete Nutzungs- und Weiterlizenzierungsrecht des Projekt-Maintainers neben der Bereitstellung unter AGPLv3 sowie die Bestätigung der Urheberrechte durch den Beitragenden.
   - `CONTRIBUTING.md` dokumentiert den verbindlichen CLA-Workflow vor Einreichung von Pull Requests.

---

## 2. Footer & Impressum (`AppFooter`, `ImpressumView`, `/impressum`)

1. **Permanenter Footer (`src/presentation/components/AppFooter.tsx`):**
   - Am unteren Rand der Anwendung (`CockpitApp.tsx`, Sticky-Bottom via Flex-Layout `min-h-screen flex-col` + `mt-auto`) wird ein dezenter Google-Material-Footer im Hell- und Dunkelmodus sowie im mobilen Edge-to-Edge-Layout dargestellt.
   - Der Footer enthält:
     - Aktiven Lizenz-Hinweis (**GNU AGPLv3 · CLA**)
     - Datenschutz-Kurzvermerk (*Local-First · Keine Server-Speicherung*)
     - Gut erreichbare Touch-Schaltfläche **„Impressum“** (`min-h-11`, `touch-manipulation`), die direkt zur Impressumsansicht führt, ohne eine laufende BLE-Verbindung oder Aufzeichnung zu unterbrechen.
2. **Impressumsansicht (`src/presentation/components/ImpressumView.tsx` & `src/app/impressum/page.tsx`):**
   - Zeigt klar strukturierte Pflichtangaben nach **§ 5 DDG** und **§ 18 Abs. 2 MStV** (mit eindeutig markierten Betreiber-Platzhaltern zum Ausfüllen vor dem produktiven Hosting), Lizenz- & Quellcode-Hinweise (**AGPLv3 + CLA** inkl. offiziellem GitHub-Link `https://github.com/SebastianLange823/OpenWebFTMS`), den **Local-First-/Datenschutz-Hinweis** sowie einen Haftungsausschluss (Trainings-/Gesundheitshinweis + Gewährleistungsausschluss).
   - Sowohl direkt über den Footer im laufenden Cockpit (`activeSection = "impressum"`) als auch als eigenständige statische Route `/impressum` (`output: "export"`) aufrufbar.

---

## 3. Akzeptanzkriterien (`ARCH-08`, `ARCH-10`)

- **AC-01:** `LICENSE` enthält den vollständigen GNU-AGPLv3-Lizenztext; `package.json`, `README.md` und `CONTRIBUTING.md` weisen einheitlich `AGPL-3.0-or-later` / AGPLv3 und `CLA.md` aus (keine veralteten MIT-Angaben).
- **AC-02:** `CLA.md` liegt im Repository-Root vor und definiert Rechteeinräumung, Ursprungsbestätigung und Zusammenspiel mit AGPLv3.
- **AC-03:** Der Footer (`AppFooter`) ist in allen Cockpit-Bereichen sichtbar und öffnet per Klick auf **„Impressum“** die vollständige `ImpressumView` (ohne BLE-Verbindungsverlust); die statische Route `/impressum` wird beim `next build` ebenfalls mit exportiert.
- **AC-04:** `npm run verify` (`tsc --noEmit`, `eslint .` inkl. `eslint-plugin-boundaries`, `vitest run`, `next build`) läuft fehlerfrei durch.
