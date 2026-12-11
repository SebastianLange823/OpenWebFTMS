import { describe, expect, it } from "vitest";
import { MetricsSmoother } from "./MetricsSmoother";

describe("MetricsSmoother", () => {
  it("returns raw power for 1s window", () => {
    const smoother = new MetricsSmoother();
    expect(smoother.pushPower(1000, 200, 1)).toBe(200);
    expect(smoother.pushPower(2000, 250, 1)).toBe(250);
  });

  it("computes rolling average inside 3s window and expires older samples", () => {
    const smoother = new MetricsSmoother();
    expect(smoother.pushPower(1000, 100, 3)).toBe(100);
    expect(smoother.pushPower(2000, 200, 3)).toBe(150);
    expect(smoother.pushPower(3000, 300, 3)).toBe(200);
    // 5000ms -> cutoff is 2000ms, so 1000ms sample (100W) drops out
    expect(smoother.pushPower(5000, 300, 3)).toBe(267);
  });
});
