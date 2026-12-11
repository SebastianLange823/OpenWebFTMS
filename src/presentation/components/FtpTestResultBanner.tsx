"use client";

import type { FtpTestMethod } from "../../domain/entities/UserProfile";
import type { FtpTestEvaluationResult } from "../../domain/services/FtpTestCalculator";

export interface FtpTestResultBannerProps {
  readonly evaluation: FtpTestEvaluationResult;
  readonly autoSaved: boolean;
  readonly onRevert: () => void;
  readonly onDismiss: () => void;
}

const METHOD_LABELS: Record<FtpTestMethod, string> = {
  twenty_min: "20-Minuten-Test (× 0,95)",
  ramp: "Ramp-Test / Stufentest (× 0,75)",
  two_by_eight_min: "2 × 8-Minuten-Test (× 0,90)",
};

export function FtpTestResultBanner(props: FtpTestResultBannerProps) {
  const { evaluation, autoSaved, onRevert, onDismiss } = props;
  const methodLabel = METHOD_LABELS[evaluation.method];
  const deltaSign = evaluation.deltaWatts >= 0 ? "+" : "";

  return (
    <section
      role="status"
      className={`rounded-none border-x-0 border-y p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs ${
        evaluation.isValid
          ? "border-[#ceead6] bg-[#e6f4ea] dark:border-[#1e4620] dark:bg-[#0f3a1e]/70"
          : "border-[#feefc3] bg-[#fef7e0] dark:border-[#5f4300] dark:bg-[#2d2410]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                evaluation.isValid
                  ? "bg-white/80 text-[#137333] dark:bg-[#1e4620] dark:text-[#81c995]"
                  : "bg-white/80 text-[#b06000] dark:bg-[#5f4300] dark:text-[#fdd663]"
              }`}
            >
              {evaluation.isValid ? "FTP-Test abgeschlossen" : "FTP-Test unvollständig"}
            </span>
            <h2 className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
              {methodLabel}
            </h2>
          </div>

          {evaluation.isValid ? (
            <div className="mt-2 space-y-1">
              <p className="text-sm text-[#202124] dark:text-[#e8eaed]">
                Referenzleistung:{" "}
                <strong className="font-mono">{evaluation.referencePowerWatts} W</strong> ×{" "}
                <span className="font-mono">
                  {evaluation.multiplier.toFixed(2).replace(".", ",")}
                </span>{" "}
                ={" "}
                <strong className="font-mono text-lg text-[#137333] dark:text-[#81c995]">
                  {evaluation.estimatedFtpWatts} W FTP
                </strong>{" "}
                <span className="font-mono text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                  ({deltaSign}
                  {evaluation.deltaWatts} W vs. bisher {evaluation.previousFtpWatts} W)
                </span>
              </p>
              {autoSaved && (
                <p className="text-xs font-medium text-[#137333] dark:text-[#81c995]">
                  ✓ Neue FTP wurde automatisch in deinem Athletenprofil &amp; der FTP-Historie
                  gespeichert.
                </p>
              )}
              {evaluation.method === "ramp" && (
                <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                  Hinweis: Bei sehr starker anaerober Kapazität (Sprinter) kann der Ramp-Test die
                  FTP leicht überschätzen, bei reinen Ausdauertypen leicht unterschätzen.
                </p>
              )}
            </div>
          ) : (
            <p className="mt-2 text-sm text-[#b06000] dark:text-[#fdd663]">
              {evaluation.validationHint ??
                "Der Test enthielt nicht genügend Messdaten für eine gültige FTP-Berechnung. Dein Profil blieb unverändert."}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {evaluation.isValid && autoSaved && (
            <button
              type="button"
              onClick={onRevert}
              className="min-h-10 touch-manipulation rounded-full border border-[#dadce0] bg-white px-4 py-1.5 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4] dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#e8eaed]"
            >
              Auf {evaluation.previousFtpWatts} W zurücksetzen
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-10 touch-manipulation rounded-full bg-[#141414] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#f26419] dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c]"
          >
            Schließen
          </button>
        </div>
      </div>
    </section>
  );
}
