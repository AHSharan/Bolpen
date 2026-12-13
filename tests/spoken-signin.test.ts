import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Signing in by voice: the conversation turn by turn, and the server's side of it: wrong tries
// count toward the lockout as typed ones do, and a seat given on the board still needs the right
// date of birth.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/exam-room/e-today', hash: '' };
  g.addEventListener ??= () => {};
  g.window ??= g;
});

import { LANG_CODES } from '../shared/langs';
import { centreRouter, CentreStore, LiveRoom } from '../server/centre';
import { SeatBook } from '../server/seats';
import { begin, dateAloud, digitByDigit, hear, retry, type Conversation } from '../web/src/signin/spoken';
import { SIGN_IN_WORDS } from '../web/src/signin/words';

const w = SIGN_IN_WORDS.en;
/** Says each line in turn; returns the state and everything Bolpen said. */
function talk(lines: (string | string[])[], from: Conversation = begin(w).state) {
  let state = from;
  const said: string[] = [];
  for (const l of lines) {
    const r = hear(state, Array.isArray(l) ? l : [l], w, 'en');
    state = r.state;
    said.push(r.say);
  }
  return { state, said };
}

describe('the conversation', () => {
  it('asks for the roll number, reads it back digit by digit, then the date of birth the same way', () => {
    expect(begin(w).say).toBe('Say your roll number.');
    const { state, said } = talk(['zero zero zero zero one', 'yes', '1st January 2010', 'yes']);
    expect(said).toEqual([
      'Roll number 0, 0, 0, 0, 1. Is that right? Say yes or no.',
      'Say your date of birth, like 14 March 2010.',
      '1 January 2010. Is that right? Say yes or no.',
      'Signing you in.',
    ]);
    expect(state).toMatchObject({ step: 'done', roll: '00001', dob: '2010-01-01' });
  });

  it('"no" asks again, and "no, 0 0 0 0 2" corrects it in one go', () => {
    expect(talk(['my roll number is 00007', 'no']).state).toMatchObject({ step: 'roll', roll: '' });
    expect(talk(['00007', 'no, zero zero zero zero two'])).toMatchObject({ state: { step: 'roll?', roll: '00002' } });
    expect(talk(['00007', 'yes', '2 January 2010', 'no, 1 January 2010', 'yes']).state).toMatchObject({ step: 'done', dob: '2010-01-01' });
  });

  it('nothing it can use is asked for again, and nothing is guessed', () => {
    expect(talk(['hello there'])).toEqual({ state: { step: 'roll', roll: '', dob: '' }, said: [w.noRoll] });
    expect(talk(['00001', 'what'])).toMatchObject({ state: { step: 'roll?' }, said: [expect.any(String), w.yesNo] });
    expect(talk(['00001', 'yes', '30 February 2010'])).toMatchObject({ state: { step: 'dob', dob: '' } });
    // Chrome's other guesses are used when the first has no number.
    expect(talk([['say roll', '00002']]).state.roll).toBe('00002');
  });

  it('"stop" ends it at any point: typing is always there', () => {
    expect(talk(['00001', 'stop']).state.step).toBe('off');
    expect(talk(['cancel']).state.step).toBe('off');
  });

  it('a student signed in here confirms the roll number; a seat from the board asks only the date of birth', () => {
    expect(begin(w, { roll: '00005' })).toMatchObject({ state: { step: 'roll?' }, say: 'Roll number 0, 0, 0, 0, 5. Is that right? Say yes or no.' });
    const b = begin(w, { roll: '00005', seat: 'Kabir Singh' });
    expect(b.say).toBe('Kabir Singh, say your date of birth, like 14 March 2010.');
    expect(talk(['1 January 2010', 'yes'], b.state).state).toMatchObject({ step: 'done', roll: '00005' });
  });

  it('a wrong try starts again from the roll number, or only the date of birth at a given seat', () => {
    const done = talk(['00001', 'yes', '2 January 2010', 'yes']).state;
    expect(retry(done, 'The roll number or date of birth is wrong.', w)).toMatchObject({ state: { step: 'roll', roll: '' }, say: 'The roll number or date of birth is wrong. Say your roll number.' });
    expect(retry({ ...done, seat: 'Kabir Singh' }, 'Wrong.', w).state).toMatchObject({ step: 'dob', roll: '00001', dob: '' });
  });

  it('every language has every sentence, its own yes and no, and a date read in its own words', () => {
    const YES = { en: 'yes', hi: 'हाँ', mr: 'हो', te: 'అవును', gu: 'હા', kn: 'ಹೌದು' };
    const NO = { en: 'no', hi: 'नहीं', mr: 'नाही', te: 'కాదు', gu: 'ના', kn: 'ಇಲ್ಲ' };
    for (const lang of LANG_CODES) {
      const words = SIGN_IN_WORDS[lang];
      expect(Object.keys(words).sort()).toEqual(Object.keys(w).sort());
      const at: Conversation = { step: 'roll?', roll: '00001', dob: '' };
      expect(hear(at, [YES[lang]], words, lang).state.step, lang).toBe('dob');
      expect(hear(at, [NO[lang]], words, lang).state.step, lang).toBe('roll');
      expect(words.yesNo).toContain(YES[lang] === 'yes' ? 'yes' : YES[lang]);
      expect(dateAloud('2010-03-14', lang), lang).toMatch(/14.*2010/);
    }
    expect(digitByDigit('A12')).toBe('A, 1, 2');
  });
});

describe('answers in the exam’s own language', () => {
  const at = (step: Conversation['step'], roll = '', dob = ''): Conversation => ({ step, roll, dob });
  it.each([
    ['hi', 'मेरा रोल नंबर शून्य शून्य शून्य शून्य एक है', '00001'],
    ['hi', '००००१', '00001'],
    ['hi', 'जीरो जीरो जीरो जीरो फोर', '00004'],
    ['mr', 'शून्य शून्य शून्य शून्य दोन', '00002'],
    ['te', 'నా రోల్ నంబర్ సున్నా సున్నా సున్నా సున్నా మూడు', '00003'],
    ['gu', 'શૂન્ય શૂન્ય શૂન્ય શૂન્ય પાંચ', '00005'],
    ['kn', 'ಸೊನ್ನೆ ಸೊನ್ನೆ ಸೊನ್ನೆ ಸೊನ್ನೆ ಆರು', '00006'],
  ] as const)('%s roll number "%s" → %s', (lang, said, roll) => {
    expect(hear(at('roll'), [said], SIGN_IN_WORDS[lang], lang).state).toMatchObject({ step: 'roll?', roll });
  });
  it.each([
    ['hi', 'मेरी जन्म तिथि 14 मार्च 2010 है'],
    ['hi', 'चौदह मार्च दो हज़ार दस'],
    ['mr', '१४ मार्च २०१०'],
    ['te', '14 మార్చి 2010'],
    ['gu', '14 માર્ચ 2010'],
    ['kn', '14 ಮಾರ್ಚ್ 2010'],
  ] as const)('%s date of birth "%s"', (lang, said) => {
    expect(hear(at('dob', '00001'), [said], SIGN_IN_WORDS[lang], lang).state).toMatchObject({ step: 'dob?', dob: '2010-03-14' });
  });
  it('every month of every language is read back the way Bolpen says it', () => {
    for (const lang of LANG_CODES)
      for (let m = 1; m <= 12; m++) {
        const iso = `2010-${String(m).padStart(2, '0')}-09`;
        expect(hear(at('dob', '00001'), [dateAloud(iso, lang)], SIGN_IN_WORDS[lang], lang).state.dob, `${lang} ${dateAloud(iso, lang)}`).toBe(iso);
      }
  });
  it('a longer yes or no still counts, and one with both is asked again', () => {
    const step = (said: string) => hear(at('roll?', '00001'), [said], w, 'en').state.step;
    expect(step('हां सही है')).toBe('dob');
    expect(step('yes it is correct')).toBe('dob');
    expect(step("no that's not it")).toBe('roll');
    expect(step('yes no')).toBe('roll?');
  });
});

describe('the seats', () => {
  it('a computer is listed while its page is open; a candidate sits at one computer only', () => {
    const b = new SeatBook();
    expect(b.here('e1', 'K7P2', 0)).toBeUndefined();
    b.here('e1', 'M3RT', 0);
    expect(b.give('e1', 'K7P2', 's01')).toBe(true);
    expect(b.here('e1', 'K7P2', 1000)).toBe('s01');
    b.give('e1', 'M3RT', 's01');
    expect(b.here('e1', 'K7P2', 2000)).toBeUndefined();
    expect(b.here('e1', 'M3RT', 2000)).toBe('s01');
    expect(b.give('e1', 'NONE', 's01')).toBe(false);
    expect(b.list('e1', 30_000)).toEqual([]);
    b.give('e1', 'M3RT', null);
    expect(b.here('e1', 'M3RT', 31_000)).toBeUndefined();
    expect(SeatBook.valid('../x')).toBe(false);
  });
});

describe('through the centre server', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-seats-'));
  let base = '';
  let close = () => {};
  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use(centreRouter({ port: 0, dataDir: dir, demoMode: false, centreName: 'T', maxUploadMb: 1, appVersion: 't' }, new CentreStore(dir), new LiveRoom()));
    const s = app.listen(0);
    await new Promise((r) => s.once('listening', r));
    base = `http://127.0.0.1:${(s.address() as AddressInfo).port}/exams/e-today`;
    close = () => s.close();
  });
  afterAll(() => {
    close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const post = async (url: string, body: unknown) => {
    const r = await fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };

  it('the board gives a computer its candidate; the date of birth is still checked', async () => {
    expect((await post('/seat', { computer: 'K7P2' })).body).toEqual({});
    expect((await post('/seat', { computer: 'not a name' })).status).toBe(400);
    expect((await post('/seats', { computer: 'K7P2', studentId: 'nobody' })).status).toBe(403);
    expect((await post('/seats', { computer: 'K7P2', studentId: 's05' })).body).toMatchObject([{ computer: 'K7P2', studentId: 's05' }]);
    // The computer learns the name and roll number, and nothing else about the student.
    expect((await post('/seat', { computer: 'K7P2' })).body).toEqual({ student: { name: 'Kabir Singh', roll: '00005' } });
    expect((await post('/login', { roll: '00005', dob: '02/01/2010' })).status).toBe(403);
    expect((await post('/login', { roll: '00005', dob: '01/01/2010' })).status).toBe(200);
  });

  it('wrong tries by voice count toward the same lockout', async () => {
    const dob = '3/3/2011';
    const tries = [];
    for (let i = 0; i < 9; i++) tries.push((await post('/login', { roll: '00006', dob })).status);
    expect(tries).toEqual([...Array(8).fill(403), 429]);
    const blocked = await post('/login', { roll: '00006', dob: '01/01/2010' });
    expect(blocked.status).toBe(429);
    // The page stops asking on exactly these words.
    expect(blocked.body.error).toMatch(/^Too many/);
    // And asks again on exactly these.
    expect((await post('/login', { roll: '00001', dob })).body.error).toMatch(/is wrong\.$/);
  });
});
