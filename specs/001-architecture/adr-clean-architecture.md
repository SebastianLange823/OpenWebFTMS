# ADR-001: Clean Architecture, Layer Boundaries & Event-Driven Core

## Status

Accepted

## Context

`web-ftms` is an open-source, browser-based FTMS trainer controller and telemetry recorder. Its FTMS protocol codecs and workout logic should eventually be reusable independently (e.g. as an `npm` package per NFR-04), while supporting Web Bluetooth, hardware simulation (`MockTrainerAdapter`), offline IndexedDB storage, and future cloud sync providers (`Strava`, `Intervals.icu`) without coupling core logic to React, Next.js, or browser APIs.

## Decision

1. **Five-Layer Architecture (`ARCH-01`):**
   - `domain`: Pure TypeScript entities, domain events, calculations, and binary `DataView` codecs. Zero framework/DOM/Web-API imports.
   - `application`: Use-cases and ISP-segregated ports (`ARCH-02`).
   - `infrastructure`: Concrete adapters (`WebBluetoothFtmsAdapter`, `MockTrainerAdapter`, `IndexedDbSessionRepository`, `TcxExporter`, `CsvExporter`, `BrowserWakeLockAdapter`, `BrowserBackgroundKeepaliveAdapter`).
   - `presentation`: React UI components and hooks communicating only with `application` and `domain`.
   - `app`: Next.js App Router pages (static export `output: 'export'`), PWA manifest, and composition root.

2. **Automated Enforcement (`ARCH-09`):**
   - `eslint-plugin-boundaries` forbids upward or cross-layer violations at lint time.
   - `no-restricted-imports` blocks `react` and `next` inside `src/domain/**`.

3. **Event-Driven Core (`ARCH-06`, `ARCH-07`):**
   - Domain events (`TrainerConnected`, `TrainerDisconnected`, `SessionStarted`, `SessionCompleted`) are dispatched through a typed `EventBus`.
   - Future `SyncProvider` implementations subscribe to `SessionCompleted` without modifying core session recording.

4. **UI Framework & Styling (`NFR-06`):**
   - **Tailwind CSS (v4)** via `@tailwindcss/postcss` and `src/app/globals.css` (`@import "tailwindcss";`) is the mandatory UI styling framework for `src/presentation/` and `src/app/`.
   - Design orientation follows **Google Material UI (Material Design 3)** with full **Light Mode** and **Dark Mode** support (`@custom-variant dark`), Material surfaces, segmented button groups, and KPI+Chart cards (see [Spec 005](../005-material-ui-theme/spec.md)).
   - Components use Tailwind utility classes (`min-h-12`/`min-h-14` touch targets, `touch-manipulation`) rather than separate CSS modules or inline style objects.

## Consequences

- All binary FTMS parsing/serialization runs deterministically in Vitest without needing Web Bluetooth mocks.
- Swapping between real BLE hardware and the virtual mock trainer requires zero changes in `domain`, `application`, or `presentation`.
