import { describe, expect, it } from 'vitest';
import type { SheetSummary } from '../web/src/api';
import { groupResults, marksText, statusOf } from '../web/src/state/results';

const sheet = (id: string, over: Partial<SheetSummary> = {}): SheetSummary => ({
  id,
  candidate: 'A',
  roll: '1',
  paperTitle: 'Paper',
  submittedAt: `2026-12-12T0${id.length}:00:00Z`,
  questions: 3,
  ...over,
});

describe('results for the teacher', () => {
  it('groups sheets by exam, newest exam first, with practice sheets last', () => {
    const exams = [
      { id: 'e1', title: 'Hindi exam', startsAt: '2026-12-12T04:00:00Z' },
      { id: 'e2', title: 'GATE', startsAt: '2026-12-12T06:00:00Z' },
    ];
    const g = groupResults(
      [sheet('a', { examId: 'e1' }), sheet('b', { examId: 'e2' }), sheet('c'), sheet('d', { examId: 'gone', paperTitle: 'Old paper' })],
      exams,
    );
    expect(g.map((x) => x.title)).toEqual(['GATE', 'Hindi exam', 'Old paper', 'Practice and demo sheets']);
    expect(g.at(-1)!.practice).toBe(true);
  });

  it('shows marks from the key and what is left to mark', () => {
    expect(marksText(sheet('a'))).toBe('Not marked');
    expect(marksText(sheet('a', { marks: { auto: 6, autoOutOf: 8, toMark: 0, outOf: 8 } }))).toBe('6 / 8');
    expect(marksText(sheet('a', { marks: { auto: 2, autoOutOf: 2, toMark: 3, outOf: 10 } }))).toBe('2 / 2 + 3 written');
    expect(statusOf(sheet('a', { marks: { auto: 6, autoOutOf: 8, toMark: 0, outOf: 8 } }))).toBe('Marked');
    expect(statusOf(sheet('a', { marks: { auto: 2, autoOutOf: 2, toMark: 3, outOf: 10 } }))).toBe('To mark');
    expect(statusOf(sheet('a'))).toBe('To mark');
  });
});

import { examActions } from '../web/src/state/results';

describe('exam cards for the teacher', () => {
  it('offer the live board before and during the exam, and the results once sheets can come in', () => {
    expect(examActions('scheduled')).toEqual(['watch']);
    expect(examActions('live')).toEqual(['watch', 'results']);
    expect(examActions('ended')).toEqual(['results']);
  });
});
