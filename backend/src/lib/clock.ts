/**
 * Abstraction for current UTC time so time-dependent domain rules can be tested
 * deterministically with a fake clock instead of relying on wall-clock time.
 */
export interface Clock {
  now(): Date;
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
