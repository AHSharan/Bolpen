import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it, vi } from 'vitest';

// Question voices made with ElevenLabs before the exam, against a fake ElevenLabs: what is sent,
// where the files go, how they are served, and that with no key nothing happens.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/', hash: '' };
  g.history ??= { pushState() {}, replaceState() {} };
  g.addEventListener ??= () => {};
  g.removeEventListener ??= () => {};
});

import { CentreError, CentreStore, sampleCentre } from '../server/centre';
import { DEFAULT_MODEL, DEFAULT_VOICE, elevenSpeech, QuestionVoices, questionVoiceRouter, VoiceError } from '../server/question-voice';
import { parsePaper } from '../web/src/paper/parse';
import { questionVoiceText, voiceKey } from '../web/src/paper/voice-key';
import { setupFromCentre } from '../web/src/state/setup';

const KEY = 'test-key-not-real';
const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(400, 7)]);

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-voice-'));
  dirs.push(d);
  return d;
}

/** A fake ElevenLabs: records each request and answers with sound, or with a status. */
function fakeEleven(status = 200) {
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: init?.headers as Record<string, string>, body: JSON.parse(String(init?.body)) });
    if (status !== 200) return new Response(JSON.stringify({ detail: { message: 'nope' } }), { status });
    return new Response(MP3, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

function setUp(o: { key?: string; status?: number; dailyChars?: number } = {}) {
  const dir = tmp();
  const store = new CentreStore(dir);
  const eleven = fakeEleven(o.status);
  const voices = new QuestionVoices(dir, store, {
    key: o.key ?? KEY,
    fetch: eleven.fetch,
    dailyChars: o.dailyChars,
    model: DEFAULT_MODEL,
    voiceId: DEFAULT_VOICE,
  });
  return { dir, store, voices, eleven };
}

const questionsOf = (store: CentreStore, id: string) => parsePaper(store.paper(id)!.source).paper.questions;

describe('one request to ElevenLabs', () => {
  it('sends the words, the model and the language, with the key only in its header', async () => {
    const { fetch, calls } = fakeEleven();
    const mp3 = await elevenSpeech('प्रश्न 1, 2 अंक.', 'hi', { key: KEY, model: 'eleven_v4', voiceId: 'v1', fetch });
    expect(mp3.equals(MP3)).toBe(true);
    expect(calls[0].url).toBe('https://api.elevenlabs.io/v1/text-to-speech/v1?output_format=mp3_44100_64');
    expect(calls[0].headers['xi-api-key']).toBe(KEY);
    expect(calls[0].body).toEqual({ text: 'प्रश्न 1, 2 अंक.', model_id: 'eleven_v4', language_code: 'hi' });
    expect(calls[0].url).not.toContain(KEY);
  });

  it('Multilingual v2 is not sent a language code', async () => {
    const { fetch, calls } = fakeEleven();
    await elevenSpeech('Question 1.', 'en', { key: KEY, model: 'eleven_multilingual_v2', voiceId: 'v1', fetch });
    expect(calls[0].body).toEqual({ text: 'Question 1.', model_id: 'eleven_multilingual_v2' });
  });

  it('a refusal says why in plain words, and never repeats the key', async () => {
    const { fetch } = fakeEleven(401);
    const e = await elevenSpeech('Question 1.', 'en', { key: KEY, model: 'eleven_v4', voiceId: 'v1', fetch }).catch((x) => x);
    expect(e).toBeInstanceOf(VoiceError);
    expect(e.message).toBe('The ElevenLabs key was not accepted. nope');
    expect(e.message).not.toContain(KEY);
  });
});

describe("a paper's voice", () => {
  it('is made once per question, kept in DATA_DIR, and not asked for again', async () => {
    const { dir, store, voices, eleven } = setUp();
    const n = questionsOf(store, 'p-gate').length;
    expect(await voices.status('p-gate')).toEqual({ questions: n, voiced: 0, canMake: true });
    const made = await voices.make('p-gate');
    expect(made).toEqual({ questions: n, voiced: n, canMake: true, made: n, failed: 0 });
    expect(eleven.calls).toHaveLength(n);
    expect(fs.readdirSync(path.join(dir, 'question-audio')).filter((f) => f.endsWith('.mp3'))).toHaveLength(n);
    expect(fs.readdirSync(path.join(dir, 'question-audio')).some((f) => f.endsWith('.tmp'))).toBe(false);
    // Again: nothing to make, nothing sent.
    expect((await voices.make('p-gate')).made).toBe(0);
    expect(eleven.calls).toHaveLength(n);
  });

  it('says each question as the exam reads it, in its language', async () => {
    const { store, voices, eleven } = setUp();
    await voices.make('p-hi');
    const qs = questionsOf(store, 'p-hi');
    expect(eleven.calls.map((c) => c.body.text)).toEqual(qs.map((q) => questionVoiceText(q).text));
    expect(eleven.calls.map((c) => c.body.language_code)).toEqual(qs.map((q) => questionVoiceText(q).lang));
    expect(eleven.calls.some((c) => c.body.language_code === 'hi')).toBe(true);
  });

  it('is found by the exam computer from the question on its screen', async () => {
    const { store, voices } = setUp();
    await voices.make('p-gate');
    const { exams, students } = sampleCentre();
    const setup = setupFromCentre(
      exams.find((e) => e.id === 'e-gate')!,
      store.paper('p-gate')!,
      students[0],
    );
    for (const q of setup.paper.questions) {
      const { text, lang } = questionVoiceText(q);
      expect(voices.has(await voiceKey(text, lang)), q.id).toBe(true);
    }
    // With picture descriptions on the words differ, so Piper reads it.
    const withPicture = { ...setup.paper.questions[0], describe: 'A circuit.' };
    expect(voices.has(await voiceKey(questionVoiceText(withPicture, 'short').text, 'en'))).toBe(false);
  });

  it('with no key, nothing is sent and the teacher is told why', async () => {
    const { voices, eleven } = setUp({ key: '' });
    expect(voices.canMake).toBe(false);
    expect((await voices.status('p-gate')).canMake).toBe(false);
    const e = await voices.make('p-gate').catch((x) => x);
    expect(e).toBeInstanceOf(CentreError);
    expect(e.status).toBe(503);
    expect(eleven.calls).toHaveLength(0);
  });

  it('is never made while an exam with the paper is running', async () => {
    const { store, voices, eleven } = setUp();
    store.start('e-gate', new Date());
    const e = await voices.make('p-gate').catch((x) => x);
    expect(e.status).toBe(409);
    expect(eleven.calls).toHaveLength(0);
  });

  it('stops at a refused key, and at the day’s allowance', async () => {
    const refused = setUp({ status: 401 });
    const r = await refused.voices.make('p-gate');
    expect(refused.eleven.calls).toHaveLength(1);
    expect(r).toMatchObject({ made: 0, voiced: 0, error: 'The ElevenLabs key was not accepted. nope' });

    const small = setUp({ dailyChars: 200 });
    const s = await small.voices.make('p-gate');
    expect(s.made).toBeGreaterThan(0);
    expect(s.voiced).toBeLessThan(s.questions);
    expect(s.error).toMatch(/allowance/);
    expect(small.eleven.calls.reduce((n, c) => n + c.body.text.length, 0)).toBeLessThanOrEqual(200);
  });

  it('an unknown paper is a 404', async () => {
    const { voices } = setUp();
    expect((await voices.status('nope').catch((x) => x)).status).toBe(404);
  });
});

describe('served by Bolpen', () => {
  async function serve(o: { key?: string } = {}) {
    const s = setUp(o);
    const app = express();
    app.use(express.json());
    app.use(questionVoiceRouter(s.voices, () => {}));
    // Stands in for the centre router: saves a paper.
    app.post('/centre/papers', (req, res) => res.status(201).json(s.store.addPaper(req.body)));
    const server = app.listen(0);
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return { ...s, base, close: () => server.close() };
  }

  it('a made voice is an MP3 kept for a year; anything else is a 404', async () => {
    const t = await serve();
    try {
      await t.voices.make('p-gate');
      const q = questionsOf(t.store, 'p-gate')[0];
      const key = await voiceKey(questionVoiceText(q).text, questionVoiceText(q).lang);
      const res = await fetch(`${t.base}/question-audio/${key}.mp3`);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('audio/mpeg');
      expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
      expect(Buffer.from(await res.arrayBuffer()).equals(MP3)).toBe(true);
      expect((await fetch(`${t.base}/question-audio/${'0'.repeat(64)}.mp3`)).status).toBe(404);
      expect((await fetch(`${t.base}/question-audio/..%2Fcentre%2Fpapers.json`)).status).toBe(404);
      const have = await fetch(`${t.base}/question-audio/have`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys: [key, 'f'.repeat(64), 42] }),
      });
      expect(await have.json()).toEqual({ have: [key] });
    } finally {
      t.close();
    }
  });

  it('the teacher’s button makes the voice and reports it', async () => {
    const t = await serve();
    try {
      const n = questionsOf(t.store, 'p-demo').length;
      expect(await (await fetch(`${t.base}/centre/papers/p-demo/voice`)).json()).toEqual({ questions: n, voiced: 0, canMake: true });
      const made = await (await fetch(`${t.base}/centre/papers/p-demo/voice`, { method: 'POST' })).json();
      expect(made).toMatchObject({ questions: n, voiced: n, made: n, failed: 0 });
    } finally {
      t.close();
    }
  });

  it('saving a paper makes its voice in the background; with no key, saving is as before', async () => {
    const src = 'title: Physics\nQ1 [2 marks]: State Ohm’s law.\nQ2 [1 mark]: Define current.';
    const t = await serve();
    try {
      const res = await fetch(`${t.base}/centre/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: src }),
      });
      expect(res.status).toBe(201);
      const paper = await res.json();
      await vi.waitFor(async () => expect((await t.voices.status(paper.id)).voiced).toBe(2));
      expect(t.eleven.calls).toHaveLength(2);
    } finally {
      t.close();
    }
    // Left to the button when ELEVENLABS_ON_SAVE=false.
    const later = setUp();
    expect(new QuestionVoices(later.dir, later.store, { key: KEY, onSave: 'false' }).onSave).toBe(false);
    expect(later.voices.onSave).toBe(true);
    const off = await serve({ key: '' });
    try {
      const res = await fetch(`${off.base}/centre/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: src }),
      });
      expect(res.status).toBe(201);
      await new Promise((r) => setTimeout(r, 50));
      expect(off.eleven.calls).toHaveLength(0);
      expect(fs.existsSync(path.join(off.dir, 'question-audio'))).toBe(false);
    } finally {
      off.close();
    }
  });
});
