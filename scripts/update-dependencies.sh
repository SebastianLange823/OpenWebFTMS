#!/bin/sh
set -eu

echo "==> Prüfe Sicherheitslücken (npm audit) und veraltete Pakete (npm outdated)..."
npm audit || true
npm outdated || true

echo "==> Wende kompatible Updates und Security-Fixes an..."
npm update
npm audit fix

echo "==> Prüfe Typen, Linter, Unit-Tests und Production-Build..."
npm run verify

echo "==> Abschließender Security-Audit:"
npm audit --audit-level=moderate
