import { describe, expect, it } from "vitest";
import { parseZwoWorkout, ZwoParseError } from "./zwoParser";

const SAMPLE_ZWO = `<?xml version="1.0" encoding="UTF-8"?>
<workout_file>
  <author>Coach &amp; Team</author>
  <name>Threshold Builder &lt;Pro&gt;</name>
  <description>Aufwärmen und Intervalle</description>
  <sportType>bike</sportType>
  <tags>
    <tag name="FTP"/>
    <tag name="Intervals"/>
  </tags>
  <workout>
    <Warmup Duration="300" PowerLow="0.45" PowerHigh="0.75" Cadence="85"/>
    <SteadyState Duration="600" Power="0.88" Cadence="90"/>
    <IntervalsT Repeat="3" OnDuration="60" OffDuration="120" OnPower="1.10" OffPower="0.55" Cadence="100" CadenceResting="80"/>
    <Ramp Duration="180" PowerLow="0.60" PowerHigh="1.00"/>
    <FreeRide Duration="120" FlatRoad="1"/>
    <Cooldown Duration="300" PowerLow="0.65" PowerHigh="0.40"/>
  </workout>
</workout_file>`;

describe("parseZwoWorkout", () => {
  it("AC-01 & AC-02: parses metadata, XML entities, tags, and all interval types accurately", () => {
    const workout = parseZwoWorkout(SAMPLE_ZWO, {
      id: "zwo-test-1",
      importedAtIso: "2026-12-10T12:00:00.000Z",
    });

    expect(workout.id).toBe("zwo-test-1");
    expect(workout.name).toBe("Threshold Builder <Pro>");
    expect(workout.author).toBe("Coach & Team");
    expect(workout.tags).toEqual(["FTP", "Intervals"]);
    expect(workout.source).toBe("imported");

    // 1 Warmup + 1 Steady + 3*2 IntervalsT + 1 Ramp + 1 FreeRide + 1 Cooldown = 11 steps
    expect(workout.steps).toHaveLength(11);
    expect(workout.totalDurationSeconds).toBe(300 + 600 + 3 * (60 + 120) + 180 + 120 + 300);

    expect(workout.steps[0]).toMatchObject({
      kind: "warmup",
      startPowerFactorFtp: 0.45,
      endPowerFactorFtp: 0.75,
      targetCadenceRpm: 85,
    });
    expect(workout.steps[2]).toMatchObject({
      kind: "interval_on",
      durationSeconds: 60,
      startPowerFactorFtp: 1.1,
      targetCadenceRpm: 100,
    });
    expect(workout.steps[3]).toMatchObject({
      kind: "interval_off",
      durationSeconds: 120,
      startPowerFactorFtp: 0.55,
      targetCadenceRpm: 80,
    });
    expect(workout.steps[9]).toMatchObject({
      kind: "freeride",
      durationSeconds: 120,
    });
  });

  it("AC-02: throws ZwoParseError on invalid XML or empty workout section", () => {
    expect(() => parseZwoWorkout("<invalid></invalid>")).toThrow(ZwoParseError);
    expect(() =>
      parseZwoWorkout("<workout_file><name>Empty</name><workout></workout></workout_file>"),
    ).toThrow(ZwoParseError);
  });

  it("supports builtin source metadata, FTP test flags, custom step labels, and fixed watts", () => {
    const builtin = parseZwoWorkout(
      `<workout_file>
        <author>web-ftms</author>
        <name>Custom FTP</name>
        <ftpTestMethod>twenty_min</ftpTestMethod>
        <workout>
          <Warmup Duration="120" Power="0.5" FixedPowerWatts="100" Label="Einrollen"/>
          <FreeRide Duration="1200" Power="1.0" FtpTestInterval="1" Label="20-Min All-Out"/>
        </workout>
      </workout_file>`,
      { id: "builtin-custom", source: "builtin" },
    );

    expect(builtin.source).toBe("builtin");
    expect(builtin.importedAtIso).toBeUndefined();
    expect(builtin.ftpTestMethod).toBe("twenty_min");
    expect(builtin.steps[0]).toMatchObject({
      label: "Einrollen",
      fixedPowerWatts: 100,
    });
    expect(builtin.steps[1]).toMatchObject({
      kind: "freeride",
      label: "20-Min All-Out",
      startPowerFactorFtp: 1,
      isFtpTestInterval: true,
    });
  });
});
