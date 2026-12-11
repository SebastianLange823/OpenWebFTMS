"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { TrainingSession } from "../../domain/entities/TrainingSession";
import {
  projectMinutesToXPercent,
  projectWattToYPercent,
} from "../../domain/services/PowerChartSeries";
import {
  buildSessionComparison,
  findComparisonAtMinutes,
  type ComparisonInspectedPoint,
} from "../../domain/services/SessionAnalytics";

export interface SessionComparisonViewProps {
  readonly sessionA: TrainingSession;
  readonly sessionB: TrainingSession;
  readonly onBack: () => void;
}

const DEFAULT_SVG_WIDTH = 960;
const SVG_HEIGHT = 250;
const PAD_LEFT = 46;
const PAD_RIGHT = 16;
const PAD_TOP = 14;
const PAD_BOTTOM = 28;
const PLOT_HEIGHT = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

function toPlotY(yPercent: number): number {
  return Number((PAD_TOP + (yPercent / 100) * PLOT_HEIGHT).toFixed(2));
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

function formatSigned(val: number, unit: string): string {
  const sign = val > 0 ? "+" : "";
  return `${sign}${val} ${unit}`;
}

export function SessionComparisonView(props: SessionComparisonViewProps) {
  const { sessionA, sessionB, onBack } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [svgWidth, setSvgWidth] = useState<number>(DEFAULT_SVG_WIDTH);
  const [inspected, setInspected] = useState<ComparisonInspectedPoint | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") {
      return;
    }
    const updateWidth = () => {
      const measured = Math.round(el.getBoundingClientRect().width);
      if (measured >= 200) {
        setSvgWidth(measured);
      }
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const comparison = useMemo(
    () => buildSessionComparison(sessionA, sessionB),
    [sessionA, sessionB],
  );

  const plotWidth = Math.max(120, svgWidth - PAD_LEFT - PAD_RIGHT);

  const polylineA = useMemo(
    () =>
      comparison.seriesA.points
        .map((pt) => {
          const x = Number(
            (
              PAD_LEFT +
              (projectMinutesToXPercent(pt.elapsedMinutes, comparison.sharedBounds) / 100) *
                plotWidth
            ).toFixed(2),
          );
          const y = toPlotY(
            projectWattToYPercent(pt.actualPowerWatts, comparison.sharedBounds),
          );
          return `${x},${y}`;
        })
        .join(" "),
    [comparison.seriesA.points, comparison.sharedBounds, plotWidth],
  );

  const polylineB = useMemo(
    () =>
      comparison.seriesB.points
        .map((pt) => {
          const x = Number(
            (
              PAD_LEFT +
              (projectMinutesToXPercent(pt.elapsedMinutes, comparison.sharedBounds) / 100) *
                plotWidth
            ).toFixed(2),
          );
          const y = toPlotY(
            projectWattToYPercent(pt.actualPowerWatts, comparison.sharedBounds),
          );
          return `${x},${y}`;
        })
        .join(" "),
    [comparison.seriesB.points, comparison.sharedBounds, plotWidth],
  );

  const inspectedVisuals = useMemo(() => {
    if (!inspected) {
      return null;
    }
    const cursorX = Number(
      (
        PAD_LEFT +
        (projectMinutesToXPercent(inspected.targetMinutes, comparison.sharedBounds) / 100) *
          plotWidth
      ).toFixed(2),
    );
    const yA =
      inspected.pointA?.powerWatts !== null && inspected.pointA?.powerWatts !== undefined
        ? toPlotY(
            projectWattToYPercent(inspected.pointA.powerWatts, comparison.sharedBounds),
          )
        : null;
    const yB =
      inspected.pointB?.powerWatts !== null && inspected.pointB?.powerWatts !== undefined
        ? toPlotY(
            projectWattToYPercent(inspected.pointB.powerWatts, comparison.sharedBounds),
          )
        : null;
    return { cursorX, yA, yB };
  }, [inspected, comparison.sharedBounds, plotWidth]);

  const handleSvgClick = (event: React.MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const svgX = ((event.clientX - rect.left) / rect.width) * svgWidth;
    const ratio = Math.min(1, Math.max(0, (svgX - PAD_LEFT) / plotWidth));
    const targetMinutes = ratio * comparison.sharedBounds.maxMinutes;
    setInspected(findComparisonAtMinutes(sessionA, sessionB, targetMinutes));
  };

  const { sessionA: sumA, sessionB: sumB, delta } = comparison;

  const metricRows: readonly {
    readonly label: string;
    readonly valueA: string;
    readonly valueB: string;
    readonly deltaLabel: string;
  }[] = [
    {
      label: "Ø Leistung",
      valueA: `${sumA.averagePowerWatts} W`,
      valueB: `${sumB.averagePowerWatts} W`,
      deltaLabel: formatSigned(delta.averagePowerDeltaWatts, "W"),
    },
    {
      label: "Max Leistung",
      valueA: `${sumA.maxPowerWatts} W`,
      valueB: `${sumB.maxPowerWatts} W`,
      deltaLabel: formatSigned(delta.maxPowerDeltaWatts, "W"),
    },
    {
      label: "Ø Kadenz",
      valueA: `${sumA.averageCadenceRpm} RPM`,
      valueB: `${sumB.averageCadenceRpm} RPM`,
      deltaLabel: formatSigned(delta.averageCadenceDeltaRpm, "RPM"),
    },
    {
      label: "Ø Herzfrequenz",
      valueA: sumA.averageHeartRateBpm !== null ? `${sumA.averageHeartRateBpm} bpm` : "–",
      valueB: sumB.averageHeartRateBpm !== null ? `${sumB.averageHeartRateBpm} bpm` : "–",
      deltaLabel:
        delta.averageHeartRateDeltaBpm !== null
          ? formatSigned(delta.averageHeartRateDeltaBpm, "bpm")
          : "–",
    },
    {
      label: "Dauer",
      valueA: formatDuration(sumA.elapsedSeconds),
      valueB: formatDuration(sumB.elapsedSeconds),
      deltaLabel: formatSigned(delta.durationDeltaSeconds, "s"),
    },
    {
      label: "Distanz",
      valueA: `${(sumA.totalDistanceMeters / 1000).toFixed(2)} km`,
      valueB: `${(sumB.totalDistanceMeters / 1000).toFixed(2)} km`,
      deltaLabel: `${delta.distanceDeltaMeters > 0 ? "+" : ""}${(delta.distanceDeltaMeters / 1000).toFixed(2)} km`,
    },
  ];

  return (
    <div className="space-y-2 sm:space-y-4">
      {/* Header */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-10 touch-manipulation rounded-full border border-[#dadce0] bg-white px-4 py-1.5 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4] dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#e8eaed] dark:hover:bg-[#2a2b30]"
          >
            ← Zurück zur Historie
          </button>
          <div>
            <h2 className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
              Trainingsvergleich (A vs. B)
            </h2>
            <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
              Direkte Gegenüberstellung beider Fahrten inkl. Überlagerung im Leistungsgraphen
            </p>
          </div>
        </div>
      </section>

      {/* Session A vs Session B Legend Header Cards */}
      <div className="grid gap-0 sm:grid-cols-2 sm:gap-3">
        <div className="rounded-none bg-[#f26419] p-3.5 text-white sm:rounded-2xl sm:p-4 sm:shadow-xs dark:bg-[#ea580c]">
          <p className="text-xs font-medium text-white/90">Training A (Orange)</p>
          <p className="mt-1 text-base font-medium">
            {new Date(sumA.startedAtIso).toLocaleString("de-DE")}
          </p>
          <p className="text-xs text-white/85">{sumA.trainerName}</p>
        </div>

        <div className="rounded-none bg-[#141414] p-3.5 text-white sm:rounded-2xl sm:p-4 sm:shadow-xs dark:bg-[#262933]">
          <p className="text-xs font-medium text-white/85">Training B (Monochrom)</p>
          <p className="mt-1 text-base font-medium">
            {new Date(sumB.startedAtIso).toLocaleString("de-DE")}
          </p>
          <p className="text-xs text-white/80">{sumB.trainerName}</p>
        </div>
      </div>

      {/* Comparison Metrics Table */}
      <section className="overflow-hidden rounded-none border-x-0 border-y border-[#e5e5e7] bg-white sm:rounded-3xl sm:border sm:shadow-xs dark:border-[#2a2c35] dark:bg-[#17181d]">
        <div className="grid grid-cols-4 border-b border-[#e5e5e7] bg-[#f7f7f8] px-4 py-2.5 text-xs font-medium text-[#737373] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#9ca3af]">
          <span>Kennzahl</span>
          <span className="text-right text-[#f26419] dark:text-[#fb923c]">Training A</span>
          <span className="text-right text-[#141414] dark:text-[#d4d4d8]">Training B</span>
          <span className="text-right">Delta (A − B)</span>
        </div>
        <ul className="divide-y divide-[#e8eaed] dark:divide-[#3c4043]">
          {metricRows.map((row) => (
            <li
              key={row.label}
              className="grid grid-cols-4 items-center px-4 py-3 text-xs sm:text-sm"
            >
              <span className="font-medium text-[#202124] dark:text-[#e8eaed]">{row.label}</span>
              <span className="text-right font-mono text-[#202124] dark:text-[#e8eaed]">
                {row.valueA}
              </span>
              <span className="text-right font-mono text-[#202124] dark:text-[#e8eaed]">
                {row.valueB}
              </span>
              <span className="text-right font-mono font-medium text-[#5f6368] dark:text-[#9aa0a6]">
                {row.deltaLabel}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Overlaid Comparison Power Chart */}
      <section className="rounded-none border-x-0 border-y border-[#dadce0] bg-white px-2 py-3 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-[#202124] dark:text-[#e8eaed]">
            Vergleichs-Leistungsgraph (Watt / min)
          </h3>
          <div className="flex items-center gap-4 text-xs text-[#737373] dark:text-[#9ca3af]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#f26419] dark:bg-[#fb923c]" />
              Training A
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#141414] dark:bg-[#a1a1aa]" />
              Training B
            </span>
          </div>
        </div>

        <div ref={containerRef} className="relative mt-3 w-full">
          <svg
            viewBox={`0 0 ${svgWidth} ${SVG_HEIGHT}`}
            onClick={handleSvgClick}
            className="block h-56 w-full cursor-crosshair select-none sm:h-64"
            role="img"
            aria-label="Vergleichs-Leistungsgraph beider Trainingseinheiten"
          >
            {comparison.sharedYTicksWatts.map((watt) => {
              const y = toPlotY(projectWattToYPercent(watt, comparison.sharedBounds));
              return (
                <g key={`y-${watt}`}>
                  <line
                    x1={PAD_LEFT}
                    y1={y}
                    x2={svgWidth - PAD_RIGHT}
                    y2={y}
                    className="stroke-[#e8eaed] dark:stroke-[#3c4043]"
                    strokeWidth={1}
                  />
                  <text
                    x={PAD_LEFT - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#5f6368] font-mono text-[11px] dark:fill-[#9aa0a6]"
                  >
                    {watt} W
                  </text>
                </g>
              );
            })}

            {comparison.sharedXTicksMinutes.map((minute) => {
              const x = Number(
                (
                  PAD_LEFT +
                  (projectMinutesToXPercent(minute, comparison.sharedBounds) / 100) * plotWidth
                ).toFixed(2),
              );
              return (
                <g key={`x-${minute}`}>
                  <line
                    x1={x}
                    y1={PAD_TOP}
                    x2={x}
                    y2={SVG_HEIGHT - PAD_BOTTOM}
                    className="stroke-[#f1f3f4] dark:stroke-[#2a2b30]"
                    strokeWidth={1}
                    strokeDasharray={minute === 0 ? undefined : "3 4"}
                  />
                  <text
                    x={x}
                    y={SVG_HEIGHT - 8}
                    textAnchor={
                      minute === 0
                        ? "start"
                        : minute === comparison.sharedBounds.maxMinutes
                          ? "end"
                          : "middle"
                    }
                    className="fill-[#5f6368] font-mono text-[11px] dark:fill-[#9aa0a6]"
                  >
                    {minute} min
                  </text>
                </g>
              );
            })}

            {polylineB && (
              <polyline
                points={polylineB}
                fill="none"
                className="stroke-[#141414]/80 dark:stroke-[#a1a1aa]"
                strokeWidth={2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {polylineA && (
              <polyline
                points={polylineA}
                fill="none"
                className="stroke-[#f26419] dark:stroke-[#fb923c]"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {inspectedVisuals && (
              <g>
                <line
                  x1={inspectedVisuals.cursorX}
                  y1={PAD_TOP}
                  x2={inspectedVisuals.cursorX}
                  y2={SVG_HEIGHT - PAD_BOTTOM}
                  className="stroke-[#141414]/65 dark:stroke-[#f4f4f5]/75"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
                {inspectedVisuals.yB !== null && (
                  <circle
                    cx={inspectedVisuals.cursorX}
                    cy={inspectedVisuals.yB}
                    r={4.5}
                    className="fill-[#141414] stroke-white dark:fill-[#a1a1aa] dark:stroke-[#17181d]"
                    strokeWidth={2}
                  />
                )}
                {inspectedVisuals.yA !== null && (
                  <circle
                    cx={inspectedVisuals.cursorX}
                    cy={inspectedVisuals.yA}
                    r={5}
                    className="fill-[#f26419] stroke-white dark:fill-[#fb923c] dark:stroke-[#17181d]"
                    strokeWidth={2}
                  />
                )}
              </g>
            )}
          </svg>
        </div>

        {/* Synchronized Timestamp Inspection Bar */}
        <div className="mt-3 rounded-xl border border-[#dadce0] bg-[#f8f9fa] px-4 py-3 text-xs dark:border-[#3c4043] dark:bg-[#121316]">
          {inspected ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <span className="rounded-full bg-[#141414] px-3 py-1 font-mono font-medium text-white dark:bg-[#f4f4f5] dark:text-[#141414]">
                  Zeitpunkt: {formatDuration(Math.round(inspected.targetMinutes * 60))}
                </span>
                <span className="font-mono text-[#f26419] dark:text-[#fb923c]">
                  A:{" "}
                  <strong>
                    {inspected.pointA?.powerWatts !== null &&
                    inspected.pointA?.powerWatts !== undefined
                      ? `${inspected.pointA.powerWatts} W`
                      : "beendet"}
                  </strong>
                  {inspected.pointA?.cadenceRpm !== null &&
                    inspected.pointA?.cadenceRpm !== undefined &&
                    ` · ${inspected.pointA.cadenceRpm} RPM`}
                  {inspected.pointA?.heartRateBpm !== null &&
                    inspected.pointA?.heartRateBpm !== undefined &&
                    ` · ${inspected.pointA.heartRateBpm} bpm`}
                </span>
                <span className="font-mono text-[#141414] dark:text-[#d4d4d8]">
                  B:{" "}
                  <strong>
                    {inspected.pointB?.powerWatts !== null &&
                    inspected.pointB?.powerWatts !== undefined
                      ? `${inspected.pointB.powerWatts} W`
                      : "beendet"}
                  </strong>
                  {inspected.pointB?.cadenceRpm !== null &&
                    inspected.pointB?.cadenceRpm !== undefined &&
                    ` · ${inspected.pointB.cadenceRpm} RPM`}
                  {inspected.pointB?.heartRateBpm !== null &&
                    inspected.pointB?.heartRateBpm !== undefined &&
                    ` · ${inspected.pointB.heartRateBpm} bpm`}
                </span>
                {inspected.powerDeltaWatts !== null && (
                  <span className="font-mono font-medium text-[#202124] dark:text-[#e8eaed]">
                    Δ Watt: {formatSigned(inspected.powerDeltaWatts, "W")}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setInspected(null)}
                className="min-h-8 touch-manipulation rounded-full border border-[#dadce0] bg-white px-3 py-1 text-xs font-medium text-[#5f6368] hover:bg-[#f1f3f4] dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#9aa0a6]"
              >
                × Auswahl aufheben
              </button>
            </div>
          ) : (
            <p className="text-[#5f6368] dark:text-[#9aa0a6]">
              Klicke in den Vergleichsgraphen, um beide Fahrten exakt an demselben Zeitpunkt zu
              vergleichen.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
