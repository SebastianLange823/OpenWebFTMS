import type { TrainingSession } from "../../domain/entities/TrainingSession";

export interface ExportFile {
  readonly filename: string;
  readonly mimeType: string;
  readonly content: string;
}

export interface WorkoutExporter {
  readonly formatId: string;
  readonly label: string;
  readonly extension: string;
  exportSession(session: TrainingSession): ExportFile;
}

export class ExporterRegistry {
  private readonly exporters = new Map<string, WorkoutExporter>();

  register(exporter: WorkoutExporter): void {
    this.exporters.set(exporter.formatId, exporter);
  }

  get(formatId: string): WorkoutExporter | undefined {
    return this.exporters.get(formatId);
  }

  listAll(): readonly WorkoutExporter[] {
    return Array.from(this.exporters.values());
  }
}
