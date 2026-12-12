import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

// The student's Coming up: only exams that can still be taken, each once.
vi.hoisted(() => {
  const g = globalThis as any;
  g.location ??= { pathname: '/student', hash: '' };
  g.addEventListener ??= () => {};
  g.window ??= g;
});

import type { CentreExam } from '../shared/centre';
import { CentreStore } from '../server/centre';
import { comingUp } from '../web/src/state/centre';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bolpen-coming-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("the student's Coming up", () => {
  const exam = (id: string, startsAt: Date, more: Partial<CentreExam> = {}): CentreExam => ({
    id,
    paperId: 'p1',
    title: 'Light',
    studentIds: ['s01'],
    startsAt: startsAt.toISOString(),
    durationMin: 60,
    compensatory: true,
    fullStopsOnPauses: true,
    locked: true,
    camera: false,
    status: 'scheduled',
    createdAt: startsAt.toISOString(),
    ...more,
  });
  const now = new Date(2026, 11, 13, 12, 0);

  it('an exam past its end time is not listed; one still inside it (with compensatory time) is', () => {
    const list = [exam('over', new Date(2026, 11, 13, 10, 39)), exam('inside', new Date(2026, 11, 13, 10, 41)), exam('next', new Date(2026, 11, 14, 9, 0))];
    expect(comingUp(list, now).map((e) => e.id)).toEqual(['inside', 'next']);
  });

  it('the same paper set twice for the same time is one row; another time is another row', () => {
    const at = new Date(2026, 11, 14, 9, 0);
    const list = [exam('a', at), exam('b', at), exam('c', new Date(2026, 11, 15, 9, 0)), exam('d', at, { title: 'Motion' })];
    expect(comingUp(list, now).map((e) => e.id)).toEqual(['a', 'c', 'd']);
  });

  it('a demo exam nobody started today is set for later today, and stays coming up', () => {
    const s = new CentreStore(dir);
    s.reset(new Date(2026, 11, 13, 0, 5));
    const evening = new Date(2026, 11, 13, 18, 0);
    expect(comingUp(s.exams(), evening)).toEqual([]);
    // Nothing to clear on the board: the exam is the same one.
    expect(s.keepDemoToday(evening)).toEqual([]);
    expect(comingUp(s.exams(), evening)).toHaveLength(s.exams().length);
  });
});
