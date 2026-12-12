import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The exam plays a question's made voice when the paper has one, and reads with Piper otherwise.
// It only asks Bolpen's own server, never ElevenLabs.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/exam', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
  g.scrollTo ??= () => {};
  g.cancelAnimationFrame ??= () => {};
  g.document ??= { documentElement: { dataset: {}, style: { setProperty() {} } } };
  g.window ??= g;
});

vi.mock('../web/src/trust/db', () => ({
  saveSession: async () => {},
  loadSession: async () => null,
  clearSession: async () => {},
  putAudio: async () => {},
  getAudio: async () => undefined,
  allAudio: async () => [],
  outboxStore: { all: async () => [], has: async () => false, put: async () => {}, remove: async () => {} },
}));

import { questionVoiceText, voiceKey } from '../web/src/paper/voice-key';
import { lastSpoken, speaking, speechHooks } from '../web/src/speech/speaker';
import { readQuestionAloud, resetExamState, session, startSession } from '../web/src/state/exam';
import { forgetMadeVoices, madeVoicePlaying, playMadeVoice, voiceUrl } from '../web/src/state/question-voice';
import { defaultSetup } from '../web/src/state/setup';

class FakeAudio {
  static made: FakeAudio[] = [];
  static refuse = false;
  paused = true;
  playbackRate = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly src: string) {
    FakeAudio.made.push(this);
  }
  async play() {
    if (FakeAudio.refuse) throw new Error('NotAllowedError');
    this.paused = false;
  }
  pause() {
    this.paused = true;
  }
  end() {
    this.paused = true;
    this.onended?.();
  }
}

let fetched: string[] = [];
let made = new Set<string>();

beforeEach(async () => {
  FakeAudio.made = [];
  FakeAudio.refuse = false;
  fetched = [];
  made = new Set();
  forgetMadeVoices();
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      fetched.push(String(url));
      const keys = JSON.parse(String(init?.body ?? '{}')).keys ?? [];
      return new Response(JSON.stringify({ have: keys.filter((k: string) => made.has(k)) }), { status: 200 });
    }),
  );
  resetExamState({ keepListening: true });
  await startSession(defaultSetup(), null);
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetExamState({ keepListening: true });
});

const questions = () => session.value!.paper.questions;
const keyOf = async (i: number) => {
  const { text, lang } = questionVoiceText(questions()[i]);
  return voiceKey(text, lang);
};

describe('a made question voice', () => {
  it('is played from Bolpen’s server while the microphone waits, and lets it listen again at the end', async () => {
    made.add(await keyOf(0));
    const before = vi.spyOn(speechHooks, 'before');
    const after = vi.spyOn(speechHooks, 'after');
    expect(await playMadeVoice(questions()[0], questions())).toBe(true);
    const audio = FakeAudio.made[0];
    expect(audio.src).toBe(voiceUrl(await keyOf(0)));
    expect(audio.src).toMatch(/^\/api\/question-audio\/[0-9a-f]{64}\.mp3$/);
    expect(speaking.value).toBe(true);
    expect(madeVoicePlaying()).toBe(true);
    expect(before).toHaveBeenCalledTimes(1);
    expect(lastSpoken.value).toMatchObject({ voiced: true });
    audio.end();
    expect(speaking.value).toBe(false);
    expect(after).toHaveBeenCalledTimes(1);
    expect(madeVoicePlaying()).toBe(false);
  });

  it('asks once for the whole paper, and never asks ElevenLabs', async () => {
    made.add(await keyOf(1));
    expect(await playMadeVoice(questions()[0], questions())).toBe(false);
    expect(await playMadeVoice(questions()[1], questions())).toBe(true);
    expect(fetched).toEqual(['/api/question-audio/have']);
    expect(fetched.concat(FakeAudio.made.map((a) => a.src)).some((u) => /elevenlabs/i.test(u))).toBe(false);
  });

  it('stops when anything newer is said', async () => {
    made.add(await keyOf(0));
    await playMadeVoice(questions()[0], questions());
    const audio = FakeAudio.made[0];
    lastSpoken.value = { text: 'Entered 2', lang: 'en', voiced: true };
    expect(audio.paused).toBe(true);
    expect(madeVoicePlaying()).toBe(false);
  });

  it('sound blocked: Piper reads it instead', async () => {
    made.add(await keyOf(0));
    FakeAudio.refuse = true;
    expect(await playMadeVoice(questions()[0], questions())).toBe(false);
    expect(speaking.value).toBe(false);
  });

  it('offline: Piper reads it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('offline'))),
    );
    expect(await playMadeVoice(questions()[0], questions())).toBe(false);
  });
});

describe('reading a question aloud in the exam', () => {
  it('plays the made voice when there is one', async () => {
    made.add(await keyOf(0));
    readQuestionAloud(questions()[0]);
    await vi.waitFor(() => expect(FakeAudio.made).toHaveLength(1));
    expect(FakeAudio.made[0].paused).toBe(false);
  });

  it('otherwise reads it as before', async () => {
    readQuestionAloud(questions()[0]);
    await vi.waitFor(() => expect(lastSpoken.value?.text).toContain(questions()[0].text));
    expect(FakeAudio.made).toHaveLength(0);
  });
});
