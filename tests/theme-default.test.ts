import { afterEach, describe, expect, it, vi } from 'vitest';

// A new visitor sees the light theme; a saved choice (including "Automatic") still wins.

function stubStorage(saved: Record<string, string>) {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => (k in saved ? saved[k] : null),
    setItem: (k: string, v: string) => (saved[k] = v),
  });
  vi.stubGlobal('document', { documentElement: { dataset: {} as Record<string, string>, style: { setProperty() {} } } });
}

async function freshPrefs() {
  vi.resetModules();
  return import('../web/src/state/prefs');
}

afterEach(() => vi.unstubAllGlobals());

describe('the theme a visitor starts with', () => {
  it('is light when nothing is saved, and the page is marked light', async () => {
    stubStorage({});
    const p = await freshPrefs();
    expect(p.theme.value).toBe('light');
    expect((document.documentElement as any).dataset.theme).toBe('light');
    expect(p.isDark()).toBe(false);
  });

  it('a saved choice wins, and Automatic can still be chosen', async () => {
    stubStorage({ 'bolpen.theme': JSON.stringify('dark') });
    expect((await freshPrefs()).theme.value).toBe('dark');
    stubStorage({ 'bolpen.theme': JSON.stringify('auto') });
    const p = await freshPrefs();
    expect(p.theme.value).toBe('auto');
    expect((document.documentElement as any).dataset.theme).toBeUndefined();
  });

  it('a profile that leaves the theme out means light', async () => {
    const { mergeAccess, accessSummary, THEMES } = await import('../shared/access');
    expect(mergeAccess().theme).toBe('light');
    expect(THEMES).toContain('auto');
    expect(accessSummary({ theme: 'light' })).toEqual([]);
    expect(accessSummary({ theme: 'auto' })).toEqual(['Automatic']);
  });
});
