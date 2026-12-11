"use client";

import { useMemo, useState } from "react";
import type { TrainingSession } from "../../domain/entities/TrainingSession";
import { calculatePowerZone } from "../../domain/services/PowerZoneCalculator";
import {
  buildSessionStatistics,
  findNearestSampleAtMinutes,
  type InspectedTelemetryPoint,
} from "../../domain/services/SessionAnalytics";
import { PowerChart } from "./PowerChart";

export interface SessionDetailViewProps {
  readonly session: TrainingSession;
  readonly ftpWatts: number;
  readonly supportedFormats: readonly { readonly formatId: string; readonly label: string }[];
  readonly onBack: () => void;
  readonly onExport: (session: TrainingSession, formatId: string) => void;
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function SessionDetailView(props: SessionDetailViewProps) {
  const { session, ftpWatts, supportedFormats, onBack, onExport } = props;
  const [inspectedPoint, setInspectedPoint] = useState<InspectedTelemetryPoint | null>(null);

  const stats = useMemo(() => buildSessionStatistics(session), [session]);

  const inspectedZone =
    inspectedPoint?.powerWatts !== null && inspectedPoint?.powerWatts !== undefined
      ? calculatePowerZone(inspectedPoint.powerWatts, ftpWatts)
      : null;

  return (
    <div className="space-y-2 sm:space-y-4">
      {/* Header Bar */}
      <section className="flex flex-col gap-3 rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-10 touch-manipulation rounded-full border border-[#dadce0] bg-white px-4 py-1.5 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4] dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#e8eaed] dark:hover:bg-[#2a2b30]"
          >
            ← Zurück zur Historie
          </button>
          <div>
            <h2 className="text-base font-medium text-[#141414] dark:text-[#f4f4f5]">
              Trainingsstatistik ·{" "}
              <span className="text-[#f26419] dark:text-[#fb923c]">{stats.trainerName}</span>
            </h2>
            <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
              {new Date(stats.startedAtIso).toLocaleString("de-DE")} · {session.samples.length}{" "}
              Messpunkte
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {supportedFormats.map((fmt) => (
            <button
              key={fmt.formatId}
              type="button"
              onClick={() => onExport(session, fmt.formatId)}
              className="min-h-10 touch-manipulation rounded-full border border-[#dadce0] bg-white px-4 py-1.5 text-xs font-medium uppercase text-[#1a73e8] transition hover:bg-[#e8f0fe] dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#8ab4f8] dark:hover:bg-[#2a2b30]"
            >
              .{fmt.formatId} Export
            </button>
          ))}
        </div>
      </section>

      {/* Summary Bento KPI Tiles + Interactive Power Chart (Screenshot Screen 3 inspired) */}
      <div className="overflow-hidden rounded-none border-x-0 border-y border-[#e5e5e7] bg-white sm:rounded-3xl sm:border sm:shadow-xs dark:border-[#2a2c35] dark:bg-[#17181d]">
        <div className="grid grid-cols-2 gap-2.5 border-b border-[#e5e5e7] bg-[#f7f7f8] p-3 sm:gap-3 sm:p-4 lg:grid-cols-4 dark:border-[#2a2c35] dark:bg-[#0e0f12]/50">
          <div className="rounded-2xl border border-[#e5e5e7] bg-white p-4 dark:border-[#2a2c35] dark:bg-[#1f2128]">
            <p className="text-xs font-medium text-[#737373] dark:text-[#9ca3af]">Ø Leistung</p>
            <p className="mt-2 font-mono text-3xl font-light text-[#141414] tabular-nums sm:text-4xl dark:text-[#f4f4f5]">
              {stats.averagePowerWatts}{" "}
              <span className="text-base font-normal text-[#737373] dark:text-[#9ca3af]">W</span>
            </p>
            <p className="mt-1 font-mono text-xs font-medium text-[#f26419] dark:text-[#fb923c]">
              Max {stats.maxPowerWatts} W
            </p>
          </div>

          <div className="rounded-2xl border border-[#e5e5e7] bg-white p-4 dark:border-[#2a2c35] dark:bg-[#1f2128]">
            <p className="text-xs font-medium text-[#737373] dark:text-[#9ca3af]">Ø Kadenz</p>
            <p className="mt-2 font-mono text-3xl font-light text-[#141414] tabular-nums sm:text-4xl dark:text-[#f4f4f5]">
              {stats.averageCadenceRpm}{" "}
              <span className="text-base font-normal text-[#737373] dark:text-[#9ca3af]">RPM</span>
            </p>
            <p className="mt-1 text-xs text-[#737373] dark:text-[#9ca3af]">
              Durchschnittliche Trittfrequenz
            </p>
          </div>

          <div className="rounded-2xl border border-[#e5e5e7] bg-white p-4 dark:border-[#2a2c35] dark:bg-[#1f2128]">
            <p className="text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
              Ø Herzfrequenz
            </p>
            <p className="mt-2 font-mono text-3xl font-light text-[#f26419] tabular-nums sm:text-4xl dark:text-[#fb923c]">
              {stats.averageHeartRateBpm ?? "–"}
              {stats.averageHeartRateBpm !== null && (
                <span className="ml-1 text-base font-normal text-[#737373] dark:text-[#9ca3af]">
                  bpm
                </span>
              )}
            </p>
            <p className="mt-1 font-mono text-xs text-[#737373] dark:text-[#9ca3af]">
              {stats.maxHeartRateBpm !== null ? `Max ${stats.maxHeartRateBpm} bpm` : "Kein Puls"}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e5e5e7] bg-white p-4 dark:border-[#2a2c35] dark:bg-[#1f2128]">
            <p className="text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
              Dauer &amp; Distanz
            </p>
            <p className="mt-2 font-mono text-3xl font-light text-[#141414] tabular-nums sm:text-4xl dark:text-[#f4f4f5]">
              {formatDuration(stats.elapsedSeconds)}
            </p>
            <p className="mt-1 font-mono text-xs text-[#737373] dark:text-[#9ca3af]">
              {(stats.totalDistanceMeters / 1000).toFixed(2)} km
            </p>
          </div>
        </div>

        <PowerChart
          samples={stats.chartInputs}
          recordingState="idle"
          ftpWatts={ftpWatts}
          hideStatusBadge
          interactive
          inspectedPoint={inspectedPoint}
          onSelectTimeMinutes={(targetMinutes) => {
            const found = findNearestSampleAtMinutes(
              session.samples,
              targetMinutes,
              session.startedAtIso,
            );
            setInspectedPoint(found);
          }}
        />

        {/* Timestamp Inspection Panel */}
        <div className="border-t border-[#e5e5e7] bg-[#f7f7f8] px-4 py-3.5 sm:px-5 dark:border-[#2a2c35] dark:bg-[#1f2128]/70">
          {inspectedPoint ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="rounded-full bg-[#141414] px-3 py-1 font-mono font-medium text-white dark:bg-[#f4f4f5] dark:text-[#141414]">
                  Zeit: {formatDuration(inspectedPoint.elapsedSeconds)}
                </span>
                <span className="font-mono text-[#202124] dark:text-[#e8eaed]">
                  Leistung:{" "}
                  <strong>
                    {inspectedPoint.powerWatts !== null ? `${inspectedPoint.powerWatts} W` : "–"}
                  </strong>
                  {inspectedZone ? ` (${inspectedZone.shortLabel})` : ""}
                </span>
                <span className="font-mono text-[#202124] dark:text-[#e8eaed]">
                  Kadenz:{" "}
                  <strong>
                    {inspectedPoint.cadenceRpm !== null
                      ? `${inspectedPoint.cadenceRpm} RPM`
                      : "–"}
                  </strong>
                </span>
                <span className="font-mono text-[#c5221f] dark:text-[#f28b82]">
                  Puls:{" "}
                  <strong>
                    {inspectedPoint.heartRateBpm !== null
                      ? `${inspectedPoint.heartRateBpm} bpm`
                      : "–"}
                  </strong>
                </span>
                <span className="font-mono text-[#5f6368] dark:text-[#9aa0a6]">
                  Tempo:{" "}
                  {inspectedPoint.speedKmh !== null ? `${inspectedPoint.speedKmh} km/h` : "–"} ·
                  Distanz:{" "}
                  {inspectedPoint.distanceMeters !== null
                    ? `${(inspectedPoint.distanceMeters / 1000).toFixed(2)} km`
                    : "–"}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setInspectedPoint(null)}
                className="min-h-8 touch-manipulation rounded-full border border-[#dadce0] bg-white px-3 py-1 text-xs font-medium text-[#5f6368] hover:bg-[#f1f3f4] dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#9aa0a6]"
              >
                × Auswahl aufheben
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
              Tipp: Klicke oder tippe auf einen beliebigen Zeitpunkt im Leistungsgraphen, um die
              Leistungs-, Kadenz- und Herzfrequenzdaten für diesen Moment anzuzeigen.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
