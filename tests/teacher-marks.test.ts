import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// The teacher's marks for written answers: stored beside the sheet (never in it), checked, and shown
// on Results with the sheet's check ("Not changed"), its extra time and its flags.

import { apiRouter } from '../server/routes';
import { teacherQuestions } from '../server/teacher-marks';
import { Bundle, BUNDLE_FORMAT } from '../shared/bundle';
import { BolpenEvent, headerHash, makeEvent, SessionHeader } from '../shared/events';
import { sha256Canonical } from '../shared/hash';
import { parsePaper, withoutKey } from '../web/src/paper/parse';
import { SAMPLE_PAPER } from '../web/src/paper/sample';

let base = '';
let close = () => {};
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-teacher-marks-'));

beforeAll(async () => {
  const app = express();
  app.use('/api', await apiRouter({ port: 0, dataDir, demoMode: true, centreName: 'Test Centre', maxUploadMb: 10, appVersion: 'test' }));
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  close = () => server.close();
});
afterAll(() => {
  close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

async function makeBundle(o: { roll?: string; extra?: number; leftWindow?: boolean } = {}): Promise<Bundle> {
  const header: SessionHeader = {
    app: 'bolpen',
    appVersion: 'test',
    sessionId: `S-${o.roll ?? 'R1'}`,
    paperHash: await sha256Canonical(SAMPLE_PAPER),
    paperTitle: SAMPLE_PAPER.title,
    candidate: { name: 'Asha', roll: o.roll ?? 'R1' },
    centre: 'Test Centre',
    startedAt: new Date().toISOString(),
    durationMin: 60,
    compensatoryMin: o.extra ?? 0,
    calibrationHash: null,
  };
  const genesis = await headerHash(header);
  const answers = { Q1: { questionId: 'Q1', blocks: [] } };
  const events: BolpenEvent[] = [];
  let prev: BolpenEvent | null = null;
  const add = async (type: any, data: any, extra: any = {}) => {
    prev = await makeEvent(prev, genesis, { type, questionId: 'Q1', data, ...extra });
    events.push(prev);
  };
  await add('session_start', {});
  await add(
    'utterance',
    { transcript: 'rayleigh said blue light scatters more', confidence: 0.4, source: 'voice', startMs: 0, endMs: 900 },
    { utteranceId: 'u1' },
  );
  if (o.leftWindow) await add('focus_lost', {});
  await add('submit', { answersHash: await sha256Canonical(answers) });
  return { format: BUNDLE_FORMAT, header, paper: SAMPLE_PAPER, answers, events, finalHash: prev!.hash, audioIndex: [] };
}

const send = (method: string, url: string, body?: unknown) =>
  fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const submit = async (b: Bundle) => (await (await send('POST', '/submissions', { bundle: b, audio: {} })).json()).id as string;
const line = async (id: string) => ((await (await send('GET', '/submissions')).json()) as any[]).find((s) => s.id === id);
const total = SAMPLE_PAPER.questions.reduce((n, q) => n + q.marks, 0);

describe('marking a written answer', () => {
  it('starts with every written answer to mark, the sheet checked and nothing flagged', async () => {
    const id = await submit(await makeBundle({ roll: 'R1', extra: 20 }));
    const s = await line(id);
    expect(s.written).toEqual({ given: 0, marked: 0, left: SAMPLE_PAPER.questions.length, outOf: total });
    expect(s.unchanged).toBe(true);
    expect(s.flags).toEqual([]);
    expect(s.extraMin).toBe(20);
    const m = await (await send('GET', `/submissions/${id}/marking`)).json();
    expect(m).toMatchObject({ marks: {}, comments: {}, key: {}, guide: {} });
    expect(m.teacherMarks).toEqual(SAMPLE_PAPER.questions.map((q) => q.id));
  });

  it('keeps marks and comments beside the sheet, and Results adds them up', async () => {
    const id = await submit(await makeBundle({ roll: 'R2' }));
    const before = fs.readFileSync(path.join(dataDir, 'submissions', id, 'bundle.json'), 'utf8');
    const res = await send('PUT', `/submissions/${id}/marks/Q1`, { mark: 2, comment: '  Well explained.   A step is missing. ' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ marks: { Q1: 2 }, comments: { Q1: 'Well explained. A step is missing.' } });
    expect((await send('PUT', `/submissions/${id}/marks/Q2`, { mark: 1.5 })).status).toBe(200);
    const s = await line(id);
    expect(s.written).toMatchObject({ given: 3.5, marked: 2, left: SAMPLE_PAPER.questions.length - 2 });
    // The signed sheet is untouched, so it still checks out.
    expect(fs.readFileSync(path.join(dataDir, 'submissions', id, 'bundle.json'), 'utf8')).toBe(before);
    expect(s.unchanged).toBe(true);
    // Taking a mark back.
    await send('PUT', `/submissions/${id}/marks/Q2`, { mark: null });
    expect((await line(id)).written.marked).toBe(1);
    const again = await (await send('GET', `/submissions/${id}/marking`)).json();
    expect(again.marks).toEqual({ Q1: 2 });
  });

  it('refuses a mark that is not on the scale, an unknown question or sheet', async () => {
    const id = await submit(await makeBundle({ roll: 'R3' }));
    const tooMany = await send('PUT', `/submissions/${id}/marks/Q1`, { mark: 4 });
    expect(tooMany.status).toBe(400);
    expect((await tooMany.json()).error).toBe('A mark for Q1 is from 0 to 3, in whole or half marks.');
    expect((await send('PUT', `/submissions/${id}/marks/Q1`, { mark: 1.25 })).status).toBe(400);
    expect((await send('PUT', `/submissions/${id}/marks/Q1`, { mark: '2' })).status).toBe(400);
    expect((await send('PUT', `/submissions/${id}/marks/Q1`, { comment: 'x'.repeat(301) })).status).toBe(400);
    expect((await send('PUT', `/submissions/${id}/marks/Q99`, { mark: 1 })).status).toBe(404);
    expect((await send('PUT', `/submissions/nosuchsheet/marks/Q1`, { mark: 1 })).status).toBe(404);
    expect((await send('GET', `/submissions/..%2Fkeys/marking`)).status).toBe(404);
  });

  it('flags a sheet changed after it was handed in, and a student who left the exam', async () => {
    const id = await submit(await makeBundle({ roll: 'R4', leftWindow: true }));
    expect((await line(id)).flags).toEqual(['Left the exam 1 time']);
    const file = path.join(dataDir, 'submissions', id, 'bundle.json');
    const b = JSON.parse(fs.readFileSync(file, 'utf8'));
    b.events[1].data.transcript = 'something else';
    fs.writeFileSync(file, JSON.stringify(b));
    const s = await line(id);
    expect(s.unchanged).toBe(false);
    expect(s.flags[0]).toBe('Sheet changed since it was handed in');
  });

  it("a student's own list is as before", async () => {
    await submit(await makeBundle({ roll: 'R5' }));
    const [mine] = await (await send('GET', '/submissions?roll=R5')).json();
    expect(mine.written).toBeUndefined();
    expect(mine.flags).toBeUndefined();
  });
});

describe('the marking guide on the centre', () => {
  it('is kept with a saved paper, and never reaches a student’s computer', async () => {
    const saved = await (await send('POST', '/centre/papers', { source: 'title: Light\nQ1 [2 marks]: State the law.\nguide: 1 mark each part.' })).json();
    expect(saved.guide).toEqual({ Q1: '1 mark each part.' });
    expect(saved.source).not.toContain('guide:');
    const demo = (await (await send('GET', '/centre/papers')).json()).find((p: any) => p.id === 'p-demo');
    expect(Object.keys(demo.guide)).toContain('Q1');
    const exam = await (await send('POST', '/centre/exams', { paperId: 'p-demo', title: 'Guide check', studentIds: ['s01'], startsAt: new Date().toISOString(), durationMin: 30 })).json();
    const joined = await (await send('POST', `/centre/exams/${exam.id}/login`, { roll: '00001', dob: '2010-01-01' })).json();
    expect(joined.paper.id).toBe('p-demo');
    expect(joined.paper.guide).toBeUndefined();
    expect(joined.paper.key).toBeUndefined();
    expect(joined.student.certificate).toBeUndefined();
  });
});

describe('what the teacher marks', () => {
  it('is everything the answer key does not mark', () => {
    const { paper, key } = parsePaper(
      'title: Mixed\nQ1 [1 mark] [mode: mcq]: Pick one.\noptions: A) x | B) y\nanswer: B\nQ2 [2 marks]: Explain.\nQ3 [1 mark] [mode: mcq]: No key.\noptions: A) x | B) y',
    );
    expect(teacherQuestions(paper, key).map((q) => q.id)).toEqual(['Q2', 'Q3']);
    expect(teacherQuestions(paper, undefined).map((q) => q.id)).toEqual(['Q1', 'Q2', 'Q3']);
  });

  it('a guide: line is the marking guide, kept off the student’s paper like the key', () => {
    const src =
      'title: Light\nQ1 [3 marks]: State the law.\nguide: 1 mark for the law, 2 for the example.\nguide: Accept Snell.\nQ2 [1 mark] [mode: mcq]: Pick.\noptions: A) x | B) y\nanswer: A';
    const r = parsePaper(src);
    expect(r.errors).toEqual([]);
    expect(r.guide).toEqual({ Q1: '1 mark for the law, 2 for the example. Accept Snell.' });
    expect(withoutKey(src)).not.toMatch(/guide:|answer:/);
    expect(parsePaper(withoutKey(src)).guide).toEqual({});
  });
});
