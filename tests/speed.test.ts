import { describe, expect, it } from 'vitest';
import { recordSpeed, resetSpeed, speedStats, summarise } from '../web/src/state/speed';

describe('speed statistics', () => {
  it('is empty with no lines', () => {
    expect(summarise([])).toBeNull();
  });

  it('uses the nearest-rank median and 95th percentile', () => {
    expect(summarise([12])).toEqual({ count: 1, median: 12, p95: 12 });
    expect(summarise([30, 10, 20])).toEqual({ count: 3, median: 20, p95: 30 });
    const hundred = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(summarise(hundred)).toEqual({ count: 100, median: 50, p95: 95 });
  });

  it('records whole milliseconds, never below zero, and resets for a new exam', () => {
    resetSpeed();
    recordSpeed(12.6);
    recordSpeed(-3);
    expect(speedStats.value).toEqual({ count: 2, median: 0, p95: 13 });
    resetSpeed();
    expect(speedStats.value).toBeNull();
  });
});
