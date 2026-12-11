import { describe, expect, it } from "vitest";
import type { TrainingSession } from "../../domain/entities/TrainingSession";
import { CsvExporter } from "./CsvExporter";
import { TcxExporter } from "./TcxExporter";

const SAMPLE_SESSION: TrainingSession = {
  id: "session-test-1",
  trainerName: "Kickr Core & Sim",
  startedAtIso: "2026-12-09T18:00:00.000Z",
  endedAtIso: "2026-12-09T18:00:02.000Z",
  elapsedSeconds: 2,
  totalDistanceMeters: 20,
  averagePowerWatts: 225,
  maxPowerWatts: 250,
  averageCadenceRpm: 90,
  status: "completed",
  syncStatus: "pending",
  samples: [
    {
      timestampMs: Date.parse("2026-12-09T18:00:00.000Z"),
      powerWatts: 200,
      cadenceRpm: 88,
      speedKmh: 36,
      distanceMeters: 10,
      heartRateBpm: 140,
      elapsedSeconds: 1,
    },
    {
      timestampMs: Date.parse("2026-12-09T18:00:01.000Z"),
      powerWatts: 250,
      cadenceRpm: 92,
      speedKmh: 38,
      distanceMeters: 20,
      heartRateBpm: 145,
      elapsedSeconds: 2,
    },
  ],
};

describe("TcxExporter and CsvExporter", () => {
  it("generates valid TCX XML with escaped trainer name and watt trackpoints", () => {
    const exporter = new TcxExporter();
    const file = exporter.exportSession(SAMPLE_SESSION);

    expect(file.filename).toContain(".tcx");
    expect(file.content).toContain('<Activity Sport="Biking">');
    expect(file.content).toContain("<Watts>200</Watts>");
    expect(file.content).toContain("<Watts>250</Watts>");
    expect(file.content).toContain("<Cadence>92</Cadence>");
    expect(file.content).toContain("Kickr Core &amp; Sim");
  });

  it("generates CSV with header and telemetry rows", () => {
    const exporter = new CsvExporter();
    const file = exporter.exportSession(SAMPLE_SESSION);

    expect(file.filename).toContain(".csv");
    const lines = file.content.trim().split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("power_watts,cadence_rpm");
    expect(lines[1]).toContain("200,88,36,10,140,");
  });
});
