export type PowerZoneId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface PowerZoneInfo {
  readonly zone: PowerZoneId;
  readonly name: string;
  readonly shortLabel: string;
  readonly minPercentFtp: number;
  readonly maxPercentFtp: number | null;
  readonly accentToken: "slate" | "sky" | "emerald" | "amber" | "orange" | "rose" | "fuchsia";
}

const POWER_ZONES: readonly PowerZoneInfo[] = [
  {
    zone: 1,
    name: "Active Recovery",
    shortLabel: "Z1",
    minPercentFtp: 0,
    maxPercentFtp: 55,
    accentToken: "slate",
  },
  {
    zone: 2,
    name: "Endurance",
    shortLabel: "Z2",
    minPercentFtp: 56,
    maxPercentFtp: 75,
    accentToken: "sky",
  },
  {
    zone: 3,
    name: "Tempo",
    shortLabel: "Z3",
    minPercentFtp: 76,
    maxPercentFtp: 90,
    accentToken: "emerald",
  },
  {
    zone: 4,
    name: "Lactate Threshold",
    shortLabel: "Z4",
    minPercentFtp: 91,
    maxPercentFtp: 105,
    accentToken: "amber",
  },
  {
    zone: 5,
    name: "VO2 Max",
    shortLabel: "Z5",
    minPercentFtp: 106,
    maxPercentFtp: 120,
    accentToken: "orange",
  },
  {
    zone: 6,
    name: "Anaerobic Capacity",
    shortLabel: "Z6",
    minPercentFtp: 121,
    maxPercentFtp: 150,
    accentToken: "rose",
  },
  {
    zone: 7,
    name: "Neuromuscular Power",
    shortLabel: "Z7",
    minPercentFtp: 151,
    maxPercentFtp: null,
    accentToken: "fuchsia",
  },
];

export function calculatePowerZone(powerWatts: number, ftpWatts: number): PowerZoneInfo {
  const safeFtp = ftpWatts > 0 ? ftpWatts : 200;
  const percentFtp = (powerWatts / safeFtp) * 100;

  for (const zoneInfo of POWER_ZONES) {
    if (zoneInfo.maxPercentFtp === null || percentFtp <= zoneInfo.maxPercentFtp) {
      return zoneInfo;
    }
  }

  return POWER_ZONES[POWER_ZONES.length - 1]!;
}
