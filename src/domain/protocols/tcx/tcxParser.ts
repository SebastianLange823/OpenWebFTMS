import type { TelemetrySample } from "../../entities/TelemetrySample";
import {
  summarizeSessionSamples,
  type TrainingSession,
} from "../../entities/TrainingSession";

export class TcxParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TcxParseError";
  }
}

export interface ParseTcxOptions {
  readonly id?: string | undefined;
  readonly fallbackTrainerName?: string | undefined;
  readonly filename?: string | undefined;
}

const MPS_TO_KMH = 3.6;
const DUPLICATE_TIME_TOLERANCE_MS = 2000;
const DUPLICATE_DURATION_TOLERANCE_SECONDS = 2;
const DUPLICATE_DISTANCE_TOLERANCE_METERS = 5;

function decodeXmlEntities(text: string): string {
  return text
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");
}

function stripCommentsAndCdata(xml: string): string {
  return xml
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner: string) => inner);
}

function extractTagText(xml: string, localTagName: string): string | undefined {
  const regex = new RegExp(
    `<(?:[A-Za-z0-9_-]+:)?${localTagName}\\b[^>]*>([\\s\\S]*?)</(?:[A-Za-z0-9_-]+:)?${localTagName}>`,
    "i",
  );
  const match = regex.exec(xml);
  if (match?.[1] === undefined) {
    return undefined;
  }
  const clean = decodeXmlEntities(match[1].replace(/<[^>]+>/g, "").trim());
  return clean.length > 0 ? clean : undefined;
}

function extractNestedNumber(xml: string, parentTag: string, childTag: string): number | undefined {
  const parentRegex = new RegExp(
    `<(?:[A-Za-z0-9_-]+:)?${parentTag}\\b[^>]*>([\\s\\S]*?)</(?:[A-Za-z0-9_-]+:)?${parentTag}>`,
    "i",
  );
  const parentMatch = parentRegex.exec(xml);
  if (!parentMatch?.[1]) {
    return undefined;
  }
  return extractFiniteNumber(parentMatch[1], childTag);
}

function extractFiniteNumber(xml: string, localTagName: string): number | undefined {
  const text = extractTagText(xml, localTagName);
  if (text === undefined) {
    return undefined;
  }
  const num = Number(text);
  return Number.isFinite(num) ? num : undefined;
}

function extractStartTimeAttr(lapOpeningOrFull: string): string | undefined {
  const match = /\bStartTime\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(lapOpeningOrFull);
  const val = (match?.[1] ?? match?.[2] ?? "").trim();
  return val.length > 0 ? val : undefined;
}

function extractTrainerName(activityXml: string, fallback: string): string {
  const notes = extractTagText(activityXml, "Notes");
  if (notes) {
    const recordedMatch = /^Recorded with (?:OpenWebFTMS|WebFTMS)\s*\((.+)\)$/i.exec(notes);
    if (recordedMatch?.[1]?.trim()) {
      return recordedMatch[1].trim();
    }
    return notes;
  }

  const creatorName = extractNestedTagText(activityXml, "Creator", "Name");
  if (creatorName) {
    return creatorName;
  }

  return fallback;
}

function extractNestedTagText(xml: string, parentTag: string, childTag: string): string | undefined {
  const parentRegex = new RegExp(
    `<(?:[A-Za-z0-9_-]+:)?${parentTag}\\b[^>]*>([\\s\\S]*?)</(?:[A-Za-z0-9_-]+:)?${parentTag}>`,
    "i",
  );
  const parentMatch = parentRegex.exec(xml);
  if (!parentMatch?.[1]) {
    return undefined;
  }
  return extractTagText(parentMatch[1], childTag);
}

function sanitizeFilenameSlug(filename: string | undefined): string {
  if (!filename) {
    return "import";
  }
  return (
    filename
      .replace(/\.tcx$/i, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24) || "import"
  );
}

/**
 * Parses a Training Center XML (`.tcx`) file into a completed `TrainingSession` domain object.
 * Pure TypeScript without DOMParser so 100% unit-testable in Node (`ARCH-01`).
 */
export function parseTcxSession(
  xmlContent: string,
  options: ParseTcxOptions = {},
): TrainingSession {
  if (!xmlContent || xmlContent.trim().length === 0) {
    throw new TcxParseError("TCX-Datei ist leer.");
  }

  const cleanXml = stripCommentsAndCdata(xmlContent);
  const dbMatch =
    /<(?:[A-Za-z0-9_-]+:)?TrainingCenterDatabase\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?TrainingCenterDatabase>/i.exec(
      cleanXml,
    );
  if (!dbMatch?.[1]) {
    throw new TcxParseError("Ungültige TCX-Datei: <TrainingCenterDatabase>-Element fehlt.");
  }

  const activityMatch =
    /<(?:[A-Za-z0-9_-]+:)?Activity\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?Activity>/i.exec(
      dbMatch[1],
    );
  if (!activityMatch?.[1]) {
    throw new TcxParseError("Ungültige TCX-Datei: Kein <Activity>-Element gefunden.");
  }
  const activityXml = activityMatch[1];

  const trainerName = extractTrainerName(
    activityXml,
    options.fallbackTrainerName ?? "TCX Import",
  );

  // Collect Lap-level totals as fallback metadata
  let lapTotalTimeSeconds = 0;
  let lapTotalDistanceMeters = 0;
  let firstLapStartIso: string | undefined;
  const lapRegex =
    /<(?:[A-Za-z0-9_-]+:)?Lap\b([^>]*)>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?Lap>/gi;
  let lapMatch = lapRegex.exec(activityXml);
  while (lapMatch !== null) {
    if (!firstLapStartIso && lapMatch[1]) {
      firstLapStartIso = extractStartTimeAttr(lapMatch[1]);
    }
    const lapBody = lapMatch[2] ?? "";
    const lapTime = extractFiniteNumber(lapBody, "TotalTimeSeconds");
    if (lapTime !== undefined && lapTime > 0) {
      lapTotalTimeSeconds += lapTime;
    }
    const lapDist = extractFiniteNumber(lapBody, "DistanceMeters");
    if (lapDist !== undefined && lapDist > 0) {
      lapTotalDistanceMeters += lapDist;
    }
    lapMatch = lapRegex.exec(activityXml);
  }

  // Extract Trackpoints in sequence
  const rawSamples: {
    timestampMs: number;
    powerWatts?: number;
    cadenceRpm?: number;
    speedKmh?: number;
    distanceMeters?: number;
    heartRateBpm?: number;
  }[] = [];

  const trackpointRegex =
    /<(?:[A-Za-z0-9_-]+:)?Trackpoint\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?Trackpoint>/gi;
  let tpMatch = trackpointRegex.exec(activityXml);
  while (tpMatch !== null) {
    const tpXml = tpMatch[1] ?? "";
    const timeText = extractTagText(tpXml, "Time");
    const parsedTimeMs = timeText !== undefined ? Date.parse(timeText) : Number.NaN;
    if (!Number.isFinite(parsedTimeMs)) {
      tpMatch = trackpointRegex.exec(activityXml);
      continue;
    }

    const distanceMeters = extractFiniteNumber(tpXml, "DistanceMeters");
    const heartRateRaw =
      extractNestedNumber(tpXml, "HeartRateBpm", "Value") ??
      extractFiniteNumber(tpXml, "HeartRateBpm");
    const cadenceRaw = extractFiniteNumber(tpXml, "Cadence");
    const wattsRaw = extractFiniteNumber(tpXml, "Watts");
    const speedMpsRaw = extractFiniteNumber(tpXml, "Speed");

    rawSamples.push({
      timestampMs: parsedTimeMs,
      ...(wattsRaw !== undefined && wattsRaw >= 0 ? { powerWatts: Math.round(wattsRaw) } : {}),
      ...(cadenceRaw !== undefined && cadenceRaw >= 0
        ? { cadenceRpm: Math.round(cadenceRaw) }
        : {}),
      ...(speedMpsRaw !== undefined && speedMpsRaw >= 0
        ? { speedKmh: Number((speedMpsRaw * MPS_TO_KMH).toFixed(1)) }
        : {}),
      ...(distanceMeters !== undefined && distanceMeters >= 0
        ? { distanceMeters: Number(distanceMeters.toFixed(1)) }
        : {}),
      ...(heartRateRaw !== undefined && heartRateRaw > 0
        ? { heartRateBpm: Math.round(heartRateRaw) }
        : {}),
    });

    tpMatch = trackpointRegex.exec(activityXml);
  }

  if (rawSamples.length === 0) {
    throw new TcxParseError("TCX-Datei enthält keine gültigen <Trackpoint>-Messpunkte.");
  }

  rawSamples.sort((a, b) => a.timestampMs - b.timestampMs);

  const firstSampleMs = rawSamples[0]!.timestampMs;
  const lastSampleMs = rawSamples[rawSamples.length - 1]!.timestampMs;

  const activityIdRaw = extractTagText(activityXml, "Id");
  const activityIdMs = activityIdRaw !== undefined ? Date.parse(activityIdRaw) : Number.NaN;
  const lapStartMs = firstLapStartIso !== undefined ? Date.parse(firstLapStartIso) : Number.NaN;

  const startedAtMs = Number.isFinite(activityIdMs)
    ? activityIdMs
    : Number.isFinite(lapStartMs)
      ? lapStartMs
      : firstSampleMs;
  const startedAtIso = new Date(startedAtMs).toISOString();

  const samples: TelemetrySample[] = rawSamples.map((raw) => ({
    ...raw,
    elapsedSeconds: Math.max(0, Math.round((raw.timestampMs - startedAtMs) / 1000)),
  }));

  const summary = summarizeSessionSamples(samples);
  const trackElapsedSeconds = Math.max(0, Math.round((lastSampleMs - startedAtMs) / 1000));
  const elapsedSeconds =
    lapTotalTimeSeconds > 0
      ? Math.max(trackElapsedSeconds, Math.round(lapTotalTimeSeconds))
      : trackElapsedSeconds;
  const endedAtIso = new Date(Math.max(lastSampleMs, startedAtMs + elapsedSeconds * 1000)).toISOString();

  const totalDistanceMeters =
    summary.totalDistanceMeters > 0
      ? summary.totalDistanceMeters
      : Math.round(lapTotalDistanceMeters);

  const id =
    options.id ??
    `tcx-${startedAtMs}-${sanitizeFilenameSlug(options.filename)}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id,
    trainerName,
    startedAtIso,
    endedAtIso,
    elapsedSeconds,
    totalDistanceMeters,
    averagePowerWatts: summary.averagePowerWatts,
    maxPowerWatts: summary.maxPowerWatts,
    averageCadenceRpm: summary.averageCadenceRpm,
    ...(summary.averageHeartRateBpm !== undefined
      ? { averageHeartRateBpm: summary.averageHeartRateBpm }
      : {}),
    ...(summary.maxHeartRateBpm !== undefined
      ? { maxHeartRateBpm: summary.maxHeartRateBpm }
      : {}),
    status: "completed",
    syncStatus: "pending",
    samples,
  };
}

export function findDuplicateSessionId(
  candidate: TrainingSession,
  existingSessions: readonly TrainingSession[],
): string | null {
  const candidateStartMs = Date.parse(candidate.startedAtIso);
  for (const existing of existingSessions) {
    const existingStartMs = Date.parse(existing.startedAtIso);
    const sameStart =
      Number.isFinite(candidateStartMs) && Number.isFinite(existingStartMs)
        ? Math.abs(candidateStartMs - existingStartMs) <= DUPLICATE_TIME_TOLERANCE_MS
        : existing.startedAtIso === candidate.startedAtIso;

    if (!sameStart) {
      continue;
    }

    const sameDuration =
      Math.abs(existing.elapsedSeconds - candidate.elapsedSeconds) <=
      DUPLICATE_DURATION_TOLERANCE_SECONDS;
    const sameDistance =
      Math.abs(existing.totalDistanceMeters - candidate.totalDistanceMeters) <=
      DUPLICATE_DISTANCE_TOLERANCE_METERS;

    if (sameDuration && sameDistance) {
      return existing.id;
    }
  }
  return null;
}
