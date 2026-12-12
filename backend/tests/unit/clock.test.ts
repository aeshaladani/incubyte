import { describe, expect, it } from "vitest";
import { SystemClock } from "../../src/lib/clock.js";
import { FakeClock } from "../helpers/fakeClock.js";

describe("Clock", () => {
  it("SystemClock returns a Date close to current wall-clock time", () => {
    const clock = new SystemClock();
    const before = Date.now();
    const now = clock.now();
    const after = Date.now();

    expect(now).toBeInstanceOf(Date);
    expect(now.getTime()).toBeGreaterThanOrEqual(before);
    expect(now.getTime()).toBeLessThanOrEqual(after);
  });

  it("FakeClock returns deterministic defensive copies and supports advancing time", () => {
    const clock = new FakeClock("2026-07-01T10:00:00.000Z");

    const first = clock.now();
    first.setUTCFullYear(2030);

    expect(clock.now().toISOString()).toBe("2026-07-01T10:00:00.000Z");

    clock.advanceByMs(60_000);
    expect(clock.now().toISOString()).toBe("2026-07-01T10:01:00.000Z");

    clock.setNow("2026-08-01T00:00:00.000Z");
    expect(clock.now().toISOString()).toBe("2026-08-01T00:00:00.000Z");
  });
});
