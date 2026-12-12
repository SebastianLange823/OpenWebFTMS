# Spec 012: Benutzer-, Entwickler- und Administrator-Dokumentation

Erweitert **NFR-07** (*Code-Qualität & Dokumentation*) um zielgruppenspezifische deutschsprachige Handbücher im Verzeichnis `doc/`.

---

## 1. Dokumentationsstruktur (`doc/`)

Neben dem zentralen Design-Referenzbild (`doc/Screenshot_20261210-122434_Firefox Beta.png`) enthält `doc/` eine strukturierte Einstiegsübersicht und drei eigenständige Handbücher:

1. **`doc/README.md` (Dokumentationsübersicht):**
   - Verlinkt die drei Handbücher nach Zielgruppe sowie `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `LICENSE`, `CLA.md` und `specs/README.md`.
2. **`doc/anwenderhandbuch.md` (Anwenderhandbuch — Endanwender):**
   - Browser-Kompatibilität (Chromium Desktop/Android, Hinweis zu Safari/iOS/Firefox), PWA-Installation und Offline-Betrieb (`public/sw.js`).
   - Geräteverwaltung im einklappbaren Panel **„Verbundene Geräte“** (BLE-FTMS `0x1826`, virtueller Simulator, paralleler Herzfrequenz-Sensor HRS `0x180D`).
   - Live-Cockpit (`CockpitHUD`, Leistungsglättung `Live/3s/10s`, Coggan-Zonen `Z1–Z7`, Screen Wake Lock) und **Leistungsgraph (`PowerChart`)** (Watt/Zeit ab `0 min`, optionale Herzfrequenz-Y-Achse, Workout-Gebirge inkl. neutralgrauer `FreeRide`/FTP-Test-Blöcke, Live/Pausiert-Status).
   - Trainingsmodi (`ERG`, `Widerstand`, `Steigung`) und strukturierte **`.zwo`-Workouts** (Bibliothekssuche, Drag-&-Drop-Import, Bias `50–150 %`, Block-Skip).
   - Eingebaute **FTP-Tests** (`20-Minuten-Klassiker`, `Stufentest / Ramp` mit `+10/+15/+20 W/min`, `2×8 Minuten`) inkl. automatischer Profil- und FTP-Historien-Übernahme.
   - **Trainingshistorie**, Crash-Recovery, **Einzelstatistik mit klickbarer Zeitpunkt-Inspektion**, **Zwei-Trainings-Vergleich (A vs. B)** sowie `.tcx`/`.csv`-Export.
   - **Athletenprofil**, Hell-/Dunkel-/System-Modus und Aufruf des **Impressums** über den Footer.
3. **`doc/entwicklerhandbuch.md` & `doc/datenmodell.dbml` (Entwicklerhandbuch & Datenmodell — Entwickler & KI-Agenten):**
   - Clean Architecture & strikte Abhängigkeitsregel (`domain` -> `application` <- `infrastructure`, `presentation` -> `application`/`domain`, `app` Composition Root) gemäß `AGENTS.md` und Durchsetzung über `eslint-plugin-boundaries` (`boundaries/dependencies`).
   - Tech-Stack (`Next.js 16` mit `output: "export"`, `React 19`, `TypeScript` strict, `Tailwind CSS v4`, `Vitest 5`, `ESLint 9`).
   - Protokoll-Implementierungen (`FTMS 0x1826`, `HRS 0x180D`, `.zwo`-XML-Parser) und lokale Persistenz (`web-ftms-db` Version `2` in IndexedDB + `localStorage`-Schlüssel).
   - **UML-/Datenmodell-Diagramm in DBML (`doc/datenmodell.dbml` + Einbindung in `doc/entwicklerhandbuch.md`):** Vollständige DBML-Spezifikation (`Project`, `Enum`s, `Table`s, `Ref`-Kardinalitäten und `TableGroup`s) für die lokale IndexedDB-Persistenz (`sessions`, `drafts`, `workouts`, eingebettete `samples`/`steps`), `localStorage` (`user-profile`, `ftpHistory`, `theme-mode`) sowie die Laufzeit-Entitäten (`TrainerFeatures`, `HeartRateSample`, `DomainEvent`).
   - Automatische Einbindung gebündelter Standard-Workouts aus `workouts/*.zwo` über `BundledZwoWorkoutLoader` und `src/app/page.tsx`.
   - Spec-Driven Development (`specs/`), deterministische Verifikation (`npm run verify`) sowie Open-Source-Contribution-Workflow unter **AGPLv3 (`LICENSE`) + `CLA.md`**.
4. **`doc/administratorhandbuch.md` (Administratorhandbuch — Self-Hoster & Betreiber):**
   - Systemvoraussetzungen für den produktiven Betrieb (HTTPS-Pflicht für Web Bluetooth & Service Worker im LAN).
   - Container-Deployment mit `Dockerfile` (`node:26-alpine` -> `nginx:1.30-alpine`), `docker-compose.yml` (`3003:80`, `3444:443`, Healthcheck).
   - TLS-Zertifikatsverwaltung (`./certs/fullchain.pem` & `./certs/privkey.pem` vs. automatischem selbstsigniertem Fallback über `docker/10-ensure-certs.sh`).
   - Nginx-Caching-Regeln (`/sw.js` ohne Cache, `/_next/static/` immutable, Clean-URLs inkl. `/impressum` und `/anleitung`).
   - Statische Cloud-Bereitstellung auf **AWS S3 + Amazon CloudFront** (privates S3-Bucket mit Origin Access Control `OAC`, gezielte `Cache-Control`-Header für `/sw.js`, `/manifest.webmanifest` und `/_next/static/*`, CloudFront-Function für Next.js-`.html`-Clean-URLs, HTTPS/ACM in `us-east-1`, `Permissions-Policy`-Hinweis für Web Bluetooth sowie CloudFront-Cache-Invalidierung).
   - Statische Cloud-Bereitstellung auf **Google Cloud (GCP)** (Cloud Storage Bucket + Global External Application Load Balancer + Cloud CDN mit `--cache-mode=USE_ORIGIN_HEADERS` + Google-managed SSL-Zertifikat, Clean-URLs für `/anleitung` & `/impressum`, CDN-Cache-Invalidierung sowie optionale Alternative über **Firebase Hosting**).
   - Pflege weiterer Standard-Workouts im Ordner `workouts/` ohne Codeänderungen, Abhängigkeits- & Security-Updates (`Dependabot`, GitHub Actions, `npm run deps:check` / `deps:update`), Anpassung der Impressums-Pflichtangaben sowie Datenschutz-/Backup-Hinweise (Local-First ohne Server-Datenbank).

---

## 2. Akzeptanzkriterien (`ARCH-08`, `ARCH-10`)

- **AC-01:** `doc/README.md`, `doc/anwenderhandbuch.md`, `doc/entwicklerhandbuch.md`, `doc/datenmodell.dbml` und `doc/administratorhandbuch.md` sind vollständig angelegt und konsistent zur aktuellen Codebasis.
- **AC-02:** `specs/README.md` und `README.md` verweisen direkt auf die Handbücher und die aktuelle Spec-Übersicht.
- **AC-03:** Bestehende Dateien in `doc/` (`Screenshot_20261210-122434_Firefox Beta.png`) bleiben unverändert erhalten.
- **AC-04:** `npm run verify` läuft fehlerfrei durch.
- **AC-05:** `doc/datenmodell.dbml` enthält ein syntaktisch gültiges DBML-Modell (inkl. `Project`, `Enum`s, `Table`s, `Ref`s und `TableGroup`s) für alle persistierten IndexedDB-/localStorage-Strukturen und Domain-Laufzeitentitäten und wird in `doc/entwicklerhandbuch.md` dokumentiert.
