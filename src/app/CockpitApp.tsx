"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ExporterRegistry } from "../application/ports/Exporter";
import { ExportSessionUseCase } from "../application/use-cases/ExportSessionUseCase";
import type { Workout } from "../domain/entities/Workout";
import { EventBus } from "../domain/services/EventBus";
import { MockTrainerAdapter } from "../infrastructure/ble/MockTrainerAdapter";
import { WebBluetoothFtmsAdapter } from "../infrastructure/ble/WebBluetoothFtmsAdapter";
import { WebBluetoothHrsAdapter } from "../infrastructure/ble/WebBluetoothHrsAdapter";
import {
  detectBrowserSupport,
  type BrowserSupportReport,
} from "../infrastructure/browser/BrowserCompatibility";
import { BrowserBackgroundKeepaliveAdapter } from "../infrastructure/browser/BrowserBackgroundKeepaliveAdapter";
import { BrowserDirectoryExportAdapter } from "../infrastructure/browser/BrowserDirectoryExportAdapter";
import { BrowserWakeLockAdapter } from "../infrastructure/browser/BrowserWakeLockAdapter";
import { CsvExporter } from "../infrastructure/export/CsvExporter";
import { TcxExporter } from "../infrastructure/export/TcxExporter";
import { IndexedDbSessionRepository } from "../infrastructure/persistence/IndexedDbSessionRepository";
import { IndexedDbWorkoutRepository } from "../infrastructure/persistence/IndexedDbWorkoutRepository";
import { ActiveWorkoutBar } from "../presentation/components/ActiveWorkoutBar";
import { AppFooter } from "../presentation/components/AppFooter";
import {
  AppNavigation,
  type AppSection,
} from "../presentation/components/AppNavigation";
import { BrowserSupportBanner } from "../presentation/components/BrowserSupportBanner";
import { CockpitHUD } from "../presentation/components/CockpitHUD";
import { ConnectionBar } from "../presentation/components/ConnectionBar";
import { FtpTestResultBanner } from "../presentation/components/FtpTestResultBanner";
import { GuideView } from "../presentation/components/GuideView";
import { ImpressumView } from "../presentation/components/ImpressumView";
import { PowerChart } from "../presentation/components/PowerChart";
import { ProfileSettingsPanel } from "../presentation/components/ProfileSettingsPanel";
import { SessionHistoryPanel } from "../presentation/components/SessionHistoryPanel";
import { TrainerControls } from "../presentation/components/TrainerControls";
import { WorkoutLibraryPanel } from "../presentation/components/WorkoutLibraryPanel";
import { useThemeMode } from "../presentation/hooks/useThemeMode";
import { useTrainerSession } from "../presentation/hooks/useTrainerSession";

export interface CockpitAppProps {
  readonly bundledWorkouts: readonly Workout[];
}

const SERVER_BROWSER_SUPPORT: BrowserSupportReport = {
  webBluetoothSupported: true,
  wakeLockSupported: true,
  platformHint: "chromium",
  headline: "",
  guidance: "",
};

let cachedClientBrowserSupport: BrowserSupportReport | null = null;
function getClientBrowserSupport(): BrowserSupportReport {
  if (!cachedClientBrowserSupport) {
    cachedClientBrowserSupport = detectBrowserSupport();
  }
  return cachedClientBrowserSupport;
}

const subscribeNoop = () => () => undefined;

export function CockpitApp({ bundledWorkouts }: CockpitAppProps) {
  const container = useMemo(() => {
    const eventBus = new EventBus();
    const bleGateway = new WebBluetoothFtmsAdapter(eventBus);
    const mockGateway = new MockTrainerAdapter(eventBus);
    const hrsGateway = new WebBluetoothHrsAdapter(eventBus);
    const sessionRepository = new IndexedDbSessionRepository();
    const workoutRepository = new IndexedDbWorkoutRepository(bundledWorkouts);
    const wakeLock = new BrowserWakeLockAdapter();
    const backgroundKeepalive = new BrowserBackgroundKeepaliveAdapter();
    const directoryExport = new BrowserDirectoryExportAdapter();

    const exporterRegistry = new ExporterRegistry();
    exporterRegistry.register(new TcxExporter());
    exporterRegistry.register(new CsvExporter());
    const exportSessionUseCase = new ExportSessionUseCase(exporterRegistry);

    return {
      eventBus,
      bleGateway,
      mockGateway,
      hrsGateway,
      sessionRepository,
      workoutRepository,
      exportSessionUseCase,
      directoryExport,
      wakeLock,
      backgroundKeepalive,
      bundledWorkouts,
    };
  }, [bundledWorkouts]);

  const [activeSection, setActiveSection] = useState<AppSection>("training");
  const [isDevicesCollapsed, setIsDevicesCollapsed] = useState(true);
  const browserSupport = useSyncExternalStore(
    subscribeNoop,
    getClientBrowserSupport,
    () => SERVER_BROWSER_SUPPORT,
  );

  const { themeMode, setThemeMode } = useThemeMode();

  useEffect(() => {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    return () => {
      container.wakeLock.dispose();
      container.backgroundKeepalive.dispose();
    };
  }, [container.backgroundKeepalive, container.wakeLock]);

  const session = useTrainerSession(container);
  const isConnected = session.trainerStatus.state === "connected";
  const isRecording = session.recordingState === "recording";

  const cycleQuickTheme = () => {
    const next = themeMode === "dark" ? "light" : "dark";
    setThemeMode(next);
  };

  return (
    <div className="flex min-h-screen flex-col">
      {/* Minimalist Monochrome & Tangerine Top App Bar with Capsule Navigation */}
      <header className="sticky top-0 z-10 border-b border-[#e5e5e7] bg-white/90 backdrop-blur-md dark:border-[#2a2c35] dark:bg-[#17181d]/90">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-0 pt-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex items-center justify-between gap-3 px-3 sm:px-0">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#f26419] text-white shadow-xs">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 17l5-8 4 5 4-6 3 9" />
                </svg>
              </div>
              <div>
                <h1 className="text-xl font-medium tracking-tight text-[#141414] sm:text-2xl dark:text-[#f4f4f5]">
                  OpenWebFTMS
                </h1>
                <p className="text-xs text-[#737373] dark:text-[#9ca3af]">
                  FTMS Cockpit · Offline PWA
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={cycleQuickTheme}
              title={`Theme wechseln (aktuell: ${themeMode})`}
              aria-label="Hell-/Dunkelmodus schnell wechseln"
              className="inline-flex min-h-10 min-w-10 touch-manipulation items-center justify-center rounded-full border border-[#e5e5e7] bg-[#f7f7f8] text-xs font-medium text-[#141414] transition hover:bg-[#eaeaea] sm:hidden dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:hover:bg-[#2a2c35]"
            >
              {themeMode === "dark" ? "☀" : "☾"}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <AppNavigation
              activeSection={activeSection}
              isRecording={isRecording}
              workoutCount={session.workouts.length}
              historyCount={session.sessions.length}
              hasCrashDraft={session.crashDraft !== null}
              onSelectSection={setActiveSection}
            />

            <button
              type="button"
              onClick={cycleQuickTheme}
              title={`Theme wechseln (aktuell: ${themeMode})`}
              aria-label="Hell-/Dunkelmodus schnell wechseln"
              className="hidden min-h-10 touch-manipulation items-center gap-1.5 rounded-full border border-[#e5e5e7] bg-[#f7f7f8] px-3.5 py-2 text-xs font-medium text-[#141414] transition hover:bg-[#eaeaea] sm:inline-flex dark:border-[#2a2c35] dark:bg-[#1f2128] dark:text-[#f4f4f5] dark:hover:bg-[#2a2c35]"
            >
              <span aria-hidden="true">{themeMode === "dark" ? "☀" : "☾"}</span>
              <span>{themeMode === "dark" ? "Hell" : "Dunkel"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-2 px-0 py-0 sm:gap-4 sm:px-6 sm:py-5">
        {activeSection === "training" && (
          <>
            <BrowserSupportBanner
              webBluetoothSupported={browserSupport.webBluetoothSupported}
              headline={browserSupport.headline}
              guidance={browserSupport.guidance}
            />

            {session.crashDraft && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border-x-0 border-y border-[#feefc3] bg-[#fef7e0] px-3 py-2.5 text-xs sm:rounded-2xl sm:border sm:px-4 sm:py-3 dark:border-[#5f4300] dark:bg-[#2d2410]">
                <span className="font-medium text-[#b06000] dark:text-[#fdd663]">
                  Unterbrochene Einheit ({session.crashDraft.samples.length} Messpunkte) wartet in
                  der Historie.
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSection("history")}
                  className="min-h-9 touch-manipulation rounded-full bg-[#b06000] px-3.5 py-1.5 font-medium text-white hover:bg-[#935000] dark:bg-[#fdd663] dark:text-[#2d2410]"
                >
                  Zur Historie →
                </button>
              </div>
            )}

            {session.lastFtpEvaluation && (
              <FtpTestResultBanner
                evaluation={session.lastFtpEvaluation.result}
                autoSaved={session.lastFtpEvaluation.autoSaved}
                onRevert={() => void session.revertLastFtpEvaluation()}
                onDismiss={session.dismissFtpEvaluation}
              />
            )}

            <ConnectionBar
              status={session.trainerStatus}
              hrsStatus={session.hrsStatus}
              latestHeartRateBpm={session.latestHeartRateBpm}
              webBluetoothSupported={browserSupport.webBluetoothSupported}
              isCollapsed={isDevicesCollapsed}
              onToggleCollapsed={() => setIsDevicesCollapsed((prev) => !prev)}
              onConnectBle={() => void session.connectBle()}
              onConnectMock={() => void session.connectMock()}
              onDisconnect={() => void session.disconnect()}
              onConnectHrs={() => void session.connectHrs()}
              onDisconnectHrs={() => void session.disconnectHrs()}
            />

            {session.workoutExecution && (
              <ActiveWorkoutBar
                execution={session.workoutExecution}
                recordingState={session.recordingState}
                onSkipStep={session.skipWorkoutStep}
                onAdjustBias={session.adjustWorkoutBias}
                onUnload={session.unloadWorkout}
              />
            )}

            {/* Combined Bento Cockpit Surface: Airy KPI Tiles + Live Waveform Graph */}
            <div className="overflow-hidden rounded-none border-x-0 border-y border-[#e5e5e7] bg-white sm:rounded-3xl sm:border sm:shadow-xs dark:border-[#2a2c35] dark:bg-[#17181d]">
              <CockpitHUD
                sample={session.latestSample}
                smoothedPowerWatts={session.smoothedPowerWatts}
                elapsedSeconds={session.elapsedSeconds}
                activeDistanceMeters={session.activeDistanceMeters}
                recordingState={session.recordingState}
                isConnected={isConnected}
                wakeLockActive={session.wakeLockActive}
                userProfile={session.userProfile}
                onStartRecording={() => void session.startRecording()}
                onPauseRecording={session.pauseRecording}
                onResumeRecording={() => void session.resumeRecording()}
                onPauseAndSaveRecording={() => void session.pauseAndSaveRecording()}
                onFinishRecording={() => void session.finishRecording()}
              />

              <PowerChart
                samples={session.chartSamples}
                recordingState={session.recordingState}
                ftpWatts={session.userProfile.ftpWatts}
                elapsedSeconds={session.elapsedSeconds}
                loadedWorkout={session.loadedWorkout}
                workoutExecution={session.workoutExecution}
                workoutBiasPercent={session.workoutBiasPercent}
                workoutSkipOffsetSeconds={session.workoutSkipOffsetSeconds}
              />
            </div>

            <TrainerControls
              isConnected={isConnected}
              features={session.trainerStatus.features}
              controlMode={session.controlMode}
              targetPowerWatts={session.targetPowerWatts}
              targetResistance={session.targetResistance}
              targetSlopePercent={session.targetSlopePercent}
              controlError={session.controlError}
              onSelectMode={session.setControlMode}
              onSetErgPower={(w) => void session.setErgPower(w)}
              onSetResistance={(r) => void session.setResistance(r)}
              onSetSlope={(s) => void session.setSlope(s)}
            />
          </>
        )}

        {activeSection === "workouts" && (
          <WorkoutLibraryPanel
            workouts={session.workouts}
            activeWorkoutId={session.loadedWorkout?.id ?? null}
            ftpWatts={session.userProfile.ftpWatts}
            onImportZwoBatch={session.importZwoWorkouts}
            onSelectWorkout={(workout) => {
              session.selectWorkout(workout);
              setActiveSection("training");
            }}
            onDeleteWorkout={session.deleteWorkout}
          />
        )}

        {activeSection === "history" && (
          <SessionHistoryPanel
            sessions={session.sessions}
            crashDraft={session.crashDraft}
            ftpWatts={session.userProfile.ftpWatts}
            supportedFormats={session.supportedExportFormats}
            onExport={session.exportSession}
            onExportAllTcx={session.exportAllSessionsAsTcx}
            onImportTcxFiles={session.importTcxFiles}
            onDelete={(id) => void session.deleteSession(id)}
            onSaveDraft={() => void session.saveRecoveredDraft()}
            onDiscardDraft={() => void session.discardRecoveredDraft()}
            onResumeSession={(target, src) => {
              void session.resumeSessionFromHistory(target, src).then(() => {
                setActiveSection("training");
              });
            }}
          />
        )}

        {activeSection === "profile" && (
          <ProfileSettingsPanel
            profile={session.userProfile}
            themeMode={themeMode}
            onChange={(next) => void session.updateUserProfile(next)}
            onChangeTheme={setThemeMode}
          />
        )}

        {activeSection === "anleitung" && (
          <GuideView onBack={() => setActiveSection("training")} />
        )}

        {activeSection === "impressum" && (
          <ImpressumView onBack={() => setActiveSection("training")} />
        )}
      </main>

      <AppFooter
        isGuideActive={activeSection === "anleitung"}
        isImpressumActive={activeSection === "impressum"}
        onOpenGuide={() => setActiveSection("anleitung")}
        onOpenImpressum={() => setActiveSection("impressum")}
      />
    </div>
  );
}
