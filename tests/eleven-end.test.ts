import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AFTER_SPEECH_MS, type FinalResult } from '../web/src/speech/engine';
import { ElevenEngine } from '../web/src/speech/engine-eleven';
import { loudness, QuietWatch } from '../web/src/speech/quiet';

// When a sentence is over, with ElevenLabs listening: once the student is quiet, however noisy the
// room is, never in a short pause, and never written twice. The connection is a stand-in, and the
// sound is only as loud as each test says.

const RATE = 48_000;
/** What the microphone hands over at a time: about 43 ms. */
const CHUNK = 2048;
const CHUNK_MS = (CHUNK / RATE) * 1000;
const VOICE = 0.1;
const FAN = 0.012;

class FakeSocket {
  static all: FakeSocket[] = [];
  readyState = 1;
  sent: { message_type: string; audio_base_64?: string; commit?: boolean }[] = [];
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
  get(message_type: string, text?: string) {
    this.onmessage?.({ data: JSON.stringify({ message_type, text }) });
  }
  ends = () => this.sent.filter((m) => m.commit).length;
  /** Everything sent as sound, as samples. */
  sound(): number[] {
    return this.sent.flatMap((m) => {
      const b = atob(m.audio_base_64 ?? '');
      const out: number[] = [];
      for (let i = 0; i < b.length; i += 2) out.push(new Int16Array([b.charCodeAt(i) | (b.charCodeAt(i + 1) << 8)])[0]);
      return out;
    });
  }
}
const socket = () => FakeSocket.all[FakeSocket.all.length - 1];

describe('the end of a sentence, with ElevenLabs', () => {
  let heard: FinalResult[];
  let listeners: Set<(c: Float32Array) => void>;
  let engine: ElevenEngine;
  const written = () => heard.map((h) => h.transcript);

  /** Sound this loud for this long. A list is a level for each piece, over and over. */
  const sound = async (level: number | number[], ms: number) => {
    const levels = [level].flat();
    for (let i = 0; i < Math.round(ms / CHUNK_MS); i++) {
      for (const l of listeners) l(new Float32Array(CHUNK).fill(levels[i % levels.length]));
      await vi.advanceTimersByTimeAsync(CHUNK_MS);
    }
  };
  /** Says the words: they show up half-heard as they are spoken. */
  const say = async (text: string, ms = 1000, level = VOICE) => {
    await sound(level, ms / 2);
    socket().get('partial_transcript', text.split(' ').slice(0, -1).join(' ') || text);
    await sound(level, ms / 2);
    socket().get('partial_transcript', text);
  };
  /** How long after now the sentence is ended, at most `within`. */
  const endsAfter = async (level: number | number[], within = 6000) => {
    const before = socket().ends();
    const levels = [level].flat();
    for (let t = CHUNK_MS, i = 0; t < within; t += CHUNK_MS, i++) {
      await sound(levels[i % levels.length], CHUNK_MS);
      if (socket().ends() > before) return t;
    }
    return Infinity;
  };
  const settle = () => vi.advanceTimersByTimeAsync(1);

  beforeEach(async () => {
    vi.useFakeTimers();
    FakeSocket.all = [];
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { userAgent: 'Chrome', onLine: true, maxTouchPoints: 0 });
    heard = [];
    listeners = new Set();
    engine = new ElevenEngine({
      onChunk: (f) => (listeners.add(f), () => listeners.delete(f)),
      sampleRate: () => RATE,
      token: async () => ({ token: 't', model: 'scribe_v2_realtime' }),
      socket: (url) => new FakeSocket(url) as unknown as WebSocket,
    });
    engine.onFinal = (r) => heard.push(r);
    engine.eleven.value = true;
    engine.start();
    await settle();
    socket().get('session_started');
  });
  afterEach(() => {
    engine.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('silence that is not silent', () => {
    it.each([
      ['a quiet room', 0.0005],
      ['a fan', FAN],
      ['a fan that comes and goes a little', [0.009, 0.014, 0.011, 0.016, 0.01]],
      ['people talking further away', [0.004, 0.02, 0.026, 0.006, 0.003, 0.018, 0.022, 0.004]],
    ])('%s: the sentence ends 0.7 to 0.9 s after the last word', async (_name, room) => {
      await sound(room as number, 1200);
      await say('the clear sky is blue');
      const ms = await endsAfter(room as number);
      expect(ms).toBeGreaterThanOrEqual(700);
      expect(ms).toBeLessThanOrEqual(900);
      socket().get('committed_transcript', 'The clear sky is blue.');
      expect(written()).toEqual(['the clear sky is blue']);
      expect(engine.interim.value).toBe('');
    });

    it('the student who speaks at once, before the room is known, is ended the same way', async () => {
      await say('next question');
      expect(await endsAfter(FAN)).toBeLessThanOrEqual(900);
    });

    it('noise as loud as the student, changing the words it heard but adding none, ends it too', async () => {
      await sound(FAN, 1200);
      await say('the clear sky is blue');
      // A drill starts outside. ElevenLabs keeps changing its mind about the same five words.
      let done = false;
      for (let i = 0; i < 40 && !done; i++) {
        await sound(VOICE, 100);
        socket().get('partial_transcript', i % 2 ? 'the clear sky is blue' : 'the clear sky his blue');
        done = socket().ends() > 0;
      }
      expect(done).toBe(true);
    });

    it('is sent as silence, so nobody else’s words are written; the student’s sound is sent as it is', async () => {
      const talk = [0.004, 0.02, 0.026, 0.006, 0.003, 0.018, 0.022, 0.004];
      await sound(talk, 1200);
      await say('the clear sky is blue');
      await endsAfter(talk);
      socket().get('committed_transcript', 'the clear sky is blue');
      const before = socket().sound().length;
      await sound(talk, 5000);
      const room = socket().sound().slice(before);
      expect(room.length).toBeGreaterThan(16_000 * 4.5);
      expect(room.every((v) => v === 0)).toBe(true);
      // The next word: all of it, and the moment before it.
      const at = socket().sound().length;
      await sound(VOICE, 600);
      const next = socket().sound().slice(at);
      const first = next.findIndex((v) => v > 3000);
      expect(first).toBeGreaterThan(16_000 * 0.25);
      expect(next.slice(first - 16_000 * 0.25, first).some((v) => v !== 0)).toBe(true);
      expect(next.filter((v) => v > 3000).length).toBeGreaterThan(16_000 * 0.45);
    });
  });

  describe('a pause is not an end', () => {
    it.each([300, 500, 590])('%i ms in the middle of a sentence leaves it open, in any room', async (pause) => {
      for (const room of [0.0005, FAN]) {
        await sound(room, 1200);
        await say('blue light has a shorter wavelength');
        await sound(room, pause);
        expect(socket().ends()).toBe(0);
        await say('blue light has a shorter wavelength than red light');
        expect(socket().ends()).toBe(0);
        engine.stop();
        engine.start();
        await settle();
        socket().get('session_started');
      }
    });

    it('a long sentence with many short pauses is one sentence, written once', async () => {
      await sound(FAN, 1200);
      let words = '';
      for (const part of ['blue light', 'has a shorter wavelength', 'than red light', 'so the air', 'scatters it', 'far more']) {
        words = `${words} ${part}`.trim();
        await say(words, 700);
        await sound(FAN, 550);
      }
      expect(socket().ends()).toBe(0);
      expect(written()).toEqual([]);
      await sound(FAN, 600);
      expect(socket().ends()).toBe(1);
      socket().get('committed_transcript', `${words}.`);
      expect(written()).toEqual([words]);
    });

    it('a voice that trails off, or is soft all along, is still the student', async () => {
      await sound(0.002, 1200);
      await say('the answer is', 800);
      for (const level of [0.07, 0.05, 0.035, 0.028, 0.022]) await sound(level, 100);
      await sound(0.002, 500);
      expect(socket().ends()).toBe(0);
      await say('the answer is fifteen', 600, 0.06);
      expect(await endsAfter(0.002)).toBeLessThanOrEqual(900);
      socket().get('committed_transcript', 'the answer is fifteen');
      expect(written()).toEqual(['the answer is fifteen']);
    });

    it('a student who speaks up, then trails off to a third before a pause, is not cut off', async () => {
      await sound(0.002, 1200);
      await say('the sky is blue', 2000, 0.13);
      await say('the sky is blue because', 800, 0.11);
      // Syllable by syllable, down by 10 decibels.
      for (const part of [0.8, 0.5, 0.7, 0.45, 0.6, 0.4, 0.5, 0.35, 0.42, 0.3]) await sound(0.11 * part, CHUNK_MS);
      await sound(0.002, 590);
      expect(socket().ends()).toBe(0);
      await say('the sky is blue because of scattering', 700);
      expect(await endsAfter(0.002)).toBeLessThanOrEqual(900);
      expect(socket().ends()).toBe(1);
    });

    it('a word just beginning as the time runs out is waited for', async () => {
      await sound(FAN, 1200);
      await say('light bends');
      await sound(FAN, 750);
      await sound(VOICE, CHUNK_MS);
      expect(socket().ends()).toBe(0);
      await say('light bends in glass', 600);
      expect(socket().ends()).toBe(0);
    });
  });

  describe('nothing is written twice', () => {
    beforeEach(async () => {
      await sound(FAN, 1200);
      await say('light bends in glass');
      await sound(FAN, 1000);
    });

    it('the end is sent once, however long the quiet lasts', async () => {
      expect(socket().ends()).toBe(1);
      await sound(FAN, 1500);
      expect(socket().ends()).toBe(1);
      socket().get('committed_transcript', 'Light bends in glass.');
      await sound(FAN, 10_000);
      expect(socket().ends()).toBe(1);
      expect(written()).toEqual(['light bends in glass']);
    });

    it('the same sentence sent twice by ElevenLabs is written once; said twice, twice', async () => {
      socket().get('committed_transcript', 'Light bends in glass.');
      socket().get('committed_transcript', 'Light bends in glass.');
      expect(written()).toEqual(['light bends in glass']);
      await say('light bends in glass');
      await sound(FAN, 1000);
      socket().get('committed_transcript', 'Light bends in glass.');
      expect(written()).toEqual(['light bends in glass', 'light bends in glass']);
    });

    it('ElevenLabs closing a very long sentence by itself, just as Bolpen ends it: both pieces are written', async () => {
      socket().get('committed_transcript', 'Light bends in');
      socket().get('committed_transcript', 'glass.');
      expect(written()).toEqual(['light bends in', 'glass']);
    });

    it('when no answer comes, the words are written as they stand, and a late answer adds nothing', async () => {
      const old = socket();
      await sound(FAN, 3200);
      expect(written()).toEqual(['light bends in glass']);
      old.get('committed_transcript', 'Light bends in glass.');
      old.get('partial_transcript', 'light bends in glass and');
      expect(written()).toEqual(['light bends in glass']);
      expect(engine.interim.value).toBe('');
      // Listening goes on in a new session, still with ElevenLabs.
      expect(FakeSocket.all.length).toBe(2);
      expect(engine.eleven.value).toBe(true);
      socket().get('session_started');
      await say('so it slows down');
      expect(await endsAfter(FAN)).toBeLessThanOrEqual(900);
    });

    it('Bolpen starting to speak while the answer is on its way', async () => {
      const old = socket();
      engine.holdForSpeech();
      old.get('committed_transcript', 'Light bends in glass.');
      expect(written()).toEqual(['light bends in glass']);
      engine.releaseAfterSpeech();
      await vi.advanceTimersByTimeAsync(AFTER_SPEECH_MS + 5);
      expect(written()).toEqual(['light bends in glass']);
    });

    it('what is said while the answer is on its way is the next sentence', async () => {
      await sound(VOICE, 300);
      socket().get('committed_transcript', 'Light bends in glass.');
      await say('next question');
      expect(await endsAfter(FAN)).toBeLessThanOrEqual(900);
      socket().get('committed_transcript', 'Next question.');
      expect(written()).toEqual(['light bends in glass', 'next question']);
      expect(socket().ends()).toBe(2);
    });
  });

  it('a knock or a cough is not a sentence', async () => {
    await sound(FAN, 1200);
    await sound(VOICE, CHUNK_MS * 2);
    await sound(FAN, 2000);
    expect(socket().ends()).toBe(0);
  });

  it('a short word is ended even when its half-heard words have not come yet', async () => {
    await sound(FAN, 1200);
    await sound(VOICE, 300);
    expect(await endsAfter(FAN)).toBeLessThanOrEqual(900);
    socket().get('committed_transcript', 'B.');
    expect(written()).toEqual(['B']);
  });

  it('half-heard words that turn out to be nothing leave the screen and are not written', async () => {
    await sound(FAN, 1200);
    await say('mm hmm', 500);
    expect(engine.interim.value).toBe('mm hmm');
    await sound(FAN, 1000);
    socket().get('committed_transcript', '');
    expect(engine.interim.value).toBe('');
    engine.stop();
    expect(written()).toEqual([]);
  });

  it('the room and the voice are remembered after Bolpen speaks, and learned afresh when listening is started again', async () => {
    const talk = [0.004, 0.02, 0.026, 0.006, 0.003, 0.018, 0.022, 0.004];
    await sound(talk, 1200);
    await say('the clear sky is blue');
    await endsAfter(talk);
    socket().get('committed_transcript', 'the clear sky is blue');
    engine.holdForSpeech();
    engine.releaseAfterSpeech();
    await vi.advanceTimersByTimeAsync(AFTER_SPEECH_MS + 5);
    socket().get('session_started');
    await sound(talk, 2000);
    expect(socket().sound().every((v) => v === 0)).toBe(true);
    engine.stop();
    engine.start();
    await settle();
    socket().get('session_started');
    await sound(talk, 900);
    expect(socket().sound().some((v) => v !== 0)).toBe(true);
  });
});

describe('telling the student from the room', () => {
  /** Speech this loud: syllables, weaker ones, and the gaps between words. */
  const speech = (level: number) => [1, 1.2, 0.6, 0.9, 0.15, 0.03, 1.1, 0.8].map((v) => v * level);
  /** Hears these levels; returns what part of them it took for the student. */
  const hear = (q: QuietWatch, level: number | number[], ms: number, words = false) => {
    const levels = [level].flat();
    const n = Math.round(ms / CHUNK_MS);
    let student = 0;
    missed = 0;
    for (let i = 0, gap = 0; i < n; i++) {
      if (words && i % 10 === 5) q.words();
      if (q.hear(levels[i % levels.length], CHUNK_MS)) {
        student++;
        gap = 0;
      } else missed = Math.max(missed, (gap += CHUNK_MS));
    }
    return student / n;
  };
  /** The longest stretch not taken for the student. The engine sends 300 ms after and before their voice as it is, so less than that loses nothing. */
  let missed = 0;

  it('learns the room in the first second, and keeps learning slowly', () => {
    const q = new QuietWatch();
    hear(q, FAN, 1050);
    expect(q.ready).toBe(true);
    expect(q.room).toBeCloseTo(FAN, 3);
    expect(hear(q, FAN * 1.8, 1000)).toBe(0);
    expect(q.room).toBeLessThan(FAN * 1.4);
    hear(q, FAN * 1.8, 12_000);
    expect(q.room).toBeGreaterThan(FAN * 1.7);
    // The fan is switched off: known almost at once.
    hear(q, 0.001, 1500);
    expect(q.room).toBeLessThan(0.002);
  });

  it('speech does not raise the room’s level', () => {
    const q = new QuietWatch();
    hear(q, 0.002, 1000);
    hear(q, speech(0.1), 20_000, true);
    expect(q.room).toBeLessThan(0.006);
  });

  it('the student’s first words take a moment to arrive: until then their voice is not taken for a louder room', () => {
    const q = new QuietWatch();
    hear(q, 0.002, 1500);
    expect(hear(q, 0.1, 2000)).toBeGreaterThan(0.95);
    expect(q.room).toBeLessThan(0.003);
  });

  it('a louder room that brings no words becomes the room', () => {
    const q = new QuietWatch();
    hear(q, 0.002, 1000);
    hear(q, 0.05, 9000);
    expect(hear(q, 0.05, 1000)).toBe(0);
    expect(hear(q, 0.2, 500)).toBeGreaterThan(0.8);
  });

  it('one door slam does not make the student too quiet to hear', () => {
    const q = new QuietWatch();
    hear(q, 0.002, 1000);
    hear(q, 0.08, 1500, true);
    hear(q, 0.9, CHUNK_MS * 2);
    q.words();
    expect(hear(q, 0.08, 1000, true)).toBeGreaterThan(0.9);
  });

  it('a student who sits back is heard at once at a third as loud, and after a few seconds at a quarter', () => {
    const q = new QuietWatch();
    hear(q, 0.002, 1000);
    hear(q, speech(0.12), 3000, true);
    hear(q, 0.002, 2000);
    hear(q, speech(0.04), 2000);
    expect(missed).toBeLessThan(300);
    const back = new QuietWatch();
    hear(back, 0.002, 1000);
    hear(back, speech(0.12), 3000, true);
    hear(back, speech(0.03), 9000);
    hear(back, speech(0.03), 2000);
    expect(missed).toBeLessThan(300);
  });

  it('other people’s talk is still the room after the student has thought for a minute', () => {
    const talk = [0.004, 0.015, 0.018, 0.006, 0.003, 0.013, 0.016, 0.004];
    const q = new QuietWatch();
    hear(q, talk, 1050);
    hear(q, speech(0.12), 3000, true);
    hear(q, talk, 60_000);
    expect(hear(q, talk, 5000)).toBe(0);
    expect(hear(q, speech(0.12), 2000)).toBeGreaterThan(0.6);
  });

  it('a microphone that hears very little still hears the student', () => {
    const q = new QuietWatch();
    hear(q, 0.0002, 1050);
    expect(hear(q, 0.002, 500)).toBeGreaterThan(0.8);
  });

  it('someone else’s words, let in once, do not become the student’s level', () => {
    const q = new QuietWatch();
    hear(q, 0.002, 1050);
    hear(q, speech(0.12), 4000, true);
    const line = q.line;
    hear(q, speech(0.05), 4000, true);
    expect(q.line).toBeGreaterThan(line * 0.8);
    // A student who really speaks more softly from now on is followed, over a minute.
    hear(q, speech(0.05), 60_000, true);
    expect(q.line).toBeLessThan(line * 0.5);
  });

  it('a soft-spoken student in a quiet room is heard from the first word', () => {
    const q = new QuietWatch();
    hear(q, 0.0005, 1000);
    expect(hear(q, 0.01, 500)).toBeGreaterThan(0.8);
  });

  it('measures loudness whatever the length', () => {
    expect(loudness(new Float32Array(100).fill(0.5))).toBeCloseTo(0.5);
    expect(loudness(new Float32Array(0))).toBe(0);
  });
});
