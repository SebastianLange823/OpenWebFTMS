import { describe, expect, it } from "vitest";
import type { Workout } from "../entities/Workout";
import { filterWorkouts } from "./WorkoutSearch";

const SAMPLE_LIBRARY: readonly Workout[] = [
  {
    id: "w-1",
    name: "Sweet Spot 2x10",
    author: "web-ftms",
    description: "Schwellentraining bei 88-90% FTP",
    tags: ["SweetSpot", "FTP"],
    steps: [],
    totalDurationSeconds: 1980,
    source: "builtin",
  },
  {
    id: "w-2",
    name: "VO2max 3x3 Intervalle",
    author: "web-ftms",
    description: "Intensive Intervalle bei 112% FTP",
    tags: ["VO2max", "Intervalle"],
    steps: [],
    totalDurationSeconds: 1680,
    source: "builtin",
  },
  {
    id: "w-3",
    name: "FTP-Test: Stufentest / Ramp (+20 W/min)",
    author: "web-ftms",
    description: "Beste volle Minute x 0,75",
    tags: ["FTP-Test", "Ramp"],
    steps: [],
    totalDurationSeconds: 1560,
    source: "builtin",
    ftpTestMethod: "ramp",
  },
];

describe("filterWorkouts", () => {
  it("AC-05: filters case-insensitively across name, author, description, and tags", () => {
    expect(filterWorkouts(SAMPLE_LIBRARY, "")).toHaveLength(3);
    expect(filterWorkouts(SAMPLE_LIBRARY, "sweetspot")).toHaveLength(1);
    expect(filterWorkouts(SAMPLE_LIBRARY, "vo2max 112%")).toHaveLength(1);
    expect(filterWorkouts(SAMPLE_LIBRARY, "ftp-test")).toHaveLength(1);
    expect(filterWorkouts(SAMPLE_LIBRARY, "ramp")).toHaveLength(1);
    expect(filterWorkouts(SAMPLE_LIBRARY, "web-ftms")).toHaveLength(3);
    expect(filterWorkouts(SAMPLE_LIBRARY, "nichtvorhanden")).toHaveLength(0);
  });

  it("filters by duration (30/45/60/90 min) and zone (Z1-Z6, FTP-Test)", () => {
    const libraryWithZones: readonly Workout[] = [
      ...SAMPLE_LIBRARY,
      {
        id: "w-z2-45",
        name: "Z2 · 45m #1: Konstante Grundlage",
        author: "OpenWebFTMS",
        description: "Endurance 45 Min",
        tags: ["Z2", "45min"],
        steps: [
          {
            id: "s1",
            kind: "steady",
            label: "Z2",
            durationSeconds: 2700,
            startPowerFactorFtp: 0.68,
            endPowerFactorFtp: 0.68,
          },
        ],
        totalDurationSeconds: 2700,
        source: "builtin",
      },
    ];

    expect(filterWorkouts(libraryWithZones, "", { durationFilter: "45" }).map((w) => w.id)).toEqual([
      "w-z2-45",
    ]);
    expect(filterWorkouts(libraryWithZones, "", { zoneFilter: "z2" }).map((w) => w.id)).toEqual([
      "w-z2-45",
    ]);
    expect(
      filterWorkouts(libraryWithZones, "", { zoneFilter: "ftp_test" }).map((w) => w.id),
    ).toEqual(["w-3"]);
  });
});
