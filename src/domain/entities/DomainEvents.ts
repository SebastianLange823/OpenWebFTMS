import type { TrainerFeatures } from "./TrainerFeatures";
import type { TrainingSession } from "./TrainingSession";

export type DomainEvent =
  | {
      readonly type: "TrainerConnected";
      readonly timestampMs: number;
      readonly trainerName: string;
      readonly isMock: boolean;
      readonly features: TrainerFeatures;
    }
  | {
      readonly type: "TrainerDisconnected";
      readonly timestampMs: number;
      readonly trainerName: string;
      readonly reason: string;
    }
  | {
      readonly type: "HeartRateMonitorConnected";
      readonly timestampMs: number;
      readonly deviceName: string;
    }
  | {
      readonly type: "HeartRateMonitorDisconnected";
      readonly timestampMs: number;
      readonly deviceName: string;
      readonly reason: string;
    }
  | {
      readonly type: "SessionStarted";
      readonly timestampMs: number;
      readonly sessionId: string;
    }
  | {
      readonly type: "SessionCompleted";
      readonly timestampMs: number;
      readonly session: TrainingSession;
    };

export type DomainEventType = DomainEvent["type"];

export type DomainEventHandler<T extends DomainEventType = DomainEventType> = (
  event: Extract<DomainEvent, { readonly type: T }>,
) => void;
