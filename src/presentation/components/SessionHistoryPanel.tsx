"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import type {
  TcxBatchImportReport,
  TcxImportFileInput,
} from "../../application/use-cases/ImportTcxSessionsUseCase";
import {
  isSessionIncomplete,
  type TrainingSession,
} from "../../domain/entities/TrainingSession";
import type { BulkExportResult } from "../hooks/useTrainerSession";
import { readFilesAsText } from "../utils/readTextFiles";
import { SessionComparisonView } from "./SessionComparisonView";
import { SessionDetailView } from "./SessionDetailView";

export interface SessionHistoryPanelProps {
  readonly sessions: readonly TrainingSession[];
  readonly crashDraft: TrainingSession | null;
  readonly ftpWatts: number;
  readonly supportedFormats: readonly { readonly formatId: string; readonly label: string }[];
  readonly onExport: (session: TrainingSession, formatId: string) => void;
  readonly onExportAllTcx: (
    onProgress?: (completed: number, total: number) => void,
  ) => Promise<BulkExportResult>;
  readonly onImportTcxFiles: (
    files: readonly TcxImportFileInput[],
  ) => Promise<TcxBatchImportReport>;
  readonly onDelete: (sessionId: string) => void;
  readonly onSaveDraft: () => void;
  readonly onDiscardDraft: () => void;
  readonly onResumeSession: (session: TrainingSession, source: "draft" | "history") => void;
}

type HistoryViewState =
  | { readonly mode: "list" }
  | { readonly mode: "detail"; readonly sessionId: string }
  | { readonly mode: "compare"; readonly idA: string; readonly idB: string };

export function SessionHistoryPanel(props: SessionHistoryPanelProps) {
  const {
    sessions,
    crashDraft,
    ftpWatts,
    supportedFormats,
    onExport,
    onExportAllTcx,
    onImportTcxFiles,
    onDelete,
    onSaveDraft,
    onDiscardDraft,
    onResumeSession,
  } = props;

  const [viewState, setViewState] = useState<HistoryViewState>({ mode: "list" });
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [isDraggingTcx, setIsDraggingTcx] = useState(false);
  const [tcxImportReport, setTcxImportReport] = useState<TcxBatchImportReport | null>(null);
  const [tcxImportError, setTcxImportError] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(null);
  const [bulkExportMessage, setBulkExportMessage] = useState<string | null>(null);
  const tcxInputRef = useRef<HTMLInputElement | null>(null);

  if (viewState.mode === "detail") {
    const targetSession = sessions.find((s) => s.id === viewState.sessionId);
    if (targetSession) {
      return (
        <SessionDetailView
          session={targetSession}
          ftpWatts={ftpWatts}
          supportedFormats={supportedFormats}
          onBack={() => setViewState({ mode: "list" })}
          onExport={onExport}
        />
      );
    }
  }

  if (viewState.mode === "compare") {
    const sessionA = sessions.find((s) => s.id === viewState.idA);
    const sessionB = sessions.find((s) => s.id === viewState.idB);
    if (sessionA && sessionB) {
      return (
        <SessionComparisonView
          sessionA={sessionA}
          sessionB={sessionB}
          onBack={() => setViewState({ mode: "list" })}
        />
      );
    }
  }

  const toggleCompareSelection = (sessionId: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(sessionId)) {
        return prev.filter((id) => id !== sessionId);
      }
      if (prev.length >= 2) {
        return [prev[1]!, sessionId];
      }
      return [...prev, sessionId];
    });
  };

  const handleCompareClick = () => {
    if (selectedCompareIds.length === 2) {
      setViewState({
        mode: "compare",
        idA: selectedCompareIds[0]!,
        idB: selectedCompareIds[1]!,
      });
    }
  };

  const handleTcxFiles = async (files: FileList | readonly File[]) => {
    setTcxImportError(null);
    setTcxImportReport(null);
    try {
      const payloads = await readFilesAsText(files);
      if (payloads.length === 0) {
        return;
      }
      const report = await onImportTcxFiles(payloads);
      setTcxImportReport(report);
    } catch (err) {
      setTcxImportError(
        err instanceof Error ? err.message : "Die .tcx-Dateien konnten nicht eingelesen werden.",
      );
    }
  };

  const handleTcxFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void handleTcxFiles(e.target.files);
    }
    e.target.value = "";
  };

  const handleTcxDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingTcx(false);
    if (e.dataTransfer.files.length > 0) {
      void handleTcxFiles(e.dataTransfer.files);
    }
  };

  const handleBulkExportClick = async () => {
    setBulkExportMessage(null);
    setExportProgress({ done: 0, total: sessions.length });
    try {
      const result = await onExportAllTcx((done, total) => {
        setExportProgress({ done, total });
      });
      if (result.mode === "cancelled") {
        setBulkExportMessage("Ordnerauswahl abgebrochen.");
      } else if (result.mode === "directory") {
        setBulkExportMessage(
          `${result.exportedCount} Trainingseinheiten als einzelne .tcx-Dateien in den gewählten Ordner exportiert.`,
        );
      } else {
        setBulkExportMessage(
          `${result.exportedCount} einzelne .tcx-Downloads wurden angestoßen.`,
        );
      }
    } finally {
      setExportProgress(null);
    }
  };

  return (
    <section className="space-y-4 rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
            Lokale Trainingshistorie (IndexedDB)
          </h2>
          <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
            Statistiken ansehen, Trainings vergleichen sowie .tcx-Dateien importieren oder alle als
            einzelne .tcx-Dateien exportieren.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={tcxInputRef}
            type="file"
            multiple
            accept=".tcx,application/xml,text/xml"
            onChange={handleTcxFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => tcxInputRef.current?.click()}
            className="min-h-10 touch-manipulation rounded-full border border-[#e5e5e7] bg-[#f7f7f8] px-4 py-1.5 text-xs font-medium text-[#141414] transition hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:hover:border-[#fb923c]"
          >
            .tcx importieren
          </button>
          <button
            type="button"
            disabled={sessions.length === 0 || exportProgress !== null}
            onClick={() => void handleBulkExportClick()}
            className="min-h-10 touch-manipulation rounded-full border border-[#fed7aa] bg-[#fff4ed] px-4 py-1.5 text-xs font-medium text-[#c2410c] transition hover:bg-[#ffedd5] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]"
          >
            {exportProgress
              ? `Exportiere ${exportProgress.done}/${exportProgress.total}…`
              : "Alle als .tcx exportieren"}
          </button>

          {sessions.length >= 2 && (
            <>
              <span className="rounded-full border border-[#dadce0] bg-[#f8f9fa] px-3 py-1 font-mono text-xs text-[#5f6368] dark:border-[#3c4043] dark:bg-[#121316] dark:text-[#9aa0a6]">
                {selectedCompareIds.length}/2 ausgewählt
              </span>
              {selectedCompareIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedCompareIds([])}
                  className="min-h-10 touch-manipulation rounded-full border border-[#dadce0] px-3.5 py-1.5 text-xs font-medium text-[#5f6368] hover:bg-[#f1f3f4] dark:border-[#3c4043] dark:text-[#9aa0a6]"
                >
                  Auswahl aufheben
                </button>
              )}
              <button
                type="button"
                disabled={selectedCompareIds.length !== 2}
                onClick={handleCompareClick}
                className="min-h-10 touch-manipulation rounded-full bg-[#141414] px-4 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-[#f26419] disabled:cursor-not-allowed disabled:bg-[#f2f2f3] disabled:text-[#a1a1aa] dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c] dark:disabled:bg-[#262933] dark:disabled:text-[#52525b]"
              >
                2 Trainings vergleichen
              </button>
            </>
          )}
        </div>
      </div>

      {/* .tcx Multi-File Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingTcx(true);
        }}
        onDragLeave={() => setIsDraggingTcx(false)}
        onDrop={handleTcxDrop}
        className={`rounded-2xl border border-dashed px-4 py-2.5 text-center text-xs transition ${
          isDraggingTcx
            ? "border-[#f26419] bg-[#fff4ed] text-[#c2410c] dark:border-[#fb923c] dark:bg-[#431407]/40 dark:text-[#fdba74]"
            : "border-[#e5e5e7] bg-[#f7f7f8] text-[#737373] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#9ca3af]"
        }`}
      >
        Eine oder mehrere .tcx-Dateien (Einzel- oder Massenimport) hierher ziehen, um sie in die
        Historie aufzunehmen
      </div>

      {tcxImportError && (
        <p
          role="alert"
          className="rounded-xl border border-[#fad2cf] bg-[#fce8e6] px-3.5 py-2 text-xs font-medium text-[#c5221f] dark:border-[#5c1916] dark:bg-[#3c1412] dark:text-[#f28b82]"
        >
          {tcxImportError}
        </p>
      )}

      {tcxImportReport && (
        <div
          className={`rounded-xl border px-3.5 py-2 text-xs ${
            tcxImportReport.failedFiles.length > 0
              ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
              : "border-[#ceead6] bg-[#e6f4ea] text-[#137333] dark:border-[#1e4620] dark:bg-[#0f3a1e] dark:text-[#81c995]"
          }`}
        >
          <p className="font-medium">
            {tcxImportReport.importedCount} von {tcxImportReport.totalFiles} .tcx-Datei(en)
            importiert
            {tcxImportReport.skippedDuplicateCount > 0
              ? ` · ${tcxImportReport.skippedDuplicateCount} Duplikat(e) übersprungen`
              : ""}
            {tcxImportReport.failedFiles.length > 0
              ? ` · ${tcxImportReport.failedFiles.length} fehlerhaft`
              : "."}
          </p>
          {tcxImportReport.failedFiles.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {tcxImportReport.failedFiles.map((f) => (
                <li key={f.filename}>
                  <span className="font-mono">{f.filename}</span>: {f.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {bulkExportMessage && (
        <p className="rounded-xl border border-[#fed7aa] bg-[#fff4ed] px-3.5 py-2 text-xs font-medium text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]">
          {bulkExportMessage}
        </p>
      )}

      {crashDraft && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#fed7aa] bg-[#fff4ed] p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#7c2d12] dark:bg-[#431407]/40">
          <div>
            <p className="text-sm font-medium text-[#c2410c] dark:text-[#fdba74]">
              Unterbrochene Einheit gefunden ({crashDraft.samples.length} Messpunkte ·{" "}
              {Math.floor(crashDraft.elapsedSeconds / 60)}:
              {String(crashDraft.elapsedSeconds % 60).padStart(2, "0")} min)
            </p>
            <p className="text-xs text-[#c2410c]/80 dark:text-[#fdba74]/80">
              Gestartet am {new Date(crashDraft.startedAtIso).toLocaleString("de-DE")}
              {crashDraft.workoutName ? ` · Workout: ${crashDraft.workoutName}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onResumeSession(crashDraft, "draft")}
              className="min-h-10 touch-manipulation rounded-full bg-[#f26419] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#d9530f] dark:bg-[#fb923c] dark:text-[#141414] dark:hover:bg-[#fdba74]"
            >
              Training fortsetzen
            </button>
            <button
              type="button"
              onClick={onSaveDraft}
              className="min-h-10 touch-manipulation rounded-full border border-[#fed7aa] bg-white px-4 py-2 text-xs font-medium text-[#c2410c] hover:bg-[#fff4ed] dark:border-[#7c2d12] dark:bg-[#17181d] dark:text-[#fdba74]"
            >
              In Historie parken
            </button>
            <button
              type="button"
              onClick={onDiscardDraft}
              className="min-h-10 touch-manipulation rounded-full border border-[#e5e5e7] bg-white px-4 py-2 text-xs font-medium text-[#737373] hover:bg-[#f2f2f3] dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#9ca3af]"
            >
              Verwerfen
            </button>
          </div>
        </div>
      )}

      {sessions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#dadce0] p-6 text-center text-sm text-[#5f6368] dark:border-[#3c4043] dark:text-[#9aa0a6]">
          Noch keine abgeschlossenen Fahrten gespeichert. Verbinde deinen Trainer oder starte den
          Simulator und beginne eine Aufzeichnung.
        </p>
      ) : (
        <ul className="-mx-3.5 divide-y divide-[#e8eaed] overflow-hidden border-y border-[#dadce0] sm:mx-0 sm:rounded-xl sm:border dark:divide-[#3c4043] dark:border-[#3c4043]">
          {sessions.map((session) => {
            const compareIdx = selectedCompareIds.indexOf(session.id);
            const isChecked = compareIdx !== -1;
            const incomplete = isSessionIncomplete(session);

            return (
              <li
                key={session.id}
                className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                  isChecked
                    ? "bg-[#fff4ed]/80 dark:bg-[#431407]/30"
                    : "bg-[#f7f7f8]/70 dark:bg-[#1f2128]/50"
                }`}
              >
                <div className="flex items-start gap-3">
                  {sessions.length >= 2 && (
                    <label className="mt-0.5 flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleCompareSelection(session.id)}
                        aria-label={`Training vom ${new Date(session.startedAtIso).toLocaleString("de-DE")} zum Vergleich markieren`}
                        className="h-5 w-5 accent-[#f26419] dark:accent-[#fb923c]"
                      />
                      {isChecked && (
                        <span className="rounded-full bg-[#f26419] px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-[#fb923c] dark:text-[#141414]">
                          {compareIdx === 0 ? "A" : "B"}
                        </span>
                      )}
                    </label>
                  )}

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-[#141414] dark:text-[#f4f4f5]">
                        {new Date(session.startedAtIso).toLocaleString("de-DE")} ·{" "}
                        <span className="text-[#f26419] dark:text-[#fb923c]">
                          {session.trainerName}
                        </span>
                      </p>
                      {incomplete && (
                        <span className="rounded-full border border-[#fed7aa] bg-[#fff4ed] px-2 py-0.5 text-[10px] font-semibold text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/60 dark:text-[#fdba74]">
                          Nicht abgeschlossen
                        </span>
                      )}
                      {session.workoutName && (
                        <span className="rounded-full border border-[#e5e5e7] bg-white px-2 py-0.5 text-[10px] font-medium text-[#52525b] dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#d4d4d8]">
                          {session.workoutName}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                      {session.elapsedSeconds}s · {(session.totalDistanceMeters / 1000).toFixed(2)}{" "}
                      km · Ø {session.averagePowerWatts} W (Max {session.maxPowerWatts} W) · Ø{" "}
                      {session.averageCadenceRpm} RPM
                      {session.averageHeartRateBpm !== undefined &&
                        ` · ♥ Ø ${session.averageHeartRateBpm} bpm (Max ${session.maxHeartRateBpm ?? session.averageHeartRateBpm})`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {incomplete && (
                    <button
                      type="button"
                      onClick={() => onResumeSession(session, "history")}
                      className="min-h-10 touch-manipulation rounded-full bg-[#f26419] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#d9530f] dark:bg-[#fb923c] dark:text-[#141414] dark:hover:bg-[#fdba74]"
                    >
                      Fortsetzen
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewState({ mode: "detail", sessionId: session.id })}
                    className="min-h-10 touch-manipulation rounded-full bg-[#141414] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#f26419] dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c]"
                  >
                    Statistik
                  </button>
                  {supportedFormats.map((fmt) => (
                    <button
                      key={fmt.formatId}
                      type="button"
                      onClick={() => onExport(session, fmt.formatId)}
                      className="min-h-10 touch-manipulation rounded-full border border-[#e5e5e7] bg-white px-3.5 py-1.5 text-xs font-medium uppercase text-[#141414] transition hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#f4f4f5] dark:hover:border-[#fb923c] dark:hover:text-[#fb923c]"
                    >
                      .{fmt.formatId}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCompareIds((prev) => prev.filter((id) => id !== session.id));
                      onDelete(session.id);
                    }}
                    className="min-h-10 touch-manipulation rounded-full border border-[#fad2cf] bg-[#fce8e6] px-3.5 py-1.5 text-xs font-medium text-[#c5221f] transition hover:bg-[#f9dedc] dark:border-[#5c1916] dark:bg-[#3c1412] dark:text-[#f28b82] dark:hover:bg-[#4e1a17]"
                  >
                    Löschen
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
