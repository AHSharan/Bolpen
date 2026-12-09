import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configUrl, modelUrl, piperVoiceById } from '../web/src/speech/piper-voices';

// Voices that stay: a download goes into the browser's Cache Storage once, the browser is asked
// once to keep this site's storage, and Remove takes a voice (and with the last, the engine)
// away. The browser's caches, storage and network are stand-ins here.

class FakeCache {
  files = new Map<string, Response>();
  async match(u: string | Request) {
    const r = this.files.get(typeof u === 'string' ? u : u.url);
    return r?.clone();
  }
  async put(u: string, r: Response) {
    this.files.set(u, r);
  }
  async delete(u: string | Request) {
    return this.files.delete(typeof u === 'string' ? u : u.url);
  }
  async keys() {
    return [...this.files.keys()].map((url) => ({ url }) as Request);
  }
}

const g = globalThis as any;
let store: Map<string, FakeCache>;
let fetched: string[];
let persist: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.resetModules();
  store = new Map();
  fetched = [];
  g.window = g;
  g.location = { href: 'http://localhost/' };
  g.Worker = class {};
  g.AudioContext = class {};
  g.localStorage = new Map<string, string>();
  g.localStorage.getItem = (k: string) => g.localStorage.get(k) ?? null;
  g.localStorage.setItem = (k: string, v: string) => g.localStorage.set(k, v);
  g.caches = {
    open: async (n: string) => {
      if (!store.has(n)) store.set(n, new FakeCache());
      return store.get(n)!;
    },
    delete: async (n: string) => store.delete(n),
    has: async (n: string) => store.has(n),
  };
  persist = vi.fn(async () => true);
  vi.stubGlobal('navigator', { onLine: true, storage: { persist, persisted: async () => false, estimate: async () => ({ quota: 1e10, usage: 0 }) } });
  g.fetch = async (url: string) => {
    fetched.push(url.split('/').pop()!);
    const body = url.endsWith('.onnx.json')
      ? JSON.stringify({ phoneme_id_map: { _: [0] }, espeak: { voice: 'en' }, audio: { sample_rate: 22050 }, inference: {}, num_speakers: 1 })
      : new Uint8Array(1000);
    return new Response(body, { headers: { 'Content-Length': String(typeof body === 'string' ? body.length : body.length) } });
  };
});

describe('voices that stay on this laptop', () => {
  it('a voice and the engine download once, into Cache Storage; the browser is asked once to keep them', async () => {
    const p = await import('../web/src/speech/piper');
    const cori = piperVoiceById('en_GB-cori-medium')!;
    const rohan = piperVoiceById('hi_IN-rohan-medium')!;
    expect(await p.downloadVoice(cori)).toBe(true);
    expect(p.piperStored.value.has(cori.id)).toBe(true);
    expect(p.engineStored.value).toBe(true);
    expect(await store.get(p.VOICE_CACHE)!.match(modelUrl(cori))).toBeTruthy();
    expect(await store.get(p.VOICE_CACHE)!.match(configUrl(cori))).toBeTruthy();
    expect(store.get(p.ENGINE_CACHE)!.files.size).toBe(3);
    expect(persist).toHaveBeenCalledTimes(1);

    // A second voice: only the voice is fetched; the engine is already here, and no second ask.
    fetched = [];
    expect(await p.downloadVoice(rohan)).toBe(true);
    expect(fetched).toEqual(['hi_IN-rohan-medium.onnx.json', 'hi_IN-rohan-medium.onnx']);
    expect(persist).toHaveBeenCalledTimes(1);

    // After a reload, what is saved is found from the caches alone, with no network.
    fetched = [];
    vi.resetModules();
    const again = await import('../web/src/speech/piper');
    expect([...(await again.refreshStored())].sort()).toEqual(['en_GB-cori-medium', 'hi_IN-rohan-medium']);
    expect(again.engineStored.value).toBe(true);
    expect(fetched).toEqual([]);
  });

  it('Remove takes the voice away; with the last voice, the engine goes too', async () => {
    const p = await import('../web/src/speech/piper');
    const cori = piperVoiceById('en_GB-cori-medium')!;
    const rohan = piperVoiceById('hi_IN-rohan-medium')!;
    await p.downloadVoice(cori);
    await p.downloadVoice(rohan);
    await p.removeVoice(cori);
    expect([...p.piperStored.value]).toEqual(['hi_IN-rohan-medium']);
    expect(await store.get(p.VOICE_CACHE)!.match(modelUrl(cori))).toBeUndefined();
    expect(store.has(p.ENGINE_CACHE)).toBe(true);
    await p.removeVoice(rohan);
    expect(p.piperStored.value.size).toBe(0);
    expect(store.has(p.ENGINE_CACHE)).toBe(false);
    expect(p.engineStored.value).toBe(false);
  });

  it('nothing is downloaded with no internet, and a voice with no space is not started', async () => {
    const p = await import('../web/src/speech/piper');
    const cori = piperVoiceById('en_GB-cori-medium')!;
    vi.stubGlobal('navigator', { onLine: false, storage: { persist } });
    expect(await p.downloadVoice(cori)).toBe(false);
    vi.stubGlobal('navigator', { onLine: true, storage: { persist, estimate: async () => ({ quota: 50_000_000, usage: 0 }) } });
    expect(await p.downloadVoice(cori)).toBe(false);
    expect(fetched).toEqual([]);
    expect(persist).not.toHaveBeenCalled();
  });
});
