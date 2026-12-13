import { expect, type Page } from '@playwright/test';

// A simulated speech recogniser (and speech synthesis), injected before the app loads, so tests
// drive the real engine: results, interim words, restarts, errors. Used by the voice tests.

export const FAKE = () => {
  const w = window as any;
  const fake = (w.__fake = { starts: 0, active: null as any, spoken: [] as string[] });
  class FakeRecognition {
    continuous = false;
    interimResults = false;
    maxAlternatives = 1;
    lang = 'en-US';
    results: any[] = [];
    running = false;
    onstart: any = null;
    onend: any = null;
    onerror: any = null;
    onresult: any = null;
    onspeechstart: any = null;
    onspeechend: any = null;
    start() {
      fake.starts++;
      this.running = true;
      fake.active = this;
      setTimeout(() => this.onstart?.({}), 10);
    }
    stop() {
      this.finish();
    }
    abort() {
      this.finish();
    }
    finish() {
      if (!this.running) return;
      this.running = false;
      if (fake.active === this) fake.active = null;
      setTimeout(() => this.onend?.({}), 5);
    }
  }
  w.SpeechRecognition = FakeRecognition;
  w.webkitSpeechRecognition = FakeRecognition;
  w.__say = (text: string, alts: string[] = [], confidence = 0.9) => {
    const r = fake.active;
    if (!r) return false;
    r.onspeechstart?.({});
    if (r.interimResults) {
      const interim: any = [{ transcript: text.split(' ').slice(0, 2).join(' '), confidence: 0 }];
      interim.isFinal = false;
      r.onresult?.({ resultIndex: r.results.length, results: [...r.results, interim] });
    }
    const final: any = [text, ...alts].map((t) => ({ transcript: t, confidence }));
    final.isFinal = true;
    r.results.push(final);
    r.onresult?.({ resultIndex: r.results.length - 1, results: r.results });
    r.onspeechend?.({});
    return true;
  };
  // Words still being heard: an interim result with no final yet.
  w.__hear = (text: string) => {
    const r = fake.active;
    if (!r || !r.interimResults) return false;
    const interim: any = [{ transcript: text, confidence: 0 }];
    interim.isFinal = false;
    r.onresult?.({ resultIndex: r.results.length, results: [...r.results, interim] });
    return true;
  };
  w.__endSession = () => fake.active?.finish();
  w.__error = (kind: string) => {
    const r = fake.active;
    r?.onerror?.({ error: kind });
    r?.finish();
  };
  // A text-to-speech voice that takes 600 ms to "speak".
  const voice = { lang: 'en-IN', name: 'Fake en-IN', voiceURI: 'fake', localService: true, default: true };
  w.SpeechSynthesisUtterance = class {
    text: string;
    voice: any = null;
    lang = '';
    rate = 1;
    onend: any = null;
    onerror: any = null;
    constructor(t: string) {
      this.text = t;
    }
  };
  const synth = {
    speaking: false,
    getVoices: () => [voice],
    addEventListener() {},
    cancel() {},
    speak(u: any) {
      synth.speaking = true;
      fake.spoken.push(u.text);
      setTimeout(() => {
        synth.speaking = false;
        u.onend?.({});
      }, 600);
    },
  };
  Object.defineProperty(w, 'speechSynthesis', { value: synth, configurable: true });
};

/** A final result, as if the student said it. */
export const say = (page: Page, text: string, alts: string[] = [], confidence = 0.9) => page.evaluate(([t, a, c]) => (window as any).__say(t, a, c), [text, alts, confidence] as const);

/**
 * The same, once Bolpen is listening: while it speaks the microphone is off, and a student waits
 * for the question to end. It fails if Bolpen does not listen again.
 */
export async function sayWhenListening(page: Page, text: string) {
  await expect.poll(() => say(page, text), { message: `Bolpen is listening for "${text}"`, timeout: 10_000 }).toBe(true);
}

/** Words still being heard: an interim result only. */
export const hear = (page: Page, text: string) => page.evaluate((t) => (window as any).__hear(t), text);
