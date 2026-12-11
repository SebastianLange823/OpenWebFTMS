# Spec 011: Automatisierte Abhängigkeits- & Sicherheitswartung

Definiert die Umgebung und Prozesse, mit denen npm-Pakete, Docker-Basis-Images und GitHub Actions dauerhaft aktuell und frei von bekannten Sicherheitslücken gehalten werden.

---

## 1. Ziele & Baseline

1. **Null kritische/hohe Sicherheitslücken & aktuelle Frameworks:**
   - Produktion & Tooling nutzen aktuelle Hauptversionen (`next` 16, `react` 19, `eslint-config-next` 16 mit nativer Flat-Config, `eslint-plugin-boundaries` 7 mit `boundaries/dependencies`-Policies, `vitest` 5 mit ESM `vitest.config.mts`).
   - `npm audit` weist `0 vulnerabilities` auf.
2. **Automatisierte Update-Umgebung:**
   - **Dependabot (`.github/dependabot.yml`):** Wöchentliche, thematisch gruppierte Pull Requests für `npm`, `docker` (`Dockerfile`) und `github-actions`.
   - **CI-Verification (`.github/workflows/ci-verify.yml`):** Führt bei jedem Push und Pull Request (inkl. Dependabot-PRs) `npm ci`, `npm run deps:audit`, `npm run verify` und `docker build --pull` aus.
   - **Wöchentlicher Audit-Workflow (`.github/workflows/dependency-maintenance.yml`):** Erstellt wöchentlich sowie manuell (`workflow_dispatch`) einen Statusbericht veralteter Pakete und Sicherheitslücken.
3. **Lokale Wartungsskripte (`package.json` & `scripts/update-dependencies.sh`):**
   - `npm run deps:check`: Listet veraltete Pakete (`npm outdated`) und führt `npm audit` aus.
   - `npm run deps:audit`: Schlägt bei `high`/`critical`-Schwachstellen fehl.
   - `npm run deps:update`: Führt kompatible Updates, `npm audit fix` und anschließendes `npm run verify` deterministisch aus.

---

## 2. Akzeptanzkriterien (`ARCH-10`)

- **AC-01:** `npm audit` meldet `0 vulnerabilities`.
- **AC-02:** `.github/dependabot.yml` und `.github/workflows/*.yml` decken npm-Abhängigkeiten, Docker-Basis-Images und Security-Audits vollständig ab.
- **AC-03:** `npm run verify` (`tsc --noEmit`, `eslint .`, `vitest run`, `next build`) läuft ohne Fehler und ohne Boundaries-/Vite-Konfigurationswarnungen durch.
