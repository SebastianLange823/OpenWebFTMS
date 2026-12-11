"use client";

import type { ControlMode } from "../../domain/entities/TelemetrySample";
import type { TrainerFeatures } from "../../domain/entities/TrainerFeatures";

export interface TrainerControlsProps {
  readonly isConnected: boolean;
  readonly features: TrainerFeatures | null;
  readonly controlMode: ControlMode;
  readonly targetPowerWatts: number;
  readonly targetResistance: number;
  readonly targetSlopePercent: number;
  readonly controlError: string | null;
  readonly onSelectMode: (mode: ControlMode) => void;
  readonly onSetErgPower: (watts: number) => void;
  readonly onSetResistance: (level: number) => void;
  readonly onSetSlope: (gradePercent: number) => void;
}

export function TrainerControls(props: TrainerControlsProps) {
  const {
    isConnected,
    features,
    controlMode,
    targetPowerWatts,
    targetResistance,
    targetSlopePercent,
    controlError,
    onSelectMode,
    onSetErgPower,
    onSetResistance,
    onSetSlope,
  } = props;

  const supportsErg = features?.supportsErgControl ?? true;
  const supportsResistance = features?.supportsResistanceControl ?? false;
  const supportsSlope = features?.supportsSlopeControl ?? false;

  const activeMode: ControlMode =
    (controlMode === "erg" && supportsErg) ||
    (controlMode === "resistance" && supportsResistance) ||
    (controlMode === "slope" && supportsSlope)
      ? controlMode
      : supportsErg
        ? "erg"
        : supportsResistance
          ? "resistance"
          : "slope";

  const modes: readonly { id: ControlMode; label: string; enabled: boolean }[] = [
    { id: "erg", label: "ERG (Watt)", enabled: supportsErg },
    { id: "resistance", label: "Widerstand", enabled: supportsResistance },
    { id: "slope", label: "Steigung (%)", enabled: supportsSlope },
  ];
  const visibleModes = modes.filter((m) => m.enabled);

  return (
    <section className="rounded-none border-x-0 border-y border-[#e5e5e7] bg-white p-3.5 sm:rounded-3xl sm:border sm:p-5 sm:shadow-xs dark:border-[#2a2c35] dark:bg-[#17181d]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#141414] dark:text-[#f4f4f5]">
            Trainer-Steuerung
          </h2>
          <p className="text-xs text-[#737373] dark:text-[#9ca3af]">
            Unterstützte FTMS-Modi werden automatisch anhand von 0x2ACC eingeblendet
          </p>
        </div>

        {/* Capsule Segmented Control */}
        <div
          role="group"
          aria-label="Trainermodus"
          className="inline-flex overflow-hidden rounded-full border border-[#e5e5e7] bg-[#f2f2f3] p-1 dark:border-[#2a2c35] dark:bg-[#1f2128]"
        >
          {visibleModes.map((mode) => {
            const isSelected = activeMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onSelectMode(mode.id)}
                className={`inline-flex min-h-9 touch-manipulation items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  isSelected
                    ? "bg-[#141414] text-white shadow-xs dark:bg-[#f4f4f5] dark:text-[#141414]"
                    : "text-[#52525b] hover:text-[#141414] dark:text-[#9ca3af] dark:hover:text-[#f4f4f5]"
                }`}
              >
                {isSelected && <span aria-hidden="true">✓</span>}
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {controlError && (
        <p className="mt-3 rounded-xl border border-[#fad2cf] bg-[#fce8e6] px-3 py-2 text-xs text-[#c5221f] dark:border-[#5c1916] dark:bg-[#3c1412] dark:text-[#f28b82]">
          {controlError}
        </p>
      )}

      <div className="mt-4">
        {activeMode === "erg" && supportsErg && (
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#e5e5e7] bg-[#f7f7f8] p-4 sm:flex-row dark:border-[#2a2c35] dark:bg-[#1f2128]">
            <div>
              <p className="text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
                Ziel-Leistung (OpCode 0x05)
              </p>
              <p className="font-mono text-4xl font-light tracking-tight text-[#f26419] tabular-nums dark:text-[#fb923c]">
                {targetPowerWatts}{" "}
                <span className="text-lg text-[#737373] dark:text-[#9ca3af]">W</span>
              </p>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[-10, -5, 5, 10].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  disabled={!isConnected}
                  onClick={() => onSetErgPower(targetPowerWatts + delta)}
                  className="min-h-14 min-w-16 touch-manipulation rounded-2xl border border-[#e5e5e7] bg-white px-4 py-3 font-mono text-base font-medium text-[#141414] shadow-2xs transition hover:border-[#f26419] hover:text-[#f26419] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#f4f4f5] dark:hover:border-[#fb923c] dark:hover:text-[#fb923c]"
                >
                  {delta > 0 ? `+${delta}W` : `${delta}W`}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeMode === "resistance" && supportsResistance && (
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#e5e5e7] bg-[#f7f7f8] p-4 sm:flex-row dark:border-[#2a2c35] dark:bg-[#1f2128]">
            <div>
              <p className="text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
                Widerstandsstufe (OpCode 0x04)
              </p>
              <p className="font-mono text-4xl font-light tracking-tight text-[#141414] tabular-nums dark:text-[#f4f4f5]">
                {targetResistance}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!isConnected}
                onClick={() => onSetResistance(targetResistance - 1)}
                className="min-h-14 min-w-24 touch-manipulation rounded-2xl border border-[#e5e5e7] bg-white px-5 py-3 font-mono text-lg font-medium text-[#141414] shadow-2xs transition hover:border-[#f26419] hover:text-[#f26419] active:scale-95 disabled:opacity-40 dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#f4f4f5]"
              >
                -1
              </button>
              <button
                type="button"
                disabled={!isConnected}
                onClick={() => onSetResistance(targetResistance + 1)}
                className="min-h-14 min-w-24 touch-manipulation rounded-2xl border border-[#e5e5e7] bg-white px-5 py-3 font-mono text-lg font-medium text-[#141414] shadow-2xs transition hover:border-[#f26419] hover:text-[#f26419] active:scale-95 disabled:opacity-40 dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#f4f4f5]"
              >
                +1
              </button>
            </div>
          </div>
        )}

        {activeMode === "slope" && supportsSlope && (
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#e5e5e7] bg-[#f7f7f8] p-4 sm:flex-row dark:border-[#2a2c35] dark:bg-[#1f2128]">
            <div>
              <p className="text-xs font-medium text-[#737373] dark:text-[#9ca3af]">
                Steigungssimulation (OpCode 0x11)
              </p>
              <p className="font-mono text-4xl font-light tracking-tight text-[#f26419] tabular-nums dark:text-[#fb923c]">
                {targetSlopePercent.toFixed(1)}{" "}
                <span className="text-lg text-[#737373] dark:text-[#9ca3af]">%</span>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!isConnected}
                onClick={() => onSetSlope(targetSlopePercent - 0.5)}
                className="min-h-14 min-w-24 touch-manipulation rounded-2xl border border-[#e5e5e7] bg-white px-5 py-3 font-mono text-lg font-medium text-[#141414] shadow-2xs transition hover:border-[#f26419] hover:text-[#f26419] active:scale-95 disabled:opacity-40 dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#f4f4f5]"
              >
                -0.5%
              </button>
              <button
                type="button"
                disabled={!isConnected}
                onClick={() => onSetSlope(targetSlopePercent + 0.5)}
                className="min-h-14 min-w-24 touch-manipulation rounded-2xl border border-[#e5e5e7] bg-white px-5 py-3 font-mono text-lg font-medium text-[#141414] shadow-2xs transition hover:border-[#f26419] hover:text-[#f26419] active:scale-95 disabled:opacity-40 dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#f4f4f5]"
              >
                +0.5%
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
