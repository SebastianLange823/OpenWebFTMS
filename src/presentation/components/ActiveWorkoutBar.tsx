"use client";

import type { WorkoutExecutionState } from "../../domain/services/WorkoutEngine";
import type { RecordingState } from "../hooks/useTrainerSession";

export interface ActiveWorkoutBarProps {
  readonly execution: WorkoutExecutionState;
  readonly recordingState: RecordingState;
  readonly onSkipStep: () => void;
  readonly onAdjustBias: (deltaPercent: number) => void;
  readonly onUnload: () => void;
}

function formatMmSs(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ActiveWorkoutBar(props: ActiveWorkoutBarProps) {
  const { execution, recordingState, onSkipStep, onAdjustBias, onUnload } = props;
  const { workout, activeStep, activeStepIndex, nextStep } = execution;
  const totalSec = Math.max(1, workout.totalDurationSeconds);

  return (
    <section className="rounded-none border-x-0 border-y border-[#fed7aa] bg-white p-3 sm:rounded-3xl sm:border sm:p-5 sm:shadow-xs dark:border-[#7c2d12] dark:bg-[#17181d]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#fff4ed] px-2.5 py-0.5 text-xs font-medium text-[#c2410c] dark:bg-[#431407]/60 dark:text-[#fb923c]">
              {workout.ftpTestMethod ? "FTP-Test" : "Workout · ERG"}
            </span>
            <h2 className="text-base font-medium text-[#141414] dark:text-[#f4f4f5]">
              {workout.name}
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#5f6368] dark:text-[#9aa0a6]">
            {execution.isFinished
              ? "Workout abgeschlossen! Aufzeichnung kann beendet oder frei weitergefahren werden."
              : recordingState === "idle"
                ? "Aufzeichnung im Cockpit starten, um die automatische Intervall-Steuerung zu beginnen."
                : `Block ${activeStepIndex + 1}/${workout.steps.length}: ${activeStep.label}${
                    nextStep ? ` · Danach: ${nextStep.label}` : " · Letzter Block"
                  }`}
          </p>
          {recordingState === "recording" && activeStep.isFtpTestInterval && (
            <p className="mt-1 text-xs font-medium text-[#b06000] dark:text-[#fdd663]">
              {workout.ftpTestMethod === "ramp"
                ? "Stufentest aktiv: Halte durch bis zur Erschöpfung und klicke bei Abbruch auf „Beenden & Speichern“ für die FTP-Auswertung."
                : "All-Out Testblock (keine ERG-Sperre): Widerstand, Steigung oder Gang frei wählen und maximal gleichmäßig fahren."}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onUnload}
          className="min-h-9 touch-manipulation rounded-full border border-[#dadce0] px-3.5 py-1.5 text-xs font-medium text-[#5f6368] transition hover:bg-[#f1f3f4] dark:border-[#3c4043] dark:text-[#9aa0a6] dark:hover:bg-[#2a2b30]"
        >
          Workout entladen
        </button>
      </div>

      {/* Live Step Metrics & Controls */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#e5e5e7] bg-[#f7f7f8] p-3.5 dark:border-[#2a2c35] dark:bg-[#1f2128]">
          <p className="text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
            Aktuelle Vorgabe
          </p>
          <p className="mt-1 font-mono text-2xl font-light text-[#f26419] tabular-nums dark:text-[#fb923c]">
            {execution.targetPowerWatts !== null ? `${execution.targetPowerWatts} W` : "Frei"}
          </p>
          {execution.targetCadenceRpm !== undefined && (
            <p className="font-mono text-xs text-[#737373] dark:text-[#9ca3af]">
              Ziel-Kadenz: {execution.targetCadenceRpm} RPM
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[#e5e5e7] bg-[#f7f7f8] p-3.5 dark:border-[#2a2c35] dark:bg-[#1f2128]">
          <p className="text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
            Block-Countdown · Restzeit
          </p>
          <p className="mt-1 font-mono text-2xl font-light text-[#141414] tabular-nums dark:text-[#f4f4f5]">
            {formatMmSs(execution.stepRemainingSeconds)}{" "}
            <span className="text-sm text-[#737373] dark:text-[#9ca3af]">
              / {formatMmSs(execution.totalRemainingSeconds)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e5e5e7] bg-[#f7f7f8] p-3.5 dark:border-[#2a2c35] dark:bg-[#1f2128]">
          <div>
            <p className="text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
              Intensität (Bias)
            </p>
            <p className="font-mono text-lg font-medium text-[#141414] dark:text-[#f4f4f5]">
              {execution.biasPercent}%
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onAdjustBias(-5)}
              className="min-h-10 min-w-11 touch-manipulation rounded-xl border border-[#e5e5e7] bg-white px-2.5 font-mono text-xs font-medium text-[#141414] hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#f4f4f5] dark:hover:border-[#fb923c]"
            >
              -5%
            </button>
            <button
              type="button"
              onClick={() => onAdjustBias(5)}
              className="min-h-10 min-w-11 touch-manipulation rounded-xl border border-[#e5e5e7] bg-white px-2.5 font-mono text-xs font-medium text-[#141414] hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#f4f4f5] dark:hover:border-[#fb923c]"
            >
              +5%
            </button>
            <button
              type="button"
              disabled={!nextStep || execution.isFinished}
              onClick={onSkipStep}
              className="min-h-10 touch-manipulation rounded-full bg-[#141414] px-3.5 text-xs font-medium text-white transition hover:bg-[#f26419] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c]"
            >
              Skip ⏭
            </button>
          </div>
        </div>
      </div>

      {/* Block Timeline Progress Bar */}
      <svg
        viewBox="0 0 1000 12"
        preserveAspectRatio="none"
        role="img"
        aria-label="Workout-Intervallverlauf"
        className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[#f2f2f3] dark:bg-[#1f2128]"
      >
        {workout.steps
          .reduce<readonly { step: (typeof workout.steps)[number]; rectX: number; rectWidth: number; idx: number }[]>(
            (acc, step, idx) => {
              const prev = acc[acc.length - 1];
              const rectX = prev ? prev.rectX + prev.rectWidth : 0;
              const rectWidth = Math.max(2, (step.durationSeconds / totalSec) * 1000);
              return [...acc, { step, rectX, rectWidth, idx }];
            },
            [],
          )
          .map(({ step, rectX, rectWidth, idx }) => {
            const isCompleted = idx < activeStepIndex || execution.isFinished;
            const isCurrent = idx === activeStepIndex && !execution.isFinished;
            return (
              <rect
                key={step.id}
                x={rectX}
                y={0}
                width={Math.max(1, rectWidth - 2)}
                height={12}
                className={
                  isCurrent
                    ? "fill-[#f26419] dark:fill-[#fb923c]"
                    : isCompleted
                      ? "fill-[#f26419]/35 dark:fill-[#fb923c]/35"
                      : "fill-[#e5e5e7] dark:fill-[#2a2c35]"
                }
              >
                <title>{`${step.label} (${formatMmSs(step.durationSeconds)})`}</title>
              </rect>
            );
          })}
      </svg>
    </section>
  );
}
