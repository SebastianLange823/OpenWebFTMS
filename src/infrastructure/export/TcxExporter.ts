import type { ExportFile, WorkoutExporter } from "../../application/ports/Exporter";
import type { TelemetrySample } from "../../domain/entities/TelemetrySample";
import type { TrainingSession } from "../../domain/entities/TrainingSession";

const KMH_TO_MPS_DIVISOR = 3.6;
const MAX_WALL_CLOCK_GAP_SECONDS = 30;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function computeDeltaSeconds(
  current: TelemetrySample,
  previous: TelemetrySample | undefined,
): number {
  if (!previous) {
    return 0;
  }
  if (current.elapsedSeconds !== undefined && previous.elapsedSeconds !== undefined) {
    return Math.max(0, current.elapsedSeconds - previous.elapsedSeconds);
  }
  const wallDelta = (current.timestampMs - previous.timestampMs) / 1000;
  return Math.max(0, Math.min(MAX_WALL_CLOCK_GAP_SECONDS, wallDelta));
}

export class TcxExporter implements WorkoutExporter {
  readonly formatId = "tcx";
  readonly label = "Training Center XML (.tcx)";
  readonly extension = "tcx";

  exportSession(session: TrainingSession): ExportFile {
    const safeDate = session.startedAtIso.slice(0, 10);
    const filename = `OpenWebFTMS-${safeDate}-${session.id}.tcx`;

    const hasExplicitDistance = session.samples.some(
      (s) => s.distanceMeters !== undefined && s.distanceMeters > 0,
    );
    const hasSpeedOrDistance = session.samples.some(
      (s) => s.distanceMeters !== undefined || s.speedKmh !== undefined,
    );

    let cumulativeDistanceMeters = 0;
    let maxSpeedMps = 0;

    const trackpoints = session.samples
      .map((sample, index) => {
        const previous = index > 0 ? session.samples[index - 1] : undefined;
        const dtSeconds = computeDeltaSeconds(sample, previous);

        if (hasExplicitDistance && sample.distanceMeters !== undefined) {
          if (sample.distanceMeters > cumulativeDistanceMeters) {
            cumulativeDistanceMeters = sample.distanceMeters;
          }
        } else if (sample.speedKmh !== undefined && sample.speedKmh > 0 && dtSeconds > 0) {
          cumulativeDistanceMeters += (sample.speedKmh / KMH_TO_MPS_DIVISOR) * dtSeconds;
        }

        if (sample.speedKmh !== undefined && sample.speedKmh > 0) {
          const speedMps = sample.speedKmh / KMH_TO_MPS_DIVISOR;
          if (speedMps > maxSpeedMps) {
            maxSpeedMps = speedMps;
          }
        }

        const timeIso = new Date(sample.timestampMs).toISOString();
        const distanceTag = hasSpeedOrDistance
          ? `\n            <DistanceMeters>${cumulativeDistanceMeters.toFixed(1)}</DistanceMeters>`
          : "";
        const hrTag =
          sample.heartRateBpm !== undefined
            ? `\n            <HeartRateBpm><Value>${Math.round(sample.heartRateBpm)}</Value></HeartRateBpm>`
            : "";
        const cadenceTag =
          sample.cadenceRpm !== undefined
            ? `\n            <Cadence>${Math.round(sample.cadenceRpm)}</Cadence>`
            : "";

        const tpxSpeed =
          sample.speedKmh !== undefined
            ? `\n                <ns3:Speed>${(sample.speedKmh / KMH_TO_MPS_DIVISOR).toFixed(2)}</ns3:Speed>`
            : "";
        const tpxWatts =
          sample.powerWatts !== undefined
            ? `\n                <ns3:Watts>${Math.round(sample.powerWatts)}</ns3:Watts>`
            : "";
        const extensionsTag =
          tpxSpeed || tpxWatts
            ? `\n            <Extensions>\n              <ns3:TPX>${tpxSpeed}${tpxWatts}\n              </ns3:TPX>\n            </Extensions>`
            : "";

        return `          <Trackpoint>
            <Time>${timeIso}</Time>${distanceTag}${hrTag}${cadenceTag}${extensionsTag}
          </Trackpoint>`;
      })
      .join("\n");

    const lapDistanceMeters = Number(
      Math.max(session.totalDistanceMeters, cumulativeDistanceMeters).toFixed(1),
    );
    const maxSpeedFormatted = maxSpeedMps > 0 ? maxSpeedMps.toFixed(2) : "0";
    const avgHrTag =
      session.averageHeartRateBpm !== undefined
        ? `\n        <AverageHeartRateBpm><Value>${Math.round(session.averageHeartRateBpm)}</Value></AverageHeartRateBpm>`
        : "";
    const maxHrTag =
      session.maxHeartRateBpm !== undefined
        ? `\n        <MaximumHeartRateBpm><Value>${Math.round(session.maxHeartRateBpm)}</Value></MaximumHeartRateBpm>`
        : "";

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2" xsi:schemaLocation="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2 http://www.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd">
  <Activities>
    <Activity Sport="Biking">
      <Id>${escapeXml(session.startedAtIso)}</Id>
      <Lap StartTime="${escapeXml(session.startedAtIso)}">
        <TotalTimeSeconds>${session.elapsedSeconds}</TotalTimeSeconds>
        <DistanceMeters>${lapDistanceMeters}</DistanceMeters>
        <MaximumSpeed>${maxSpeedFormatted}</MaximumSpeed>
        <Calories>0</Calories>${avgHrTag}${maxHrTag}
        <Intensity>Active</Intensity>
        <TriggerMethod>Manual</TriggerMethod>
        <Track>
${trackpoints}
        </Track>
      </Lap>
      <Notes>${escapeXml(`Recorded with OpenWebFTMS (${session.trainerName})`)}</Notes>
      <Creator xsi:type="Device_t">
        <Name>${escapeXml(session.trainerName)}</Name>
        <UnitId>0</UnitId>
        <ProductID>0</ProductID>
        <Version>
          <VersionMajor>1</VersionMajor>
          <VersionMinor>0</VersionMinor>
        </Version>
      </Creator>
    </Activity>
  </Activities>
</TrainingCenterDatabase>
`;

    return {
      filename,
      mimeType: "application/vnd.garmin.tcx+xml",
      content: xml,
    };
  }
}
