import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Reading aloud with Piper, the Piper engine replaced by a stand-in (no model, no WebAssembly):
// which voice reads, the fallback when Piper fails, downloads on first use, the reading speed,
// stopping, and choosing a reading voice in Settings.

const h = vi.hoisted(() => {
  const g = globalThis as any;
  const voice = (name: string, lang: string) => ({ name, lang, localService: true, default: false, voiceURI: name });
  const synth = {
    voices: [voice('Microsoft Heera - English (India)', 'en-IN'), voice('Microsoft Ravi - English (India)', 'en-IN')],
    spoken: [] as { text: string; rate: number; voice: string }[],
    getVoices: () => synth.voices,
    addEventListener() {},
    cancel() {},
    speak(u: any) {
      synth.spoken.push({ text: u.text, rate: u.rate, voice: u.voice?.name });
      setTimeout(() => u.onend?.({}), 0);
    },
  };
  g.window ??= g;
  g.speechSynthesis = synth;
  g.SpeechSynthesisUtterance = class {
    voice: any = null;
    lang = '';
    rate = 1;
    onend: any = null;
    onerror: any = null;
    constructor(public text: string) {}
  };
  return { synth };
});

const piper = vi.hoisted(() => ({
  stored: null as any,
  progress: null as any,
  speak: null as any,
  stop: null as any,
  download: null as any,
  notice: null as any,
}));

vi.mock('../web/src/state/prefs', async () => {
  const { signal } = await import('@preact/signals');
  return { speechRate: signal(1), voiceChoice: signal<Record<string, string>>({}) };
});

vi.mock('../web/src/speech/piper', async () => {
  const { signal } = await import('@preact/signals');
  piper.stored = signal<ReadonlySet<string>>(new Set());
  piper.progress = signal(null);
  piper.speak = vi.fn(async () => {});
  piper.stop = vi.fn();
  piper.download = vi.fn(async () => true);
  piper.notice = vi.fn();
  return {
    piperStored: piper.stored,
    piperProgress: piper.progress,
    piperSupported: () => true,
    piperSpeak: (...a: unknown[]) => piper.speak(...a),
    piperStop: () => piper.stop(),
    piperPlaying: () => false,
    downloadVoice: (...a: unknown[]) => piper.download(...a),
    downloadBytes: (v: { bytes: number }) => v.bytes + 33_561_313,
    noticeOnce: (...a: unknown[]) => piper.notice(...a),
  };
});

type Speaker = typeof import('../web/src/speech/speaker');
type Prefs = typeof import('../web/src/state/prefs');
let s: Speaker;
let prefs: Prefs;

beforeEach(async () => {
  vi.resetModules();
  s = await import('../web/src/speech/speaker');
  prefs = await import('../web/src/state/prefs');
  prefs.voiceChoice.value = {};
  prefs.speechRate.value = 1;
  h.synth.spoken = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const tick = () => new Promise((r) => setTimeout(r, 5));
/** Who reads this language now. */
const who = (lang: 'en' | 'te') => {
  const r = s.readerFor(lang).reader;
  return r.kind === 'none' ? 'none' : r.voice.name;
};

describe('which voice reads aloud', () => {
  it('a Piper voice saved on this laptop reads, at the reading speed, and the microphone waits', async () => {
    piper.stored.value = new Set(['en_GB-cori-medium']);
    prefs.speechRate.value = 1.3;
    const hooks = { before: 0, after: 0 };
    s.speechHooks.before = () => hooks.before++;
    s.speechHooks.after = () => hooks.after++;
    expect(await s.speak('Question one. Explain photosynthesis.', 'en')).toBe(true);
    expect(piper.speak).toHaveBeenCalledTimes(1);
    const [voice, text, rate] = piper.speak.mock.calls[0];
    expect([voice.id, text, rate]).toEqual(['en_GB-cori-medium', 'Question one. Explain photosynthesis.', 1.3]);
    expect(h.synth.spoken).toEqual([]);
    expect(s.lastSpoken.value).toEqual({ text: 'Question one. Explain photosynthesis.', lang: 'en', voiced: true });
    expect(hooks).toEqual({ before: 1, after: 1 });
  });

  it('Piper fails: the browser voice reads instead, said once, and Piper is not tried again', async () => {
    piper.stored.value = new Set(['en_GB-cori-medium']);
    piper.speak.mockRejectedValueOnce(new Error('no WebAssembly'));
    expect(await s.speak('Question one.', 'en')).toBe(true);
    expect(h.synth.spoken.map((x) => x.text)).toEqual(['Question one.']);
    expect(piper.notice).toHaveBeenCalledWith('failed-en_GB-cori-medium', expect.stringContaining("so Bolpen reads with the browser's voice instead"));
    piper.speak.mockClear();
    await s.speak('Question two.', 'en');
    expect(piper.speak).not.toHaveBeenCalled();
    expect(h.synth.spoken.map((x) => x.text)).toEqual(['Question one.', 'Question two.']);
  });

  it('every voice is given what should be said; the screen keeps the words as written', async () => {
    piper.stored.value = new Set(['en_GB-cori-medium']);
    await s.speak('Write H₂O. c = 3 × 10⁸ m/s.', 'en');
    expect(piper.speak.mock.calls[0][1]).toBe('Write H 2 O. c equals 3 times 10 to the power 8 metres per second.');
    expect(s.lastSpoken.value?.text).toBe('Write H₂O. c = 3 × 10⁸ m/s.');
    piper.stored.value = new Set();
    await s.speak('Area = πr². Take 3.5 cm.', 'en');
    expect(h.synth.spoken.map((x) => x.text)).toEqual(['Area equals pi r squared. Take 3.5 centimetres.']);
  });

  it('Compare voices: one voice reads, with no stand-in, and a voice not on this laptop says so', async () => {
    piper.stored.value = new Set(['en_GB-cori-medium']);
    expect(await s.speakWith('Name the gas CO₂.', 'en', 'piper:en_GB-cori-medium')).toBe(true);
    expect(piper.speak.mock.calls[0][1]).toBe('Name the gas C O 2.');
    expect(await s.speakWith('Name the gas CO₂.', 'en', 'Microsoft Ravi - English (India)')).toBe(true);
    expect(h.synth.spoken.at(-1)).toMatchObject({ text: 'Name the gas C O 2.', voice: 'Microsoft Ravi - English (India)' });
    expect(await s.speakWith('ప్రశ్న', 'te', 'piper:te_IN-padmavathi-medium')).toBe(false);
    piper.speak.mockRejectedValueOnce(new Error('bad model'));
    expect(await s.speakWith('Question one.', 'en', 'piper:en_GB-cori-medium')).toBe(false);
    expect(h.synth.spoken).toHaveLength(1);
  });

  it('Telugu: Piper fails and there is no browser voice, so the words are shown in the panel', async () => {
    piper.stored.value = new Set(['te_IN-padmavathi-medium']);
    piper.speak.mockRejectedValueOnce(new Error('bad model'));
    expect(await s.speak('ఆకాశం నీలంగా ఎందుకు ఉంటుంది?', 'te')).toBe(false);
    expect(s.lastSpoken.value).toEqual({ text: 'ఆకాశం నీలంగా ఎందుకు ఉంటుంది?', lang: 'te', voiced: false });
    expect(piper.notice).toHaveBeenCalledWith('failed-te_IN-padmavathi-medium', expect.stringContaining('shows the words on screen instead'));
    expect(h.synth.spoken).toEqual([]);
  });

  it('Telugu read aloud by its Piper voice once saved', async () => {
    piper.stored.value = new Set(['te_IN-padmavathi-medium']);
    expect(await s.speak('ప్రశ్న ఒకటి.', 'te')).toBe(true);
    expect(piper.speak.mock.calls[0][0].id).toBe('te_IN-padmavathi-medium');
    expect(s.lastSpoken.value?.voiced).toBe(true);
  });

  it('Gujarati, nothing saved: the words are shown and its voice downloads on first use, with its size', async () => {
    piper.stored.value = new Set();
    expect(await s.speak('પ્રશ્ન એક.', 'gu')).toBe(false);
    expect(s.lastSpoken.value?.voiced).toBe(false);
    expect(piper.download).toHaveBeenCalledTimes(1);
    expect(piper.download.mock.calls[0][0].id).toBe('gu_IN-google-medium');
    expect(piper.notice).toHaveBeenCalledWith(
      'auto-gu_IN-google-medium',
      'Downloading the Gujarati voice (110 MB) so Bolpen can read Gujarati aloud. Until then the words are shown on screen.',
    );
  });

  it('an automated browser, or no internet: nothing downloads by itself', async () => {
    piper.stored.value = new Set();
    vi.stubGlobal('navigator', { onLine: true, webdriver: true });
    await s.speak('ప్రశ్న ఒకటి.', 'te');
    vi.stubGlobal('navigator', { onLine: false });
    await s.speak('ప్రశ్న ఒకటి.', 'te');
    expect(piper.download).not.toHaveBeenCalled();
  });

  it('English with no Piper voice saved: the browser voice reads, as before, and nothing downloads', async () => {
    piper.stored.value = new Set();
    prefs.speechRate.value = 0.75;
    await s.speak('Five minutes left.', 'en');
    expect(h.synth.spoken).toEqual([{ text: 'Five minutes left.', rate: 0.75, voice: 'Microsoft Heera - English (India)' }]);
    expect(piper.speak).not.toHaveBeenCalled();
    expect(piper.download).not.toHaveBeenCalled();
  });
});

describe('stopping', () => {
  it('"stop" stops Piper at once, and speaking ends', async () => {
    piper.stored.value = new Set(['hi_IN-rohan-medium']);
    piper.speak.mockImplementationOnce(async (_v: unknown, _t: string, _r: number, alive: () => boolean) => {
      while (alive()) await tick();
    });
    const done = s.speak('प्रश्न एक। पानी का सूत्र क्या है?', 'hi');
    await tick();
    expect(s.speaking.value).toBe(true);
    s.stopSpeaking();
    await done;
    expect(piper.stop).toHaveBeenCalled();
    expect(s.speaking.value).toBe(false);
  });

  it('a new reading stops the one before', async () => {
    piper.stored.value = new Set(['hi_IN-rohan-medium']);
    piper.speak.mockImplementationOnce(async (_v: unknown, _t: string, _r: number, alive: () => boolean) => {
      while (alive()) await tick();
    });
    const first = s.speak('प्रश्न एक।', 'hi');
    await tick();
    piper.stop.mockClear();
    await s.speak('प्रश्न दो।', 'hi');
    await first;
    expect(piper.stop).toHaveBeenCalled();
    expect(piper.speak.mock.calls.map((c: unknown[]) => c[1])).toEqual(['प्रश्न एक।', 'प्रश्न दो।']);
  });
});

describe('the microphone comes back', () => {
  /** A reading that goes on until something stops it, with the microphone held. */
  async function reading() {
    piper.stored.value = new Set(['hi_IN-rohan-medium']);
    piper.speak.mockImplementationOnce(async (_v: unknown, _t: string, _r: number, alive: () => boolean) => {
      while (alive()) await tick();
    });
    const hooks = { held: false };
    s.speechHooks.before = () => (hooks.held = true);
    s.speechHooks.after = () => (hooks.held = false);
    const done = s.speak('प्रश्न एक।', 'hi');
    await tick();
    expect(hooks.held).toBe(true);
    return { hooks, done };
  }

  it('when a reading is interrupted by words no voice here can read', async () => {
    const { hooks, done } = await reading();
    expect(await s.speak('પ્રશ્ન એક.', 'gu')).toBe(false);
    await done;
    expect(s.speaking.value).toBe(false);
    expect(hooks.held).toBe(false);
  });

  it('when a reading is interrupted by comparing a voice that is not on this laptop', async () => {
    const { hooks, done } = await reading();
    expect(await s.speakWith('ప్రశ్న', 'te', 'piper:te_IN-padmavathi-medium')).toBe(false);
    await done;
    expect(s.speaking.value).toBe(false);
    expect(hooks.held).toBe(false);
  });
});

describe('"Reading voice" in Settings', () => {
  it('choosing the Piper voice downloads it, then it is heard; choosing a browser voice goes back to it', async () => {
    piper.stored.value = new Set();
    piper.download.mockImplementationOnce(async () => {
      piper.stored.value = new Set(['en_GB-cori-medium']);
      return true;
    });
    expect(who('en')).toBe('Microsoft Heera - English (India)');
    s.chooseReadingVoice('en', 'piper:en_GB-cori-medium');
    expect(prefs.voiceChoice.value.en).toBe('piper:en_GB-cori-medium');
    expect(piper.download.mock.calls[0][0].id).toBe('en_GB-cori-medium');
    await tick();
    expect(piper.speak.mock.calls[0][1]).toBe('This is how I will read your questions.');
    expect(who('en')).toBe('Cori');

    s.chooseReadingVoice('en', 'Microsoft Ravi - English (India)');
    await tick();
    expect(h.synth.spoken.at(-1)?.voice).toBe('Microsoft Ravi - English (India)');
    expect(who('en')).toBe('Microsoft Ravi - English (India)');
    // "Best available": the Piper voice saved on this laptop.
    s.chooseReadingVoice('en', null);
    expect(prefs.voiceChoice.value.en).toBeUndefined();
    expect(who('en')).toBe('Cori');
  });

  it('Telugu has two Piper voices to choose from', async () => {
    piper.stored.value = new Set(['te_IN-padmavathi-medium', 'te_IN-venkatesh-medium']);
    expect(who('te')).toBe('Padmavathi');
    s.chooseReadingVoice('te', 'piper:te_IN-venkatesh-medium');
    expect(who('te')).toBe('Venkatesh');
    s.chooseReadingVoice('te', 'piper:te_IN-padmavathi-medium');
    expect(who('te')).toBe('Padmavathi');
  });

  it('reading speed: the next speed is heard straight away, by the voice in use', async () => {
    piper.stored.value = new Set(['en_GB-cori-medium']);
    s.chooseRate(1.15, 'en');
    await tick();
    expect(prefs.speechRate.value).toBe(1.15);
    expect(piper.speak.mock.calls.at(-1)?.[2]).toBe(1.15);
  });
});
