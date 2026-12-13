import { describe, expect, it } from "vitest";
import { TcxParseError, findDuplicateSessionId, parseTcxSession } from "./tcxParser";

const VALID_OPENWEBFTMS_TCX = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities>
    <Activity Sport="Biking">
      <Id>2026-12-10T18:00:00.000Z</Id>
      <Lap StartTime="2026-12-10T18:00:00.000Z">
        <TotalTimeSeconds>120</TotalTimeSeconds>
        <DistanceMeters>1200</DistanceMeters>
        <Track>
          <Trackpoint>
            <Time>2026-12-10T18:00:00.000Z</Time>
            <DistanceMeters>0.0</DistanceMeters>
            <HeartRateBpm><Value>135</Value></HeartRateBpm>
            <Cadence>88</Cadence>
            <Extensions>
              <TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
                <Speed>9.50</Speed>
                <Watts>210</Watts>
              </TPX>
            </Extensions>
          </Trackpoint>
          <Trackpoint>
            <Time>2026-12-10T18:02:00.000Z</Time>
            <DistanceMeters>1200.0</DistanceMeters>
            <HeartRateBpm><Value>152</Value></HeartRateBpm>
            <Cadence>94</Cadence>
            <Extensions>
              <TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
                <Speed>10.50</Speed>
                <Watts>250</Watts>
              </TPX>
            </Extensions>
          </Trackpoint>
        </Track>
      </Lap>
      <Notes>Recorded with OpenWebFTMS (Kickr Core &amp; Sim)</Notes>
    </Activity>
  </Activities>
</TrainingCenterDatabase>`;

const NAMESPACED_MULTI_LAP_TCX = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
  <Activities>
    <Activity Sport="Biking">
      <Id>2026-12-11T09:00:00Z</Id>
      <Lap StartTime="2026-12-11T09:00:00Z">
        <TotalTimeSeconds>60</TotalTimeSeconds>
        <DistanceMeters>500</DistanceMeters>
        <Track>
          <Trackpoint>
            <Time>2026-12-11T09:00:30Z</Time>
            <DistanceMeters>250</DistanceMeters>
            <Extensions>
              <ns3:TPX>
                <ns3:Watts>180</ns3:Watts>
                <ns3:Speed>8.33</ns3:Speed>
              </ns3:TPX>
            </Extensions>
          </Trackpoint>
        </Track>
      </Lap>
      <Lap StartTime="2026-12-11T09:01:00Z">
        <TotalTimeSeconds>60</TotalTimeSeconds>
        <DistanceMeters>500</DistanceMeters>
        <Track>
          <Trackpoint>
            <Time>2026-12-11T09:02:00Z</Time>
            <DistanceMeters>1000</DistanceMeters>
            <HeartRateBpm><Value>148</Value></HeartRateBpm>
            <Cadence>90</Cadence>
            <Extensions>
              <ns3:TPX>
                <ns3:Watts>220</ns3:Watts>
              </ns3:TPX>
            </Extensions>
          </Trackpoint>
        </Track>
      </Lap>
      <Creator><Name>Garmin Edge 840</Name></Creator>
    </Activity>
  </Activities>
</TrainingCenterDatabase>`;

describe("parseTcxSession", () => {
  it("AC-01: parses OpenWebFTMS TCX including notes trainer name, watts, HR, cadence and speed", () => {
    const parsed = parseTcxSession(VALID_OPENWEBFTMS_TCX, { id: "tcx-1" });

    expect(parsed.id).toBe("tcx-1");
    expect(parsed.trainerName).toBe("Kickr Core & Sim");
    expect(parsed.startedAtIso).toBe("2026-12-10T18:00:00.000Z");
    expect(parsed.elapsedSeconds).toBe(120);
    expect(parsed.totalDistanceMeters).toBe(1200);
    expect(parsed.averagePowerWatts).toBe(230);
    expect(parsed.maxPowerWatts).toBe(250);
    expect(parsed.averageCadenceRpm).toBe(91);
    expect(parsed.averageHeartRateBpm).toBe(144);
    expect(parsed.maxHeartRateBpm).toBe(152);
    expect(parsed.status).toBe("completed");
    expect(parsed.samples).toHaveLength(2);
    expect(parsed.samples[0]).toMatchObject({
      elapsedSeconds: 0,
      powerWatts: 210,
      cadenceRpm: 88,
      speedKmh: 34.2,
      heartRateBpm: 135,
      distanceMeters: 0,
    });
    expect(parsed.samples[1]).toMatchObject({
      elapsedSeconds: 120,
      powerWatts: 250,
      speedKmh: 37.8,
      distanceMeters: 1200,
    });
  });

  it("AC-02: parses namespaced ns3:TPX and multi-lap third-party TCX files", () => {
    const parsed = parseTcxSession(NAMESPACED_MULTI_LAP_TCX);

    expect(parsed.trainerName).toBe("Garmin Edge 840");
    expect(parsed.elapsedSeconds).toBe(120);
    expect(parsed.totalDistanceMeters).toBe(1000);
    expect(parsed.averagePowerWatts).toBe(200);
    expect(parsed.averageHeartRateBpm).toBe(148);
    expect(parsed.samples[0]).toMatchObject({
      elapsedSeconds: 30,
      powerWatts: 180,
      speedKmh: 30,
    });
  });

  it("throws TcxParseError on invalid XML or missing trackpoints", () => {
    expect(() => parseTcxSession("")).toThrow(TcxParseError);
    expect(() => parseTcxSession("<Invalid/>")).toThrow(TcxParseError);
    expect(() =>
      parseTcxSession(
        "<TrainingCenterDatabase><Activities><Activity><Lap/></Activity></Activities></TrainingCenterDatabase>",
      ),
    ).toThrow(TcxParseError);
  });

  it("detects duplicate sessions by start timestamp, duration and distance", () => {
    const first = parseTcxSession(VALID_OPENWEBFTMS_TCX, { id: "s-existing" });
    const duplicate = parseTcxSession(VALID_OPENWEBFTMS_TCX, { id: "s-new" });
    const different = parseTcxSession(NAMESPACED_MULTI_LAP_TCX, { id: "s-other" });

    expect(findDuplicateSessionId(duplicate, [first])).toBe("s-existing");
    expect(findDuplicateSessionId(different, [first])).toBeNull();
  });
});
