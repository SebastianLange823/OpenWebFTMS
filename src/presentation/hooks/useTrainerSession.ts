"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DirectoryExportPort } from "../../application/ports/DirectoryExportPort";
import type { BackgroundKeepalivePort } from "../../application/ports/BackgroundKeepalivePort";
import type {
  HeartRateGateway,
  HeartRateStatusSnapshot,
} from "../../application/ports/HeartRateGateway";
import type { SessionRepository } from "../../application/ports/SessionRepository";
import type {
  TrainerGateway,
  TrainerStatusSnapshot,
} from "../../application/ports/TrainerGateway";
import type { WakeLockPort } from "../../application/ports/WakeLockPort";
import type { WorkoutRepository } from "../../application/ports/WorkoutRepository";
import type { ExportSessionUseCase } from "../../application/use-cases/ExportSessionUseCase";
import {
  ImportTcxSessionsUseCase,
  type TcxBatchImportReport,
  type TcxImportFileInput,
} from "../../application/use-cases/ImportTcxSessionsUseCase";
import { RecordSessionUseCase, type WorkoutContextSnapshot } from "../../application/use-cases/RecordSessionUseCase";
import type { ControlMode, TelemetrySample } from "../../domain/entities/TelemetrySample";
import type { TrainingSession } from "../../domain/entities/TrainingSession";
import {
  DEFAULT_USER_PROFILE,
  recordMeasuredFtpInProfile,
  type FtpMeasurement,
  type UserProfile,
} from "../../domain/entities/UserProfile";
import type { Workout } from "../../domain/entities/Workout";
import { parseZwoWorkout } from "../../domain/protocols/zwo/zwoParser";
import type { EventBus } from "../../domain/services/EventBus";
import {
  evaluateFtpTest,
  type FtpTestEvaluationResult,
} from "../../domain/services/FtpTestCalculator";
import { MetricsSmoother } from "../../domain/services/MetricsSmoother";
import type { PowerChartInputPoint } from "../../domain/services/PowerChartSeries";
import {
  clampWorkoutBiasPercent,
  computeStepStartOffsetSeconds,
  evaluateWorkoutAtElapsed,
  type WorkoutExecutionState,
} from "../../domain/services/WorkoutEngine";

export type RecordingState = "idle" | "recording" | "paused";

export interface FtpTestEvaluationBannerState {
  readonly result: FtpTestEvaluationResult;
  readonly autoSaved: boolean;
  readonly previousProfileSnapshot: UserProfile;
}

export interface WorkoutBatchImportFailure {
  readonly filename: string;
  readonly reason: string;
}

export interface WorkoutBatchImportReport {
  readonly totalFiles: number;
  readonly importedCount: number;
  readonly failedFiles: readonly WorkoutBatchImportFailure[];
}

export interface BulkExportResult {
  readonly mode: "directory" | "downloads" | "cancelled";
  readonly exportedCount: number;
}

export interface UseTrainerSessionDependencies {
  readonly bleGateway: TrainerGateway;
  readonly mockGateway: TrainerGateway;
  readonly hrsGateway: HeartRateGateway;
  readonly sessionRepository: SessionRepository;
  readonly workoutRepository: WorkoutRepository;
  readonly exportSessionUseCase: ExportSessionUseCase;
  readonly directoryExport: DirectoryExportPort;
  readonly wakeLock: WakeLockPort;
  readonly backgroundKeepalive: BackgroundKeepalivePort;
  readonly eventBus: EventBus;
  readonly bundledWorkouts?: readonly Workout[] | undefined;
}

const INITIAL_STATUS: TrainerStatusSnapshot = {
  state: "disconnected",
  trainerName: null,
  isMock: false,
  features: null,
};

const INITIAL_HRS_STATUS: HeartRateStatusSnapshot = {
  state: "disconnected",
  deviceName: null,
};

function buildWorkoutContextSnapshot(
  workout: Workout | null,
  skipOffsetSeconds: number,
  biasPercent: number,
): WorkoutContextSnapshot {
  if (!workout) {
    return {};
  }
  return {
    workoutId: workout.id,
    workoutName: workout.name,
    workoutTotalDurationSeconds: workout.totalDurationSeconds,
    workoutSkipOffsetSeconds: skipOffsetSeconds,
    workoutBiasPercent: biasPercent,
  };
}

function samplesToChartInputs(
  samples: readonly TelemetrySample[],
  startedAtIso: string,
): readonly PowerChartInputPoint[] {
  const startedAtMs = Date.parse(startedAtIso);
  const points: PowerChartInputPoint[] = [];
  for (const s of samples) {
    if (s.powerWatts === undefined) {
      continue;
    }
    const elapsedSec =
      s.elapsedSeconds ??
      (Number.isFinite(startedAtMs)
        ? Math.max(0, Math.round((s.timestampMs - startedAtMs) / 1000))
        : 0);
    points.push({
      elapsedSeconds: elapsedSec,
      actualPowerWatts: s.powerWatts,
      ...(s.heartRateBpm !== undefined ? { heartRateBpm: s.heartRateBpm } : {}),
    });
  }
  return points;
}

const HRS_FRESHNESS_TIMEOUT_MS = 5000;

function triggerBrowserDownload(filename: string, mimeType: string, content: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function useTrainerSession(deps: UseTrainerSessionDependencies) {
  const {
    bleGateway,
    mockGateway,
    hrsGateway,
    sessionRepository,
    workoutRepository,
    exportSessionUseCase,
    directoryExport,
    wakeLock,
    backgroundKeepalive,
    eventBus,
  } = deps;

  const [activeGateway, setActiveGateway] = useState<TrainerGateway | null>(null);
  const [trainerStatus, setTrainerStatus] = useState<TrainerStatusSnapshot>(INITIAL_STATUS);
  const [hrsStatus, setHrsStatus] = useState<HeartRateStatusSnapshot>(INITIAL_HRS_STATUS);
  const [latestHeartRateBpm, setLatestHeartRateBpm] = useState<number | null>(null);
  const [latestSample, setLatestSample] = useState<TelemetrySample | null>(null);
  const [smoothedPowerWatts, setSmoothedPowerWatts] = useState<number>(0);
  const [recordingState, setRecordingState] = useState<RecordingState>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [activeDistanceMeters, setActiveDistanceMeters] = useState<number>(0);
  const [chartSamples, setChartSamples] = useState<readonly PowerChartInputPoint[]>([]);

  const [controlMode, setControlMode] = useState<ControlMode>("erg");
  const [targetPowerWatts, setTargetPowerWatts] = useState<number>(180);
  const [targetResistance, setTargetResistance] = useState<number>(5);
  const [targetSlopePercent, setTargetSlopePercent] = useState<number>(0);

  const [userProfile, setUserProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const [sessions, setSessions] = useState<readonly TrainingSession[]>([]);
  const [workouts, setWorkouts] = useState<readonly Workout[]>(deps.bundledWorkouts ?? []);
  const [loadedWorkout, setLoadedWorkout] = useState<Workout | null>(null);
  const [workoutBiasPercent, setWorkoutBiasPercent] = useState<number>(100);
  const [workoutSkipOffsetSeconds, setWorkoutSkipOffsetSeconds] = useState<number>(0);
  const [lastFtpEvaluation, setLastFtpEvaluation] =
    useState<FtpTestEvaluationBannerState | null>(null);
  const [crashDraft, setCrashDraft] = useState<TrainingSession | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);
  const [controlError, setControlError] = useState<string | null>(null);

  const smootherRef = useRef<MetricsSmoother>(new MetricsSmoother());
  const lastSentWorkoutWattsRef = useRef<number | null>(null);
  const ftpTestSamplesRef = useRef<TelemetrySample[]>([]);
  const latestHrsSampleRef = useRef<{ timestampMs: number; heartRateBpm: number } | null>(null);
  const workoutSkipOffsetRef = useRef<number>(workoutSkipOffsetSeconds);
  const recordUseCase = useMemo(
    () => new RecordSessionUseCase(sessionRepository, eventBus),
    [sessionRepository, eventBus],
  );
  const importTcxUseCase = useMemo(
    () => new ImportTcxSessionsUseCase(sessionRepository),
    [sessionRepository],
  );
  const userProfileRef = useRef<UserProfile>(userProfile);
  const controlModeRef = useRef<ControlMode>(controlMode);
  const targetPowerWattsRef = useRef<number>(targetPowerWatts);
  const workoutsRef = useRef<readonly Workout[]>(workouts);
  const pauseRecordingRef = useRef<() => void>(() => undefined);
  const resumeRecordingRef = useRef<() => Promise<void>>(() => Promise.resolve());

  useEffect(() => {
    workoutSkipOffsetRef.current = workoutSkipOffsetSeconds;
    userProfileRef.current = userProfile;
    controlModeRef.current = controlMode;
    targetPowerWattsRef.current = targetPowerWatts;
    workoutsRef.current = workouts;
    recordUseCase.setWorkoutContext(
      buildWorkoutContextSnapshot(loadedWorkout, workoutSkipOffsetSeconds, workoutBiasPercent),
    );
  }, [
    workoutSkipOffsetSeconds,
    userProfile,
    controlMode,
    targetPowerWatts,
    workouts,
    loadedWorkout,
    workoutBiasPercent,
    recordUseCase,
  ]);

  const refreshHistory = useCallback(async () => {
    const [loadedSessions, loadedDraft, loadedProfile, loadedWorkouts] = await Promise.all([
      sessionRepository.listSessions(),
      sessionRepository.loadCrashRecoveryDraft(),
      sessionRepository.loadUserProfile(),
      workoutRepository.listWorkouts(),
    ]);
    setSessions(loadedSessions);
    setCrashDraft(loadedDraft);
    setUserProfile(loadedProfile);
    setWorkouts(loadedWorkouts);
  }, [sessionRepository, workoutRepository]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      sessionRepository.listSessions(),
      sessionRepository.loadCrashRecoveryDraft(),
      sessionRepository.loadUserProfile(),
      workoutRepository.listWorkouts(),
    ]).then(([loadedSessions, loadedDraft, loadedProfile, loadedWorkouts]) => {
      if (!active) {
        return;
      }
      setSessions(loadedSessions);
      setCrashDraft(loadedDraft);
      setUserProfile(loadedProfile);
      setWorkouts(loadedWorkouts);
    });
    return () => {
      active = false;
    };
  }, [sessionRepository, workoutRepository]);

  useEffect(() => {
    const unsubHrsStatus = hrsGateway.subscribeStatus((status) => {
      setHrsStatus(status);
      if (status.state === "disconnected") {
        latestHrsSampleRef.current = null;
        setLatestHeartRateBpm(null);
      }
    });

    const unsubHrsData = hrsGateway.subscribeHeartRate((hrSample) => {
      latestHrsSampleRef.current = {
        timestampMs: hrSample.timestampMs,
        heartRateBpm: hrSample.heartRateBpm,
      };
      setLatestHeartRateBpm(hrSample.heartRateBpm);
      setLatestSample((prev) =>
        prev
          ? { ...prev, heartRateBpm: hrSample.heartRateBpm }
          : { timestampMs: hrSample.timestampMs, heartRateBpm: hrSample.heartRateBpm },
      );
    });

    return () => {
      unsubHrsStatus();
      unsubHrsData();
    };
  }, [hrsGateway]);

  useEffect(() => {
    if (!activeGateway) {
      return;
    }

    const unsubStatus = activeGateway.subscribeStatus((status) => {
      setTrainerStatus(status);
      if (status.features) {
        if (status.features.supportsErgControl) {
          setControlMode((prev) => prev);
        } else if (status.features.supportsResistanceControl) {
          setControlMode("resistance");
        } else if (status.features.supportsSlopeControl) {
          setControlMode("slope");
        }
      }
    });

    const unsubTelemetry = activeGateway.subscribeTelemetry((sample) => {
      const externalHr = latestHrsSampleRef.current;
      const hasFreshExternalHr =
        externalHr !== null && sample.timestampMs - externalHr.timestampMs <= HRS_FRESHNESS_TIMEOUT_MS;
      const effectiveHr = hasFreshExternalHr ? externalHr.heartRateBpm : sample.heartRateBpm;
      const mergedSample: TelemetrySample =
        effectiveHr !== undefined ? { ...sample, heartRateBpm: effectiveHr } : sample;

      setLatestSample(mergedSample);
      if (effectiveHr !== undefined) {
        setLatestHeartRateBpm(effectiveHr);
      }
      if (mergedSample.powerWatts !== undefined) {
        const smoothed = smootherRef.current.pushPower(
          mergedSample.timestampMs,
          mergedSample.powerWatts,
          userProfileRef.current.powerSmoothingSeconds,
        );
        setSmoothedPowerWatts(smoothed);
      }
      void recordUseCase.recordSample(mergedSample).then((normalizedSample) => {
        if (!normalizedSample) {
          return;
        }
        const activeSeconds = normalizedSample.elapsedSeconds ?? 0;
        setElapsedSeconds(activeSeconds);
        if (normalizedSample.distanceMeters !== undefined) {
          setActiveDistanceMeters(normalizedSample.distanceMeters);
        }
        ftpTestSamplesRef.current.push({
          ...normalizedSample,
          elapsedSeconds: activeSeconds + workoutSkipOffsetRef.current,
        });
        if (normalizedSample.powerWatts !== undefined) {
          const point: PowerChartInputPoint = {
            elapsedSeconds: activeSeconds,
            actualPowerWatts: normalizedSample.powerWatts,
            ...(controlModeRef.current === "erg"
              ? { targetPowerWatts: targetPowerWattsRef.current }
              : {}),
            ...(normalizedSample.heartRateBpm !== undefined
              ? { heartRateBpm: normalizedSample.heartRateBpm }
              : {}),
          };
          setChartSamples((prev) => [...prev, point]);
        }
      });
    });

    return () => {
      unsubStatus();
      unsubTelemetry();
    };
  }, [activeGateway, recordUseCase]);

  const connectWithGateway = useCallback(
    async (gateway: TrainerGateway) => {
      if (activeGateway && activeGateway !== gateway) {
        await activeGateway.disconnect();
      }
      smootherRef.current.reset();
      setLatestSample(null);
      setSmoothedPowerWatts(0);
      setControlError(null);
      setActiveGateway(gateway);
      await gateway.connect();
    },
    [activeGateway],
  );

  const connectBle = useCallback(async () => {
    await connectWithGateway(bleGateway);
  }, [bleGateway, connectWithGateway]);

  const connectMock = useCallback(async () => {
    await connectWithGateway(mockGateway);
  }, [mockGateway, connectWithGateway]);

  const disconnect = useCallback(async () => {
    if (activeGateway) {
      await activeGateway.disconnect();
    }
    setActiveGateway(null);
    setTrainerStatus(INITIAL_STATUS);
    setLatestSample(null);
    setSmoothedPowerWatts(0);
    setActiveDistanceMeters(0);
    setControlError(null);
  }, [activeGateway]);

  const startRecording = useCallback(async () => {
    const trainerName = trainerStatus.trainerName ?? "FTMS Trainer";
    const keepalivePromise = backgroundKeepalive.start(
      {
        title: loadedWorkout ? `OpenWebFTMS · ${loadedWorkout.name}` : "OpenWebFTMS · Training aktiv",
        artist: trainerName,
      },
      {
        onPauseRequested: () => pauseRecordingRef.current(),
        onResumeRequested: () => {
          void resumeRecordingRef.current();
        },
      },
    );

    recordUseCase.start(
      trainerName,
      Date.now(),
      buildWorkoutContextSnapshot(loadedWorkout, 0, workoutBiasPercent),
    );
    smootherRef.current.reset();
    latestHrsSampleRef.current = null;
    setLatestSample(null);
    setLatestHeartRateBpm(null);
    setSmoothedPowerWatts(0);
    setRecordingState("recording");
    setElapsedSeconds(0);
    setActiveDistanceMeters(0);
    setWorkoutSkipOffsetSeconds(0);
    lastSentWorkoutWattsRef.current = null;
    ftpTestSamplesRef.current = [];
    setLastFtpEvaluation(null);
    setChartSamples([]);

    if (activeGateway?.resetSessionMetrics) {
      void activeGateway.resetSessionMetrics().catch(() => undefined);
    }

    const [, wakeOk] = await Promise.all([keepalivePromise, wakeLock.acquire()]);
    setWakeLockActive(wakeOk);
  }, [
    activeGateway,
    backgroundKeepalive,
    loadedWorkout,
    recordUseCase,
    trainerStatus.trainerName,
    wakeLock,
    workoutBiasPercent,
  ]);

  const pauseRecording = useCallback(() => {
    recordUseCase.pause();
    setRecordingState("paused");
    backgroundKeepalive.setPaused(true);
    void recordUseCase.flushCrashRecoveryDraft();
  }, [backgroundKeepalive, recordUseCase]);

  const resumeRecording = useCallback(async () => {
    const trainerName = trainerStatus.trainerName ?? "FTMS Trainer";
    const keepalivePromise = backgroundKeepalive.start(
      {
        title: loadedWorkout ? `OpenWebFTMS · ${loadedWorkout.name}` : "OpenWebFTMS · Training aktiv",
        artist: trainerName,
      },
      {
        onPauseRequested: () => pauseRecordingRef.current(),
        onResumeRequested: () => {
          void resumeRecordingRef.current();
        },
      },
    );

    recordUseCase.resume();
    setRecordingState("recording");

    const [, wakeOk] = await Promise.all([keepalivePromise, wakeLock.acquire()]);
    setWakeLockActive(wakeOk);
  }, [backgroundKeepalive, loadedWorkout, recordUseCase, trainerStatus.trainerName, wakeLock]);

  const pauseAndSaveRecording = useCallback(async () => {
    await recordUseCase.pauseAndSave();
    setRecordingState("idle");
    setElapsedSeconds(0);
    setActiveDistanceMeters(0);
    setWorkoutSkipOffsetSeconds(0);
    lastSentWorkoutWattsRef.current = null;
    ftpTestSamplesRef.current = [];
    setChartSamples([]);
    await Promise.all([wakeLock.release(), backgroundKeepalive.stop()]);
    setWakeLockActive(false);
    await refreshHistory();
  }, [backgroundKeepalive, recordUseCase, refreshHistory, wakeLock]);

  const finishRecording = useCallback(async () => {
    await recordUseCase.finish();

    if (loadedWorkout?.ftpTestMethod) {
      const previousSnapshot = userProfileRef.current;
      const evalResult = evaluateFtpTest(
        loadedWorkout,
        ftpTestSamplesRef.current,
        previousSnapshot.ftpWatts,
      );
      if (evalResult) {
        if (evalResult.isValid) {
          const measurement: FtpMeasurement = {
            id: `ftp-${Date.now()}`,
            measuredAtIso: new Date().toISOString(),
            method: evalResult.method,
            referencePowerWatts: evalResult.referencePowerWatts,
            ftpWatts: evalResult.estimatedFtpWatts,
          };
          const updatedProfile = recordMeasuredFtpInProfile(previousSnapshot, measurement);
          await sessionRepository.saveUserProfile(updatedProfile);
          setUserProfile(updatedProfile);
          setLastFtpEvaluation({
            result: evalResult,
            autoSaved: true,
            previousProfileSnapshot: previousSnapshot,
          });
        } else {
          setLastFtpEvaluation({
            result: evalResult,
            autoSaved: false,
            previousProfileSnapshot: previousSnapshot,
          });
        }
      }
    }

    setRecordingState("idle");
    setElapsedSeconds(0);
    setActiveDistanceMeters(0);
    setWorkoutSkipOffsetSeconds(0);
    lastSentWorkoutWattsRef.current = null;
    ftpTestSamplesRef.current = [];
    setChartSamples([]);
    await Promise.all([wakeLock.release(), backgroundKeepalive.stop()]);
    setWakeLockActive(false);
    await refreshHistory();
  }, [
    backgroundKeepalive,
    loadedWorkout,
    recordUseCase,
    refreshHistory,
    sessionRepository,
    wakeLock,
  ]);

  const saveRecoveredDraft = useCallback(async () => {
    if (!crashDraft) {
      return;
    }
    const pausedEntry: TrainingSession = {
      ...crashDraft,
      status: "paused",
    };
    await sessionRepository.saveSession(pausedEntry);
    await sessionRepository.clearCrashRecoveryDraft();
    await refreshHistory();
  }, [crashDraft, refreshHistory, sessionRepository]);

  const discardRecoveredDraft = useCallback(async () => {
    await sessionRepository.clearCrashRecoveryDraft();
    await refreshHistory();
  }, [refreshHistory, sessionRepository]);

  const resumeSessionFromHistory = useCallback(
    async (targetSession: TrainingSession, source: "draft" | "history") => {
      if (recordUseCase.getCurrentSnapshot() !== null) {
        await recordUseCase.pauseAndSave();
        await Promise.all([wakeLock.release(), backgroundKeepalive.stop()]);
        setWakeLockActive(false);
      }

      recordUseCase.restoreFromDraft(targetSession);
      setRecordingState("paused");
      setElapsedSeconds(targetSession.elapsedSeconds);
      setActiveDistanceMeters(targetSession.totalDistanceMeters);
      setChartSamples(samplesToChartInputs(targetSession.samples, targetSession.startedAtIso));
      ftpTestSamplesRef.current = [...targetSession.samples];
      setLatestSample(targetSession.samples[targetSession.samples.length - 1] ?? null);
      lastSentWorkoutWattsRef.current = null;
      setLastFtpEvaluation(null);

      if (targetSession.workoutId) {
        const matched = workoutsRef.current.find((w) => w.id === targetSession.workoutId) ?? null;
        setLoadedWorkout(matched);
        setWorkoutSkipOffsetSeconds(targetSession.workoutSkipOffsetSeconds ?? 0);
        setWorkoutBiasPercent(targetSession.workoutBiasPercent ?? 100);
      } else {
        setLoadedWorkout(null);
        setWorkoutSkipOffsetSeconds(0);
        setWorkoutBiasPercent(100);
      }

      if (source === "draft") {
        setCrashDraft(null);
      }
      await refreshHistory();
      if (source === "draft") {
        setCrashDraft(null);
      }
    },
    [backgroundKeepalive, recordUseCase, refreshHistory, wakeLock],
  );

  const setErgPower = useCallback(
    async (watts: number) => {
      const clamped = Math.max(0, Math.min(2000, Math.round(watts)));
      setTargetPowerWatts(clamped);
      setControlMode("erg");
      const erg = activeGateway?.getErgControl();
      if (!erg) {
        return;
      }
      try {
        setControlError(null);
        await erg.setTargetPower(clamped);
      } catch (err) {
        setControlError(err instanceof Error ? err.message : "Failed to set target power");
      }
    },
    [activeGateway],
  );

  const setResistance = useCallback(
    async (level: number) => {
      const clamped = Math.max(0, Math.min(25, Number(level.toFixed(1))));
      setTargetResistance(clamped);
      setControlMode("resistance");
      const res = activeGateway?.getResistanceControl();
      if (!res) {
        return;
      }
      try {
        setControlError(null);
        await res.setTargetResistance(clamped);
      } catch (err) {
        setControlError(err instanceof Error ? err.message : "Failed to set resistance");
      }
    },
    [activeGateway],
  );

  const setSlope = useCallback(
    async (gradePercent: number) => {
      const clamped = Math.max(-20, Math.min(25, Number(gradePercent.toFixed(1))));
      setTargetSlopePercent(clamped);
      setControlMode("slope");
      const slope = activeGateway?.getSlopeControl();
      if (!slope) {
        return;
      }
      try {
        setControlError(null);
        await slope.setSimulationParameters({
          windSpeedMetersPerSecond: 0,
          gradePercent: clamped,
          rollingResistanceCoefficient: 0.004,
          windResistanceCoefficient: 0.51,
        });
      } catch (err) {
        setControlError(err instanceof Error ? err.message : "Failed to set slope");
      }
    },
    [activeGateway],
  );

  const updateUserProfile = useCallback(
    async (next: UserProfile) => {
      setUserProfile(next);
      await sessionRepository.saveUserProfile(next);
    },
    [sessionRepository],
  );

  const exportSession = useCallback(
    (session: TrainingSession, formatId: string) => {
      const file = exportSessionUseCase.execute(session, formatId);
      triggerBrowserDownload(file.filename, file.mimeType, file.content);
    },
    [exportSessionUseCase],
  );

  const exportAllSessionsAsTcx = useCallback(
    async (
      onProgress?: (completed: number, total: number) => void,
    ): Promise<BulkExportResult> => {
      if (sessions.length === 0) {
        return { mode: "downloads", exportedCount: 0 };
      }

      const files = exportSessionUseCase.executeBatch(sessions, "tcx");
      if (directoryExport.isDirectoryExportSupported()) {
        try {
          const outcome = await directoryExport.exportFilesToDirectory(files, onProgress);
          if (outcome === "cancelled") {
            return { mode: "cancelled", exportedCount: 0 };
          }
          return { mode: "directory", exportedCount: files.length };
        } catch {
          // Fall back to staggered browser downloads if directory access fails at runtime
        }
      }

      for (let i = 0; i < files.length; i += 1) {
        const file = files[i]!;
        triggerBrowserDownload(file.filename, file.mimeType, file.content);
        onProgress?.(i + 1, files.length);
        if (i < files.length - 1) {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, 200);
          });
        }
      }

      return { mode: "downloads", exportedCount: files.length };
    },
    [directoryExport, exportSessionUseCase, sessions],
  );

  const importTcxFiles = useCallback(
    async (inputs: readonly TcxImportFileInput[]): Promise<TcxBatchImportReport> => {
      const report = await importTcxUseCase.execute(inputs);
      if (report.importedCount > 0) {
        await refreshHistory();
      }
      return report;
    },
    [importTcxUseCase, refreshHistory],
  );

  const deleteSession = useCallback(
    async (sessionId: string) => {
      await sessionRepository.deleteSession(sessionId);
      await refreshHistory();
    },
    [refreshHistory, sessionRepository],
  );

  const importZwoWorkouts = useCallback(
    async (
      inputs: readonly { readonly filename: string; readonly content: string }[],
    ): Promise<WorkoutBatchImportReport> => {
      let importedCount = 0;
      const failedFiles: WorkoutBatchImportFailure[] = [];

      for (const input of inputs) {
        try {
          const parsed = parseZwoWorkout(input.content, { fallbackName: input.filename });
          await workoutRepository.saveWorkout(parsed);
          importedCount += 1;
        } catch (err) {
          failedFiles.push({
            filename: input.filename,
            reason:
              err instanceof Error
                ? err.message
                : "Die .zwo-Datei konnte nicht eingelesen werden.",
          });
        }
      }

      if (importedCount > 0) {
        await refreshHistory();
      }

      return {
        totalFiles: inputs.length,
        importedCount,
        failedFiles,
      };
    },
    [refreshHistory, workoutRepository],
  );

  const deleteWorkout = useCallback(
    async (workoutId: string) => {
      await workoutRepository.deleteWorkout(workoutId);
      if (loadedWorkout?.id === workoutId) {
        setLoadedWorkout(null);
        lastSentWorkoutWattsRef.current = null;
      }
      await refreshHistory();
    },
    [loadedWorkout?.id, refreshHistory, workoutRepository],
  );

  const selectWorkout = useCallback(
    (workout: Workout) => {
      setLoadedWorkout(workout);
      setWorkoutBiasPercent(100);
      setWorkoutSkipOffsetSeconds(0);
      lastSentWorkoutWattsRef.current = null;
      const initialEval = evaluateWorkoutAtElapsed(workout, 0, userProfileRef.current.ftpWatts, 100);
      if (initialEval.targetPowerWatts !== null) {
        setTargetPowerWatts(initialEval.targetPowerWatts);
        setControlMode("erg");
      }
    },
    [],
  );

  const unloadWorkout = useCallback(() => {
    setLoadedWorkout(null);
    setWorkoutSkipOffsetSeconds(0);
    lastSentWorkoutWattsRef.current = null;
  }, []);

  const workoutExecution: WorkoutExecutionState | null = useMemo(() => {
    if (!loadedWorkout) {
      return null;
    }
    return evaluateWorkoutAtElapsed(
      loadedWorkout,
      elapsedSeconds + workoutSkipOffsetSeconds,
      userProfile.ftpWatts,
      workoutBiasPercent,
    );
  }, [
    loadedWorkout,
    elapsedSeconds,
    workoutSkipOffsetSeconds,
    userProfile.ftpWatts,
    workoutBiasPercent,
  ]);

  const skipWorkoutStep = useCallback(() => {
    if (!loadedWorkout || !workoutExecution || !workoutExecution.nextStep) {
      return;
    }
    const nextStart = computeStepStartOffsetSeconds(
      loadedWorkout,
      workoutExecution.activeStepIndex + 1,
    );
    setWorkoutSkipOffsetSeconds(Math.max(0, nextStart - elapsedSeconds));
    lastSentWorkoutWattsRef.current = null;
  }, [elapsedSeconds, loadedWorkout, workoutExecution]);

  const adjustWorkoutBias = useCallback((deltaPercent: number) => {
    setWorkoutBiasPercent((prev) => clampWorkoutBiasPercent(prev + deltaPercent));
    lastSentWorkoutWattsRef.current = null;
  }, []);

  useEffect(() => {
    if (
      recordingState !== "recording" ||
      trainerStatus.state !== "connected" ||
      !workoutExecution ||
      workoutExecution.isFinished
    ) {
      return;
    }
    if (workoutExecution.targetPowerWatts === null) {
      if (lastSentWorkoutWattsRef.current !== null) {
        lastSentWorkoutWattsRef.current = null;
        void Promise.resolve().then(() => {
          if (activeGateway?.getSlopeControl()) {
            setControlMode("slope");
          } else if (activeGateway?.getResistanceControl()) {
            setControlMode("resistance");
          }
        });
      }
      return;
    }
    if (lastSentWorkoutWattsRef.current !== workoutExecution.targetPowerWatts) {
      lastSentWorkoutWattsRef.current = workoutExecution.targetPowerWatts;
      void setErgPower(workoutExecution.targetPowerWatts);
    }
  }, [recordingState, trainerStatus.state, workoutExecution, activeGateway, setErgPower]);

  useEffect(() => {
    pauseRecordingRef.current = pauseRecording;
    resumeRecordingRef.current = resumeRecording;
  }, [pauseRecording, resumeRecording]);

  useEffect(() => {
    if (recordingState === "idle") {
      return;
    }
    backgroundKeepalive.updateMetadata({
      title: loadedWorkout ? `OpenWebFTMS · ${loadedWorkout.name}` : "OpenWebFTMS · Training aktiv",
      artist: trainerStatus.trainerName ?? "OpenWebFTMS",
    });
  }, [backgroundKeepalive, loadedWorkout, recordingState, trainerStatus.trainerName]);

  useEffect(() => {
    if (recordingState === "idle") {
      return;
    }

    const flushDraft = () => {
      void recordUseCase.flushCrashRecoveryDraft();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushDraft();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("freeze", flushDraft);
    window.addEventListener("pagehide", flushDraft);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("freeze", flushDraft);
      window.removeEventListener("pagehide", flushDraft);
    };
  }, [recordingState, recordUseCase]);

  const revertLastFtpEvaluation = useCallback(async () => {
    if (!lastFtpEvaluation) {
      return;
    }
    await updateUserProfile(lastFtpEvaluation.previousProfileSnapshot);
    setLastFtpEvaluation(null);
  }, [lastFtpEvaluation, updateUserProfile]);

  const dismissFtpEvaluation = useCallback(() => {
    setLastFtpEvaluation(null);
  }, []);

  const connectHrs = useCallback(async () => {
    await hrsGateway.connect();
  }, [hrsGateway]);

  const disconnectHrs = useCallback(async () => {
    await hrsGateway.disconnect();
  }, [hrsGateway]);

  return {
    trainerStatus,
    hrsStatus,
    latestHeartRateBpm,
    latestSample,
    smoothedPowerWatts,
    recordingState,
    elapsedSeconds,
    activeDistanceMeters,
    chartSamples,
    controlMode,
    setControlMode,
    targetPowerWatts,
    targetResistance,
    targetSlopePercent,
    controlError,
    userProfile,
    sessions,
    workouts,
    loadedWorkout,
    workoutExecution,
    workoutBiasPercent,
    workoutSkipOffsetSeconds,
    lastFtpEvaluation,
    crashDraft,
    wakeLockActive,
    supportedExportFormats: exportSessionUseCase.listSupportedFormats(),
    connectBle,
    connectMock,
    disconnect,
    connectHrs,
    disconnectHrs,
    startRecording,
    pauseRecording,
    resumeRecording,
    pauseAndSaveRecording,
    finishRecording,
    saveRecoveredDraft,
    discardRecoveredDraft,
    resumeSessionFromHistory,
    setErgPower,
    setResistance,
    setSlope,
    updateUserProfile,
    exportSession,
    exportAllSessionsAsTcx,
    importTcxFiles,
    deleteSession,
    importZwoWorkouts,
    deleteWorkout,
    selectWorkout,
    unloadWorkout,
    skipWorkoutStep,
    adjustWorkoutBias,
    revertLastFtpEvaluation,
    dismissFtpEvaluation,
  };
}
