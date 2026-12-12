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
import { CentreStore, dateOfBirth } from '../server/centre';
import { comingUp, dobSlashes, studentExams, typedDob, whenSlashes } from '../web/src/state/centre';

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

  it('one exam is next, the others are later, and finished says handed in or missed', () => {
    const tomorrow = new Date(2026, 11, 14, 9, 0);
    const list = [
      exam('soon', new Date(2026, 11, 13, 15, 0)),
      exam('live', new Date(2026, 11, 13, 11, 0), { status: 'live' }),
      exam('tomorrow', tomorrow),
      exam('written', new Date(2026, 11, 12, 9, 0), { status: 'ended' }),
      exam('missed', new Date(2026, 11, 11, 9, 0), { status: 'ended' }),
      exam('never-ran', new Date(2026, 11, 10, 9, 0)),
      exam('handed-in-early', new Date(2026, 11, 13, 11, 30), { status: 'live' }),
    ];
    const r = studentExams(list, [{ examId: 'written' }, { examId: 'handed-in-early' }, {}], now);
    expect(r.next?.id).toBe('live');
    expect(r.later.map((e) => e.id)).toEqual(['soon', 'tomorrow']);
    expect(r.finished.map((f) => [f.exam.id, !!f.sheet])).toEqual([['written', true], ['missed', false], ['handed-in-early', true]]);
    expect(studentExams([], [], now).next).toBeUndefined();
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

describe("dates on the student's screens are dd/mm/yyyy", () => {
  /** The box after each key, as the student types. */
  const type = (keys: string) => [...keys].reduce((box, k) => typedDob(box + k, box), '');

  it('the date of birth box puts the slashes in, and the centre reads what it shows', () => {
    expect(type('14032010')).toBe('14/03/2010');
    expect(type('14/03/2010')).toBe('14/03/2010');
    expect(type('2/9/2010')).toBe('2/9/2010');
    expect(type('12/9/2010')).toBe('12/9/2010');
    expect(typedDob('2010-03-14')).toBe('14/03/2010');
    for (const shown of ['14/03/2010', '2/9/2010', '12/9/2010', '2-9-2010']) expect(dateOfBirth(shown), shown).not.toBeNull();
    expect(dateOfBirth(dobSlashes('2010-03-14'))).toBe('2010-03-14');
  });

  it('a slash can be deleted', () => {
    expect(typedDob('14/03', '14/03/')).toBe('14/03');
    expect(typedDob('14', '14/')).toBe('14');
  });

  it('Today and Tomorrow stay words; any other day has its date', () => {
    // India time, whatever this computer's time zone: 9:00 am IST on Sunday 13 December.
    const now = new Date('2026-12-13T03:30:00Z');
    expect(whenSlashes('2026-12-13T04:30:00Z', now)).toBe('Today, 10:00 am IST');
    expect(whenSlashes('2026-12-13T19:00:00Z', now)).toBe('Tomorrow, 12:30 am IST');
    expect(whenSlashes('2026-12-18T04:30:00Z', now)).toBe('Fri, 18/12/2026, 10:00 am IST');
    // 7:00 pm UTC on the 18th is already the 19th in India.
    expect(whenSlashes('2026-12-18T19:00:00Z', now)).toBe('Sat, 19/12/2026, 12:30 am IST');
  });
});
