import { describe, expect, it } from "vitest";
import type { TrainingSession } from "../../domain/entities/TrainingSession";
import { DEFAULT_USER_PROFILE, type UserProfile } from "../../domain/entities/UserProfile";
import { EventBus } from "../../domain/services/EventBus";
import type { SessionRepository } from "../ports/SessionRepository";
import { RecordSessionUseCase } from "./RecordSessionUseCase";

class InMemorySessionRepository implements SessionRepository {
  sessions: TrainingSession[] = [];
  draft: TrainingSession | null = null;
  profile: UserProfile = DEFAULT_USER_PROFILE;

  async saveSession(session: TrainingSession): Promise<void> {
    this.sessions.push(session);
  }
  async listSessions(): Promise<readonly TrainingSession[]> {
    return this.sessions;
  }
  async deleteSession(sessionId: string): Promise<void> {
    this.sessions = this.sessions.filter((s) => s.id !== sessionId);
  }
  async saveCrashRecoveryDraft(session: TrainingSession): Promise<void> {
    this.draft = session;
  }
  async loadCrashRecoveryDraft(): Promise<TrainingSession | null> {
    return this.draft;
  }
  async clearCrashRecoveryDraft(): Promise<void> {
    this.draft = null;
  }
  async loadUserProfile(): Promise<UserProfile> {
    return this.profile;
  }
  async saveUserProfile(profile: UserProfile): Promise<void> {
    this.profile = profile;
  }
}

describe("RecordSessionUseCase", () => {
  it("records samples, persists crash recovery drafts, and completes session with domain event", async () => {
    const repo = new InMemorySessionRepository();
    const bus = new EventBus();
    const events: string[] = [];
    bus.subscribe("SessionStarted", (e) => events.push(`started:${e.sessionId}`));
    bus.subscribe("SessionCompleted", (e) => events.push(`completed:${e.session.id}`));

    const useCase = new RecordSessionUseCase(repo, bus);
    const id = useCase.start("Mock FTMS Trainer", 1000);

    for (let i = 1; i <= 5; i += 1) {
      await useCase.recordSample({
        timestampMs: 1000 + i * 1000,
        powerWatts: 200 + i * 10,
        cadenceRpm: 90,
        distanceMeters: i * 10,
      });
    }

    expect(repo.draft).not.toBeNull();
    expect(repo.draft?.samples).toHaveLength(5);

    const completed = await useCase.finish(7000);

    expect(completed).not.toBeNull();
    expect(completed?.averagePowerWatts).toBe(230);
    expect(completed?.maxPowerWatts).toBe(250);
    expect(completed?.status).toBe("completed");
    expect(repo.draft).toBeNull();
    expect(repo.sessions).toHaveLength(1);
    expect(events).toEqual([`started:${id}`, `completed:${id}`]);
  });

  it("normalizes active elapsedSeconds starting at 0 and excludes paused intervals", async () => {
    const repo = new InMemorySessionRepository();
    const bus = new EventBus();
    const useCase = new RecordSessionUseCase(repo, bus);

    useCase.start("Mock FTMS Trainer", 10_000);

    // Trainer internal timer might already be at 120s, but workout elapsed must start at 0
    const first = await useCase.recordSample({
      timestampMs: 10_000,
      powerWatts: 180,
      elapsedSeconds: 120,
    });
    expect(first?.elapsedSeconds).toBe(0);

    useCase.pause(15_000);
    const ignoredDuringPause = await useCase.recordSample({
      timestampMs: 20_000,
      powerWatts: 100,
    });
    expect(ignoredDuringPause).toBeNull();

    // Resumed after 30s pause (at 45_000)
    useCase.resume(45_000);
    const afterResume = await useCase.recordSample({
      timestampMs: 50_000,
      powerWatts: 210,
      elapsedSeconds: 160,
    });
    // Total wall time 40s - 30s pause = 10s active workout time
    expect(afterResume?.elapsedSeconds).toBe(10);
  });

  it("parks an unfinished session in history and resumes it seamlessly with distance and workout context", async () => {
    const repo = new InMemorySessionRepository();
    const bus = new EventBus();
    const useCase = new RecordSessionUseCase(repo, bus);

    const id = useCase.start("Kickr Core", 1_000, {
      workoutId: "builtin-owf-sweet-spot-2x10",
      workoutName: "Sweet Spot 2x10",
      workoutTotalDurationSeconds: 1980,
      workoutSkipOffsetSeconds: 0,
      workoutBiasPercent: 100,
    });

    await useCase.recordSample({
      timestampMs: 1_000,
      powerWatts: 200,
      cadenceRpm: 90,
      distanceMeters: 0,
    });
    await useCase.recordSample({
      timestampMs: 301_000,
      powerWatts: 220,
      cadenceRpm: 92,
      distanceMeters: 2500,
    });

    const parked = await useCase.pauseAndSave(301_000);
    expect(parked).not.toBeNull();
    expect(parked?.status).toBe("paused");
    expect(parked?.elapsedSeconds).toBe(300);
    expect(parked?.workoutId).toBe("builtin-owf-sweet-spot-2x10");
    expect(repo.draft).toBeNull();

    // Later restore from history with hardware distance counter reset to 0
    const resumedUseCase = new RecordSessionUseCase(repo, bus);
    resumedUseCase.restoreFromDraft(parked!, 1_000_000);
    resumedUseCase.resume(1_010_000);

    const resumedSample = await resumedUseCase.recordSample({
      timestampMs: 1_020_000,
      powerWatts: 230,
      cadenceRpm: 95,
      distanceMeters: 150,
    });

    expect(resumedSample?.elapsedSeconds).toBe(310);
    expect(resumedSample?.distanceMeters).toBe(2650);

    const completed = await resumedUseCase.finish(1_020_000);
    expect(completed?.id).toBe(id);
    expect(completed?.status).toBe("completed");
    expect(completed?.totalDistanceMeters).toBe(2650);
    expect(completed?.samples).toHaveLength(3);
  });

  it("flushes active session draft immediately for mobile background transitions", async () => {
    const repo = new InMemorySessionRepository();
    const bus = new EventBus();
    const useCase = new RecordSessionUseCase(repo, bus);

    expect(await useCase.flushCrashRecoveryDraft(1_000)).toBe(false);

    useCase.start("Kickr Core", 1_000);
    await useCase.recordSample({
      timestampMs: 2_000,
      powerWatts: 190,
    });

    // Normal draft interval is 5 samples, so draft is still null after 1 sample
    expect(repo.draft).toBeNull();

    const flushed = await useCase.flushCrashRecoveryDraft(5_000);
    expect(flushed).toBe(true);
    expect(repo.draft?.samples).toHaveLength(1);
    expect(repo.draft?.elapsedSeconds).toBe(4);
    expect(repo.draft?.status).toBe("recording");
  });

  it("AC-01: zeroes out pre-existing trainer odometer distance on start and stays monotonic on reconnect", async () => {
    const repo = new InMemorySessionRepository();
    const bus = new EventBus();
    const useCase = new RecordSessionUseCase(repo, bus);

    useCase.start("Elite XT", 10_000);

    // Elite XT starts streaming pre-existing internal odometer of 4250 m
    const first = await useCase.recordSample({
      timestampMs: 10_000,
      powerWatts: 180,
      distanceMeters: 4250,
      elapsedSeconds: 300,
    });
    expect(first?.elapsedSeconds).toBe(0);
    expect(first?.distanceMeters).toBe(0);

    const second = await useCase.recordSample({
      timestampMs: 15_000,
      powerWatts: 200,
      distanceMeters: 4265,
      elapsedSeconds: 305,
    });
    expect(second?.distanceMeters).toBe(15);

    const third = await useCase.recordSample({
      timestampMs: 20_000,
      powerWatts: 210,
      distanceMeters: 4300,
      elapsedSeconds: 310,
    });
    expect(third?.distanceMeters).toBe(50);

    // Mid-session trainer reboot/reconnect drops counter back to 10 m
    const afterReconnect = await useCase.recordSample({
      timestampMs: 25_000,
      powerWatts: 210,
      distanceMeters: 10,
      elapsedSeconds: 10,
    });
    expect(afterReconnect?.distanceMeters).toBe(60);
  });
});
