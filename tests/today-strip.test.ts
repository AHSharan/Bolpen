import { describe, expect, it } from 'vitest';
import type { CentreExam, LiveStatus } from '../shared/centre';
import type { SheetSummary } from '../web/src/api';
import { todaySummary } from '../web/src/state/results';

const now = new Date('2026-12-13T05:30:00Z'); // 11:00 am IST
const exam = (id: string, over: Partial<CentreExam>): CentreExam =>
  ({
    id,
    paperId: 'p',
    title: id.toUpperCase(),
    studentIds: ['s1', 's2'],
    startsAt: '2026-12-13T08:30:00Z',
    durationMin: 30,
    compensatory: false,
    fullStopsOnPauses: true,
    locked: false,
    camera: false,
    status: 'scheduled',
    ...over,
  }) as CentreExam;
const sheet = (examId: string, toMark: boolean): SheetSummary => ({
  id: Math.random().toString(),
  candidate: 'A',
  roll: '1',
  paperTitle: 'P',
  submittedAt: now.toISOString(),
  questions: 2,
  examId,
  ...(toMark ? {} : { marks: { auto: 2, autoOutOf: 2, toMark: 0, outOf: 2 } }),
});
const live = (state: LiveStatus['state'], leftWindow = 0) => ({ state, leftWindow }) as LiveStatus;

describe("the teacher's Today strip", () => {
  it("gives each of today's exams one next step, and counts sheets to mark and flags", () => {
    const exams = [
      exam('later', {}),
      exam('now', { status: 'live', startsAt: '2026-12-13T05:00:00Z' }),
      exam('done', { status: 'ended', startsAt: '2026-12-13T03:00:00Z' }),
      exam('missed', { startsAt: '2026-12-13T04:00:00Z' }),
      exam('tomorrow', { startsAt: '2026-12-14T05:00:00Z' }),
    ];
    const t = todaySummary(
      exams,
      [sheet('done', true), sheet('done', false), sheet('old', true)],
      { now: [live('writing', 2), live('locked'), live('writing')] },
      now,
    );
    expect(t.exams.map((x) => [x.exam.id, x.step, x.to])).toEqual([
      ['done', '1 sheet to mark', '/teacher/results#exam-done'],
      ['missed', 'Not started: open it', '/teacher/exams/missed'],
      ['now', 'Live now: watch', '/teacher/exams/now'],
      ['later', 'Starts 2:00 pm IST', '/teacher/exams/later'],
    ]);
    expect(t.toMark).toBe(2);
    expect(t.flags).toBe(2);
  });

  it('is empty on a day with nothing', () => {
    expect(todaySummary([], [], {}, now)).toEqual({ exams: [], toMark: 0, flags: 0 });
  });
});
