import { describe, expect, it } from "vitest";
import { calculatePowerZone } from "./PowerZoneCalculator";

describe("calculatePowerZone", () => {
  it("classifies recovery, endurance, threshold, and neuromuscular zones accurately", () => {
    expect(calculatePowerZone(100, 200).zone).toBe(1);
    expect(calculatePowerZone(140, 200).zone).toBe(2);
    expect(calculatePowerZone(170, 200).zone).toBe(3);
    expect(calculatePowerZone(200, 200).zone).toBe(4);
    expect(calculatePowerZone(230, 200).zone).toBe(5);
    expect(calculatePowerZone(280, 200).zone).toBe(6);
    expect(calculatePowerZone(350, 200).zone).toBe(7);
  });

  it("handles zero or negative FTP safely", () => {
    expect(calculatePowerZone(150, 0).zone).toBe(2);
  });
});
