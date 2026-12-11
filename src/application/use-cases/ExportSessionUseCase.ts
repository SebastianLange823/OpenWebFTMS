import type { TrainingSession } from "../../domain/entities/TrainingSession";
import type { ExportFile, ExporterRegistry } from "../ports/Exporter";

export class ExportSessionUseCase {
  constructor(private readonly registry: ExporterRegistry) {}

  execute(session: TrainingSession, formatId: string): ExportFile {
    const exporter = this.registry.get(formatId);
    if (!exporter) {
      throw new Error(`Unsupported export format: ${formatId}`);
    }
    return exporter.exportSession(session);
  }

  listSupportedFormats(): readonly { readonly formatId: string; readonly label: string }[] {
    return this.registry.listAll().map((exporter) => ({
      formatId: exporter.formatId,
      label: exporter.label,
    }));
  }
}
