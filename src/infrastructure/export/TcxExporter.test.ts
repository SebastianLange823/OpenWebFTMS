import { describe, expect, it } from "vitest";
import { ExporterRegistry } from "../../application/ports/Exporter";
import { ExportSessionUseCase } from "../../application/use-cases/ExportSessionUseCase";
import type { TrainingSession } from "../../domain/entities/TrainingSession";
import { parseTcxSession } from "../../domain/protocols/tcx/tcxParser";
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
  averageHeartRateBpm: 143,
  maxHeartRateBpm: 145,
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
  it("generates Strava-compatible TCX XML with ns3 namespace, MaximumSpeed, Creator, and watt trackpoints", () => {
    const exporter = new TcxExporter();
    const file = exporter.exportSession(SAMPLE_SESSION);

    expect(file.filename).toContain(".tcx");
    expect(file.content).toContain('xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2"');
    expect(file.content).toContain('<Activity Sport="Biking">');
    expect(file.content).toContain("<MaximumSpeed>10.56</MaximumSpeed>");
    expect(file.content).toContain("<ns3:Speed>10.00</ns3:Speed>");
    expect(file.content).toContain("<ns3:Watts>200</ns3:Watts>");
    expect(file.content).toContain("<ns3:Watts>250</ns3:Watts>");
    expect(file.content).toContain("<Cadence>92</Cadence>");
    expect(file.content).toContain("<AverageHeartRateBpm><Value>143</Value></AverageHeartRateBpm>");
    expect(file.content).toContain("<MaximumHeartRateBpm><Value>145</Value></MaximumHeartRateBpm>");
    expect(file.content).toContain("<Name>Kickr Core &amp; Sim</Name>");
  });

  it("synthesizes cumulative DistanceMeters from speedKmh for Strava when trainer omits distance", () => {
    const noDistanceSession: TrainingSession = {
      id: "session-no-dist",
      trainerName: "Trainer NoDist",
      startedAtIso: "2026-12-13T10:00:00.000Z",
      endedAtIso: "2026-12-13T10:00:20.000Z",
      elapsedSeconds: 20,
      totalDistanceMeters: 0,
      averagePowerWatts: 200,
      maxPowerWatts: 200,
      averageCadenceRpm: 90,
      status: "completed",
      syncStatus: "pending",
      samples: [
        {
          timestampMs: Date.parse("2026-12-13T10:00:00.000Z"),
          elapsedSeconds: 0,
          powerWatts: 200,
          speedKmh: 36, // 10 m/s
        },
        {
          timestampMs: Date.parse("2026-12-13T10:00:10.000Z"),
          elapsedSeconds: 10,
          powerWatts: 200,
          speedKmh: 36, // +100 m
        },
        {
          // Pause of 60s in wall clock, but only +10s active elapsed
          timestampMs: Date.parse("2026-12-13T10:01:20.000Z"),
          elapsedSeconds: 20,
          powerWatts: 200,
          speedKmh: 36, // +100 m -> 200 m total
        },
      ],
    };

    const exporter = new TcxExporter();
    const exported = exporter.exportSession(noDistanceSession);

    expect(exported.content).toContain("<DistanceMeters>0.0</DistanceMeters>");
    expect(exported.content).toContain("<DistanceMeters>100.0</DistanceMeters>");
    expect(exported.content).toContain("<DistanceMeters>200.0</DistanceMeters>");
    expect(exported.content).toContain("<DistanceMeters>200</DistanceMeters>");
    expect(exported.content).toContain("<MaximumSpeed>10.00</MaximumSpeed>");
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

  it("roundtrips exported TCX cleanly back via parseTcxSession", () => {
    const exporter = new TcxExporter();
    const exported = exporter.exportSession(SAMPLE_SESSION);
    const reimported = parseTcxSession(exported.content, { id: SAMPLE_SESSION.id });

    expect(reimported.trainerName).toBe(SAMPLE_SESSION.trainerName);
    expect(reimported.startedAtIso).toBe(SAMPLE_SESSION.startedAtIso);
    expect(reimported.elapsedSeconds).toBe(SAMPLE_SESSION.elapsedSeconds);
    expect(reimported.totalDistanceMeters).toBe(SAMPLE_SESSION.totalDistanceMeters);
    expect(reimported.averagePowerWatts).toBe(SAMPLE_SESSION.averagePowerWatts);
    expect(reimported.maxPowerWatts).toBe(SAMPLE_SESSION.maxPowerWatts);
    expect(reimported.averageCadenceRpm).toBe(SAMPLE_SESSION.averageCadenceRpm);
    expect(reimported.samples).toHaveLength(2);
    expect(reimported.samples[0]?.speedKmh).toBe(36);
  });

  it("AC-05: executeBatch produces one unique TCX file per session without collisions", () => {
    const registry = new ExporterRegistry();
    registry.register(new TcxExporter());
    const useCase = new ExportSessionUseCase(registry);

    const files = useCase.executeBatch([SAMPLE_SESSION, SAMPLE_SESSION], "tcx");
    expect(files).toHaveLength(2);
    expect(files[0]?.filename).toBe("OpenWebFTMS-2026-12-09-session-test-1.tcx");
    expect(files[1]?.filename).toBe("OpenWebFTMS-2026-12-09-session-test-1-2.tcx");
  });
});
