import { describe, expect, it } from 'vitest';
import type { CentreExam } from '../shared/centre';
import { comingUp, dateTimeInputs, examLabel, fromInputs, isToday, timeText, whenText } from '../web/src/state/centre';
import { whenIn } from '../web/src/ui/i18n';

// 12 Dec 2026, 8:00 pm in India is 14:30 UTC: the times must read the same on a computer set to any time zone.
const now = new Date('2026-12-12T14:30:00Z');
const exam = (over: Partial<CentreExam>): CentreExam =>
  ({
    id: 'e',
    paperId: 'p',
    title: 'T',
    studentIds: [],
    startsAt: '2026-12-12T15:00:00Z',
    durationMin: 30,
    compensatory: false,
    locked: false,
    camera: false,
    status: 'scheduled',
    ...over,
  }) as CentreExam;

describe('dates and times in India time', () => {
  it('says times in IST, and dates as 14 Dec 2026', () => {
    expect(timeText('2026-12-12T12:30:00Z')).toBe('6:00 pm IST');
    expect(whenText('2026-12-12T12:30:00Z', now)).toBe('Today, 6:00 pm IST');
    // 7:00 pm UTC on the 12th is already the 13th in India.
    expect(whenText('2026-12-12T19:00:00Z', now)).toBe('Tomorrow, 12:30 am IST');
    expect(whenText('2026-12-11T10:00:00Z', now)).toBe('Yesterday, 3:30 pm IST');
    expect(whenText('2026-12-20T04:30:00Z', now)).toBe('20 Dec 2026, 10:00 am IST');
    expect(isToday('2026-12-12T18:29:00Z', now)).toBe(true);
    expect(isToday('2026-12-12T18:31:00Z', now)).toBe(false);
  });

  it('reads the date and time boxes as India time', () => {
    expect(dateTimeInputs(new Date('2026-12-12T12:30:00Z'))).toEqual({ date: '2026-12-12', time: '18:00' });
    expect(fromInputs('2026-12-12', '18:00').toISOString()).toBe('2026-12-12T12:30:00.000Z');
  });

  it('never calls an exam whose time has passed "Scheduled"', () => {
    expect(examLabel(exam({}), now)).toBe('Scheduled');
    expect(examLabel(exam({ startsAt: '2026-12-12T10:00:00Z' }), now)).toBe('Not started');
    expect(examLabel(exam({ status: 'live' }), now)).toBe('Live now');
    expect(examLabel(exam({ status: 'ended' }), now)).toBe('Ended');
    expect(comingUp([exam({}), exam({ startsAt: '2026-12-11T10:00:00Z' })], now)).toHaveLength(1);
  });

  it('says the day in India time in other languages too', () => {
    expect(whenIn('hi', '2026-12-12T19:00:00Z', now)).toMatch(/IST$/);
    expect(whenIn('hi', '2026-12-12T19:00:00Z', now)).toContain('12:30');
  });
});
