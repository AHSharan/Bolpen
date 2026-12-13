import { describe, expect, it, vi } from 'vitest';
import { loadAgain, WAITS_MS } from '../web/src/ui/screens/load-again';

// A screen whose files do not arrive the first time is asked for again.

/** Fails with each of these in turn, then gives the screen. */
const flaky = (...errors: Error[]) =>
  vi.fn(async () => {
    const e = errors.shift();
    if (e) throw e;
    return 'screen';
  });

describe('loading a screen again', () => {
  it('asks once when it arrives, and waits before each new try when it does not', async () => {
    const waited: number[] = [];
    const note = async (ms: number) => void waited.push(ms);
    const good = flaky();
    expect(await loadAgain(good, note)).toBe('screen');
    expect(good).toHaveBeenCalledTimes(1);
    const bad = flaky(new Error('Failed to fetch dynamically imported module'), new Error('again'));
    expect(await loadAgain(bad, note)).toBe('screen');
    expect(bad).toHaveBeenCalledTimes(3);
    expect(waited).toEqual(WAITS_MS.slice(0, 2));
  });

  it('gives the last reason when every try failed', async () => {
    const never = vi.fn(async () => Promise.reject(new Error('offline')));
    await expect(loadAgain(never, async () => {})).rejects.toThrow('offline');
    expect(never).toHaveBeenCalledTimes(WAITS_MS.length + 1);
  });
});
