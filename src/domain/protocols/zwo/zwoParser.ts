import type { FtpTestMethod } from "../../entities/UserProfile";
import {
  computeWorkoutDurationSeconds,
  type Workout,
  type WorkoutSource,
  type WorkoutStep,
  type WorkoutStepKind,
} from "../../entities/Workout";

export class ZwoParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ZwoParseError";
  }
}

export interface ParseZwoOptions {
  readonly id?: string | undefined;
  readonly fallbackName?: string | undefined;
  readonly source?: WorkoutSource | undefined;
  readonly importedAtIso?: string | undefined;
}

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

function extractElementText(xml: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)</${tagName}>`, "i");
  const match = regex.exec(xml);
  if (!match?.[1]) {
    return "";
  }
  return decodeXmlEntities(match[1].replace(/<[^>]+>/g, "").trim());
}

function parseAttributes(attrString: string): Map<string, string> {
  const attrs = new Map<string, string>();
  const attrRegex = /([A-Za-z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null = attrRegex.exec(attrString);
  while (match !== null) {
    const key = match[1]?.toLowerCase();
    const rawVal = match[2] ?? match[3] ?? "";
    if (key) {
      attrs.set(key, decodeXmlEntities(rawVal.trim()));
    }
    match = attrRegex.exec(attrString);
  }
  return attrs;
}

function parseNumberAttr(
  attrs: Map<string, string>,
  keys: readonly string[],
): number | undefined {
  for (const key of keys) {
    const raw = attrs.get(key.toLowerCase());
    if (raw !== undefined && raw.length > 0) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return undefined;
}

function extractTags(xml: string): readonly string[] {
  const tagsSectionMatch = /<tags\b[^>]*>([\s\S]*?)<\/tags>/i.exec(xml);
  if (!tagsSectionMatch?.[1]) {
    return [];
  }
  const tags: string[] = [];
  const tagRegex = /<tag\b([^>]*)(?:\/>|>([\s\S]*?)<\/tag>)/gi;
  let match: RegExpExecArray | null = tagRegex.exec(tagsSectionMatch[1]);
  while (match !== null) {
    const attrs = parseAttributes(match[1] ?? "");
    const attrName = attrs.get("name");
    const bodyName = match[2] ? decodeXmlEntities(match[2].trim()) : "";
    const tagValue = attrName || bodyName;
    if (tagValue && !tags.includes(tagValue)) {
      tags.push(tagValue);
    }
    match = tagRegex.exec(tagsSectionMatch[1]);
  }
  return tags;
}

function clampDuration(raw: number | undefined, elementName: string): number {
  if (raw === undefined || raw <= 0) {
    throw new ZwoParseError(`ZWO step <${elementName}> is missing a positive Duration.`);
  }
  return Math.round(raw);
}

function sanitizePowerFactor(raw: number | undefined, fallback: number): number {
  if (raw === undefined || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.max(0, Number(raw.toFixed(4)));
}

function parseOptionalCadence(attrs: Map<string, string>, key: string): number | undefined {
  const raw = parseNumberAttr(attrs, [key]);
  if (raw === undefined || raw <= 0) {
    return undefined;
  }
  return Math.round(raw);
}

function parseOptionalFixedWatts(attrs: Map<string, string>): number | undefined {
  const raw = parseNumberAttr(attrs, ["FixedPowerWatts"]);
  if (raw === undefined || raw <= 0) {
    return undefined;
  }
  return Math.round(raw);
}

function parseOptionalBoolFlag(attrs: Map<string, string>, key: string): boolean {
  const raw = attrs.get(key.toLowerCase())?.toLowerCase();
  return raw === "1" || raw === "true";
}

function parseOptionalLabel(attrs: Map<string, string>, fallback: string): string {
  const raw = attrs.get("label")?.trim();
  return raw && raw.length > 0 ? raw : fallback;
}

function parseOptionalFtpTestMethod(xml: string): FtpTestMethod | undefined {
  const raw = extractElementText(xml, "ftpTestMethod");
  if (raw === "twenty_min" || raw === "ramp" || raw === "two_by_eight_min") {
    return raw;
  }
  return undefined;
}

function createWorkoutStep(params: {
  readonly stepNumber: number;
  readonly kind: WorkoutStepKind;
  readonly label: string;
  readonly durationSeconds: number;
  readonly startPowerFactorFtp: number;
  readonly endPowerFactorFtp: number;
  readonly targetCadenceRpm?: number | undefined;
  readonly fixedPowerWatts?: number | undefined;
  readonly isFtpTestInterval?: boolean | undefined;
}): WorkoutStep {
  return {
    id: `step-${params.stepNumber}`,
    kind: params.kind,
    label: params.label,
    durationSeconds: params.durationSeconds,
    startPowerFactorFtp: params.startPowerFactorFtp,
    endPowerFactorFtp: params.endPowerFactorFtp,
    ...(params.targetCadenceRpm !== undefined
      ? { targetCadenceRpm: params.targetCadenceRpm }
      : {}),
    ...(params.fixedPowerWatts !== undefined
      ? { fixedPowerWatts: params.fixedPowerWatts }
      : {}),
    ...(params.isFtpTestInterval ? { isFtpTestInterval: true } : {}),
  };
}

function parseWorkoutSteps(workoutInnerXml: string): readonly WorkoutStep[] {
  const steps: WorkoutStep[] = [];
  const stepTagRegex = /<(Warmup|Cooldown|SteadyState|Ramp|IntervalsT|FreeRide)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/gi;

  let match: RegExpExecArray | null = stepTagRegex.exec(workoutInnerXml);
  let stepCounter = 0;

  while (match !== null) {
    const rawTag = match[1] ?? "";
    const tagLower = rawTag.toLowerCase();
    const attrs = parseAttributes(match[2] ?? "");
    const fixedPowerWatts = parseOptionalFixedWatts(attrs);
    const isFtpTestInterval = parseOptionalBoolFlag(attrs, "FtpTestInterval");

    if (tagLower === "warmup" || tagLower === "cooldown" || tagLower === "ramp") {
      const durationSeconds = clampDuration(
        parseNumberAttr(attrs, ["Duration"]),
        rawTag,
      );
      const fallbackPower = sanitizePowerFactor(parseNumberAttr(attrs, ["Power"]), 0.6);
      const startPower = sanitizePowerFactor(
        parseNumberAttr(attrs, ["PowerLow"]),
        fallbackPower,
      );
      const endPower = sanitizePowerFactor(
        parseNumberAttr(attrs, ["PowerHigh"]),
        fallbackPower,
      );
      const cadence = parseOptionalCadence(attrs, "Cadence");
      const defaultLabel =
        tagLower === "warmup" ? "Warm-up" : tagLower === "cooldown" ? "Cool-down" : "Rampe";
      stepCounter += 1;
      steps.push(
        createWorkoutStep({
          stepNumber: stepCounter,
          kind: tagLower === "warmup" ? "warmup" : tagLower === "cooldown" ? "cooldown" : "ramp",
          label: parseOptionalLabel(attrs, defaultLabel),
          durationSeconds,
          startPowerFactorFtp: startPower,
          endPowerFactorFtp: endPower,
          targetCadenceRpm: cadence,
          fixedPowerWatts,
          isFtpTestInterval,
        }),
      );
    } else if (tagLower === "steadystate") {
      const durationSeconds = clampDuration(
        parseNumberAttr(attrs, ["Duration"]),
        rawTag,
      );
      const power = sanitizePowerFactor(
        parseNumberAttr(attrs, ["Power", "PowerLow"]),
        0.75,
      );
      const cadence = parseOptionalCadence(attrs, "Cadence");
      const kindOverride = attrs.get("kind")?.toLowerCase();
      const kind: WorkoutStepKind =
        kindOverride === "interval_off" || kindOverride === "interval_on"
          ? kindOverride
          : "steady";
      stepCounter += 1;
      steps.push(
        createWorkoutStep({
          stepNumber: stepCounter,
          kind,
          label: parseOptionalLabel(attrs, `Steady ${Math.round(power * 100)}%`),
          durationSeconds,
          startPowerFactorFtp: power,
          endPowerFactorFtp: power,
          targetCadenceRpm: cadence,
          fixedPowerWatts,
          isFtpTestInterval,
        }),
      );
    } else if (tagLower === "intervalst") {
      const repeatCount = Math.max(
        1,
        Math.round(parseNumberAttr(attrs, ["Repeat"]) ?? 1),
      );
      const onDuration = clampDuration(
        parseNumberAttr(attrs, ["OnDuration"]),
        rawTag,
      );
      const offDuration = clampDuration(
        parseNumberAttr(attrs, ["OffDuration"]),
        rawTag,
      );
      const onPowerLow = sanitizePowerFactor(
        parseNumberAttr(attrs, ["OnPower", "PowerOnLow"]),
        1.0,
      );
      const onPowerHigh = sanitizePowerFactor(
        parseNumberAttr(attrs, ["PowerOnHigh"]),
        onPowerLow,
      );
      const offPowerLow = sanitizePowerFactor(
        parseNumberAttr(attrs, ["OffPower", "PowerOffLow"]),
        0.5,
      );
      const offPowerHigh = sanitizePowerFactor(
        parseNumberAttr(attrs, ["PowerOffHigh"]),
        offPowerLow,
      );
      const cadenceOn = parseOptionalCadence(attrs, "Cadence");
      const cadenceOff = parseOptionalCadence(attrs, "CadenceResting");
      const customOnLabel = attrs.get("onlabel")?.trim();
      const customOffLabel = attrs.get("offlabel")?.trim();

      for (let rep = 1; rep <= repeatCount; rep += 1) {
        stepCounter += 1;
        steps.push(
          createWorkoutStep({
            stepNumber: stepCounter,
            kind: "interval_on",
            label: customOnLabel
              ? `${customOnLabel} #${rep}`
              : `Intervall ${rep}/${repeatCount}`,
            durationSeconds: onDuration,
            startPowerFactorFtp: onPowerLow,
            endPowerFactorFtp: onPowerHigh,
            targetCadenceRpm: cadenceOn,
            isFtpTestInterval,
          }),
        );
        stepCounter += 1;
        steps.push(
          createWorkoutStep({
            stepNumber: stepCounter,
            kind: "interval_off",
            label: customOffLabel
              ? `${customOffLabel} #${rep}`
              : `Erholung ${rep}/${repeatCount}`,
            durationSeconds: offDuration,
            startPowerFactorFtp: offPowerLow,
            endPowerFactorFtp: offPowerHigh,
            targetCadenceRpm: cadenceOff,
          }),
        );
      }
    } else if (tagLower === "freeride") {
      const durationSeconds = clampDuration(
        parseNumberAttr(attrs, ["Duration"]),
        rawTag,
      );
      const cadence = parseOptionalCadence(attrs, "Cadence");
      const basePower = sanitizePowerFactor(parseNumberAttr(attrs, ["Power"]), 0);
      const startPower = sanitizePowerFactor(parseNumberAttr(attrs, ["PowerLow"]), basePower);
      const endPower = sanitizePowerFactor(parseNumberAttr(attrs, ["PowerHigh"]), basePower);
      stepCounter += 1;
      steps.push(
        createWorkoutStep({
          stepNumber: stepCounter,
          kind: "freeride",
          label: parseOptionalLabel(attrs, "Freies Fahren"),
          durationSeconds,
          startPowerFactorFtp: startPower,
          endPowerFactorFtp: endPower,
          targetCadenceRpm: cadence,
          isFtpTestInterval,
        }),
      );
    }

    match = stepTagRegex.exec(workoutInnerXml);
  }

  return steps;
}

export function parseZwoWorkout(xmlContent: string, options: ParseZwoOptions = {}): Workout {
  const sanitized = stripCommentsAndCdata(xmlContent).trim();
  if (!sanitized || !/<workout_file\b/i.test(sanitized)) {
    throw new ZwoParseError("Invalid .zwo file: missing <workout_file> root element.");
  }

  const workoutBodyMatch = /<workout\b[^>]*>([\s\S]*?)<\/workout>/i.exec(sanitized);
  if (!workoutBodyMatch?.[1]) {
    throw new ZwoParseError("Invalid .zwo file: missing <workout> section.");
  }

  const steps = parseWorkoutSteps(workoutBodyMatch[1]);
  if (steps.length === 0) {
    throw new ZwoParseError("The .zwo <workout> section contains no supported interval steps.");
  }

  const rawName = extractElementText(sanitized, "name");
  const cleanFallback = options.fallbackName?.replace(/\.zwo$/i, "").trim();
  const name = rawName || cleanFallback || "Importiertes Workout";
  const author = extractElementText(sanitized, "author") || "Unbekannt";
  const description = extractElementText(sanitized, "description");
  const tags = extractTags(sanitized);
  const ftpTestMethod = parseOptionalFtpTestMethod(sanitized);
  const source: WorkoutSource = options.source ?? "imported";
  const importedAtIso =
    options.importedAtIso ?? (source === "imported" ? new Date().toISOString() : undefined);
  const id =
    options.id ??
    `zwo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    name,
    author,
    description,
    tags,
    steps,
    totalDurationSeconds: computeWorkoutDurationSeconds(steps),
    source,
    ...(importedAtIso !== undefined ? { importedAtIso } : {}),
    ...(ftpTestMethod !== undefined ? { ftpTestMethod } : {}),
  };
}
