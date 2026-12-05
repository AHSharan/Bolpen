import { computed, signal } from '@preact/signals';

// Bolpen's own speed: from the moment the speech engine hands over a final result (or a typed
// line is sent) to the frame that shows the change. Saving the voice clip, logging the event,
// interpreting and drawing all count. The speech engine's own time is not counted: it depends on
// the network and the browser, not on Bolpen.

export interface SpeedStats {
  count: number;
  /** Nearest-rank median, in ms. */
  median: number;
  /** Nearest-rank 95th percentile, in ms: 1 line in 20 was slower than this. */
  p95: number;
}

/** Median and 95th percentile of a list of times, by the nearest-rank method. */
export function summarise(samples: number[]): SpeedStats | null {
  if (!samples.length) return null;
  const s = [...samples].sort((a, b) => a - b);
  const rank = (q: number) => s[Math.min(s.length, Math.max(1, Math.ceil(q * s.length))) - 1];
  return { count: s.length, median: rank(0.5), p95: rank(0.95) };
}

const MAX_SAMPLES = 500;
const samples = signal<number[]>([]);

/** The latest measurement, for the live readout. */
export const lastSpeed = signal<{ ms: number; at: number } | null>(null);
export const speedStats = computed(() => summarise(samples.value));

export function resetSpeed() {
  samples.value = [];
  lastSpeed.value = null;
}

export function recordSpeed(ms: number) {
  const v = Math.max(0, Math.round(ms));
  samples.value = [...samples.value.slice(-(MAX_SAMPLES - 1)), v];
  lastSpeed.value = { ms: v, at: performance.now() };
}

/**
 * Records the time from `start` to the next frame. Nothing waits for it: the next utterance is
 * handled straight away. Rendering runs in a microtask, so by the next animation frame the change
 * is in the page and is painted right after.
 */
export function measureFrom(start: number) {
  if (typeof requestAnimationFrame !== 'function') {
    recordSpeed(performance.now() - start);
    return;
  }
  requestAnimationFrame(() => recordSpeed(performance.now() - start));
}
