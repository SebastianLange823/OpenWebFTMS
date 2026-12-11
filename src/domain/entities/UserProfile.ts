export type PowerSmoothingSeconds = 1 | 3 | 10;

export type FtpTestMethod = "twenty_min" | "ramp" | "two_by_eight_min";

export interface FtpMeasurement {
  readonly id: string;
  readonly measuredAtIso: string;
  readonly method: FtpTestMethod;
  readonly referencePowerWatts: number;
  readonly ftpWatts: number;
}

export interface UserProfile {
  readonly ftpWatts: number;
  readonly weightKg: number;
  readonly powerSmoothingSeconds: PowerSmoothingSeconds;
  readonly ftpHistory?: readonly FtpMeasurement[] | undefined;
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  ftpWatts: 220,
  weightKg: 75,
  powerSmoothingSeconds: 3,
  ftpHistory: [],
};

export function recordMeasuredFtpInProfile(
  profile: UserProfile,
  measurement: FtpMeasurement,
): UserProfile {
  const existing = profile.ftpHistory ?? [];
  return {
    ...profile,
    ftpWatts: measurement.ftpWatts,
    ftpHistory: [measurement, ...existing],
  };
}
