import type { TelemetrySample } from "../../domain/entities/TelemetrySample";
import {
  summarizeSessionSamples,
  type SessionStatus,
  type TrainingSession,
} from "../../domain/entities/TrainingSession";
import type { EventBus } from "../../domain/services/EventBus";
import type { SessionRepository } from "../ports/SessionRepository";

const CRASH_RECOVERY_SAMPLE_INTERVAL = 5;

export interface WorkoutContextSnapshot {
  readonly workoutId?: string | undefined;
  readonly workoutName?: string | undefined;
  readonly workoutTotalDurationSeconds?: number | undefined;
  readonly workoutSkipOffsetSeconds?: number | undefined;
  readonly workoutBiasPercent?: number | undefined;
}

export class RecordSessionUseCase {
  private activeSession: {
    id: string;
    trainerName: string;
    startedAtIso: string;
    startedAtMs: number;
    pausedAtMs: number | null;
    totalPausedMs: number;
    status: SessionStatus;
    samples: TelemetrySample[];
    samplesSinceDraftSave: number;
    maxDistanceMeters: number;
    lastRawDistanceMeters: number | null;
    distanceBaselineMeters: number | null;
    distanceOffsetMeters: number;
    workoutContext: WorkoutContextSnapshot;
  } | null = null;

  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly eventBus: EventBus,
  ) {}

  start(
    trainerName: string,
    nowMs: number = Date.now(),
    workoutContext: WorkoutContextSnapshot = {},
  ): string {
    const id = `session-${nowMs}-${Math.random().toString(36).slice(2, 8)}`;
    this.activeSession = {
      id,
      trainerName,
      startedAtIso: new Date(nowMs).toISOString(),
      startedAtMs: nowMs,
      pausedAtMs: null,
      totalPausedMs: 0,
      status: "recording",
      samples: [],
      samplesSinceDraftSave: 0,
      maxDistanceMeters: 0,
      lastRawDistanceMeters: null,
      distanceBaselineMeters: null,
      distanceOffsetMeters: 0,
      workoutContext,
    };

    this.eventBus.publish({
      type: "SessionStarted",
      timestampMs: nowMs,
      sessionId: id,
    });

    return id;
  }

  restoreFromDraft(draft: TrainingSession, nowMs: number = Date.now()): void {
    const workoutContext: WorkoutContextSnapshot = {
      ...(draft.workoutId !== undefined ? { workoutId: draft.workoutId } : {}),
      ...(draft.workoutName !== undefined ? { workoutName: draft.workoutName } : {}),
      ...(draft.workoutTotalDurationSeconds !== undefined
        ? { workoutTotalDurationSeconds: draft.workoutTotalDurationSeconds }
        : {}),
      ...(draft.workoutSkipOffsetSeconds !== undefined
        ? { workoutSkipOffsetSeconds: draft.workoutSkipOffsetSeconds }
        : {}),
      ...(draft.workoutBiasPercent !== undefined
        ? { workoutBiasPercent: draft.workoutBiasPercent }
        : {}),
    };

    const summary = summarizeSessionSamples(draft.samples);
    const maxDistanceMeters = Math.max(draft.totalDistanceMeters, summary.totalDistanceMeters);

    this.activeSession = {
      id: draft.id,
      trainerName: draft.trainerName,
      startedAtIso: draft.startedAtIso,
      startedAtMs: nowMs - draft.elapsedSeconds * 1000,
      pausedAtMs: nowMs,
      totalPausedMs: 0,
      status: "paused",
      samples: [...draft.samples],
      samplesSinceDraftSave: 0,
      maxDistanceMeters,
      lastRawDistanceMeters: null,
      distanceBaselineMeters: null,
      distanceOffsetMeters: 0,
      workoutContext,
    };
  }

  setWorkoutContext(workoutContext: WorkoutContextSnapshot): void {
    if (this.activeSession) {
      this.activeSession.workoutContext = workoutContext;
    }
  }

  pause(nowMs: number = Date.now()): void {
    if (this.activeSession && this.activeSession.status === "recording") {
      this.activeSession.status = "paused";
      this.activeSession.pausedAtMs = nowMs;
    }
  }

  resume(nowMs: number = Date.now()): void {
    if (this.activeSession && this.activeSession.status === "paused") {
      if (this.activeSession.pausedAtMs !== null) {
        this.activeSession.totalPausedMs += Math.max(0, nowMs - this.activeSession.pausedAtMs);
      }
      this.activeSession.pausedAtMs = null;
      this.activeSession.status = "recording";
    }
  }

  async recordSample(sample: TelemetrySample): Promise<TelemetrySample | null> {
    if (!this.activeSession || this.activeSession.status !== "recording") {
      return null;
    }

    const activeElapsedSeconds = this.computeActiveElapsedSeconds(sample.timestampMs);

    let effectiveDistanceMeters = sample.distanceMeters;
    if (sample.distanceMeters !== undefined) {
      if (this.activeSession.lastRawDistanceMeters === null) {
        if (this.activeSession.maxDistanceMeters === 0) {
          // Brand new session: zero out any pre-existing trainer odometer (e.g. Elite XT)
          this.activeSession.distanceBaselineMeters = sample.distanceMeters;
          this.activeSession.distanceOffsetMeters = 0;
        } else {
          this.activeSession.distanceBaselineMeters = 0;
          if (sample.distanceMeters < this.activeSession.maxDistanceMeters) {
            this.activeSession.distanceOffsetMeters = this.activeSession.maxDistanceMeters;
          }
        }
      } else if (sample.distanceMeters < this.activeSession.lastRawDistanceMeters) {
        // Trainer disconnected/reset mid-session: continue monotonically from previous max
        this.activeSession.distanceBaselineMeters = 0;
        this.activeSession.distanceOffsetMeters = this.activeSession.maxDistanceMeters;
      }

      this.activeSession.lastRawDistanceMeters = sample.distanceMeters;
      const baseline = this.activeSession.distanceBaselineMeters ?? 0;
      effectiveDistanceMeters =
        Math.max(0, sample.distanceMeters - baseline) + this.activeSession.distanceOffsetMeters;
      if (effectiveDistanceMeters > this.activeSession.maxDistanceMeters) {
        this.activeSession.maxDistanceMeters = effectiveDistanceMeters;
      }
    }

    const normalizedSample: TelemetrySample = {
      ...sample,
      elapsedSeconds: activeElapsedSeconds,
      ...(effectiveDistanceMeters !== undefined
        ? { distanceMeters: effectiveDistanceMeters }
        : {}),
    };

    this.activeSession.samples.push(normalizedSample);
    this.activeSession.samplesSinceDraftSave += 1;

    if (this.activeSession.samplesSinceDraftSave >= CRASH_RECOVERY_SAMPLE_INTERVAL) {
      this.activeSession.samplesSinceDraftSave = 0;
      const snapshot = this.buildSessionSnapshot(sample.timestampMs, "recording");
      await this.sessionRepository.saveCrashRecoveryDraft(snapshot);
    }

    return normalizedSample;
  }

  getCurrentSnapshot(nowMs: number = Date.now()): TrainingSession | null {
    if (!this.activeSession) {
      return null;
    }
    return this.buildSessionSnapshot(nowMs, this.activeSession.status);
  }

  async flushCrashRecoveryDraft(nowMs: number = Date.now()): Promise<boolean> {
    if (!this.activeSession) {
      return false;
    }
    this.activeSession.samplesSinceDraftSave = 0;
    const snapshot = this.buildSessionSnapshot(nowMs, this.activeSession.status);
    await this.sessionRepository.saveCrashRecoveryDraft(snapshot);
    return true;
  }

  async pauseAndSave(nowMs: number = Date.now()): Promise<TrainingSession | null> {
    if (!this.activeSession) {
      return null;
    }
    if (this.activeSession.status === "recording") {
      this.pause(nowMs);
    }
    const pausedSnapshot = this.buildSessionSnapshot(nowMs, "paused");
    this.activeSession = null;

    await this.sessionRepository.saveSession(pausedSnapshot);
    await this.sessionRepository.clearCrashRecoveryDraft();

    return pausedSnapshot;
  }

  async finish(nowMs: number = Date.now()): Promise<TrainingSession | null> {
    if (!this.activeSession) {
      return null;
    }
    const completed = this.buildSessionSnapshot(nowMs, "completed");
    this.activeSession = null;

    await this.sessionRepository.saveSession(completed);
    await this.sessionRepository.clearCrashRecoveryDraft();

    this.eventBus.publish({
      type: "SessionCompleted",
      timestampMs: nowMs,
      session: completed,
    });

    return completed;
  }

  private computeActiveElapsedSeconds(referenceMs: number): number {
    const active = this.activeSession!;
    const effectiveEndMs =
      active.status === "paused" && active.pausedAtMs !== null ? active.pausedAtMs : referenceMs;
    const elapsedMs = effectiveEndMs - active.startedAtMs - active.totalPausedMs;
    return Math.max(0, Math.round(elapsedMs / 1000));
  }

  private buildSessionSnapshot(nowMs: number, status: SessionStatus): TrainingSession {
    const active = this.activeSession!;
    const summary = summarizeSessionSamples(active.samples);
    const elapsedSeconds = this.computeActiveElapsedSeconds(nowMs);
    const ctx = active.workoutContext;

    return {
      id: active.id,
      trainerName: active.trainerName,
      startedAtIso: active.startedAtIso,
      endedAtIso: status === "completed" ? new Date(nowMs).toISOString() : undefined,
      elapsedSeconds,
      totalDistanceMeters: summary.totalDistanceMeters,
      averagePowerWatts: summary.averagePowerWatts,
      maxPowerWatts: summary.maxPowerWatts,
      averageCadenceRpm: summary.averageCadenceRpm,
      ...(summary.averageHeartRateBpm !== undefined
        ? { averageHeartRateBpm: summary.averageHeartRateBpm }
        : {}),
      ...(summary.maxHeartRateBpm !== undefined
        ? { maxHeartRateBpm: summary.maxHeartRateBpm }
        : {}),
      ...(ctx.workoutId !== undefined ? { workoutId: ctx.workoutId } : {}),
      ...(ctx.workoutName !== undefined ? { workoutName: ctx.workoutName } : {}),
      ...(ctx.workoutTotalDurationSeconds !== undefined
        ? { workoutTotalDurationSeconds: ctx.workoutTotalDurationSeconds }
        : {}),
      ...(ctx.workoutSkipOffsetSeconds !== undefined
        ? { workoutSkipOffsetSeconds: ctx.workoutSkipOffsetSeconds }
        : {}),
      ...(ctx.workoutBiasPercent !== undefined
        ? { workoutBiasPercent: ctx.workoutBiasPercent }
        : {}),
      status,
      syncStatus: "pending",
      samples: [...active.samples],
    };
  }
}
