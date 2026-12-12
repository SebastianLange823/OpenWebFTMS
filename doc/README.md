# OpenWebFTMS – Dokumentationsübersicht

Willkommen in der Dokumentation von **OpenWebFTMS**, einer kostenlosen, **Local-First**- und offline-fähigen Progressive Web App (PWA) zur Steuerung smarter Indoor-Hometrainer über **Bluetooth Low Energy FTMS (`0x1826`)** sowie **Heart Rate Service (`0x180D`)**.

## Handbücher nach Zielgruppe

| Handbuch | Zielgruppe | Zentrale Inhalte |
| --- | --- | --- |
| **[Anwenderhandbuch](./anwenderhandbuch.md)** | Athleten & Endanwender | Browser-/PWA-Nutzung, Trainer- & Pulsgurt-Kopplung, Cockpit-HUD, Live-Leistungsgraph, manuelle Modi, `.zwo`-Workouts, FTP-Tests, Trainingshistorie, Einzelstatistik, Zwei-Trainings-Vergleich, `.tcx`/`.csv`-Export & Profil |
| **[Entwicklerhandbuch](./entwicklerhandbuch.md)** | Entwickler & KI-Agenten | Clean Architecture (`domain`/`application`/`infrastructure`/`presentation`/`app`), Tech-Stack, BLE-FTMS/HRS-Protokolle, `.zwo`-Loader (`workouts/`), `web-ftms-db` IndexedDB-Schema, UML-/Datenmodell in DBML ([datenmodell.dbml](./datenmodell.dbml)), SDD-Workflow, `npm run verify` & AGPLv3/CLA |
| **[Administratorhandbuch](./administratorhandbuch.md)** | Administratoren & Self-Hoster | Docker- & Docker-Compose-Betrieb (`3003`/`3444`), HTTPS/TLS (`./certs/` & Self-Signed-Fallback), Nginx-Caching (`/sw.js`, `/_next/static/`), AWS S3 & CloudFront sowie Google Cloud (Cloud Storage + Cloud CDN / Firebase Hosting), Standard-Workouts erweitern, Impressum anpassen, Dependabot & Security-Audits |

## Weiterführende Projektunterlagen

- **[Spezifikationen (`specs/README.md`)](../specs/README.md)** — Single Source of Truth (`001`–`012`)
- **[AGENTS.md](../AGENTS.md)** — Verbindliche Architektur-Leitplanken (`ARCH-01`..`ARCH-10`)
- **[CONTRIBUTING.md](../CONTRIBUTING.md)** — Mitwirkungsrichtlinien & CLA-Workflow
- **[LICENSE](../LICENSE)** & **[CLA.md](../CLA.md)** — GNU AGPLv3 + Contributor License Agreement
- **[README.md](../README.md)** — Projektübersicht & Schnellstart
