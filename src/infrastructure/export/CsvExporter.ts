import type { ExportFile, WorkoutExporter } from "../../application/ports/Exporter";
import type { TrainingSession } from "../../domain/entities/TrainingSession";

export class CsvExporter implements WorkoutExporter {
  readonly formatId = "csv";
  readonly label = "Comma-Separated Values (.csv)";
  readonly extension = "csv";

  exportSession(session: TrainingSession): ExportFile {
    const safeDate = session.startedAtIso.slice(0, 10);
    const filename = `OpenWebFTMS-${safeDate}-${session.id}.csv`;

    const header =
      "timestamp_iso,elapsed_s,power_watts,cadence_rpm,speed_kmh,distance_m,heart_rate_bpm,resistance_level";

    const rows = session.samples.map((sample) =>
      [
        new Date(sample.timestampMs).toISOString(),
        sample.elapsedSeconds ?? "",
        sample.powerWatts ?? "",
        sample.cadenceRpm ?? "",
        sample.speedKmh ?? "",
        sample.distanceMeters ?? "",
        sample.heartRateBpm ?? "",
        sample.resistanceLevel ?? "",
      ].join(","),
    );

    return {
      filename,
      mimeType: "text/csv;charset=utf-8",
      content: `${header}\n${rows.join("\n")}\n`,
    };
  }
}
