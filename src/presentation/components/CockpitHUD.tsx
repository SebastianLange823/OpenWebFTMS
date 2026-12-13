"use client";

import type { TelemetrySample } from "../../domain/entities/TelemetrySample";
import type { UserProfile } from "../../domain/entities/UserProfile";
import { calculatePowerZone } from "../../domain/services/PowerZoneCalculator";
import type { RecordingState } from "../hooks/useTrainerSession";

export interface CockpitHUDProps {
  readonly sample: TelemetrySample | null;
  readonly smoothedPowerWatts: number;
  readonly elapsedSeconds: number;
  readonly activeDistanceMeters: number;
  readonly recordingState: RecordingState;
  readonly isConnected: boolean;
  readonly wakeLockActive: boolean;
  readonly userProfile: UserProfile;
  readonly onStartRecording: () => void;
  readonly onPauseRecording: () => void;
  readonly onResumeRecording: () => void;
  readonly onPauseAndSaveRecording: () => void;
  readonly onFinishRecording: () => void;
}

const ZONE_STYLE_MAP = {
  slate:
    "border-[#e5e5e7] bg-[#f2f2f3] text-[#52525b] dark:border-[#2a2c35] dark:bg-[#262933] dark:text-[#d4d4d8]",
  sky: "border-[#fed7aa]/70 bg-[#fff4ed] text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]",
  emerald:
    "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] dark:border-[#14532d] dark:bg-[#052e16]/60 dark:text-[#86efac]",
  amber:
    "border-[#fed7aa] bg-[#fff7ed] text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/60 dark:text-[#fdba74]",
  orange:
    "border-[#f26419] bg-[#f26419] text-white dark:border-[#ea580c] dark:bg-[#ea580c] dark:text-white",
  rose: "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] dark:border-[#7f1d1d] dark:bg-[#450a0a]/60 dark:text-[#fca5a5]",
  fuchsia:
    "border-[#f5d0fe] bg-[#fdf4ff] text-[#a21caf] dark:border-[#701a75] dark:bg-[#4a044e]/60 dark:text-[#f0abfc]",
} as const;

const KPI_TILE_CLASS =
  "flex min-h-[86px] flex-col justify-between rounded-2xl border border-[#e5e5e7] bg-white p-3 shadow-2xs sm:min-h-[104px] sm:p-4 dark:border-[#2a2c35] dark:bg-[#1f2128]";

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CockpitHUD(props: CockpitHUDProps) {
  const {
    sample,
    smoothedPowerWatts,
    elapsedSeconds,
    activeDistanceMeters,
    recordingState,
    isConnected,
    wakeLockActive,
    userProfile,
    onStartRecording,
    onPauseRecording,
    onResumeRecording,
    onPauseAndSaveRecording,
    onFinishRecording,
  } = props;

  const isActiveSession = recordingState !== "idle";
  const zone = calculatePowerZone(smoothedPowerWatts, userProfile.ftpWatts);
  const zoneStyle = ZONE_STYLE_MAP[zone.accentToken];
  const distanceKm = isActiveSession ? (activeDistanceMeters / 1000).toFixed(2) : "0.00";
  const displayedSeconds = isActiveSession ? elapsedSeconds : 0;

  return (
    <section>
      {/* Equal-sized 6-tile Bento Telemetry Grid (2x3 mobile, 3x2 tablet, 6x1 desktop) */}
      <div className="grid grid-cols-2 gap-2.5 border-b border-[#e5e5e7] bg-[#f7f7f8] p-3 sm:grid-cols-3 sm:gap-3 sm:p-4 lg:grid-cols-6 dark:border-[#2a2c35] dark:bg-[#0e0f12]/50">
        {/* 1. Leistung */}
        <div className={KPI_TILE_CLASS}>
          <div className="flex min-h-5 items-center justify-between gap-1.5">
            <p className="truncate text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
              Leistung (
              {userProfile.powerSmoothingSeconds === 1
                ? "Live"
                : `${userProfile.powerSmoothingSeconds}s`}
              )
            </p>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#fff4ed] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#f26419] dark:bg-[#431407]/60 dark:text-[#fb923c]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#f26419] dark:bg-[#fb923c]" />
              {zone.shortLabel}
            </span>
          </div>
          <p className="mt-1.5 flex items-baseline gap-1 font-mono text-3xl font-light tracking-tight text-[#141414] tabular-nums sm:text-4xl dark:text-[#f4f4f5]">
            <span>
              {sample?.powerWatts !== undefined ? smoothedPowerWatts : isActiveSession ? 0 : "--"}
            </span>
            <span className="text-xs font-normal text-[#737373] sm:text-sm dark:text-[#9ca3af]">
              W
            </span>
          </p>
        </div>

        {/* 2. Trittfrequenz */}
        <div className={KPI_TILE_CLASS}>
          <div className="flex min-h-5 items-center justify-between gap-1.5">
            <p className="truncate text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
              Trittfrequenz
            </p>
          </div>
          <p className="mt-1.5 flex items-baseline gap-1 font-mono text-3xl font-light tracking-tight text-[#141414] tabular-nums sm:text-4xl dark:text-[#f4f4f5]">
            <span>{sample?.cadenceRpm ?? (isActiveSession ? 0 : "--")}</span>
            <span className="text-xs font-normal text-[#737373] sm:text-sm dark:text-[#9ca3af]">
              RPM
            </span>
          </p>
        </div>

        {/* 3. Tempo */}
        <div className={KPI_TILE_CLASS}>
          <div className="flex min-h-5 items-center justify-between gap-1.5">
            <p className="truncate text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
              Tempo
            </p>
          </div>
          <p className="mt-1.5 flex items-baseline gap-1 font-mono text-3xl font-light tracking-tight text-[#141414] tabular-nums sm:text-4xl dark:text-[#f4f4f5]">
            <span>
              {sample?.speedKmh !== undefined
                ? sample.speedKmh.toFixed(1)
                : isActiveSession
                  ? "0.0"
                  : "--"}
            </span>
            <span className="text-xs font-normal text-[#737373] sm:text-sm dark:text-[#9ca3af]">
              km/h
            </span>
          </p>
        </div>

        {/* 4. Distanz */}
        <div className={KPI_TILE_CLASS}>
          <div className="flex min-h-5 items-center justify-between gap-1.5">
            <p className="truncate text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
              Distanz
            </p>
          </div>
          <p className="mt-1.5 flex items-baseline gap-1 font-mono text-3xl font-light tracking-tight text-[#141414] tabular-nums sm:text-4xl dark:text-[#f4f4f5]">
            <span>{distanceKm}</span>
            <span className="text-xs font-normal text-[#737373] sm:text-sm dark:text-[#9ca3af]">
              km
            </span>
          </p>
        </div>

        {/* 5. Puls */}
        <div className={KPI_TILE_CLASS}>
          <div className="flex min-h-5 items-center justify-between gap-1.5">
            <p className="truncate text-xs font-medium text-[#737373] dark:text-[#9ca3af]">Puls</p>
            {sample?.heartRateBpm !== undefined && (
              <span
                aria-hidden="true"
                className="font-mono text-xs font-semibold text-[#f26419] dark:text-[#fb923c]"
              >
                ♥
              </span>
            )}
          </div>
          <p className="mt-1.5 flex items-baseline gap-1 font-mono text-3xl font-light tracking-tight text-[#141414] tabular-nums sm:text-4xl dark:text-[#f4f4f5]">
            <span>{sample?.heartRateBpm ?? (isActiveSession ? 0 : "--")}</span>
            <span className="text-xs font-normal text-[#737373] sm:text-sm dark:text-[#9ca3af]">
              bpm
            </span>
          </p>
        </div>

        {/* 6. Trainingszeit */}
        <div className={KPI_TILE_CLASS}>
          <div className="flex min-h-5 items-center justify-between gap-1.5">
            <p className="truncate text-xs font-medium text-[#737373] dark:text-[#9ca3af]">Zeit</p>
            <span
              aria-hidden="true"
              className={`inline-flex h-5 shrink-0 items-center justify-center rounded-full border px-1.5 font-mono text-[10px] font-semibold transition ${
                recordingState === "recording"
                  ? "border-[#f26419] bg-[#fff4ed] text-[#f26419] dark:border-[#fb923c] dark:bg-[#431407]/50 dark:text-[#fb923c]"
                  : recordingState === "paused"
                    ? "border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                    : "border-[#e5e5e7] bg-[#f7f7f8] text-[#737373] dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#9ca3af]"
              }`}
            >
              {recordingState === "recording" ? "REC" : recordingState === "paused" ? "II" : "00"}
            </span>
          </div>
          <p
            className={`mt-1.5 font-mono font-light tracking-tight text-[#141414] tabular-nums dark:text-[#f4f4f5] ${
              displayedSeconds >= 3600 ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl"
            }`}
          >
            {formatDuration(displayedSeconds)}
          </p>
        </div>
      </div>

      {/* Tidy Single-Row Action & Zone Insight Bar */}
      <div className="border-b border-[#e5e5e7] px-3 py-2.5 sm:px-5 sm:py-3 dark:border-[#2a2c35]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={`truncate rounded-full border px-2.5 py-1 text-xs font-medium ${zoneStyle}`}
            >
              {zone.shortLabel} · {zone.name}
            </span>
            {wakeLockActive && (
              <span className="hidden rounded-full border border-[#fed7aa] bg-[#fff4ed] px-2.5 py-1 text-xs font-medium text-[#c2410c] sm:inline-flex dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]">
                Wake Lock aktiv
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {recordingState === "idle" && (
              <button
                type="button"
                disabled={!isConnected}
                onClick={onStartRecording}
                aria-label="Aufzeichnung starten"
                title="Aufzeichnung starten"
                className="inline-flex min-h-11 touch-manipulation items-center gap-2 rounded-full bg-[#141414] px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-[#f26419] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f26419] disabled:cursor-not-allowed disabled:bg-[#f2f2f3] disabled:text-[#a1a1aa] sm:px-5 dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c] dark:hover:text-[#141414] dark:disabled:bg-[#262933] dark:disabled:text-[#52525b]"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 fill-current"
                  aria-hidden="true"
                >
                  <polygon points="6 4 20 12 6 20 6 4" />
                </svg>
                <span className="sm:hidden">Start</span>
                <span className="hidden sm:inline">Aufzeichnung starten</span>
              </button>
            )}

            {recordingState === "recording" && (
              <>
                <button
                  type="button"
                  onClick={onPauseRecording}
                  aria-label="Pause"
                  title="Pause"
                  className="inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full border border-[#e5e5e7] bg-white text-[#141414] transition hover:bg-[#f2f2f3] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f26419] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:hover:bg-[#2a2c35]"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                    <rect x="6" y="4" width="4" height="16" rx="1" />
                    <rect x="14" y="4" width="4" height="16" rx="1" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={onPauseAndSaveRecording}
                  aria-label="Später fortsetzen"
                  title="Später fortsetzen"
                  className="inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full border border-[#fed7aa] bg-[#fff4ed] text-[#c2410c] transition hover:bg-[#ffedd5] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f26419] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={onFinishRecording}
                  aria-label="Beenden und Speichern"
                  title="Beenden und Speichern"
                  className="inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full bg-[#f26419] text-white shadow-xs transition hover:bg-[#d9530f] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f26419] dark:bg-[#fb923c] dark:text-[#141414] dark:hover:bg-[#fdba74]"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                </button>
              </>
            )}

            {recordingState === "paused" && (
              <>
                <button
                  type="button"
                  disabled={!isConnected}
                  onClick={onResumeRecording}
                  aria-label="Fortsetzen"
                  title="Fortsetzen"
                  className="inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full bg-[#141414] text-white shadow-xs transition hover:bg-[#f26419] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f26419] disabled:cursor-not-allowed disabled:bg-[#f2f2f3] disabled:text-[#a1a1aa] dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c] dark:disabled:bg-[#262933] dark:disabled:text-[#52525b]"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                    <polygon points="7 4 20 12 7 20 7 4" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={onPauseAndSaveRecording}
                  aria-label="Später fortsetzen"
                  title="Später fortsetzen"
                  className="inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full border border-[#fed7aa] bg-[#fff4ed] text-[#c2410c] transition hover:bg-[#ffedd5] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f26419] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={onFinishRecording}
                  aria-label="Beenden und Speichern"
                  title="Beenden und Speichern"
                  className="inline-flex h-11 w-11 touch-manipulation items-center justify-center rounded-full bg-[#f26419] text-white shadow-xs transition hover:bg-[#d9530f] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f26419] dark:bg-[#fb923c] dark:text-[#141414] dark:hover:bg-[#fdba74]"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                </button>
              </>
            )}
          </div>
        </div>

        {recordingState === "paused" && !isConnected && (
          <p className="mt-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-center text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
            Trainer oben verbinden, um die pausierte Einheit fortzusetzen
          </p>
        )}
      </div>
    </section>
  );
}
