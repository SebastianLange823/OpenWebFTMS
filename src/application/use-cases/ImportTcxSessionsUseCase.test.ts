import { describe, expect, it } from "vitest";
import type { TrainingSession } from "../../domain/entities/TrainingSession";
import { DEFAULT_USER_PROFILE, type UserProfile } from "../../domain/entities/UserProfile";
import type { SessionRepository } from "../ports/SessionRepository";
import { ImportTcxSessionsUseCase } from "./ImportTcxSessionsUseCase";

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

function makeTcx(isoStart: string, isoEnd: string, watts: number, distMeters: number): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase>
  <Activities>
    <Activity Sport="Biking">
      <Id>${isoStart}</Id>
      <Lap StartTime="${isoStart}">
        <Track>
          <Trackpoint>
            <Time>${isoStart}</Time>
            <DistanceMeters>0</DistanceMeters>
            <Extensions><TPX><Watts>${watts}</Watts></TPX></Extensions>
          </Trackpoint>
          <Trackpoint>
            <Time>${isoEnd}</Time>
            <DistanceMeters>${distMeters}</DistanceMeters>
            <Extensions><TPX><Watts>${watts}</Watts></TPX></Extensions>
          </Trackpoint>
        </Track>
      </Lap>
      <Notes>Recorded with OpenWebFTMS (Trainer)</Notes>
    </Activity>
  </Activities>
</TrainingCenterDatabase>`;
}

describe("ImportTcxSessionsUseCase", () => {
  it("AC-03: imports valid batch TCX files, skips duplicates, and reports invalid files without aborting", async () => {
    const repo = new InMemorySessionRepository();
    const useCase = new ImportTcxSessionsUseCase(repo);

    const tcxA = makeTcx("2026-12-01T10:00:00.000Z", "2026-12-01T10:10:00.000Z", 210, 5000);
    const tcxB = makeTcx("2026-12-02T10:00:00.000Z", "2026-12-02T10:20:00.000Z", 230, 10000);

    const report1 = await useCase.execute([
      { filename: "ride-a.tcx", content: tcxA },
      { filename: "ride-a-dup.tcx", content: tcxA },
      { filename: "broken.tcx", content: "<broken/>" },
      { filename: "ride-b.tcx", content: tcxB },
    ]);

    expect(report1.totalFiles).toBe(4);
    expect(report1.importedCount).toBe(2);
    expect(report1.skippedDuplicateCount).toBe(1);
    expect(report1.failedFiles).toHaveLength(1);
    expect(report1.failedFiles[0]?.filename).toBe("broken.tcx");
    expect(repo.sessions).toHaveLength(2);

    // Re-importing the same files detects duplicates against persisted repository sessions
    const report2 = await useCase.execute([{ filename: "ride-b.tcx", content: tcxB }]);
    expect(report2.importedCount).toBe(0);
    expect(report2.skippedDuplicateCount).toBe(1);
    expect(repo.sessions).toHaveLength(2);
  });
});
