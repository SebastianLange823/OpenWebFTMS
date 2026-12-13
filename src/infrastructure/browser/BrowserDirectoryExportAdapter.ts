import type { DirectoryExportPort } from "../../application/ports/DirectoryExportPort";
import type { ExportFile } from "../../application/ports/Exporter";

interface WritableStreamLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface FileHandleLike {
  createWritable(): Promise<WritableStreamLike>;
}

interface DirectoryHandleLike {
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
}

type ShowDirectoryPickerFn = (options?: { mode?: "read" | "readwrite" }) => Promise<DirectoryHandleLike>;

function getShowDirectoryPicker(): ShowDirectoryPickerFn | null {
  if (typeof window === "undefined") {
    return null;
  }
  const candidate = (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  if (typeof candidate !== "function") {
    return null;
  }
  return candidate as ShowDirectoryPickerFn;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export class BrowserDirectoryExportAdapter implements DirectoryExportPort {
  isDirectoryExportSupported(): boolean {
    return getShowDirectoryPicker() !== null;
  }

  async exportFilesToDirectory(
    files: readonly ExportFile[],
    onProgress?: (completed: number, total: number) => void,
  ): Promise<"written" | "cancelled"> {
    const picker = getShowDirectoryPicker();
    if (!picker) {
      throw new Error("File System Access API (showDirectoryPicker) is not supported in this browser.");
    }

    let dirHandle: DirectoryHandleLike;
    try {
      dirHandle = await picker({ mode: "readwrite" });
    } catch (error) {
      if (isAbortError(error)) {
        return "cancelled";
      }
      throw error;
    }

    const total = files.length;
    for (let i = 0; i < total; i += 1) {
      const file = files[i]!;
      const handle = await dirHandle.getFileHandle(file.filename, { create: true });
      const writable = await handle.createWritable();
      await writable.write(file.content);
      await writable.close();
      onProgress?.(i + 1, total);
    }

    return "written";
  }
}
