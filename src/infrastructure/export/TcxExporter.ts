import type { ExportFile, WorkoutExporter } from "../../application/ports/Exporter";
import type { TrainingSession } from "../../domain/entities/TrainingSession";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export class TcxExporter implements WorkoutExporter {
  readonly formatId = "tcx";
  readonly label = "Training Center XML (.tcx)";
  readonly extension = "tcx";

  exportSession(session: TrainingSession): ExportFile {
    const safeDate = session.startedAtIso.slice(0, 10);
    const filename = `OpenWebFTMS-${safeDate}-${session.id}.tcx`;

    const trackpoints = session.samples
      .map((sample) => {
        const timeIso = new Date(sample.timestampMs).toISOString();
        const distanceTag =
          sample.distanceMeters !== undefined
            ? `\n            <DistanceMeters>${sample.distanceMeters.toFixed(1)}</DistanceMeters>`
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
            ? `\n                <Speed>${(sample.speedKmh / 3.6).toFixed(2)}</Speed>`
            : "";
        const tpxWatts =
          sample.powerWatts !== undefined
            ? `\n                <Watts>${Math.round(sample.powerWatts)}</Watts>`
            : "";
        const extensionsTag =
          tpxSpeed || tpxWatts
            ? `\n            <Extensions>\n              <TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2">${tpxSpeed}${tpxWatts}\n              </TPX>\n            </Extensions>`
            : "";

        return `          <Trackpoint>
            <Time>${timeIso}</Time>${distanceTag}${hrTag}${cadenceTag}${extensionsTag}
          </Trackpoint>`;
      })
      .join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2 http://www.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd">
  <Activities>
    <Activity Sport="Biking">
      <Id>${escapeXml(session.startedAtIso)}</Id>
      <Lap StartTime="${escapeXml(session.startedAtIso)}">
        <TotalTimeSeconds>${session.elapsedSeconds}</TotalTimeSeconds>
        <DistanceMeters>${session.totalDistanceMeters}</DistanceMeters>
        <MaximumSpeed>0</MaximumSpeed>
        <Calories>0</Calories>
        <Intensity>Active</Intensity>
        <TriggerMethod>Manual</TriggerMethod>
        <Track>
${trackpoints}
        </Track>
      </Lap>
      <Notes>${escapeXml(`Recorded with OpenWebFTMS (${session.trainerName})`)}</Notes>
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
