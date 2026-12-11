import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateFtpTest } from "../../domain/services/FtpTestCalculator";
import { loadBundledZwoWorkouts } from "./BundledZwoWorkoutLoader";

describe("BundledZwoWorkoutLoader", () => {
  it("loads all extracted standard and FTP-test .zwo workouts from workouts/", () => {
    const workouts = loadBundledZwoWorkouts();
    const ids = workouts.map((w) => w.id);

    expect(ids).toEqual(
      expect.arrayContaining([
        "builtin-owf-ftp-test-20min",
        "builtin-owf-ftp-test-2x8min",
        "builtin-owf-ftp-test-ramp",
        "builtin-owf-sweet-spot-2x10",
        "builtin-owf-vo2max-3x3",
      ]),
    );

    for (const workout of workouts) {
      expect(workout.source).toBe("builtin");
      expect(workout.steps.length).toBeGreaterThan(0);
    }

    const twentyMin = workouts.find((w) => w.id === "builtin-owf-ftp-test-20min");
    expect(twentyMin?.totalDurationSeconds).toBe(3390);
    expect(twentyMin?.ftpTestMethod).toBe("twenty_min");

    // Verify loaded 20-min FTP test integrates seamlessly with FtpTestCalculator
    const twentyMinSamples = Array.from({ length: 1200 }, (_, i) => ({
      timestampMs: (1470 + i) * 1000,
      elapsedSeconds: 1470 + i,
      powerWatts: 250,
    }));
    expect(evaluateFtpTest(twentyMin!, twentyMinSamples, 220)).toMatchObject({
      method: "twenty_min",
      estimatedFtpWatts: 238,
      isValid: true,
    });

    const twoByEight = workouts.find((w) => w.id === "builtin-owf-ftp-test-2x8min");
    expect(twoByEight?.totalDurationSeconds).toBe(2460);
    expect(twoByEight?.ftpTestMethod).toBe("two_by_eight_min");

    const ramp = workouts.find((w) => w.id === "builtin-owf-ftp-test-ramp");
    expect(ramp?.totalDurationSeconds).toBe(1560);
    expect(ramp?.ftpTestMethod).toBe("ramp");
    expect(ramp?.steps[1]?.fixedPowerWatts).toBe(100);
    expect(ramp?.steps[21]?.fixedPowerWatts).toBe(500);
  });

  it("provides at least 5 structured workouts per duration (30/45/60/90m) and zone (Z1..Z6)", () => {
    const workouts = loadBundledZwoWorkouts();
    const durationsMin = [30, 45, 60, 90] as const;
    const zones = [1, 2, 3, 4, 5, 6] as const;

    for (const zone of zones) {
      const zoneTag = `z${zone}`;
      for (const min of durationsMin) {
        const minTag = `${min}min`;
        const matches = workouts.filter(
          (w) =>
            w.totalDurationSeconds === min * 60 &&
            w.tags.some((t) => t.toLowerCase() === zoneTag) &&
            w.tags.some((t) => t.toLowerCase() === minTag),
        );
        expect(matches.length, `Expected >= 5 workouts for ${zoneTag} / ${minTag}`).toBeGreaterThanOrEqual(5);
      }
    }

    const appWorkouts = workouts.filter((w) => w.author === "OpenWebFTMS");
    expect(appWorkouts.length).toBeGreaterThanOrEqual(125);
    for (const appWorkout of appWorkouts) {
      expect(appWorkout.id).toMatch(/(?:^|-)owf-/);
    }
  });

  it("discovers new .zwo files in nested folders without code changes and skips broken files", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-ftms-workouts-"));
    try {
      const nestedDir = path.join(tempDir, "endurance");
      fs.mkdirSync(nestedDir, { recursive: true });
      fs.writeFileSync(
        path.join(nestedDir, "base-ride.zwo"),
        `<workout_file>
          <author>Coach</author>
          <name>Base Ride 30</name>
          <workout>
            <SteadyState Duration="1800" Power="0.65"/>
          </workout>
        </workout_file>`,
        "utf8",
      );
      fs.writeFileSync(path.join(tempDir, "broken.zwo"), "<broken></broken>", "utf8");
      fs.writeFileSync(path.join(tempDir, "notes.txt"), "ignored", "utf8");

      const loaded = loadBundledZwoWorkouts(tempDir);
      expect(loaded).toHaveLength(1);
      expect(loaded[0]).toMatchObject({
        id: "builtin-endurance-base-ride",
        name: "Base Ride 30",
        author: "Coach",
        totalDurationSeconds: 1800,
        source: "builtin",
      });
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
