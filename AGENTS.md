# AGENTS.md — Architectural Guardrails & Engineering Rules

This repository implements an **Open-Source, Local-First FTMS Progressive Web App** (`web-ftms`). All human contributors and AI coding agents MUST obey the architectural guardrails defined here.

## 1. Clean Architecture & Dependency Rule (`ARCH-01`, `ARCH-02`, `ARCH-09`)

Dependencies MUST point strictly inward:

```text
app  ──▶  presentation  ──▶  application  ──▶  domain
 │                                ▲
 └──────▶ infrastructure ─────────┘
```

1. **`src/domain/` (Pure TypeScript Core)**
   - Contains entities, value objects, domain events, pure domain services, and binary FTMS parsers/serializers (`DataView` / `Uint8Array`).
   - **FORBIDDEN:** Imports from `react`, `react-dom`, `next`, `application`, `infrastructure`, `presentation`, `app`, IndexedDB, or `navigator.bluetooth`.
   - Must be 100% unit-testable in Node (Vitest) without browser mocks.
2. **`src/application/` (Use-Cases & Ports)**
   - Orchestrates domain logic and defines small, ISP-compliant ports (`TelemetrySource`, `ErgControllable`, `ResistanceControllable`, `SlopeControllable`, `TrainerConnection`, `SessionRepository`, `WorkoutExporter`, `SyncProvider`).
   - Can import ONLY from `src/domain/` and `src/application/`.
3. **`src/infrastructure/` (Adapters)**
   - Implements application ports for Web Bluetooth (`WebBluetoothFtmsAdapter`), hardware simulation (`MockTrainerAdapter`), IndexedDB (`IndexedDbSessionRepository`), file export (`TcxExporter`, `CsvExporter`), and browser APIs (`BrowserWakeLockAdapter`).
   - Can import from `src/domain/`, `src/application/`, and `src/infrastructure/`.
   - **FORBIDDEN:** Imports from `src/presentation/` or `src/app/`.
4. **`src/presentation/` (UI Components & Hooks)**
   - React components and hooks that interact with the application strictly through ports, use-cases, and domain models.
   - Styled exclusively with **Tailwind CSS** utility classes (`src/app/globals.css`) following **Google Material UI** conventions with both **Light Mode** and **Dark Mode** support (`dark:` variants); avoid CSS modules and inline `style` attributes.
   - Can import from `src/domain/`, `src/application/`, and `src/presentation/`.
   - **FORBIDDEN:** Direct imports from `src/infrastructure/` (composition happens in `src/app/`).
5. **`src/app/` (Next.js App Router & Composition Root)**
   - Static-export compatible pages (`output: 'export'`), PWA manifest, and dependency wiring connecting `infrastructure` adapters into `application` use-cases and `presentation` components.

Enforced automatically via `eslint-plugin-boundaries` and `no-restricted-imports` in `eslint.config.mjs`.

## 2. TypeScript & Clean Code Standards (`ARCH-03`, `ARCH-04`)

- `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true` are mandatory.
- **No `any`** anywhere in `src/`. Validate external inputs (BLE `DataView` packets, IndexedDB records, imported files) at system boundaries.
- Use ubiquitous domain naming (`TargetPowerWatts`, `CadenceRpm`, `InstantaneousSpeedKmh`) rather than generic names (`value`, `data`).
- **No magic numbers** for BLE UUIDs, FTMS OpCodes, bitmask flags, or byte offsets: define named constants in `src/domain/protocols/ftms/constants.ts`.
- Keep functions small, single-purpose, and cleanly separated.

## 3. Spec-Driven Development (`ARCH-08`)

Before implementing a new protocol capability, workout engine feature, or adapter:
1. Create or update the feature specification under `/specs/<feature-name>/spec.md` with data models, byte layouts (if applicable), and acceptance criteria.
2. Implement domain types/parsers and unit tests against the spec first.
3. Wire ports, adapters, and UI components.

## 4. Deterministic Verification Loop (`ARCH-10`)

Every change MUST pass all four checks before completion:

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint . (including boundaries)
npm run test        # vitest run
npm run build       # next build (static export)
```

Or in one command: `npm run verify`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
