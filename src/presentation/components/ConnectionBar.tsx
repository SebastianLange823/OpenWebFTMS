"use client";

import { useState } from "react";
import type { HeartRateStatusSnapshot } from "../../application/ports/HeartRateGateway";
import type { TrainerStatusSnapshot } from "../../application/ports/TrainerGateway";
import type { DeviceInformation } from "../../domain/entities/DeviceInformation";
import type { TrainerFeatures } from "../../domain/entities/TrainerFeatures";

export interface ConnectionBarProps {
  readonly status: TrainerStatusSnapshot;
  readonly hrsStatus: HeartRateStatusSnapshot;
  readonly latestHeartRateBpm: number | null;
  readonly webBluetoothSupported: boolean;
  readonly isCollapsed?: boolean | undefined;
  readonly onToggleCollapsed?: (() => void) | undefined;
  readonly onConnectBle: () => void;
  readonly onConnectMock: () => void;
  readonly onDisconnect: () => void;
  readonly onConnectHrs: () => void;
  readonly onDisconnectHrs: () => void;
}

const STATE_BADGES: Record<TrainerStatusSnapshot["state"], { label: string; className: string }> = {
  disconnected: {
    label: "Getrennt",
    className:
      "border-[#e5e5e7] bg-[#f2f2f3] text-[#737373] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#9ca3af]",
  },
  connecting: {
    label: "Verbinde…",
    className:
      "border-[#fed7aa] bg-[#fff4ed] text-[#c2410c] dark:border-[#7c2d12] dark:bg-[#431407]/50 dark:text-[#fdba74]",
  },
  connected: {
    label: "Verbunden",
    className:
      "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] dark:border-[#14532d] dark:bg-[#052e16]/60 dark:text-[#86efac]",
  },
  reconnecting: {
    label: "Reconnect…",
    className:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
  },
  error: {
    label: "Fehler",
    className:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300",
  },
};

function DeviceInfoPanel({
  info,
  features,
}: {
  readonly info: DeviceInformation | undefined;
  readonly features?: TrainerFeatures | null | undefined;
}) {
  const entries: { readonly label: string; readonly value: string }[] = [
    ...(info?.manufacturerName ? [{ label: "Hersteller", value: info.manufacturerName }] : []),
    ...(info?.modelNumber ? [{ label: "Modell", value: info.modelNumber }] : []),
    ...(info?.firmwareRevision ? [{ label: "Firmware", value: info.firmwareRevision }] : []),
    ...(info?.hardwareRevision ? [{ label: "Hardware", value: info.hardwareRevision }] : []),
    ...(info?.softwareRevision ? [{ label: "Software", value: info.softwareRevision }] : []),
    ...(info?.serialNumber ? [{ label: "Seriennummer", value: info.serialNumber }] : []),
    ...(info?.batteryLevelPercent !== undefined
      ? [{ label: "Akku", value: `${info.batteryLevelPercent} %` }]
      : []),
  ];

  const capabilityLabels: readonly { readonly supported: boolean; readonly label: string }[] =
    features
      ? [
          { supported: features.supportsErgControl, label: "ERG (0x05)" },
          { supported: features.supportsResistanceControl, label: "Widerstand (0x04)" },
          { supported: features.supportsSlopeControl, label: "Steigung (0x11)" },
          { supported: features.supportsPower, label: "Leistung" },
          { supported: features.supportsCadence, label: "Kadenz" },
          { supported: features.supportsSpeed, label: "Geschwindigkeit" },
          { supported: features.supportsDistance, label: "Distanz" },
          { supported: features.supportsHeartRate, label: "Puls" },
        ]
      : [];

  return (
    <div className="mt-3 rounded-2xl border border-[#e5e5e7] bg-[#f7f7f8] p-3 text-xs dark:border-[#2a2c35] dark:bg-[#1f2128]">
      {entries.length > 0 ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {entries.map((entry) => (
            <div key={entry.label}>
              <dt className="text-[11px] text-[#737373] dark:text-[#9ca3af]">{entry.label}</dt>
              <dd className="truncate font-mono font-medium text-[#141414] dark:text-[#f4f4f5]">
                {entry.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-[11px] text-[#737373] dark:text-[#9ca3af]">
          Dieses Gerät stellt keine erweiterten BLE-Geräteinformationen (0x180A / 0x180F) bereit.
        </p>
      )}

      {capabilityLabels.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#e5e5e7] pt-2.5 dark:border-[#2a2c35]">
          {capabilityLabels.map((cap) => (
            <span
              key={cap.label}
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                cap.supported
                  ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] dark:border-[#14532d] dark:bg-[#052e16]/60 dark:text-[#86efac]"
                  : "border-[#e5e5e7] bg-white/60 text-[#a1a1aa] line-through dark:border-[#2a2c35] dark:bg-[#17181d] dark:text-[#52525b]"
              }`}
            >
              {cap.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function ConnectionBar(props: ConnectionBarProps) {
  const {
    status,
    hrsStatus,
    latestHeartRateBpm,
    webBluetoothSupported,
    isCollapsed: controlledCollapsed,
    onToggleCollapsed,
    onConnectBle,
    onConnectMock,
    onDisconnect,
    onConnectHrs,
    onDisconnectHrs,
  } = props;

  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const [showTrainerInfo, setShowTrainerInfo] = useState(false);
  const [showHrsInfo, setShowHrsInfo] = useState(false);
  const isCollapsed = controlledCollapsed ?? internalCollapsed;
  const handleToggleCollapsed = () => {
    if (onToggleCollapsed) {
      onToggleCollapsed();
      return;
    }
    setInternalCollapsed((prev) => !prev);
  };

  const badge = STATE_BADGES[status.state];
  const isConnectedOrActive =
    status.state === "connected" ||
    status.state === "connecting" ||
    status.state === "reconnecting";

  const hrsBadge = STATE_BADGES[hrsStatus.state];
  const isHrsActive =
    hrsStatus.state === "connected" ||
    hrsStatus.state === "connecting" ||
    hrsStatus.state === "reconnecting";

  return (
    <section
      aria-label="Verbundene Geräte"
      className="overflow-hidden rounded-none border-x-0 border-y border-[#e5e5e7] bg-white sm:rounded-3xl sm:border sm:shadow-xs dark:border-[#2a2c35] dark:bg-[#17181d]"
    >
      {/* Always-visible Collapsible Header Bar */}
      <button
        type="button"
        onClick={handleToggleCollapsed}
        aria-expanded={!isCollapsed}
        aria-controls="connected-devices-panel"
        className={`flex min-h-12 w-full touch-manipulation items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-[#f7f7f8] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#f26419] dark:hover:bg-[#1f2128] ${
          isCollapsed ? "" : "border-b border-[#e5e5e7] dark:border-[#2a2c35]"
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-[#141414] dark:text-[#f4f4f5]">
            Verbundene Geräte
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.className}`}
          >
            {status.trainerName ? `${badge.label} · ${status.trainerName}` : badge.label}
          </span>
          {(isHrsActive || hrsStatus.state === "error") && (
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${hrsBadge.className}`}
            >
              ♥{" "}
              {hrsStatus.state === "connected" && latestHeartRateBpm !== null
                ? `${latestHeartRateBpm} bpm`
                : hrsStatus.deviceName ?? hrsBadge.label}
            </span>
          )}
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#e5e5e7] bg-[#f7f7f8] px-3 py-1 text-xs font-medium text-[#141414] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5]">
          <span>{isCollapsed ? "Ausklappen" : "Einklappen"}</span>
          <svg
            viewBox="0 0 24 24"
            className={`h-4 w-4 transition-transform duration-150 ${
              isCollapsed ? "rotate-0" : "rotate-180"
            }`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>

      {!isCollapsed && (
        <div
          id="connected-devices-panel"
          className="divide-y divide-[#e8eaed] dark:divide-[#3c4043]"
        >
          {/* Primary Smart Trainer Row (FTMS 0x1826) */}
          <div className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${badge.className}`}
                >
                  {badge.label}
                </span>
                <div>
                  <p className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
                    {status.trainerName ?? "Kein Trainer gekoppelt"}
                  </p>
                  {status.errorMessage ? (
                    <p className="text-xs text-[#c5221f] dark:text-[#f28b82]">
                      {status.errorMessage}
                    </p>
                  ) : (
                    <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                      {status.isMock
                        ? "Virtueller Hardware-Simulator (FTMS Mock)"
                        : "Bluetooth Low Energy · Fitness Machine Service (0x1826)"}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {status.state === "connected" && (
                  <button
                    type="button"
                    aria-expanded={showTrainerInfo}
                    onClick={() => setShowTrainerInfo((prev) => !prev)}
                    className="min-h-11 touch-manipulation rounded-full border border-[#e5e5e7] bg-[#f7f7f8] px-4 py-2 text-xs font-medium text-[#141414] transition hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:hover:border-[#fb923c]"
                  >
                    {showTrainerInfo ? "Geräteinfo ausblenden" : "Geräteinfo anzeigen"}
                  </button>
                )}
                {!isConnectedOrActive ? (
                  <>
                    <button
                      type="button"
                      disabled={!webBluetoothSupported}
                      onClick={onConnectBle}
                      className="min-h-11 touch-manipulation rounded-full bg-[#141414] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#f26419] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f26419] disabled:cursor-not-allowed disabled:bg-[#f2f2f3] disabled:text-[#a1a1aa] dark:bg-[#f4f4f5] dark:text-[#141414] dark:hover:bg-[#fb923c] dark:disabled:bg-[#262933] dark:disabled:text-[#52525b]"
                    >
                      BLE-Trainer koppeln
                    </button>
                    <button
                      type="button"
                      onClick={onConnectMock}
                      className="min-h-11 touch-manipulation rounded-full border border-[#e5e5e7] bg-[#f7f7f8] px-5 py-2.5 text-sm font-medium text-[#141414] transition hover:border-[#f26419] hover:text-[#f26419] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f26419] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:hover:border-[#fb923c] dark:hover:text-[#fb923c]"
                    >
                      Simulator starten
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="min-h-11 touch-manipulation rounded-full border border-[#fad2cf] bg-[#fce8e6] px-5 py-2.5 text-sm font-medium text-[#c5221f] transition hover:bg-[#f9dedc] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c5221f] dark:border-[#5c1916] dark:bg-[#3c1412] dark:text-[#f28b82] dark:hover:bg-[#4e1a17]"
                  >
                    Trennen
                  </button>
                )}
              </div>
            </div>

            {status.state === "connected" && showTrainerInfo && (
              <DeviceInfoPanel info={status.deviceInfo} features={status.features} />
            )}
          </div>

          {/* Optional Parallel Heart Rate Sensor Row (HRS 0x180D) */}
          <div className="bg-[#f8f9fa]/70 px-4 py-3 dark:bg-[#121316]/40">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${hrsBadge.className}`}
                >
                  {hrsBadge.label}
                </span>
                <div>
                  <p className="text-sm font-medium text-[#202124] dark:text-[#e8eaed]">
                    {hrsStatus.deviceName ?? "Optionaler Herzfrequenz-Sensor (HRS 0x180D)"}
                    {hrsStatus.state === "connected" && latestHeartRateBpm !== null && (
                      <span className="ml-2 font-mono text-xs font-semibold text-[#c5221f] dark:text-[#f28b82]">
                        ♥ {latestHeartRateBpm} bpm
                      </span>
                    )}
                  </p>
                  {hrsStatus.errorMessage ? (
                    <p className="text-xs text-[#c5221f] dark:text-[#f28b82]">
                      {hrsStatus.errorMessage}
                    </p>
                  ) : (
                    <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                      Parallele Kopplung eines BLE-Brustgurts / Pulssensors (hat Vorrang bei
                      Pulsdaten)
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {hrsStatus.state === "connected" && (
                  <button
                    type="button"
                    aria-expanded={showHrsInfo}
                    onClick={() => setShowHrsInfo((prev) => !prev)}
                    className="min-h-10 touch-manipulation rounded-full border border-[#e5e5e7] bg-white px-3.5 py-1.5 text-xs font-medium text-[#141414] transition hover:border-[#f26419] hover:text-[#f26419] dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:hover:border-[#fb923c]"
                  >
                    {showHrsInfo ? "Geräteinfo ausblenden" : "Geräteinfo anzeigen"}
                  </button>
                )}
                {!isHrsActive ? (
                  <button
                    type="button"
                    disabled={!webBluetoothSupported}
                    onClick={onConnectHrs}
                    className="min-h-10 touch-manipulation rounded-full border border-[#dadce0] bg-white px-4 py-1.5 text-xs font-medium text-[#c5221f] transition hover:bg-[#fce8e6] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#f28b82] dark:hover:bg-[#3c1412]"
                  >
                    ♥ Pulsgurt koppeln
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onDisconnectHrs}
                    className="min-h-10 touch-manipulation rounded-full border border-[#fad2cf] bg-[#fce8e6] px-4 py-1.5 text-xs font-medium text-[#c5221f] transition hover:bg-[#f9dedc] dark:border-[#5c1916] dark:bg-[#3c1412] dark:text-[#f28b82]"
                  >
                    Pulsgurt trennen
                  </button>
                )}
              </div>
            </div>

            {hrsStatus.state === "connected" && showHrsInfo && (
              <DeviceInfoPanel info={hrsStatus.deviceInfo} />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
