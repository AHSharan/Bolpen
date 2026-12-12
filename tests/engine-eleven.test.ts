import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AFTER_SPEECH_MS, type FinalResult } from '../web/src/speech/engine';
import { ElevenEngine, socketUrl } from '../web/src/speech/engine-eleven';
import { asSpoken, knownNames } from '../web/src/speech/eleven-text';
import { Downsampler, toBase64 } from '../web/src/speech/pcm';

// The ElevenLabs recogniser inside Bolpen's speech engine, with a stand-in for the connection and
// for Chrome's recogniser: what is sent, what is heard, and that any failure leaves Chrome
// listening with nothing lost.

class FakeChrome {
  static all: FakeChrome[] = [];
  onstart?: () => void;
  onresult?: (e: unknown) => void;
  onend?: () => void;
  constructor() {
    FakeChrome.all.push(this);
  }
  start() {
    this.onstart?.();
  }
  abort() {
    queueMicrotask(() => this.onend?.());
  }
  final(text: string) {
    this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text, confidence: 0.9 }], { isFinal: true })] });
  }
}

class FakeSocket {
  static all: FakeSocket[] = [];
  readyState = 1;
  sent: any[] = [];
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(s: string) {
    this.sent.push(JSON.parse(s));
  }
  close() {
    this.readyState = 3;
  }
  get(m: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  /** The other end closes it. */
  drop() {
    this.readyState = 3;
    this.onclose?.();
  }
  open() {
    this.get({ message_type: 'session_started', session_id: 's', config: {} });
  }
  audio = () => this.sent.filter((m) => m.message_type === 'input_audio_chunk');
}

const socket = () => FakeSocket.all[FakeSocket.all.length - 1];

describe('speech through ElevenLabs', () => {
  let heard: FinalResult[];
  let fallbacks: string[];
  let listeners: Set<(c: Float32Array) => void>;
  let token: ReturnType<typeof vi.fn>;
  let engine: ElevenEngine;
  /** A tenth of a second of sound from a 48 kHz microphone. */
  const sound = (times = 1) => {
    for (let i = 0; i < times; i++) for (const l of listeners) l(new Float32Array(4800).fill(0.1));
  };
  const settle = () => vi.advanceTimersByTimeAsync(1);

  beforeEach(async () => {
    vi.useFakeTimers();
    FakeChrome.all = [];
    FakeSocket.all = [];
    vi.stubGlobal('window', { SpeechRecognition: FakeChrome });
    vi.stubGlobal('navigator', { userAgent: 'Chrome', onLine: true, maxTouchPoints: 0 });
    heard = [];
    fallbacks = [];
    listeners = new Set();
    token = vi.fn(async () => ({ token: 'sutkn', model: 'scribe_v2_realtime' }));
    engine = new ElevenEngine({
      onChunk: (f) => (listeners.add(f), () => listeners.delete(f)),
      sampleRate: () => 48_000,
      token: token as never,
      socket: (url) => new FakeSocket(url) as unknown as WebSocket,
    });
    engine.onFinal = (r) => heard.push(r);
    engine.onFallback = (why) => fallbacks.push(why);
    engine.eleven.value = true;
    engine.setPhrases(['Rayleigh', 'scattering']);
    engine.start();
    await settle();
  });
  afterEach(() => {
    engine.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('streams 16 kHz sound, with what was said while it connected sent first', () => {
    expect(engine.state.value).toBe('listening');
    sound(3);
    expect(socket().sent).toEqual([]);
    socket().open();
    expect(socket().sent[0]).toEqual({ message_type: 'update_keyterms', keyterms: ['Rayleigh', 'scattering'] });
    const first = socket().audio()[0];
    expect(first).toMatchObject({ commit: false, sample_rate: 16_000 });
    // 0.3 s at 16 kHz, two bytes a sample.
    expect(atob(first.audio_base_64).length).toBe(4800 * 2);
    sound();
    expect(socket().audio()).toHaveLength(2);
    expect(FakeChrome.all).toHaveLength(0);
  });

  it('half-heard words show, and confirmed ones are written as they were said', () => {
    socket().open();
    socket().get({ message_type: 'partial_transcript', text: 'The clear sky' });
    expect(engine.interim.value).toBe('the clear sky');
    expect(engine.state.value).toBe('hearing');
    socket().get({ message_type: 'committed_transcript', text: 'The clear sky is blue because of Rayleigh scattering full stop.' });
    expect(heard.map((h) => h.transcript)).toEqual(['the clear sky is blue because of Rayleigh scattering full stop']);
    expect(heard[0]).toMatchObject({ lang: 'en-IN', confidence: 0 });
    expect(engine.interim.value).toBe('');
    // Silence confirmed as nothing writes nothing.
    socket().get({ message_type: 'committed_transcript', text: '' });
    expect(heard).toHaveLength(1);
  });

  it('while Bolpen speaks nothing is sent; it listens again after, keeping half-heard words', async () => {
    socket().open();
    const before = socket();
    before.get({ message_type: 'partial_transcript', text: 'the answer is' });
    engine.holdForSpeech();
    expect(heard.map((h) => h.transcript)).toEqual(['the answer is']);
    expect(listeners.size).toBe(0);
    expect(before.readyState).toBe(3);
    engine.releaseAfterSpeech();
    await vi.advanceTimersByTimeAsync(AFTER_SPEECH_MS + 5);
    expect(FakeSocket.all).toHaveLength(2);
    expect(listeners.size).toBe(1);
    expect(fallbacks).toEqual([]);
  });

  it('a change of language starts a session in that language', async () => {
    expect(new URL(socket().url).searchParams.get('language_code')).toBe('en');
    engine.setLang('hi-IN');
    await settle();
    await settle();
    expect(new URL(socket().url).searchParams.get('language_code')).toBe('hi');
  });

  it.each(['quota_exceeded', 'auth_error', 'rate_limited', 'transcriber_error', 'error'])('"%s": Chrome takes over at once, and says so once', async (message_type) => {
    socket().open();
    socket().get({ message_type: 'partial_transcript', text: 'blue light' });
    socket().get({ message_type, error: 'x' });
    await settle();
    expect(fallbacks).toEqual([message_type]);
    expect(engine.eleven.value).toBe(false);
    expect(FakeChrome.all).toHaveLength(1);
    // The words it had half heard are written, and Chrome carries on.
    FakeChrome.all[0].final('bends most');
    expect(heard.map((h) => h.transcript)).toEqual(['blue light', 'bends most']);
    expect(engine.error.value).toBeNull();
  });

  it('no token, no connection or no sound: Chrome takes over', async () => {
    const again = async () => {
      engine.stop();
      FakeChrome.all = [];
      fallbacks = [];
      engine.eleven.value = true;
      engine.start();
      await settle();
    };
    token.mockRejectedValueOnce(new Error('Too many speech sessions.'));
    await again();
    await settle();
    expect([fallbacks, FakeChrome.all.length]).toEqual([['Too many speech sessions.'], 1]);

    await again();
    socket().drop();
    await settle();
    expect([fallbacks.length, FakeChrome.all.length]).toEqual([1, 1]);

    await again();
    socket().open();
    await vi.advanceTimersByTimeAsync(4100);
    expect([fallbacks, FakeChrome.all.length]).toEqual([['no sound from the microphone'], 1]);
  });

  it('a session that ends on time is followed by another; one that keeps closing is a fault', async () => {
    socket().open();
    sound();
    await vi.advanceTimersByTimeAsync(5000);
    socket().get({ message_type: 'session_time_limit_exceeded', error: 'x' });
    socket().drop();
    await settle();
    await settle();
    expect(FakeSocket.all).toHaveLength(2);
    expect(fallbacks).toEqual([]);
    for (let i = 0; i < 3; i++) {
      socket().open();
      sound();
      socket().drop();
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(fallbacks).toEqual(['the connection keeps closing']);
    expect(FakeChrome.all).toHaveLength(1);
  });

  it('choosing the other engine while listening changes it with no word lost', async () => {
    socket().open();
    socket().get({ message_type: 'partial_transcript', text: 'light bends' });
    engine.useEleven(false);
    await settle();
    await settle();
    expect(heard.map((h) => h.transcript)).toEqual(['light bends']);
    expect(FakeChrome.all).toHaveLength(1);
    expect(fallbacks).toEqual([]);
  });

  it('the token is in the address and the key is nowhere', () => {
    const u = new URL(socketUrl({ token: 'sutkn', model: 'scribe_v2_realtime', lang: 'kn-IN' }));
    expect(Object.fromEntries(u.searchParams)).toEqual({ model_id: 'scribe_v2_realtime', audio_format: 'pcm_16000', language_code: 'kn', commit_strategy: 'vad', vad_silence_threshold_secs: '0.8', token: 'sutkn' });
  });
});

describe('only what was said', () => {
  const names = knownNames(['Rayleigh scattering', "Ohm's law"]);
  it.each([
    ['The sky is blue. Light bends, too!', 'the sky is blue light bends too'],
    ['Rayleigh scattering is 2.5 times more.', 'Rayleigh scattering is 2.5 times more'],
    ['I think DNA is in the nucleus, full stop.', 'I think DNA is in the nucleus full stop'],
    ['V equals I R.', 'V equals I R'],
    ['1,250 metres (coughs) at 3:30', '1,250 metres at 3:30'],
    ['Next question.', 'next question'],
    ['प्रकाश संश्लेषण एक क्रिया है। पौधे भोजन बनाते हैं।', 'प्रकाश संश्लेषण एक क्रिया है पौधे भोजन बनाते हैं'],
    ['“Option B.”', 'option B'],
    ['...', ''],
    ['The clear sky-', 'the clear sky'],
  ])('%s', (written, said) => {
    expect(asSpoken(written, names)).toBe(said);
  });
});

describe('the sound it is sent', () => {
  it('is the same length in time, whatever the chunks, with no drift', () => {
    for (const rate of [48_000, 44_100, 16_000]) {
      const d = new Downsampler(rate);
      let n = 0;
      for (let i = 0; i < rate / 100; i++) n += d.push(new Float32Array(100)).length;
      expect(Math.abs(n - 16_000), String(rate)).toBeLessThanOrEqual(1);
    }
  });
  it('keeps the level, cuts what is too loud, and is little-endian', () => {
    const d = new Downsampler(48_000);
    const s = d.push(new Float32Array(48).fill(2));
    expect([...s].every((v) => v === 32767)).toBe(true);
    expect([...atob(toBase64(new Int16Array([1, -2])))].map((c) => c.charCodeAt(0))).toEqual([1, 0, 254, 255]);
  });
});
