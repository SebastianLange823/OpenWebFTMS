import fs from "node:fs";
import path from "node:path";
import type { Workout } from "../../domain/entities/Workout";
import { parseZwoWorkout } from "../../domain/protocols/zwo/zwoParser";

export const DEFAULT_BUNDLED_WORKOUTS_DIR = path.join(process.cwd(), "workouts");

function collectZwoFiles(rootDir: string, currentDir: string, out: string[]): void {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectZwoFiles(rootDir, fullPath, out);
    } else if (entry.isFile() && /\.zwo$/i.test(entry.name)) {
      out.push(path.relative(rootDir, fullPath));
    }
  }
}

function toBuiltinWorkoutId(relativeFilePath: string): string {
  const withoutExtension = relativeFilePath.replace(/\.zwo$/i, "");
  const slug = withoutExtension
    .replaceAll("\\", "-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `builtin-${slug || "workout"}`;
}

/**
 * Loads all bundled `.zwo` workout files from the repository's `workouts/` directory
 * (recursively) at build time / server render time so new standard workouts can be shipped
 * simply by dropping `.zwo` files into the folder without TypeScript changes.
 */
export function loadBundledZwoWorkouts(
  directoryPath: string = DEFAULT_BUNDLED_WORKOUTS_DIR,
): readonly Workout[] {
  if (!fs.existsSync(directoryPath)) {
    return [];
  }

  const relativeFiles: string[] = [];
  collectZwoFiles(directoryPath, directoryPath, relativeFiles);
  relativeFiles.sort((a, b) => a.localeCompare(b));

  const workouts: Workout[] = [];
  for (const relPath of relativeFiles) {
    const absolutePath = path.join(directoryPath, relPath);
    try {
      const xmlContent = fs.readFileSync(absolutePath, "utf8");
      const baseName = path.basename(relPath, path.extname(relPath));
      const parsed = parseZwoWorkout(xmlContent, {
        id: toBuiltinWorkoutId(relPath),
        fallbackName: baseName,
        source: "builtin",
      });
      workouts.push(parsed);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.warn(`[BundledZwoWorkoutLoader] Überspringe ungültige .zwo-Datei „${relPath}“: ${reason}`);
    }
  }

  return workouts;
}
