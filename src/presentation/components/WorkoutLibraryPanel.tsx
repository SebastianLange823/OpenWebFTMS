"use client";

import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  RAMP_TEST_WORKOUT_ID,
  buildRampFtpTestWorkout,
  type RampStepIncrementWatts,
  type Workout,
  type WorkoutStep,
} from "../../domain/entities/Workout";
import {
  filterWorkouts,
  type WorkoutDurationFilter,
  type WorkoutZoneFilter,
} from "../../domain/services/WorkoutSearch";
import type { WorkoutBatchImportReport } from "../hooks/useTrainerSession";
import {
  FREERIDE_PREVIEW_FILL,
  getWorkoutFactorStyle,
} from "../styles/workoutZoneStyles";
import { readFilesAsText } from "../utils/readTextFiles";

export interface WorkoutLibraryPanelProps {
  readonly workouts: readonly Workout[];
  readonly activeWorkoutId: string | null;
  readonly ftpWatts: number;
  readonly onImportZwoBatch: (
    files: readonly { readonly filename: string; readonly content: string }[],
  ) => Promise<WorkoutBatchImportReport>;
  readonly onSelectWorkout: (workout: Workout) => void;
  readonly onDeleteWorkout: (workoutId: string) => Promise<void>;
}

function formatTotalDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, "0")}m`;
  }
  return `${mins}:${String(secs).padStart(2, "0")} min`;
}

function stepFillClass(step: WorkoutStep): string {
  if (step.kind === "freeride") {
    return FREERIDE_PREVIEW_FILL;
  }
  const midFactor = (step.startPowerFactorFtp + step.endPowerFactorFtp) / 2;
  return getWorkoutFactorStyle(midFactor).previewFill;
}

function WorkoutMiniPreview({ workout }: { readonly workout: Workout }) {
  const width = 240;
  const height = 44;
  const maxFactor = Math.max(
    1.25,
    ...workout.steps.map((s) => Math.max(s.startPowerFactorFtp, s.endPowerFactorFtp)),
  );
  const totalSec = Math.max(1, workout.totalDurationSeconds);

  const stepPolygons = workout.steps.reduce<
    readonly { id: string; points: string; fillClass: string; endSec: number }[]
  >((acc, step) => {
    const startSec = acc[acc.length - 1]?.endSec ?? 0;
    const endSec = startSec + step.durationSeconds;
    const x = (startSec / totalSec) * width;
    const w = Math.max(1.5, (step.durationSeconds / totalSec) * width);
    const startY =
      height - Math.min(height - 4, (step.startPowerFactorFtp / maxFactor) * (height - 6));
    const endY =
      height - Math.min(height - 4, (step.endPowerFactorFtp / maxFactor) * (height - 6));
    const points = `${x.toFixed(1)},${height} ${x.toFixed(1)},${startY.toFixed(1)} ${(x + w).toFixed(1)},${endY.toFixed(1)} ${(x + w).toFixed(1)},${height}`;
    const entry = { id: step.id, points, fillClass: stepFillClass(step), endSec };
    return [...acc, entry];
  }, []);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-11 w-full rounded-lg bg-[#f8f9fa] dark:bg-[#121316]"
      aria-hidden="true"
    >
      {stepPolygons.map((poly) => (
        <polygon key={poly.id} points={poly.points} className={poly.fillClass} />
      ))}
    </svg>
  );
}

const RAMP_INCREMENT_OPTIONS: readonly RampStepIncrementWatts[] = [10, 15, 20];

const DURATION_FILTER_OPTIONS: readonly { id: WorkoutDurationFilter; label: string }[] = [
  { id: "all", label: "Alle" },
  { id: "30", label: "30m" },
  { id: "45", label: "45m" },
  { id: "60", label: "60m" },
  { id: "90", label: "90m" },
];

const ZONE_FILTER_OPTIONS: readonly { id: WorkoutZoneFilter; label: string }[] = [
  { id: "all", label: "Alle Zonen" },
  { id: "z1", label: "Z1" },
  { id: "z2", label: "Z2" },
  { id: "z3", label: "Z3" },
  { id: "z4", label: "Z4" },
  { id: "z5", label: "Z5" },
  { id: "z6", label: "Z6" },
  { id: "ftp_test", label: "FTP-Test" },
];

export function WorkoutLibraryPanel(props: WorkoutLibraryPanelProps) {
  const {
    workouts,
    activeWorkoutId,
    ftpWatts,
    onImportZwoBatch,
    onSelectWorkout,
    onDeleteWorkout,
  } = props;

  const [searchQuery, setSearchQuery] = useState("");
  const [durationFilter, setDurationFilter] = useState<WorkoutDurationFilter>("all");
  const [zoneFilter, setZoneFilter] = useState<WorkoutZoneFilter>("all");
  const [rampIncrement, setRampIncrement] = useState<RampStepIncrementWatts>(20);
  const [batchReport, setBatchReport] = useState<WorkoutBatchImportReport | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedWorkouts = useMemo(
    () =>
      workouts.map((w) =>
        w.id === RAMP_TEST_WORKOUT_ID && rampIncrement !== 20
          ? buildRampFtpTestWorkout(rampIncrement)
          : w,
      ),
    [workouts, rampIncrement],
  );

  const filteredWorkouts = useMemo(
    () =>
      filterWorkouts(resolvedWorkouts, searchQuery, {
        durationFilter,
        zoneFilter,
      }),
    [resolvedWorkouts, searchQuery, durationFilter, zoneFilter],
  );

  const handleFiles = async (files: FileList | readonly File[]) => {
    setImportError(null);
    setBatchReport(null);
    try {
      const payloads = await readFilesAsText(files);
      if (payloads.length === 0) {
        return;
      }
      const report = await onImportZwoBatch(payloads);
      setBatchReport(report);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Die .zwo-Dateien konnten nicht eingelesen werden.",
      );
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void handleFiles(e.target.files);
    }
    e.target.value = "";
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files.length > 0) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-4">
      {/* .zwo Import + Live Search Card */}
      <section className="rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-medium text-[#202124] dark:text-[#e8eaed]">
              Workouts &amp; .zwo-Import
            </h2>
            <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
              Importiere Zwift-Workouts (.zwo), durchsuche deine Bibliothek und fahre sie im
              ERG-Modus ab.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".zwo,application/xml,text/xml"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-11 touch-manipulation rounded-full bg-[#141414] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#f26419] active:scale-95 dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c]"
          >
            .zwo-Dateien importieren
          </button>
        </div>

        {/* Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-4 rounded-2xl border border-dashed px-4 py-3 text-center text-xs transition ${
            isDragging
              ? "border-[#f26419] bg-[#fff4ed] text-[#c2410c] dark:border-[#fb923c] dark:bg-[#431407]/40 dark:text-[#fdba74]"
              : "border-[#e5e5e7] bg-[#f7f7f8] text-[#737373] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#9ca3af]"
          }`}
        >
          Eine oder mehrere .zwo-Dateien hierher ziehen oder oben auswählen (lokal in IndexedDB ·
          Standard-Workouts liegen unter <code className="font-mono">workouts/</code>)
        </div>

        {importError && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-[#fad2cf] bg-[#fce8e6] px-3.5 py-2 text-xs font-medium text-[#c5221f] dark:border-[#5c1916] dark:bg-[#3c1412] dark:text-[#f28b82]"
          >
            {importError}
          </p>
        )}

        {batchReport && (
          <div
            className={`mt-3 rounded-xl border px-3.5 py-2 text-xs ${
              batchReport.failedFiles.length > 0
                ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                : "border-[#ceead6] bg-[#e6f4ea] text-[#137333] dark:border-[#1e4620] dark:bg-[#0f3a1e] dark:text-[#81c995]"
            }`}
          >
            <p className="font-medium">
              {batchReport.importedCount} von {batchReport.totalFiles} .zwo-Datei(en) importiert
              {batchReport.failedFiles.length > 0
                ? ` · ${batchReport.failedFiles.length} fehlerhaft`
                : "."}
            </p>
            {batchReport.failedFiles.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {batchReport.failedFiles.map((f) => (
                  <li key={f.filename}>
                    <span className="font-mono">{f.filename}</span>: {f.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Material Search Bar */}
        <div className="relative mt-4">
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5f6368] dark:text-[#9aa0a6]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Workouts suchen (Name, Autor, Tags, Beschreibung)…"
            aria-label="Workouts durchsuchen"
            className="min-h-11 w-full rounded-full border border-[#e5e5e7] bg-[#f7f7f8] py-2 pr-10 pl-10 text-base text-[#141414] outline-none transition placeholder:text-[#737373] focus:border-[#f26419] focus:bg-white sm:text-sm dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:placeholder:text-[#9ca3af] dark:focus:border-[#fb923c] dark:focus:bg-[#17181d]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Suche zurücksetzen"
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-xs text-[#5f6368] hover:bg-[#e8eaed] dark:text-[#9aa0a6] dark:hover:bg-[#2a2b30]"
            >
              ✕
            </button>
          )}
        </div>

        {/* Duration & Zone Filter Chips */}
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Dauer filtern">
            {DURATION_FILTER_OPTIONS.map((opt) => {
              const active = durationFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDurationFilter(opt.id)}
                  className={`min-h-9 touch-manipulation rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "border-[#141414] bg-[#141414] text-white dark:border-[#f4f4f5] dark:bg-[#f4f4f5] dark:text-[#141414]"
                      : "border-[#e5e5e7] bg-[#f7f7f8] text-[#52525b] hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#9ca3af] dark:hover:border-[#fb923c]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Zone filtern">
            {ZONE_FILTER_OPTIONS.map((opt) => {
              const active = zoneFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setZoneFilter(opt.id)}
                  className={`min-h-9 touch-manipulation rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "border-[#f26419] bg-[#f26419] text-white dark:border-[#fb923c] dark:bg-[#fb923c] dark:text-[#141414]"
                      : "border-[#e5e5e7] bg-[#f7f7f8] text-[#52525b] hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#9ca3af] dark:hover:border-[#fb923c]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Workout List */}
      <section className="space-y-2 sm:space-y-3">
        <p className="px-3 text-xs text-[#737373] sm:px-1 dark:text-[#9ca3af]">
          {filteredWorkouts.length} von {resolvedWorkouts.length} Workouts angezeigt
        </p>
        {filteredWorkouts.length === 0 ? (
          <div className="rounded-none border-x-0 border-y border-dashed border-[#dadce0] bg-white p-6 text-center text-sm text-[#5f6368] sm:rounded-2xl sm:border sm:p-8 dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#9aa0a6]">
            Keine Workouts passend zu den gewählten Filtern gefunden.
          </div>
        ) : (
          <div className="grid gap-2 sm:gap-4 md:grid-cols-2">
            {filteredWorkouts.map((workout) => {
              const isSelected = activeWorkoutId === workout.id;
              const peakWatts = Math.max(
                0,
                ...workout.steps.map((s) =>
                  s.fixedPowerWatts !== undefined
                    ? s.fixedPowerWatts
                    : Math.round(Math.max(s.startPowerFactorFtp, s.endPowerFactorFtp) * ftpWatts),
                ),
              );

              return (
                <article
                  key={workout.id}
                  className={`flex flex-col justify-between gap-3 rounded-none border-x-0 border-y bg-white p-3.5 transition sm:rounded-3xl sm:border sm:p-5 sm:shadow-xs dark:bg-[#17181d] ${
                    isSelected
                      ? "border-[#f26419] ring-1 ring-[#f26419] dark:border-[#fb923c] dark:ring-[#fb923c]"
                      : "border-[#e5e5e7] dark:border-[#2a2c35]"
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
                          {workout.name}
                        </h3>
                        <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                          {workout.author} · {formatTotalDuration(workout.totalDurationSeconds)} ·{" "}
                          {workout.steps.length} Blöcke · Peak ~{peakWatts} W
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {workout.ftpTestMethod && (
                          <span className="rounded-full border border-[#feefc3] bg-[#fef7e0] px-2.5 py-0.5 text-[11px] font-medium text-[#b06000] dark:border-[#5f4300] dark:bg-[#2d2410] dark:text-[#fdd663]">
                            FTP-Test
                          </span>
                        )}
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            workout.source === "imported"
                              ? "border-[#d2e3fc] bg-[#e8f0fe] text-[#1967d2] dark:border-[#004a77] dark:bg-[#004a77]/60 dark:text-[#c2e7ff]"
                              : "border-[#dadce0] bg-[#f1f3f4] text-[#5f6368] dark:border-[#3c4043] dark:bg-[#2a2b30] dark:text-[#9aa0a6]"
                          }`}
                        >
                          {workout.source === "imported" ? ".zwo" : "Starter"}
                        </span>
                      </div>
                    </div>

                    <WorkoutMiniPreview workout={workout} />

                    {workout.id === RAMP_TEST_WORKOUT_ID && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 dark:border-[#3c4043] dark:bg-[#121316]">
                        <span className="text-xs font-medium text-[#5f6368] dark:text-[#9aa0a6]">
                          Stufensprung / min:
                        </span>
                        <div
                          role="group"
                          aria-label="Ramp-Test Stufensprung"
                          className="inline-flex overflow-hidden rounded-lg border border-[#dadce0] divide-x divide-[#dadce0] dark:border-[#3c4043] dark:divide-[#3c4043]"
                        >
                          {RAMP_INCREMENT_OPTIONS.map((inc) => {
                            const active = rampIncrement === inc;
                            return (
                              <button
                                key={inc}
                                type="button"
                                onClick={() => setRampIncrement(inc)}
                                className={`min-h-8 touch-manipulation px-2.5 font-mono text-xs font-medium transition ${
                                  active
                                    ? "bg-[#141414] text-white dark:bg-[#f4f4f5] dark:text-[#141414]"
                                    : "bg-white text-[#52525b] hover:bg-[#f2f2f3] dark:bg-[#17181d] dark:text-[#f4f4f5]"
                                }`}
                              >
                                +{inc}W
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {workout.description && (
                      <p className="line-clamp-2 text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                        {workout.description}
                      </p>
                    )}

                    {workout.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {workout.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-[#f1f3f4] px-2.5 py-0.5 text-[11px] font-medium text-[#3c4043] dark:bg-[#2a2b30] dark:text-[#e8eaed]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e8eaed] pt-3 dark:border-[#3c4043]">
                    <button
                      type="button"
                      onClick={() => onSelectWorkout(workout)}
                      className={`min-h-10 touch-manipulation rounded-full px-4 py-2 text-xs font-medium transition active:scale-95 ${
                        isSelected
                          ? "bg-[#f26419] text-white hover:bg-[#d9530f] dark:bg-[#fb923c] dark:text-[#141414]"
                          : "bg-[#141414] text-white hover:bg-[#f26419] dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c]"
                      }`}
                    >
                      {isSelected ? "Im Cockpit aktiv →" : "Im Cockpit laden"}
                    </button>

                    {workout.source === "imported" && (
                      <button
                        type="button"
                        onClick={() => void onDeleteWorkout(workout.id)}
                        className="min-h-10 touch-manipulation rounded-full border border-[#fad2cf] bg-[#fce8e6] px-3.5 py-2 text-xs font-medium text-[#c5221f] transition hover:bg-[#f9dedc] dark:border-[#5c1916] dark:bg-[#3c1412] dark:text-[#f28b82]"
                      >
                        Löschen
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
