import { plannedEnd, type CentreExam, type ExamStatus } from '@shared/centre';
import { compensatoryMinutes } from './setup';

// Words for the exam centre's screens: when an exam is, how long it is, and where it stands.

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export function isToday(iso: string, now = new Date()): boolean {
  return sameDay(new Date(iso), now);
}

/**
 * Exams that have not started and whose time is not over: one that never ran is not coming up
 * (started late, it shows as live). The same paper set twice for the same time is one row.
 */
export function comingUp(exams: CentreExam[], now = new Date()): CentreExam[] {
  const rows = new Set<string>();
  return exams.filter((e) => {
    if (e.status !== 'scheduled' || plannedEnd(e) <= now.getTime()) return false;
    const row = [e.paperId, e.title, Date.parse(e.startsAt)].join('|');
    return !rows.has(row) && !!rows.add(row);
  });
}

export function timeText(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

/** "Today, 11:30 am", "Tomorrow, 10:00 am" or "Mon, 14 Dec, 10:00 am". */
export function whenText(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const shift = (days: number) => {
    const x = new Date(now);
    x.setDate(x.getDate() + days);
    return x;
  };
  const day = sameDay(d, now) ? 'Today' : sameDay(d, shift(1)) ? 'Tomorrow' : sameDay(d, shift(-1)) ? 'Yesterday' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${timeText(iso)}`;
}

/** "60 min" or "60 min + 20 min compensatory" (only for a student whose record allows it, when one is given). */
export function lengthText(exam: Pick<CentreExam, 'durationMin' | 'compensatory'>, studentCompensatory?: boolean): string {
  const extra = exam.compensatory && studentCompensatory !== false ? compensatoryMinutes(exam.durationMin, true) : 0;
  return extra ? `${exam.durationMin} min + ${extra} min compensatory` : `${exam.durationMin} min`;
}

/** "14 Mar 2010" for a date of birth (YYYY-MM-DD). */
export function dobText(dob: string): string {
  return new Date(`${dob}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export const STATUS_TEXT: Record<ExamStatus, string> = { scheduled: 'Scheduled', live: 'Live now', ended: 'Ended' };

/** The date and time inputs' values for a moment (local time). */
export function dateTimeInputs(d: Date): { date: string; time: string } {
  const p = (n: number) => String(n).padStart(2, '0');
  return { date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time: `${p(d.getHours())}:${p(d.getMinutes())}` };
}

/** The next quarter hour, at least ten minutes away. */
export function nextQuarter(now = new Date()): Date {
  const d = new Date(now);
  d.setMinutes(Math.ceil((d.getMinutes() + 10) / 15) * 15, 0, 0);
  return d;
}
