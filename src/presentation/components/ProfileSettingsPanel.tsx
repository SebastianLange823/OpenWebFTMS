"use client";

import type {
  FtpTestMethod,
  PowerSmoothingSeconds,
  UserProfile,
} from "../../domain/entities/UserProfile";
import type { ThemeMode } from "../hooks/useThemeMode";

export interface ProfileSettingsPanelProps {
  readonly profile: UserProfile;
  readonly themeMode: ThemeMode;
  readonly onChange: (next: UserProfile) => void;
  readonly onChangeTheme: (next: ThemeMode) => void;
}

const SMOOTHING_OPTIONS: readonly PowerSmoothingSeconds[] = [1, 3, 10];
const THEME_OPTIONS: readonly { readonly mode: ThemeMode; readonly label: string }[] = [
  { mode: "light", label: "Hell" },
  { mode: "system", label: "System" },
  { mode: "dark", label: "Dunkel" },
];

const FTP_METHOD_NAMES: Record<FtpTestMethod, string> = {
  twenty_min: "20-Min-Test (× 0,95)",
  ramp: "Ramp-Test (× 0,75)",
  two_by_eight_min: "2×8-Min-Test (× 0,90)",
};

export function ProfileSettingsPanel(props: ProfileSettingsPanelProps) {
  const { profile, themeMode, onChange, onChangeTheme } = props;
  const wattsPerKg =
    profile.weightKg > 0 ? (profile.ftpWatts / profile.weightKg).toFixed(2) : "0.00";
  const ftpHistory = profile.ftpHistory ?? [];

  return (
    <div className="space-y-2 sm:space-y-4">
      {/* Dedicated Athlete Profile Section */}
      <section className="rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e8eaed] pb-4 dark:border-[#3c4043]">
          <div>
            <h2 className="text-lg font-medium text-[#202124] dark:text-[#e8eaed]">
              Athletenprofil
            </h2>
            <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
              Physiologische Basiswerte für Leistungszonen (Z1–Z7) und FTP-Referenzlinie
            </p>
          </div>

          <div className="rounded-xl border border-[#d2e3fc] bg-[#e8f0fe] px-3.5 py-2 text-right dark:border-[#004a77] dark:bg-[#004a77]/50">
            <p className="text-[11px] font-medium text-[#1967d2] dark:text-[#c2e7ff]">
              Leistungsgewicht
            </p>
            <p className="font-mono text-lg font-medium text-[#1967d2] dark:text-[#c2e7ff]">
              {wattsPerKg} W/kg
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#5f6368] dark:text-[#9aa0a6]">
              Functional Threshold Power · FTP (Watt)
            </span>
            <input
              type="number"
              min={50}
              max={600}
              value={profile.ftpWatts}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed) && parsed > 0) {
                  onChange({ ...profile, ftpWatts: Math.round(parsed) });
                }
              }}
              className="min-h-12 rounded-xl border border-[#dadce0] bg-[#f8f9fa] px-3.5 font-mono text-base font-medium text-[#202124] outline-none transition focus:border-[#1a73e8] focus:bg-white dark:border-[#3c4043] dark:bg-[#121316] dark:text-[#e8eaed] dark:focus:border-[#8ab4f8] dark:focus:bg-[#1e1f24]"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#5f6368] dark:text-[#9aa0a6]">
              Körpergewicht (kg)
            </span>
            <input
              type="number"
              min={35}
              max={200}
              step={0.5}
              value={profile.weightKg}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed) && parsed > 0) {
                  onChange({ ...profile, weightKg: parsed });
                }
              }}
              className="min-h-12 rounded-xl border border-[#dadce0] bg-[#f8f9fa] px-3.5 font-mono text-base font-medium text-[#202124] outline-none transition focus:border-[#1a73e8] focus:bg-white dark:border-[#3c4043] dark:bg-[#121316] dark:text-[#e8eaed] dark:focus:border-[#8ab4f8] dark:focus:bg-[#1e1f24]"
            />
          </label>
        </div>
      </section>

      {/* Measured FTP History Section */}
      <section className="rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
        <div>
          <h2 className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
            Gemessene FTP-Historie
          </h2>
          <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
            Erfolgreich abgeschlossene FTP-Tests werden hier automatisch gespeichert.
          </p>
        </div>

        {ftpHistory.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#dadce0] p-5 text-center text-xs text-[#5f6368] dark:border-[#3c4043] dark:text-[#9aa0a6]">
            Noch keine gemessenen FTP-Tests vorhanden. Wähle im Tab „Workouts“ einen der
            eingebauten FTP-Tests (20 Min, Ramp oder 2×8 Min) aus.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[#e8eaed] overflow-hidden rounded-xl border border-[#dadce0] dark:divide-[#3c4043] dark:border-[#3c4043]">
            {ftpHistory.map((entry) => {
              const entryWkg =
                profile.weightKg > 0 ? (entry.ftpWatts / profile.weightKg).toFixed(2) : "0.00";
              const isActiveFtp = profile.ftpWatts === entry.ftpWatts;

              return (
                <li
                  key={entry.id}
                  className="flex flex-col gap-3 bg-[#f8f9fa]/60 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:bg-[#121316]/50"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-medium text-[#1a73e8] dark:text-[#8ab4f8]">
                        {entry.ftpWatts} W
                      </span>
                      <span className="font-mono text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                        ({entryWkg} W/kg)
                      </span>
                      <span className="rounded-full border border-[#dadce0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#3c4043] dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#e8eaed]">
                        {FTP_METHOD_NAMES[entry.method]}
                      </span>
                      {isActiveFtp && (
                        <span className="rounded-full bg-[#e6f4ea] px-2 py-0.5 text-[11px] font-medium text-[#137333] dark:bg-[#0f3a1e] dark:text-[#81c995]">
                          Aktiv
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#5f6368] dark:text-[#9aa0a6]">
                      {new Date(entry.measuredAtIso).toLocaleString("de-DE")} · Referenzleistung:{" "}
                      {entry.referencePowerWatts} W
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {!isActiveFtp && (
                      <button
                        type="button"
                        onClick={() => onChange({ ...profile, ftpWatts: entry.ftpWatts })}
                        className="min-h-9 touch-manipulation rounded-full border border-[#dadce0] bg-white px-3.5 py-1 text-xs font-medium text-[#1a73e8] transition hover:bg-[#e8f0fe] dark:border-[#3c4043] dark:bg-[#1e1f24] dark:text-[#8ab4f8]"
                      >
                        Aktivieren
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...profile,
                          ftpHistory: ftpHistory.filter((h) => h.id !== entry.id),
                        })
                      }
                      className="min-h-9 touch-manipulation rounded-full border border-[#fad2cf] bg-[#fce8e6] px-3.5 py-1 text-xs font-medium text-[#c5221f] transition hover:bg-[#f9dedc] dark:border-[#5c1916] dark:bg-[#3c1412] dark:text-[#f28b82]"
                    >
                      Entfernen
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Telemetry & App Appearance Section */}
      <section className="rounded-none border-x-0 border-y border-[#dadce0] bg-white p-3.5 sm:rounded-2xl sm:border sm:p-5 sm:shadow-xs dark:border-[#3c4043] dark:bg-[#1e1f24]">
        <h2 className="text-base font-medium text-[#202124] dark:text-[#e8eaed]">
          Anzeige &amp; Telemetrie-Einstellungen
        </h2>
        <p className="text-xs text-[#5f6368] dark:text-[#9aa0a6]">
          Alle Einstellungen werden lokal im Browser gespeichert (Local-First)
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#5f6368] dark:text-[#9aa0a6]">
              Watt-Glättung im Cockpit
            </span>
            <div
              role="group"
              aria-label="Watt-Glättung"
              className="inline-flex min-h-11 overflow-hidden rounded-full border border-[#e5e5e7] bg-[#f2f2f3] p-1 dark:border-[#2a2c35] dark:bg-[#1f2128]"
            >
              {SMOOTHING_OPTIONS.map((sec) => {
                const isSelected = profile.powerSmoothingSeconds === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onChange({ ...profile, powerSmoothingSeconds: sec })}
                    className={`flex flex-1 touch-manipulation items-center justify-center gap-1 rounded-full font-mono text-sm font-medium transition ${
                      isSelected
                        ? "bg-[#141414] text-white shadow-xs dark:bg-[#f4f4f5] dark:text-[#141414]"
                        : "text-[#52525b] hover:text-[#141414] dark:text-[#9ca3af] dark:hover:text-[#f4f4f5]"
                    }`}
                  >
                    {isSelected && <span aria-hidden="true">✓</span>}
                    <span>{sec === 1 ? "Live" : `${sec}s`}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#5f6368] dark:text-[#9aa0a6]">
              Farbschema (Material UI Theme)
            </span>
            <div
              role="group"
              aria-label="Farbschema wählen"
              className="inline-flex min-h-11 overflow-hidden rounded-full border border-[#e5e5e7] bg-[#f2f2f3] p-1 dark:border-[#2a2c35] dark:bg-[#1f2128]"
            >
              {THEME_OPTIONS.map((opt) => {
                const isSelected = themeMode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => onChangeTheme(opt.mode)}
                    className={`flex flex-1 touch-manipulation items-center justify-center gap-1 rounded-full text-sm font-medium transition ${
                      isSelected
                        ? "bg-[#141414] text-white shadow-xs dark:bg-[#f4f4f5] dark:text-[#141414]"
                        : "text-[#52525b] hover:text-[#141414] dark:text-[#9ca3af] dark:hover:text-[#f4f4f5]"
                    }`}
                  >
                    {isSelected && <span aria-hidden="true">✓</span>}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
