import type { ExportFile } from "./Exporter";

export interface DirectoryExportPort {
  isDirectoryExportSupported(): boolean;
  exportFilesToDirectory(
    files: readonly ExportFile[],
    onProgress?: (completed: number, total: number) => void,
  ): Promise<"written" | "cancelled">;
}
