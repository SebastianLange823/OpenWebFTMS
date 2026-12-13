# OpenWebFTMS

An open-source, **Local-First**, offline-capable Progressive Web App (PWA) for controlling smart indoor bike trainers and recording telemetry over the Bluetooth Low Energy **Fitness Machine Service (FTMS)** standard (`0x1826`).

- **Repository:** [https://github.com/SebastianLange823/OpenWebFTMS](https://github.com/SebastianLange823/OpenWebFTMS)

## Core Principles

- **Free & Open Source (AGPLv3 + CLA):** Licensed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-or-later`)** in combination with our Contributor License Agreement ([CLA.md](./CLA.md)); no cloud lock-in, no user accounts, no tracking.
- **Local-First & Offline-Ready:** Static Next.js export (`output: 'export'`) + Service Worker + IndexedDB persistence.
- **Clean Architecture:** Strict separation between pure TypeScript FTMS/domain logic (`src/domain`), application ports & use-cases (`src/application`), hardware/storage adapters (`src/infrastructure`), and React + Tailwind CSS cockpit UI (`src/presentation`).
- **Built-in Simulator:** Integrated `MockTrainerAdapter` allows full development, testing, and demoing without physical trainer hardware.

## Features (MVP)

- **BLE FTMS Coupling (`0x1826`):** Connect via Web Bluetooth, automatically read `Fitness Machine Feature` (`0x2ACC`) capabilities, and handle reconnects/disconnects cleanly.
- **Live Telemetry Cockpit (HUD):** High-contrast dark-mode cockpit showing Instant/3s/10s Power (W), Cadence (RPM), Speed (km/h), Elapsed Time, Distance, and FTP Power Zone.
- **Trainer Control:** Manual ERG Mode (`0x05`) with quick `-10W / -5W / +5W / +10W` buttons, Resistance Level (`0x04`), and Slope Simulation (`0x11`), dynamically shown based on trainer features.
- **Local Persistence & Crash Recovery:** Automatic IndexedDB snapshot saving during active rides and local session history.
- **Standard Export:** Export finished rides as `.tcx` or `.csv` for upload to Strava, Intervals.icu, or GoldenCheetah.
- **Screen Wake Lock & Browser Guidance:** Prevents screen dimming during workouts and informs users on unsupported browsers (Safari/iOS, Firefox) with recommended workarounds (e.g., Bluefy on iOS).

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in a Web Bluetooth-capable Chromium browser (Chrome, Edge, Brave, Samsung Internet) or try the **Mock Trainer** in any browser.

### Docker / HTTPS Container Deployment

```bash
# Optional: provide your own TLS certificates at ./certs/fullchain.pem and ./certs/privkey.pem
# (if omitted, the container auto-generates a self-signed certificate for local HTTPS)
docker compose up -d --build
```

The container serves the static PWA via Nginx on:
- `https://localhost:3444/` (HTTPS — required for Web Bluetooth & PWA on LAN hosts)
- `http://localhost:3003/` (HTTP)

## Verification & Dependency Maintenance

```bash
npm run verify        # tsc --noEmit, eslint ., vitest run, next build
npm run deps:check    # check npm outdated & npm audit
npm run deps:update   # apply compatible updates + audit fixes + re-verify
```

Runs `tsc --noEmit`, `eslint .` (including `eslint-plugin-boundaries`), `vitest run`, and `next build` (static export to `out/`). Weekly automated PRs for npm, Docker base images, and GitHub Actions are configured via `.github/dependabot.yml` and verified by `.github/workflows/ci-verify.yml`.

## Documentation & Specs

- [doc/README.md](./doc/README.md) — Documentation overview
  - [Anwenderhandbuch](./doc/anwenderhandbuch.md) — User manual for riders
  - [Entwicklerhandbuch](./doc/entwicklerhandbuch.md) — Developer guide, Clean Architecture & FTMS/HRS specs
  - [Administratorhandbuch](./doc/administratorhandbuch.md) — Container deployment, HTTPS/TLS & maintenance
- [specs/README.md](./specs/README.md) — Feature specifications, ADRs, and FTMS byte layouts
- [AGENTS.md](./AGENTS.md) — Architectural guardrails & engineering conventions
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Contribution guidelines & SDD workflow
- [LICENSE](./LICENSE) — GNU Affero General Public License v3.0 (`AGPL-3.0-or-later`)
- [CLA.md](./CLA.md) — Contributor License Agreement
