import {
  findDuplicateSessionId,
  parseTcxSession,
} from "../../domain/protocols/tcx/tcxParser";
import type { SessionRepository } from "../ports/SessionRepository";

export interface TcxImportFileInput {
  readonly filename: string;
  readonly content: string;
}

export interface TcxBatchImportFailure {
  readonly filename: string;
  readonly reason: string;
}

export interface TcxBatchImportReport {
  readonly totalFiles: number;
  readonly importedCount: number;
  readonly skippedDuplicateCount: number;
  readonly failedFiles: readonly TcxBatchImportFailure[];
}

export class ImportTcxSessionsUseCase {
  constructor(private readonly sessionRepository: SessionRepository) {}

  async execute(inputs: readonly TcxImportFileInput[]): Promise<TcxBatchImportReport> {
    const existingSessions = await this.sessionRepository.listSessions();
    const knownSessions = [...existingSessions];

    let importedCount = 0;
    let skippedDuplicateCount = 0;
    const failedFiles: TcxBatchImportFailure[] = [];

    for (const input of inputs) {
      try {
        const parsed = parseTcxSession(input.content, {
          filename: input.filename,
        });
        const duplicateId = findDuplicateSessionId(parsed, knownSessions);
        if (duplicateId !== null) {
          skippedDuplicateCount += 1;
          continue;
        }

        await this.sessionRepository.saveSession(parsed);
        knownSessions.push(parsed);
        importedCount += 1;
      } catch (error) {
        failedFiles.push({
          filename: input.filename,
          reason:
            error instanceof Error
              ? error.message
              : "Unbekannter Fehler beim Einlesen der TCX-Datei.",
        });
      }
    }

    return {
      totalFiles: inputs.length,
      importedCount,
      skippedDuplicateCount,
      failedFiles,
    };
  }
}
