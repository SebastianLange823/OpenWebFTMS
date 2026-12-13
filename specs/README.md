# Spezifikationen (`specs/`) — Single Source of Truth

Alle funktionalen, architektonischen und betrieblichen Anforderungen von **OpenWebFTMS** werden nach **Spec-Driven Development (`ARCH-08`)** vor bzw. begleitend zur Umsetzung in diesem Verzeichnis gepflegt:

| Spec | Thema | Datei |
| --- | --- | --- |
| **001** | Clean Architecture ADR & Schichtenmodell | [adr-clean-architecture.md](./001-architecture/adr-clean-architecture.md) |
| **002** | Bluetooth FTMS-Protokoll (`0x1826`), Parser & Control Point | [spec.md](./002-ftms-protocol/spec.md) |
| **003** | MVP-Cockpit, Steuerung, Navigation, PWA & Geräte-Panel | [spec.md](./003-mvp-cockpit/spec.md) |
| **004** | Live-Leistungsgraph, Zonen-Gebirge & `FreeRide`/FTP-Blöcke | [spec.md](./004-live-power-chart/spec.md) |
| **005** | Google Material UI Design-System, Light/Dark Mode & Mobile Edge-to-Edge | [spec.md](./005-material-ui-theme/spec.md) |
| **006** | `.zwo`-Workouts, Suche, `workouts/`-Ordner & ERG-Engine | [spec.md](./006-zwo-workouts/spec.md) |
| **007** | Eingebaute FTP-Tests (20 Min, Ramp, 2×8 Min) & Profil-Historie | [spec.md](./007-ftp-tests/spec.md) |
| **008** | Paralleler BLE-Herzfrequenz-Sensor (`HRS 0x180D`) & Dual-Achse | [spec.md](./008-heart-rate-sensor/spec.md) |
| **009** | Trainingsstatistiken, Zeitpunkt-Inspektion & Zwei-Trainings-Vergleich | [spec.md](./009-session-statistics-and-comparison/spec.md) |
| **010** | Veröffentlichung, Lizenzierung (`AGPLv3` + `CLA`), Footer & Impressum | [spec.md](./010-legal-license-impressum/spec.md) |
| **011** | Automatisierte Abhängigkeits- & Sicherheitswartung (Dependabot & CI) | [spec.md](./011-dependency-maintenance/spec.md) |
| **012** | Anwender-, Entwickler- und Administratorhandbuch (`doc/`, inkl. DBML-Datenmodell) | [spec.md](./012-documentation-handbooks/spec.md) |
| **013** | Geräte- & PWA-Installationsanleitung (`/anleitung` im Footer) | [spec.md](./013-device-guide-anleitung/spec.md) |
| **014** | Historie: `.tcx`-Import, Massenimport & Alle-als-`.tcx`-Export | [spec.md](./014-history-tcx-import-bulk-export/spec.md) |
| **015** | Nullsetzung beim Trainingsstart & Geräteinfo (`0x180A`/`0x180F`) | [spec.md](./015-session-zero-reset-and-device-info/spec.md) |
