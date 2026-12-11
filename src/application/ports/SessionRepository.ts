import type { TrainingSession } from "../../domain/entities/TrainingSession";
import type { UserProfile } from "../../domain/entities/UserProfile";

export interface SessionRepository {
  saveSession(session: TrainingSession): Promise<void>;
  listSessions(): Promise<readonly TrainingSession[]>;
  deleteSession(sessionId: string): Promise<void>;
  saveCrashRecoveryDraft(session: TrainingSession): Promise<void>;
  loadCrashRecoveryDraft(): Promise<TrainingSession | null>;
  clearCrashRecoveryDraft(): Promise<void>;
  loadUserProfile(): Promise<UserProfile>;
  saveUserProfile(profile: UserProfile): Promise<void>;
}
