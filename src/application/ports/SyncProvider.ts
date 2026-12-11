import type { SyncStatus, TrainingSession } from "../../domain/entities/TrainingSession";

export interface SyncProvider {
  readonly id: string;
  readonly name: string;
  syncSession(session: TrainingSession): Promise<SyncStatus>;
}
