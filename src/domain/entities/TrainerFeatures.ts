export interface TrainerFeatures {
  readonly supportsSpeed: boolean;
  readonly supportsCadence: boolean;
  readonly supportsDistance: boolean;
  readonly supportsResistanceTelemetry: boolean;
  readonly supportsPower: boolean;
  readonly supportsHeartRate: boolean;
  readonly supportsResistanceControl: boolean;
  readonly supportsErgControl: boolean;
  readonly supportsSlopeControl: boolean;
}

export const DEFAULT_TRAINER_FEATURES: TrainerFeatures = {
  supportsSpeed: true,
  supportsCadence: true,
  supportsDistance: true,
  supportsResistanceTelemetry: false,
  supportsPower: true,
  supportsHeartRate: false,
  supportsResistanceControl: false,
  supportsErgControl: true,
  supportsSlopeControl: false,
};
