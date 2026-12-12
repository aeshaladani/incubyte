import type { Clock } from "../../src/lib/clock.js";

/**
 * Deterministic test double for Clock so time-dependent rules (event start,
 * booking deadlines, cancellation windows) can be tested without real time.
 */
export class FakeClock implements Clock {
  private current: Date;

  constructor(initialTime: Date | string = "2026-06-01T12:00:00.000Z") {
    this.current = new Date(initialTime);
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  setNow(nextTime: Date | string): void {
    this.current = new Date(nextTime);
  }

  advanceByMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}
