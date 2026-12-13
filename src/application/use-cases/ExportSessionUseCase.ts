import type { TrainingSession } from "../../domain/entities/TrainingSession";
import type { ExportFile, ExporterRegistry } from "../ports/Exporter";

function ensureUniqueFilename(filename: string, seen: Set<string>): string {
  if (!seen.has(filename)) {
    seen.add(filename);
    return filename;
  }

  const dotIdx = filename.lastIndexOf(".");
  const stem = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const ext = dotIdx > 0 ? filename.slice(dotIdx) : "";

  let counter = 2;
  let candidate = `${stem}-${counter}${ext}`;
  while (seen.has(candidate)) {
    counter += 1;
    candidate = `${stem}-${counter}${ext}`;
  }
  seen.add(candidate);
  return candidate;
}

export class ExportSessionUseCase {
  constructor(private readonly registry: ExporterRegistry) {}

  execute(session: TrainingSession, formatId: string): ExportFile {
    const exporter = this.registry.get(formatId);
    if (!exporter) {
      throw new Error(`Unsupported export format: ${formatId}`);
    }
    return exporter.exportSession(session);
  }

  executeBatch(sessions: readonly TrainingSession[], formatId: string): readonly ExportFile[] {
    const exporter = this.registry.get(formatId);
    if (!exporter) {
      throw new Error(`Unsupported export format: ${formatId}`);
    }

    const seenFilenames = new Set<string>();
    return sessions.map((session) => {
      const file = exporter.exportSession(session);
      const uniqueName = ensureUniqueFilename(file.filename, seenFilenames);
      return uniqueName === file.filename ? file : { ...file, filename: uniqueName };
    });
  }

  listSupportedFormats(): readonly { readonly formatId: string; readonly label: string }[] {
    return this.registry.listAll().map((exporter) => ({
      formatId: exporter.formatId,
      label: exporter.label,
    }));
  }
}
