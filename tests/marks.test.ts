import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Answers } from '../shared/answers';
import { keyMatches, markSheet } from '../shared/marks';
import { CentreStore, sampleCentre } from '../server/centre';
import { parsePaper, withoutKey } from '../web/src/paper/parse';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});

const SOURCE = `title: Key test
Q1 [2 marks] [mode: mcq]: Pick one.
options: A) one | B) two | C) three
answer: B
Q2 [2 marks] [mode: msq]: Pick some.
options: A) one | B) two | C) three
answer: A, C
Q3 [1 marks] [mode: nat]: A number.
answer: 0.16 to 0.18
Q4 [3 marks] [mode: text]: Explain.`;

describe('the answer key in a paper', () => {
  it('reads answer lines into a key, never into the paper the student gets', () => {
    const r = parsePaper(SOURCE);
    expect(r.errors).toEqual([]);
    expect(r.key).toEqual({ Q1: 'B', Q2: 'A,C', Q3: '0.16 to 0.18' });
    expect(JSON.stringify(r.paper)).not.toContain('answer');
    expect(withoutKey(SOURCE)).not.toMatch(/answer:/);
    expect(parsePaper(withoutKey(SOURCE)).paper).toEqual(r.paper);
  });

  it('turns away answers that do not fit the question', () => {
    expect(parsePaper('Q1 [mode: text]: Explain.\nanswer: B').errors[0]).toMatch(/written answer/);
    expect(parsePaper('Q1 [mode: mcq]: Pick.\noptions: A) x | B) y\nanswer: D').errors[0]).toMatch(/option/);
    expect(parsePaper('Q1 [mode: mcq]: Pick.\noptions: A) x | B) y\nanswer: A, B').errors[0]).toMatch(/one option/);
    expect(parsePaper('Q1 [mode: nat]: A number.\nanswer: about ten').errors[0]).toMatch(/number/);
  });

  it('matches choices exactly and numbers within the range', () => {
    expect(keyMatches('mcq', 'B', { questionId: 'Q1', blocks: [], choice: 'B' })).toBe(true);
    expect(keyMatches('msq', 'A,C', { questionId: 'Q2', blocks: [], choices: ['C', 'A'] })).toBe(true);
    expect(keyMatches('msq', 'A,C', { questionId: 'Q2', blocks: [], choices: ['A'] })).toBe(false);
    expect(keyMatches('nat', '0.16 to 0.18', { questionId: 'Q3', blocks: [], number: '0.17' })).toBe(true);
    expect(keyMatches('nat', '12.5', { questionId: 'Q3', blocks: [], number: '12.50' })).toBe(true);
    expect(keyMatches('nat', '0.16 to 0.18', { questionId: 'Q3', blocks: [], number: '2.5' })).toBe(false);
  });

  it('marks the keyed questions and counts the written ones left to mark', () => {
    const { paper, key } = parsePaper(SOURCE);
    const answers: Answers = {
      Q1: { questionId: 'Q1', blocks: [], choice: 'B' },
      Q2: { questionId: 'Q2', blocks: [], choices: ['A'] },
      Q3: { questionId: 'Q3', blocks: [], number: '0.17' },
    };
    expect(markSheet(paper, answers, key)).toEqual({ auto: 3, autoOutOf: 5, toMark: 1, outOf: 8 });
    // With no key, every question waits for the teacher.
    expect(markSheet(paper, answers, {})).toEqual({ auto: 0, autoOutOf: 0, toMark: 4, outOf: 8 });
  });

  it('keeps the key on the centre paper, out of its source', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-marks-'));
    dirs.push(d);
    const p = new CentreStore(d).addPaper({ source: SOURCE });
    expect(p.key).toEqual({ Q1: 'B', Q2: 'A,C', Q3: '0.16 to 0.18' });
    expect(p.source).not.toMatch(/answer:/);
  });

  it('gives the demo GATE paper a key for every question', () => {
    const gate = sampleCentre().papers.find((p) => p.id === 'p-gate')!;
    expect(Object.keys(gate.key ?? {})).toHaveLength(parsePaper(gate.source).paper.questions.length);
  });
});

describe('marks through the API', () => {
  it('never sends the key to the student, and lists sheets with their exam and marks', async () => {
    const express = (await import('express')).default;
    const { apiRouter } = await import('../server/routes');
    const { Storage } = await import('../server/storage');
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-marks-api-'));
    dirs.push(dataDir);
    const app = express();
    app.use('/api', await apiRouter({ port: 0, dataDir, demoMode: true, centreName: 'Test Centre', maxUploadMb: 10, appVersion: 'test' }));
    const server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
    const call = async (method: string, url: string, body?: unknown) =>
      (
        await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
      ).json();
    try {
      const exam = await call('POST', '/centre/exams', {
        paperId: 'p-gate',
        title: 'GATE mock',
        studentIds: ['s01'],
        startsAt: new Date().toISOString(),
        durationMin: 30,
      });
      const joined = await call('POST', `/centre/exams/${exam.id}/login`, { roll: '00001', dob: '2010-01-01' });
      expect(joined.paper.id).toBe('p-gate');
      expect(joined.paper.key).toBeUndefined();

      const paper = parsePaper(joined.paper.source).paper;
      new Storage(dataDir).save(
        'abc123',
        {
          format: 'bolpen-bundle-1',
          header: { candidate: { name: 'Aarav', roll: '00001' }, paperTitle: paper.title } as any,
          paper,
          answers: { Q1: { questionId: 'Q1', blocks: [], choice: 'A' }, Q2: { questionId: 'Q2', blocks: [], choice: 'B' } },
          events: [{ type: 'session_start', data: { centreExam: exam.id } } as any],
          finalHash: 'x',
          audioIndex: [],
          submission: { id: 'abc123', submittedAt: new Date().toISOString(), signature: '', centreKey: '', centreName: '' },
        },
        {},
      );
      const [s] = await call('GET', '/submissions');
      expect(s.examId).toBe(exam.id);
      // Q1 is right (1 mark); Q2 is wrong, which loses a third of a mark, as in GATE.
      expect(s.marks).toEqual({ auto: 0.67, autoOutOf: 15, toMark: 0, outOf: 15 });
    } finally {
      server.close();
    }
  });
});
