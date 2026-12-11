"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Workout } from "../../domain/entities/Workout";
import {
  buildPowerChartSeries,
  buildWorkoutChartProfile,
  evaluateTargetCompliance,
  projectChartPoint,
  projectHeartRateToYPercent,
  projectMinutesToXPercent,
  projectWattToYPercent,
  type PowerChartInputPoint,
} from "../../domain/services/PowerChartSeries";
import {
  calculatePowerZone,
  type PowerZoneInfo,
} from "../../domain/services/PowerZoneCalculator";
import type { InspectedTelemetryPoint } from "../../domain/services/SessionAnalytics";
import type { WorkoutExecutionState } from "../../domain/services/WorkoutEngine";
import type { RecordingState } from "../hooks/useTrainerSession";
import { FREERIDE_ZONE_STYLE, WORKOUT_ZONE_STYLES } from "../styles/workoutZoneStyles";

export interface PowerChartProps {
  readonly samples: readonly PowerChartInputPoint[];
  readonly recordingState: RecordingState;
  readonly ftpWatts: number;
  readonly elapsedSeconds?: number | undefined;
  readonly loadedWorkout?: Workout | null | undefined;
  readonly workoutExecution?: WorkoutExecutionState | null | undefined;
  readonly workoutBiasPercent?: number | undefined;
  readonly workoutSkipOffsetSeconds?: number | undefined;
  readonly hideStatusBadge?: boolean | undefined;
  readonly interactive?: boolean | undefined;
  readonly inspectedPoint?: InspectedTelemetryPoint | null | undefined;
  readonly onSelectTimeMinutes?: ((minutes: number) => void) | undefined;
}

const DEFAULT_SVG_WIDTH = 960;
const SVG_HEIGHT = 250;
const PAD_LEFT = 46;
const PAD_RIGHT_DEFAULT = 12;
const PAD_RIGHT_WITH_HR = 42;
const PAD_TOP = 14;
const PAD_BOTTOM = 28;
const PLOT_HEIGHT = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

function toPlotY(yPercent: number): number {
  return Number((PAD_TOP + (yPercent / 100) * PLOT_HEIGHT).toFixed(2));
}

export function PowerChart(props: PowerChartProps) {
  const {
    samples,
    recordingState,
    ftpWatts,
    elapsedSeconds = 0,
    loadedWorkout = null,
    workoutExecution = null,
    workoutBiasPercent = 100,
    workoutSkipOffsetSeconds = 0,
    hideStatusBadge = false,
    interactive = false,
    inspectedPoint = null,
    onSelectTimeMinutes,
  } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [svgWidth, setSvgWidth] = useState<number>(DEFAULT_SVG_WIDTH);
  const [showHeartRate, setShowHeartRate] = useState<boolean>(true);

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
    return () => {
      observer.disconnect();
    };
  }, []);

  const workoutProfile = useMemo(() => {
    if (!loadedWorkout) {
      return null;
    }
    return buildWorkoutChartProfile(
      loadedWorkout,
      ftpWatts,
      workoutBiasPercent,
      workoutSkipOffsetSeconds,
      elapsedSeconds,
    );
  }, [
    loadedWorkout,
    ftpWatts,
    workoutBiasPercent,
    workoutSkipOffsetSeconds,
    elapsedSeconds,
  ]);

  const series = useMemo(
    () => buildPowerChartSeries(samples, workoutProfile),
    [samples, workoutProfile],
  );

  const hasHeartRateData = series.hrBounds !== null;
  const showHrAxis = showHeartRate && series.hrBounds !== null;
  const padRight = showHrAxis ? PAD_RIGHT_WITH_HR : PAD_RIGHT_DEFAULT;
  const plotWidth = Math.max(120, svgWidth - PAD_LEFT - padRight);
  const toPlotX = (xPercent: number): number =>
    Number((PAD_LEFT + (xPercent / 100) * plotWidth).toFixed(2));

  const actualCoords = useMemo(
    () =>
      series.points.map((pt) => {
        const coord = projectChartPoint(pt, series.bounds);
        return {
          x: Number((PAD_LEFT + (coord.xPercent / 100) * plotWidth).toFixed(2)),
          y: toPlotY(coord.yPercent),
        };
      }),
    [series, plotWidth],
  );

  const actualPolylinePoints = useMemo(
    () => actualCoords.map((c) => `${c.x},${c.y}`).join(" "),
    [actualCoords],
  );

  const hrCoords = useMemo(() => {
    if (!showHrAxis || !series.hrBounds) {
      return [];
    }
    const hrBounds = series.hrBounds;
    return series.points.flatMap((pt) => {
      if (pt.heartRateBpm === undefined) {
        return [];
      }
      const x = Number(
        (PAD_LEFT + (projectMinutesToXPercent(pt.elapsedMinutes, series.bounds) / 100) * plotWidth).toFixed(2),
      );
      const y = toPlotY(projectHeartRateToYPercent(pt.heartRateBpm, hrBounds));
      return [{ x, y }];
    });
  }, [showHrAxis, series, plotWidth]);

  const hrPolylinePoints = useMemo(
    () => (hrCoords.length >= 2 ? hrCoords.map((c) => `${c.x},${c.y}`).join(" ") : ""),
    [hrCoords],
  );

  const latestHrCoord = hrCoords.length > 0 ? (hrCoords[hrCoords.length - 1] ?? null) : null;

  const areaPath = useMemo(() => {
    if (actualCoords.length < 2) {
      return "";
    }
    const first = actualCoords[0]!;
    const last = actualCoords[actualCoords.length - 1]!;
    const baseY = toPlotY(100);
    const lineSegments = actualCoords.map((c) => `L ${c.x} ${c.y}`).join(" ");
    return `M ${first.x} ${baseY} ${lineSegments} L ${last.x} ${baseY} Z`;
  }, [actualCoords]);

  const workoutZoneShapes = useMemo(() => {
    if (!workoutProfile) {
      return [];
    }
    const baseY = toPlotY(100);
    return workoutProfile.blocks.map((block) => {
      const x1 = Number(
        (PAD_LEFT + (projectMinutesToXPercent(block.startMinutes, series.bounds) / 100) * plotWidth).toFixed(2),
      );
      const x2 = Number(
        (PAD_LEFT + (projectMinutesToXPercent(block.endMinutes, series.bounds) / 100) * plotWidth).toFixed(2),
      );
      const y1 = toPlotY(projectWattToYPercent(block.startWatts, series.bounds));
      const y2 = toPlotY(projectWattToYPercent(block.endWatts, series.bounds));
      const widthPx = Math.max(0, x2 - x1);
      const midX = Number(((x1 + x2) / 2).toFixed(2));
      const hasPowerShape = block.startWatts > 0 || block.endWatts > 0;
      const fallbackTopY = Number((baseY - Math.min(32, PLOT_HEIGHT * 0.16)).toFixed(2));
      const shapeY1 = block.isFreeRide && !hasPowerShape ? fallbackTopY : y1;
      const shapeY2 = block.isFreeRide && !hasPowerShape ? fallbackTopY : y2;
      const minTopY = Math.min(shapeY1, shapeY2);
      const blockHeightPx = Math.max(0, baseY - minTopY);
      const pathD =
        widthPx > 0
          ? `M ${x1} ${baseY} L ${x1} ${shapeY1} L ${x2} ${shapeY2} L ${x2} ${baseY} Z`
          : "";

      return {
        block,
        pathD,
        widthPx,
        midX,
        baseY,
        blockHeightPx,
        styles: block.isFreeRide
          ? FREERIDE_ZONE_STYLE
          : WORKOUT_ZONE_STYLES[block.zone.accentToken],
      };
    });
  }, [workoutProfile, series.bounds, plotWidth]);

  const workoutZonesLegend = useMemo(() => {
    if (!workoutProfile) {
      return [];
    }
    const byZone = new Map<PowerZoneInfo["zone"], PowerZoneInfo>();
    for (const block of workoutProfile.blocks) {
      if (!block.isFreeRide && !byZone.has(block.zone.zone)) {
        byZone.set(block.zone.zone, block.zone);
      }
    }
    return Array.from(byZone.values()).sort((a, b) => a.zone - b.zone);
  }, [workoutProfile]);

  const freeRideLegendLabel = useMemo(() => {
    if (!workoutProfile) {
      return null;
    }
    const freeRideBlocks = workoutProfile.blocks.filter((b) => b.isFreeRide);
    if (freeRideBlocks.length === 0) {
      return null;
    }
    return freeRideBlocks.some((b) => b.isFtpTestInterval)
      ? "FTP-Test (ohne ERG)"
      : "Freies Fahren (ohne ERG)";
  }, [workoutProfile]);

  const workoutSegmentOutlines = useMemo(() => {
    if (!workoutProfile) {
      return [];
    }
    return workoutProfile.segments
      .map((seg) =>
        seg.points
          .map((pt) => {
            const x = Number(
              (PAD_LEFT + (projectMinutesToXPercent(pt.elapsedMinutes, series.bounds) / 100) * plotWidth).toFixed(2),
            );
            const y = toPlotY(projectWattToYPercent(pt.watts, series.bounds));
            return `${x},${y}`;
          })
          .join(" "),
      )
      .filter((pts) => pts.length > 0);
  }, [workoutProfile, series.bounds, plotWidth]);

  const manualTargetPolylinePoints = useMemo(() => {
    if (workoutProfile) {
      return "";
    }
    const targetCoords = series.points.flatMap((pt) => {
      if (pt.targetPowerWatts === undefined) {
        return [];
      }
      const x = Number(
        (PAD_LEFT + (projectMinutesToXPercent(pt.elapsedMinutes, series.bounds) / 100) * plotWidth).toFixed(2),
      );
      const y = toPlotY(projectWattToYPercent(pt.targetPowerWatts, series.bounds));
      return [`${x},${y}`];
    });
    return targetCoords.length >= 2 ? targetCoords.join(" ") : "";
  }, [workoutProfile, series, plotWidth]);

  const ftpY =
    ftpWatts > 0 && ftpWatts <= series.bounds.maxWatts
      ? toPlotY(projectWattToYPercent(ftpWatts, series.bounds))
      : null;

  const latestCoord =
    actualCoords.length > 0 ? (actualCoords[actualCoords.length - 1] ?? null) : null;

  const cursorX =
    workoutProfile && recordingState !== "idle"
      ? toPlotX(projectMinutesToXPercent(elapsedSeconds / 60, series.bounds))
      : null;

  const activeTargetWatts =
    workoutExecution && !workoutExecution.isFinished
      ? workoutExecution.targetPowerWatts
      : null;

  const activeTargetZone =
    activeTargetWatts !== null ? calculatePowerZone(activeTargetWatts, ftpWatts) : null;

  const compliance =
    recordingState === "recording" &&
    activeTargetWatts !== null &&
    series.latestPowerWatts !== null
      ? evaluateTargetCompliance(series.latestPowerWatts, activeTargetWatts)
      : null;

  const inspectedCoords = useMemo(() => {
    if (!inspectedPoint) {
      return null;
    }
    const x = Number(
      (
        PAD_LEFT +
        (projectMinutesToXPercent(inspectedPoint.elapsedMinutes, series.bounds) / 100) *
          plotWidth
      ).toFixed(2),
    );
    const powerY =
      inspectedPoint.powerWatts !== null
        ? toPlotY(projectWattToYPercent(inspectedPoint.powerWatts, series.bounds))
        : null;
    const hrY =
      showHrAxis && series.hrBounds && inspectedPoint.heartRateBpm !== null
        ? toPlotY(projectHeartRateToYPercent(inspectedPoint.heartRateBpm, series.hrBounds))
        : null;
    return { x, powerY, hrY };
  }, [inspectedPoint, series.bounds, showHrAxis, series.hrBounds, plotWidth]);

  const handleSvgClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (!interactive || !onSelectTimeMinutes) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const svgX = ((event.clientX - rect.left) / rect.width) * svgWidth;
    const ratio = Math.min(1, Math.max(0, (svgX - PAD_LEFT) / plotWidth));
    onSelectTimeMinutes(ratio * series.bounds.maxMinutes);
  };

  return (
    <section className="px-2 py-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-medium text-[#141414] dark:text-[#f4f4f5]">
            Leistungsgraph (Watt / min)
          </h2>
          {!hideStatusBadge && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                recordingState === "recording"
                  ? "border-[#fed7aa] bg-[#fff4ed] text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]"
                  : recordingState === "paused"
                    ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                    : "border-[#e5e5e7] bg-[#f2f2f3] text-[#737373] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#9ca3af]"
              }`}
            >
              {recordingState === "recording"
                ? "Live"
                : recordingState === "paused"
                  ? "Pausiert"
                  : "Bereit (ab 0 min)"}
            </span>
          )}

          {compliance && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                compliance.status === "on_target"
                  ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] dark:border-[#14532d] dark:bg-[#052e16]/60 dark:text-[#86efac]"
                  : compliance.status === "below"
                    ? "border-[#fed7aa] bg-[#fff4ed] text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]"
                    : "border-[#141414] bg-[#141414] text-white dark:border-[#f4f4f5] dark:bg-[#f4f4f5] dark:text-[#141414]"
              }`}
            >
              {compliance.status === "on_target"
                ? `Im Zielbereich (${compliance.deltaWatts >= 0 ? "+" : ""}${compliance.deltaWatts} W)`
                : compliance.status === "below"
                  ? `Zu niedrig (${compliance.deltaWatts} W)`
                  : `Über Vorgabe (+${compliance.deltaWatts} W)`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#737373] dark:text-[#9ca3af]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#f26419] dark:bg-[#fb923c]" />
            Ist-Watt:{" "}
            <strong className="font-mono font-medium text-[#141414] dark:text-[#f4f4f5]">
              {series.latestPowerWatts !== null ? `${series.latestPowerWatts} W` : "--"}
            </strong>
          </span>

          {hasHeartRateData && (
            <button
              type="button"
              onClick={() => setShowHeartRate((prev) => !prev)}
              aria-pressed={showHeartRate}
              className={`inline-flex min-h-7 touch-manipulation items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
                showHeartRate
                  ? "border-[#fecaca] bg-[#fef2f2] text-[#dc2626] dark:border-[#7f1d1d] dark:bg-[#450a0a]/60 dark:text-[#f87171]"
                  : "border-[#e5e5e7] bg-white text-[#737373] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#9ca3af]"
              }`}
            >
              <span>♥ Puls:</span>
              <strong className="font-mono">
                {series.latestHeartRateBpm !== null ? `${series.latestHeartRateBpm} bpm` : "--"}
              </strong>
            </button>
          )}

          {(workoutProfile || manualTargetPolylinePoints) && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-[#141414] dark:bg-[#d4d4d8]" />
              {workoutProfile ? "Workout-Vorgabe" : "Soll (ERG)"}
              {activeTargetWatts !== null && (
                <strong className="font-mono font-medium text-[#141414] dark:text-[#f4f4f5]">
                  {activeTargetWatts} W{activeTargetZone ? ` (${activeTargetZone.shortLabel})` : ""}
                </strong>
              )}
            </span>
          )}
          {ftpY !== null && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-[#15803d]/60 dark:bg-[#4ade80]/70" />
              FTP ({ftpWatts} W)
            </span>
          )}
        </div>
      </div>

      <div ref={containerRef} className="relative mt-3 w-full">
        <svg
          viewBox={`0 0 ${svgWidth} ${SVG_HEIGHT}`}
          onClick={handleSvgClick}
          className={`block h-56 w-full select-none sm:h-64 ${
            interactive ? "cursor-crosshair" : ""
          }`}
          role="img"
          aria-label={`Live-Leistungsgraph in Watt über die Trainingszeit in Minuten ab 0. Aktuelle Leistung ${series.latestPowerWatts ?? 0} Watt, Durchschnitt ${series.averagePowerWatts} Watt.`}
        >
          {series.yTicksWatts.map((watt) => {
            const y = toPlotY(projectWattToYPercent(watt, series.bounds));
            return (
              <g key={`y-${watt}`}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  className="stroke-[#e5e5e7]/80 dark:stroke-[#2a2c35]"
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

          {/* Right-hand Heart Rate Y-axis labels (Search Console dual-axis style) */}
          {showHrAxis &&
            series.hrBounds &&
            series.hrTicksBpm.map((bpm) => {
              const y = toPlotY(projectHeartRateToYPercent(bpm, series.hrBounds!));
              return (
                <text
                  key={`hr-${bpm}`}
                  x={svgWidth - padRight + 6}
                  y={y + 4}
                  textAnchor="start"
                  className="fill-[#c5221f] font-mono text-[10px] dark:fill-[#f28b82]"
                >
                  {bpm}
                </text>
              );
            })}

          {series.xTicksMinutes.map((minute) => {
            const x = toPlotX(projectMinutesToXPercent(minute, series.bounds));
            return (
              <g key={`x-${minute}`}>
                <line
                  x1={x}
                  y1={PAD_TOP}
                  x2={x}
                  y2={SVG_HEIGHT - PAD_BOTTOM}
                  className="stroke-[#e5e5e7] dark:stroke-[#2a2c35]"
                  strokeWidth={1}
                  strokeDasharray={minute === 0 ? undefined : "3 4"}
                />
                <text
                  x={x}
                  y={SVG_HEIGHT - 8}
                  textAnchor={
                    minute === 0
                      ? "start"
                      : minute === series.bounds.maxMinutes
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

          {/* Zone-colored workout blocks & neutral grey FreeRide/FTP blocks (matching WorkoutLibraryPanel) */}
          {workoutZoneShapes.map((shape) => (
            <g key={shape.block.id}>
              {shape.pathD && (
                <path d={shape.pathD} className={shape.styles.chartFill}>
                  <title>
                    {shape.block.isFreeRide
                      ? `${shape.block.label} · ${
                          shape.block.isFtpTestInterval
                            ? "All-Out / ohne ERG"
                            : "Freies Fahren (ohne ERG)"
                        }${
                          shape.block.startWatts > 0
                            ? ` (~${shape.block.startWatts} W Richtwert)`
                            : ""
                        }`
                      : `${shape.block.label} · ${shape.block.zone.shortLabel} (${shape.block.zone.name})`}
                  </title>
                </path>
              )}
              {shape.widthPx >= 26 && shape.blockHeightPx >= 20 && (
                <text
                  x={shape.midX}
                  y={shape.baseY - 6}
                  textAnchor="middle"
                  className={`font-mono text-[10px] font-semibold ${shape.styles.chartText}`}
                >
                  {shape.block.isFreeRide
                    ? shape.block.isFtpTestInterval
                      ? shape.widthPx >= 56
                        ? "FTP-Test"
                        : "FTP"
                      : "Frei"
                    : shape.block.zone.shortLabel}
                </text>
              )}
            </g>
          ))}

          {ftpY !== null && (
            <line
              x1={PAD_LEFT}
              y1={ftpY}
              x2={svgWidth - padRight}
              y2={ftpY}
              className="stroke-[#137333]/50 dark:stroke-[#81c995]/50"
              strokeWidth={1.5}
              strokeDasharray="6 4"
            />
          )}

          {/* Workout Target Outline */}
          {workoutSegmentOutlines.map((pts, idx) => (
            <polyline
              key={`workout-outline-${idx}`}
              points={pts}
              fill="none"
              className="stroke-[#3c4043]/70 dark:stroke-[#e8eaed]/70"
              strokeWidth={1.75}
              strokeDasharray="5 4"
            />
          ))}

          {manualTargetPolylinePoints && (
            <polyline
              points={manualTargetPolylinePoints}
              fill="none"
              className="stroke-[#141414]/70 dark:stroke-[#d4d4d8]/75"
              strokeWidth={2}
              strokeDasharray="6 4"
            />
          )}

          {cursorX !== null && (
            <line
              x1={cursorX}
              y1={PAD_TOP}
              x2={cursorX}
              y2={SVG_HEIGHT - PAD_BOTTOM}
              className="stroke-[#f26419]/60 dark:stroke-[#fb923c]/65"
              strokeWidth={1.5}
            />
          )}

          {areaPath && !workoutProfile && (
            <path d={areaPath} className="fill-[#f26419]/12 dark:fill-[#fb923c]/16" />
          )}

          {/* Heart Rate Overlay Line (Right Y-Axis) */}
          {hrPolylinePoints && (
            <polyline
              points={hrPolylinePoints}
              fill="none"
              className="stroke-[#dc2626]/85 dark:stroke-[#f87171]/85"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {latestHrCoord && (
            <circle
              cx={latestHrCoord.x}
              cy={latestHrCoord.y}
              r={3.5}
              className="fill-[#dc2626] stroke-white dark:fill-[#f87171] dark:stroke-[#17181d]"
              strokeWidth={1.5}
            />
          )}

          {actualPolylinePoints && (
            <>
              <polyline
                points={actualPolylinePoints}
                fill="none"
                className="stroke-white/85 dark:stroke-[#0e0f12]/85"
                strokeWidth={4.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points={actualPolylinePoints}
                fill="none"
                className="stroke-[#f26419] dark:stroke-[#fb923c]"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {latestCoord && !inspectedCoords && (
            <>
              <circle
                cx={latestCoord.x}
                cy={latestCoord.y}
                r={9}
                className="fill-[#f26419]/20 dark:fill-[#fb923c]/25"
              />
              <circle
                cx={latestCoord.x}
                cy={latestCoord.y}
                r={4.5}
                className="fill-[#f26419] stroke-white dark:fill-[#fb923c] dark:stroke-[#17181d]"
                strokeWidth={2}
              />
            </>
          )}

          {inspectedCoords && (
            <g>
              <line
                x1={inspectedCoords.x}
                y1={PAD_TOP}
                x2={inspectedCoords.x}
                y2={SVG_HEIGHT - PAD_BOTTOM}
                className="stroke-[#141414]/65 dark:stroke-[#f4f4f5]/75"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              {inspectedCoords.powerY !== null && (
                <circle
                  cx={inspectedCoords.x}
                  cy={inspectedCoords.powerY}
                  r={5.5}
                  className="fill-[#f26419] stroke-white dark:fill-[#fb923c] dark:stroke-[#17181d]"
                  strokeWidth={2}
                />
              )}
              {inspectedCoords.hrY !== null && (
                <circle
                  cx={inspectedCoords.x}
                  cy={inspectedCoords.hrY}
                  r={4.5}
                  className="fill-[#dc2626] stroke-white dark:fill-[#f87171] dark:stroke-[#17181d]"
                  strokeWidth={2}
                />
              )}
            </g>
          )}
        </svg>

        {recordingState === "idle" && series.points.length === 0 && !workoutProfile && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            <p className="rounded-2xl border border-[#e5e5e7] bg-white/95 px-4 py-2 text-center text-xs font-medium text-[#737373] shadow-xs dark:border-[#2a2c35] dark:bg-[#1f2128]/95 dark:text-[#9ca3af]">
              Aufzeichnung starten, um den Leistungsgraph ab 0 min live aufzuzeichnen
            </p>
          </div>
        )}
      </div>

      {/* Workout Power Zones Legend */}
      {(workoutZonesLegend.length > 0 || freeRideLegendLabel !== null) && (
        <div
          aria-label="Workout-Leistungszonen"
          className="mt-2.5 flex flex-wrap items-center gap-1.5"
        >
          <span className="mr-1 text-[11px] font-medium text-[#737373] dark:text-[#9ca3af]">
            Workout-Zonen:
          </span>
          {workoutZonesLegend.map((zone) => {
            const styles = WORKOUT_ZONE_STYLES[zone.accentToken];
            return (
              <span
                key={zone.zone}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${styles.badge}`}
              >
                <span className={`h-2 w-2 rounded-full ${styles.dot}`} />
                <span>
                  {zone.shortLabel} {zone.name}
                </span>
              </span>
            );
          })}
          {freeRideLegendLabel !== null && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${FREERIDE_ZONE_STYLE.badge}`}
            >
              <span className={`h-2 w-2 rounded-full ${FREERIDE_ZONE_STYLE.dot}`} />
              <span>{freeRideLegendLabel}</span>
            </span>
          )}
        </div>
      )}

      {/* Screenshot-inspired Orange Insight / Telemetry Footer Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#f26419] px-4 py-2.5 text-xs text-white dark:bg-[#ea580c]">
        <span className="font-medium">
          {loadedWorkout && recordingState === "idle" && series.points.length === 0
            ? `Workout „${loadedWorkout.name}“ geladen — Aufzeichnung starten, um ab 0 min zu folgen`
            : `Trainingsverlauf ab 0 min · Durchschnitt: ${series.averagePowerWatts} W`}
        </span>
        <span className="rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-[11px] font-medium">
          {samples.length} Messpunkte
        </span>
      </div>
    </section>
  );
}
