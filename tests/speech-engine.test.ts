import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AFTER_SPEECH_MS, BRIEF_SESSION_MS, FIRST_WORDS_LAG_MS, SILENT_SPEECH_MS, SpeechEngine, type FinalResult } from '../web/src/speech/engine';

// No word the student says is lost when listening stops and starts again: Chrome ending its
// session by itself, Bolpen speaking, or a change of language. A stand-in for Chrome's
// SpeechRecognition plays each case.

class FakeRec {
  static all: FakeRec[] = [];
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  lang = '';
  onstart?: () => void;
  onresult?: (e: unknown) => void;
  onerror?: (e: { error: string }) => void;
  onend?: () => void;
  onspeechstart?: () => void;
  onspeechend?: () => void;
  aborted = false;
  /** The microphone track it was started with, if any. */
  track: unknown = null;
  constructor() {
    FakeRec.all.push(this);
  }
  start(track?: unknown) {
    this.track = track ?? null;
    this.onstart?.();
  }
  // Chrome reports the end a moment after abort.
  abort() {
    this.aborted = true;
    queueMicrotask(() => this.onend?.());
  }
  stop() {
    this.abort();
  }
  private send(text: string, isFinal: boolean) {
    this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text, confidence: isFinal ? 0.9 : 0 }], { isFinal })] });
  }
  interim(text: string) {
    this.send(text, false);
  }
  final(text: string) {
    this.send(text, true);
  }
  end() {
    this.onend?.();
  }
}

const latest = () => FakeRec.all[FakeRec.all.length - 1];
const flush = () => Promise.resolve();

describe('speech engine keeps every word', () => {
  let heard: FinalResult[];
  let engine: SpeechEngine;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeRec.all = [];
    vi.stubGlobal('window', { SpeechRecognition: FakeRec });
    vi.stubGlobal('navigator', { userAgent: 'Chrome', onLine: true, maxTouchPoints: 0 });
    heard = [];
    engine = new SpeechEngine();
    engine.onFinal = (r) => heard.push(r);
    engine.start();
  });

  afterEach(() => {
    engine.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('Chrome ending its session mid-sentence: the half-heard words are written, and listening resumes at once', () => {
    vi.advanceTimersByTime(BRIEF_SESSION_MS);
    latest().interim('plants need water');
    latest().end();
    expect(heard.map((h) => h.transcript)).toEqual(['plants need water']);
    expect(heard[0].confidence).toBe(0);
    vi.advanceTimersByTime(0);
    expect(FakeRec.all).toHaveLength(2);
  });

  it('an ordinary end after a confirmed sentence adds nothing', () => {
    latest().final('light bends');
    latest().end();
    expect(heard.map((h) => h.transcript)).toEqual(['light bends']);
  });

  it('Bolpen starting to speak keeps what the student was saying, once', async () => {
    const first = latest();
    first.interim('the answer is');
    engine.holdForSpeech();
    expect(heard.map((h) => h.transcript)).toEqual(['the answer is']);
    // The stopped session still sends its words: they are not written twice.
    first.final('the answer is');
    await flush();
    expect(heard).toHaveLength(1);
    // While Bolpen speaks nothing listens; straight after, listening starts again.
    expect(FakeRec.all).toHaveLength(1);
    engine.releaseAfterSpeech();
    vi.advanceTimersByTime(AFTER_SPEECH_MS);
    expect(FakeRec.all).toHaveLength(2);
  });

  it('a change of language keeps the words, in the language they were said in', async () => {
    engine.setLang('hi-IN');
    await flush();
    vi.advanceTimersByTime(0);
    latest().interim('प्रकाश का अपवर्तन');
    engine.setLang('en-IN');
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({ transcript: 'प्रकाश का अपवर्तन', lang: 'hi-IN' });
    await flush();
    vi.advanceTimersByTime(0);
    expect(latest().lang).toBe('en-IN');
  });

  it('a session that ends as soon as it starts is retried after a wait, not in a tight loop', () => {
    latest().end();
    vi.advanceTimersByTime(0);
    expect(FakeRec.all).toHaveLength(1);
    vi.advanceTimersByTime(250);
    expect(FakeRec.all).toHaveLength(2);
  });

  it('after an error it waits before trying again', () => {
    latest().onerror?.({ error: 'network' });
    latest().end();
    vi.advanceTimersByTime(0);
    expect(FakeRec.all).toHaveLength(1);
    vi.advanceTimersByTime(5000);
    expect(FakeRec.all).toHaveLength(2);
  });

  it("each sentence's recording starts before its first half-heard words, never before the last sentence ended", () => {
    vi.setSystemTime(0);
    const t0 = performance.now();
    latest().final('first sentence');
    const firstEnd = heard[0].endMs;
    latest().interim('second');
    latest().final('second sentence');
    expect(heard[1].startMs).toBeGreaterThanOrEqual(firstEnd);
    expect(heard[1].startMs).toBeLessThanOrEqual(Math.max(firstEnd, performance.now() - FIRST_WORDS_LAG_MS) + 1);
    expect(t0).toBeLessThanOrEqual(heard[1].startMs);
  });

  it('Bolpen stuck "speaking" with no sound: listening comes back by itself', async () => {
    let stuck = 0;
    engine.onSpeechStuck = () => stuck++;
    engine.holdForSpeech();
    await flush();
    vi.advanceTimersByTime(SILENT_SPEECH_MS - 1000);
    expect(FakeRec.all).toHaveLength(1);
    vi.advanceTimersByTime(2000 + AFTER_SPEECH_MS);
    expect(stuck).toBe(1);
    expect(FakeRec.all).toHaveLength(2);
    expect(engine.state.value).toBe('listening');
  });

  it('a long reading that is heard is never cut off, and nothing listens during it', async () => {
    engine.audible = () => true;
    engine.holdForSpeech();
    await flush();
    vi.advanceTimersByTime(SILENT_SPEECH_MS * 4);
    expect(FakeRec.all).toHaveLength(1);
    engine.releaseAfterSpeech();
    vi.advanceTimersByTime(AFTER_SPEECH_MS);
    expect(FakeRec.all).toHaveLength(2);
    // Finished normally: the watch is over.
    vi.advanceTimersByTime(SILENT_SPEECH_MS * 2);
    expect(FakeRec.all).toHaveLength(2);
  });

  it("the headset is unplugged: listening goes on with the browser's own microphone", () => {
    const track = { readyState: 'live' } as MediaStreamTrack;
    engine.stop();
    engine.start(track);
    expect(latest().track).toBe(track);
    const before = FakeRec.all.length;
    latest().onerror?.({ error: 'audio-capture' });
    latest().end();
    vi.advanceTimersByTime(0);
    expect(FakeRec.all).toHaveLength(before + 1);
    expect(latest().track).toBeNull();
    expect(engine.listening).toBe(true);
    expect(engine.error.value).toBeNull();
    latest().final('still heard');
    expect(heard.map((h) => h.transcript)).toEqual(['still heard']);
  });

  it('no microphone at all: it tries once without the track, then stops and says why', () => {
    engine.stop();
    engine.start({ readyState: 'live' } as MediaStreamTrack);
    latest().onerror?.({ error: 'audio-capture' });
    latest().end();
    vi.advanceTimersByTime(0);
    const tries = FakeRec.all.length;
    latest().onerror?.({ error: 'audio-capture' });
    latest().end();
    vi.advanceTimersByTime(10_000);
    expect(FakeRec.all).toHaveLength(tries);
    expect(engine.listening).toBe(false);
    expect(engine.state.value).toBe('error');
    expect(engine.errorKind.value).toBe('audio-capture');
    expect(engine.error.value).toMatch(/unplugged|another app/);
  });
});
