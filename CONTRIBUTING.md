# Contributing to OpenWebFTMS

Thank you for contributing! **OpenWebFTMS** (`web-ftms`) follows **Clean Architecture** and **Spec-Driven Development (SDD)**.

## Development Workflow

1. **Read [AGENTS.md](./AGENTS.md)** to understand the dependency rules between `domain`, `application`, `infrastructure`, `presentation`, and `app`.
2. **Agree to License & CLA:** OpenWebFTMS is licensed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-or-later`)** (see [LICENSE](./LICENSE)). All contributions require acceptance of the **Contributor License Agreement** (see [CLA.md](./CLA.md)). Please confirm in every Pull Request: `I have read and agree to the OpenWebFTMS CLA.md`.
3. **Start with a Spec:** For new features or protocol support, add or update a specification in `specs/<feature-name>/spec.md` before writing code.
4. **Write Pure Domain Tests:** All FTMS parsers, serializers, zone calculators, and use-cases must be covered by unit tests in Vitest (`src/**/*.test.ts`).
5. **Verify Locally:** Run `npm run verify` (`typecheck`, `lint`, `test`, `build`) and ensure zero errors or warnings.

## Project Structure

- `specs/` — Feature specifications, ADRs, and BLE byte layouts
- `src/domain/` — Pure TypeScript entities, services, and FTMS protocol codecs (no React/Next/Web APIs)
- `src/application/` — Ports (interfaces) and Use-Cases
- `src/infrastructure/` — Web Bluetooth FTMS adapter, Mock trainer, IndexedDB persistence, `.tcx`/`.csv` exporters, Wake Lock
- `src/presentation/` — React UI components and hooks
- `src/app/` — Next.js App Router pages, PWA manifest, and composition root
