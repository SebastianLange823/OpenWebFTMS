import {
  calculatePowerZone,
  type PowerZoneInfo,
} from "../../domain/services/PowerZoneCalculator";

export interface ZoneVisualStyle {
  readonly previewFill: string;
  readonly chartFill: string;
  readonly chartText: string;
  readonly dot: string;
  readonly badge: string;
}

export const WORKOUT_ZONE_STYLES: Record<PowerZoneInfo["accentToken"], ZoneVisualStyle> = {
  // Z1 Active Recovery — Soft Sky-Blue
  slate: {
    previewFill: "fill-[#64b5f6]/80 dark:fill-[#64b5f6]/75",
    chartFill: "fill-[#64b5f6]/40 dark:fill-[#64b5f6]/35",
    chartText: "fill-[#1565c0] dark:fill-[#90caf9]",
    dot: "bg-[#64b5f6]",
    badge:
      "border-[#bbdefb] bg-[#e3f2fd] text-[#1565c0] dark:border-[#1e3a5f] dark:bg-[#10263f] dark:text-[#90caf9]",
  },
  // Z2 Endurance — Google Blue (matches WorkoutLibraryPanel)
  sky: {
    previewFill: "fill-[#4285f4]/85 dark:fill-[#8ab4f8]/85",
    chartFill: "fill-[#4285f4]/42 dark:fill-[#8ab4f8]/38",
    chartText: "fill-[#1967d2] dark:fill-[#c2e7ff]",
    dot: "bg-[#4285f4] dark:bg-[#8ab4f8]",
    badge:
      "border-[#d2e3fc] bg-[#e8f0fe] text-[#1967d2] dark:border-[#004a77] dark:bg-[#004a77]/60 dark:text-[#c2e7ff]",
  },
  // Z3 Tempo / Sweet Spot — Material Deep Purple (matches WorkoutLibraryPanel)
  emerald: {
    previewFill: "fill-[#5e35b1]/85 dark:fill-[#b39ddb]/85",
    chartFill: "fill-[#5e35b1]/42 dark:fill-[#b39ddb]/38",
    chartText: "fill-[#4527a0] dark:fill-[#d1c4e9]",
    dot: "bg-[#5e35b1] dark:bg-[#b39ddb]",
    badge:
      "border-[#d1c4e9] bg-[#ede7f6] text-[#4527a0] dark:border-[#4527a0] dark:bg-[#2a1a5e] dark:text-[#d1c4e9]",
  },
  // Z4 Lactate Threshold — Material Amber (matches WorkoutLibraryPanel)
  amber: {
    previewFill: "fill-[#f9ab00]/85 dark:fill-[#fdd663]/85",
    chartFill: "fill-[#f9ab00]/45 dark:fill-[#fdd663]/40",
    chartText: "fill-[#b06000] dark:fill-[#fde293]",
    dot: "bg-[#f9ab00] dark:bg-[#fdd663]",
    badge:
      "border-[#feefc3] bg-[#fef7e0] text-[#b06000] dark:border-[#5f4300] dark:bg-[#2d2410] dark:text-[#fdd663]",
  },
  // Z5 VO2 Max — Material Deep Orange
  orange: {
    previewFill: "fill-[#ea580c]/85 dark:fill-[#fb923c]/85",
    chartFill: "fill-[#ea580c]/45 dark:fill-[#fb923c]/40",
    chartText: "fill-[#9a3412] dark:fill-[#fdba74]",
    dot: "bg-[#ea580c] dark:bg-[#fb923c]",
    badge:
      "border-[#fed7aa] bg-[#fff7ed] text-[#9a3412] dark:border-[#6c2e0a] dark:bg-[#3a1a08] dark:text-[#fdba74]",
  },
  // Z6 Anaerobic Capacity — Material Red (matches WorkoutLibraryPanel)
  rose: {
    previewFill: "fill-[#c5221f]/85 dark:fill-[#f28b82]/85",
    chartFill: "fill-[#c5221f]/45 dark:fill-[#f28b82]/40",
    chartText: "fill-[#a50e0e] dark:fill-[#f6aea9]",
    dot: "bg-[#c5221f] dark:bg-[#f28b82]",
    badge:
      "border-[#fad2cf] bg-[#fce8e6] text-[#c5221f] dark:border-[#5c1916] dark:bg-[#3c1412] dark:text-[#f28b82]",
  },
  // Z7 Neuromuscular Power — Material Magenta
  fuchsia: {
    previewFill: "fill-[#d81b60]/85 dark:fill-[#f48fb1]/85",
    chartFill: "fill-[#d81b60]/45 dark:fill-[#f48fb1]/40",
    chartText: "fill-[#880e4f] dark:fill-[#f8bbd0]",
    dot: "bg-[#d81b60] dark:bg-[#f48fb1]",
    badge:
      "border-[#f8bbd0] bg-[#fce4ec] text-[#880e4f] dark:border-[#6a103a] dark:bg-[#3d0a22] dark:text-[#f8bbd0]",
  },
};

export const FREERIDE_ZONE_STYLE: ZoneVisualStyle = {
  previewFill: "fill-[#dadce0] dark:fill-[#5f6368]",
  chartFill: "fill-[#dadce0]/70 dark:fill-[#5f6368]/60",
  chartText: "fill-[#3c4043] dark:fill-[#e8eaed]",
  dot: "bg-[#9aa0a6] dark:bg-[#80868b]",
  badge:
    "border-[#dadce0] bg-[#f1f3f4] text-[#3c4043] dark:border-[#5f6368] dark:bg-[#2a2b30] dark:text-[#e8eaed]",
};

export const FREERIDE_PREVIEW_FILL = FREERIDE_ZONE_STYLE.previewFill;

export function getWorkoutFactorStyle(powerFactorFtp: number): ZoneVisualStyle {
  const pseudoFtp = 200;
  const zone = calculatePowerZone(powerFactorFtp * pseudoFtp, pseudoFtp);
  return WORKOUT_ZONE_STYLES[zone.accentToken];
}
