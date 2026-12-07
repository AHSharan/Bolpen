import { signal } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SpeechEngine } from '../web/src/speech/engine';
import { decideOffline, langName, offlineWarning, watchOffline } from '../web/src/speech/offline';

// When the internet drops, speech moves to this laptop if it can; if not, Bolpen says so plainly.

describe('offline speech decision', () => {
  const base = { online: false, usingOnDevice: false, lang: 'en-IN' } as const;

  it('switches to on-device speech when the laptop has it for this language', () => {
    expect(decideOffline({ ...base, trigger: 'network-error', availability: 'available' })).toEqual({ action: 'switch' });
    expect(decideOffline({ ...base, trigger: 'offline', availability: 'available' })).toEqual({ action: 'switch' });
    // The speech service failing while the browser thinks it is online: on-device still helps.
    expect(decideOffline({ ...base, online: true, trigger: 'network-error', availability: 'available' })).toEqual({ action: 'switch' });
  });

  it('says plainly when there is no offline speech for the language', () => {
    for (const availability of ['downloadable', 'downloading', 'unavailable', 'unsupported'] as const) {
      expect(decideOffline({ ...base, lang: 'hi-IN', trigger: 'offline', availability })).toEqual({
        action: 'warn',
        message: 'No internet, and this laptop has no offline speech for Hindi. Type instead, or reconnect.',
      });
    }
  });

  it('keeps the usual retries when online and on-device speech is not there', () => {
    expect(decideOffline({ ...base, online: true, trigger: 'network-error', availability: 'unsupported' })).toEqual({ action: 'none' });
  });

  it('changes nothing when already listening on this laptop', () => {
    expect(decideOffline({ ...base, usingOnDevice: true, trigger: 'offline', availability: null })).toEqual({ action: 'none' });
  });

  it('tries cloud speech again when the internet is back, unless speech is already on the laptop', () => {
    expect(decideOffline({ ...base, online: true, trigger: 'online', availability: null })).toEqual({ action: 'retry' });
    expect(decideOffline({ ...base, online: true, usingOnDevice: true, trigger: 'online', availability: null })).toEqual({ action: 'none' });
  });

  it('names languages in plain English', () => {
    expect(langName('hi-IN')).toBe('Hindi');
    expect(langName('en-GB')).toBe('English');
    expect(langName('te-IN')).toBe('Telugu');
    expect(langName('xx-YY')).toBe('xx-YY');
  });
});

describe('offline speech wiring', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    offlineWarning.value = null;
  });

  function setup(opts: { availability: string; online: boolean; lang?: string }) {
    const win = new EventTarget() as any;
    win.SpeechRecognition = class {
      static available = async () => opts.availability;
    };
    vi.stubGlobal('window', win);
    vi.stubGlobal('navigator', { onLine: opts.online });
    const engine = {
      listening: true,
      lang: opts.lang ?? 'en-IN',
      preferOnDevice: false,
      usingOnDevice: signal(false),
      networkFails: signal(2),
      setOnDevice: vi.fn(),
      retryNow: vi.fn(),
      onNetworkLost: (_why: string) => {},
    };
    const switched = vi.fn();
    watchOffline(engine as unknown as SpeechEngine, { switched });
    return { win, engine, switched };
  }

  const settle = () => new Promise((r) => setTimeout(r, 0));

  it('a network error switches to on-device speech for the current language', async () => {
    const { engine, switched } = setup({ availability: 'available', online: false, lang: 'hi-IN' });
    engine.onNetworkLost('network-error');
    await settle();
    expect(engine.setOnDevice).toHaveBeenCalledWith(true);
    expect(engine.networkFails.value).toBe(0);
    expect(switched).toHaveBeenCalledWith('hi-IN');
    expect(offlineWarning.value).toBeNull();
  });

  it('the offline event with no language pack shows the warning; online clears it and retries', async () => {
    const { win, engine } = setup({ availability: 'downloadable', online: false, lang: 'hi-IN' });
    win.dispatchEvent(new Event('offline'));
    await settle();
    expect(engine.setOnDevice).not.toHaveBeenCalled();
    expect(offlineWarning.value).toContain('no offline speech for Hindi');
    win.dispatchEvent(new Event('online'));
    expect(offlineWarning.value).toBeNull();
    expect(engine.retryNow).toHaveBeenCalled();
  });

  it('does nothing while not listening', async () => {
    const { engine } = setup({ availability: 'available', online: false });
    engine.listening = false;
    engine.onNetworkLost('offline');
    await settle();
    expect(engine.setOnDevice).not.toHaveBeenCalled();
  });
});
